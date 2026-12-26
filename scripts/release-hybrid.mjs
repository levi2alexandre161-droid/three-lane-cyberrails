import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import pg from "pg";

const project = "almobnenbknzdioyhkpm";
const token = process.env.SUPABASE_ACCESS_TOKEN;
const endpoint = `https://api.supabase.com/v1/projects/${project}/functions/cyberrails-api`;
const expectedV3Hash = "c384a6227c4c22b2218637269bd47cfca7fde879a718d9031a84f650fdae7beb";
const sqlFile = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const detect = sqlFile("record-reconciliation.sql");
const apply = "with candidates as (" + detect + ")" + sqlFile("apply-record-reconciliation.sql");
const annotations = (message) => console.log("::notice::" + message);
const assert = (condition, code) => { if (!condition) throw new Error(code); };

async function management(path, accept) {
  const response = await fetch(endpoint + path, {
    headers: { Authorization: "Bearer " + token, Accept: accept },
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  assert(response.ok, "MANAGEMENT_HTTP_" + response.status);
  return response;
}

async function publicSmoke() {
  for (const [action, status] of [["session.check", 401], ["profile.get", 401], ["maps.list", 200], ["announcements.list", 200], ["live.get", 200]]) {
    const response = await fetch(`https://${project}.supabase.co/functions/v1/cyberrails-api`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({action, input: {}}),
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    assert(response.status === status, "SMOKE_" + action.replace(".", "_").toUpperCase() + "_HTTP_" + response.status);
  }
}

let client;
let deployed = false;
try {
  assert(token, "MISSING_TOKEN");
  const applyRelease = process.env.CYBER_APPLY_RELEASE === "true";
  const before = await (await management("", "application/json")).json();
  assert(before.slug === "cyberrails-api" && before.version === 3 && before.status === "ACTIVE" &&
    before.verify_jwt === false, "EXPECTED_V3");
  const form = await (await management("/body", "multipart/form-data")).formData();
  const entries = [...form].filter(([key, part]) =>
    (part.name || key).replaceAll("\\", "/").split("/").at(-1) === "index.ts"
  );
  assert(entries.length === 1, "UNEXPECTED_V3_PACKAGE");
  const part = entries[0][1];
  const source = typeof part === "string" ? part : await part.text();
  const actualV3Hash = createHash("sha256").update(source).digest("hex");
  assert(actualV3Hash === expectedV3Hash, "V3_PACKAGE_CHANGED");

  const url = new URL(process.env.SUPABASE_DATABASE_URL);
  assert(decodeURIComponent(url.username) === "postgres." + project &&
    url.hostname === "aws-1-us-east-2.pooler.supabase.com" && url.port === "5432", "WRONG_DATABASE");
  url.search = "";
  client = new pg.Client({ connectionString: url.toString(), ssl: {
    ca: process.env.SUPABASE_CA_CERT.trim(), rejectUnauthorized: true,
  }, connectionTimeoutMillis: 15000, statement_timeout: 20000 });
  await client.connect();
  await client.query("BEGIN");
  await client.query("SET LOCAL lock_timeout = '4s'");
  await client.query("SET LOCAL idle_in_transaction_session_timeout = '150s'");
  await client.query(`LOCK TABLE cyberrails_game.profiles, cyberrails_game.runs, cyberrails_game.ranking,
    cyberrails_game.ranking_cache, cyberrails_game.game_suspensions,
    cyberrails_import.documents IN SHARE ROW EXCLUSIVE MODE`);
  const review = await client.query(apply, [10, 7]);
  const row = review.rows[0];
  assert(row.candidates === 10 && row.profiles === 10 && row.ranking === 10, "COUNTS_CHANGED");
  const remaining = await client.query("select count(*)::int as n from (" + detect + ") r");
  assert(remaining.rows[0].n === 0, "RECORDS_STILL_DIVERGE");
  annotations("Dez recordes validados na transação de produção.");
  if (!applyRelease) {
    await client.query("ROLLBACK");
    annotations("Ensaio concluído com rollback. Função e dados preservados.");
  } else {
    const deploy = spawnSync("supabase", ["functions", "deploy", "cyberrails-api", "--project-ref", project, "--use-api", "--no-verify-jwt"], {
      timeout: 100000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    });
    if (deploy.status !== 0) {
      const output = deploy.stdout + "\n" + deploy.stderr;
      const status = output.match(/(?:status(?: code)?[:]?[ ]*|\bHTTP\s+)([45][0-9]{2})\b/i)?.[1];
      if (status) throw new Error("DEPLOY_HTTP_" + status);
      if (/unauthorized|forbidden|permission|access token/i.test(output)) throw new Error("DEPLOY_ACCESS_DENIED");
      if (/unknown flag|unknown command/i.test(output)) throw new Error("DEPLOY_UNSUPPORTED_CLI");
      if (/docker|bundle|compile|entrypoint/i.test(output)) throw new Error("DEPLOY_BUNDLE_FAILED");
      if (deploy.error?.code === "ETIMEDOUT") throw new Error("DEPLOY_TIMEOUT");
      throw new Error("DEPLOY_CLI_FAILED");
    }
    deployed = true;
    const after = await (await management("", "application/json")).json();
    assert(after.version > before.version && after.status === "ACTIVE" && after.verify_jwt === false, "DEPLOY_NOT_ACTIVE");
    for (let attempt = 0; ; attempt++) {
      try { await publicSmoke(); break; } catch (error) {
        if (attempt === 3) throw error;
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
    await client.query("COMMIT");
    annotations("Função v" + after.version + " ativa. Dez recordes conciliados e rotas públicas verificadas.");
  }
} catch (error) {
  if (client) await client.query("ROLLBACK").catch(() => {});
  const code = /^[A-Z0-9_]+$/.test(error.message) ? error.message : error.code || "RELEASE_FAILED";
  console.error("::error::" + code + (deployed ? " após publicação da função. Conferir versão ativa." : ""));
  process.exitCode = 1;
} finally {
  if (client) await client.end().catch(() => {});
}
