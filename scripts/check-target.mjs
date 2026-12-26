// Read-only. Print only schema metadata, counts and code comparison status, never documents or credentials.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import pg from "pg";

const project = "almobnenbknzdioyhkpm";
const notice = (message) => console.log("::notice::" + message.replace(/[%\r\n]/g, " "));
const digest = (data) => createHash("sha256").update(data).digest("hex");
async function verifyEdge() {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw Error("MISSING_SUPABASE_ACCESS_TOKEN");
  const endpoint = "https://api.supabase.com/v1/projects/" + project + "/functions/cyberrails-api";
  async function read(path, accept) {
    const r = await fetch(endpoint + path, {
      redirect: "error",
      headers: { Authorization: "Bearer " + token, Accept: accept },
    });
    if (!r.ok) throw Error("EDGE_HTTP_" + r.status);
    return r;
  }
  const meta = await (await read("", "application/json")).json();
  if (meta.slug !== "cyberrails-api" || !Number.isInteger(meta.version))
    throw Error("INVALID_METADATA");
  notice(
    "cyberrails-api v" +
      meta.version +
      " active=" +
      (meta.status === "ACTIVE") +
      " verify_jwt=" +
      meta.verify_jwt,
  );
  const source = await (await read("/body", "multipart/form-data")).formData();
  const files = new Map();
  for (const [key, part] of source) {
    // Supabase includes a multipart metadata field alongside the source files.
    // The active version, slug and JWT setting are checked via management above.
    if (key === "metadata" && (typeof part === "string" || !part.name || part.name === "metadata")) continue;
    const path = (part.name || key).replaceAll("\\", "/").split("/").at(-1);
    if (files.has(path)) throw Error("AMBIGUOUS_SOURCE");
    files.set(path, typeof part === "string" ? part : await part.text());
  }
  const after = await (await read("", "application/json")).json();
  if (after.version !== meta.version || after.id !== meta.id) throw Error("EDGE_CHANGED");
  const differences = [];
  let ok = meta.status === "ACTIVE" && meta.verify_jwt === false;
  for (const path of [
    "cyberrails-api/index.ts",
    "_shared/firebase-auth.ts",
    "cyberrails-api/community.ts",
    "cyberrails-api/maps.ts",
    "cyberrails-api/rewards.ts",
    "cyberrails-api/storage.ts",
  ]) {
    const file = "supabase/functions/" + path,
      name = path.split("/").at(-1);
    const deployed = files.get(name);
    const same = !!deployed && digest(deployed) === digest(readFileSync(file));
    const base =
      name === "index.ts" || name === "firebase-auth.ts"
        ? execFileSync("git", ["show", "72f7e6f4317bed6be9116b912a4ae257ab4df726:" + file])
        : null;
    notice(
      name +
        " local=" +
        same +
        " base=" +
        (!!base && !!deployed && digest(base) === digest(deployed)) +
        " deployed=" +
        (deployed ? digest(deployed) : "missing"),
    );
    if (name === "index.ts" && deployed)
      notice(
        "Ações reconhecidas no fonte publicado: " +
          [...new Set([...deployed.matchAll(/["']([a-z]+(?:\.[a-z]+)+)["']/g)].map((m) => m[1]))]
            .join(", ")
            .slice(0, 1200),
      );
    if (!same) { ok = false; differences.push(name); }
    files.delete(name);
  }
  if (!ok || files.size) {
    console.error("::error::Source differences: " + JSON.stringify({ differences, extra: [...files.keys()].map(k => k.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0,80)) }));
    throw Error("EDGE_REVIEW_REQUIRED");
  }
}

async function verifyDb() {
  const url = new URL(process.env.SUPABASE_DATABASE_URL);
  if (
    decodeURIComponent(url.username) !== "postgres." + project ||
    url.hostname !== "aws-1-us-east-2.pooler.supabase.com" ||
    url.port !== "5432"
  )
    throw Error("WRONG_TARGET");
  url.search = "";
  const ca = process.env.SUPABASE_CA_CERT?.trim();
  const client = new pg.Client({
    connectionString: url.toString(),
    ssl: { ca, rejectUnauthorized: true },
    connectionTimeoutMillis: 20000,
    statement_timeout: 60000,
  });
  try {
    await client.connect();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows } = await client.query(`select c.relname as name,c.relrowsecurity as rls,
      has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE') as writes,
      string_agg(a.attname || ':' || format_type(a.atttypid,a.atttypmod),',' order by a.attnum) as cols
      from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
      where n.nspname='cyberrails_game' and c.relkind in ('r','p') group by c.oid order by c.relname`);
    const counts = [];
    for (const table of rows) {
      if (!/^[a-zA-Z0-9_]+$/.test(table.name)) throw Error("INVALID_TABLE");
      const {
        rows: [{ n }],
      } = await client.query(
        'select count(*)::text as n from cyberrails_game."' + table.name + '"',
      );
      counts.push(table.name + "=" + n);
    }
    notice("Total " + rows.length + " tabelas. " + counts.join(", "));
    notice(
      "Colunas: " +
        rows
          .map((t) => t.name + "(" + t.cols + ")")
          .join(" ")
          .slice(0, 15000),
    );
    const risks = rows.filter((r) => !r.rls || r.writes).map((r) => r.name);
    notice("Sem RLS ou com grants diretos de escrita: " + (risks.join(",") || "nenhuma"));
    const staging = await client.query(
      "select count(*)::int as n from cyberrails_import.documents",
    );
    notice("Staging: " + staging.rows[0].n);
    const report = await client.query(readFileSync("scripts/check-balances.sql", "utf8"));
    notice("Contagens de conciliação: " + JSON.stringify(report.rows[0]));
    const { rows: [codes] } = await client.query(`
      with counts as (
        select c.*, (select count(*) from cyberrails_game.redemptions r where r.code_id=c.id) as receipts
        from cyberrails_game.codes c
      )
      select count(*)::int as total,
        count(*) filter (where active)::int as active,
        count(*) filter (where active and nullif(expires_at, '')::timestamptz <= now())::int as expired,
        count(*) filter (where active and max_uses is not null and uses < max_uses
          and receipts >= max_uses and (nullif(expires_at, '') is null or expires_at::timestamptz>now()))::int
          as appears_available_but_limit_reached,
        count(*) filter (where active and receipts>uses)::int as active_counter_behind
      from counts`);
    notice("Diagnóstico de códigos: " + JSON.stringify(codes));
    const recordSql = readFileSync("scripts/record-reconciliation.sql", "utf8");
    const cases = await client.query(`select count(*)::int as candidates,
       count(*) filter (where current_best < proposed)::int as increases,
       count(*) filter (where current_best=0 and imported_best=0 and recent_best>0)::int as first_record,
       count(*) filter (where current_best<imported_best and imported_rank=imported_best and imported_run)::int as historical_proof,
       count(*) filter (where original_matches and matches_v3_min and v3_finished>0)::int as v3_signature,
       count(*) filter (where coalesce(current_rank,0)=current_best)::int as rank_matches,
       count(*) filter (where suspended)::int as suspended
       from (${recordSql}) as records`);
    notice("Diagnóstico de recordes: " + JSON.stringify(cases.rows[0]));
    const { rows: [runs] } = await client.query(`
      select count(*) filter (where p.uid is null)::int as orphan,
        count(*) filter (where p.uid is null and r.finished_at is not null)::int as orphan_finished,
        count(*) filter (where p.uid is null and (r.reward > 0 or r.duration_ms > 0))::int as orphan_with_result,
        count(*) filter (where p.uid is null and d.source_path is not null)::int as orphan_in_import,
        count(*) filter (where r.finished_at is null and
          r.started_at::timestamptz >= transaction_timestamp() - interval '1 hour')::int as open_last_hour
      from cyberrails_game.runs r
      left join cyberrails_game.profiles p on p.uid=r.user_id
      left join cyberrails_import.documents d on d.source_path='runs/'||r.id`);
    notice("Estado das partidas: " + JSON.stringify(runs));
    const constraints =
      await client.query(`select c.relname as table_name, string_agg(pg_get_constraintdef(k.oid),',') as detail
        from pg_constraint k join pg_class c on c.oid=k.conrelid
        join pg_namespace n on n.oid=c.relnamespace where n.nspname='cyberrails_game'
        and k.contype in ('p','u','f') group by c.relname`);
    notice("Chaves: " + constraints.rows.map((r) => r.table_name + " " + r.detail).join(" / "));
    await client.query("ROLLBACK");
    if (!rows.length || risks.length) throw Error("CHECK_PERMISSIONS");
  } finally {
    await client.end().catch(() => {});
  }
}
for (const check of [verifyDb, verifyEdge]) {
  try {
    await check();
  } catch (e) {
    const code = /^[A-Z0-9_]+$/.test(e.message) ? e.message : "CHECK_FAILED";
    console.error("::error::" + check.name + " " + code);
    process.exitCode = 1;
  }
}
