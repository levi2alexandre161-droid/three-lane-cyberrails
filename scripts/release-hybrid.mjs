import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";

const project = "almobnenbknzdioyhkpm";
const token = process.env.SUPABASE_ACCESS_TOKEN;
const endpoint = `https://api.supabase.com/v1/projects/${project}/functions/cyberrails-api`;
const v6 = {
  "firebase-auth.ts": "5f2083cd94fee8553db26a3ae522e322674d7a91e64d315c7743365a27e1cad6",
  "community.ts": "2b8b016490d971757956b61601bd7e7c352437deeb17d16fc3f37d32dd6086fb",
  "storage.ts": "79b53e21abd991d8d896dcc18ca89e2c6c6b6137a946459b226bc6e858dc00c8",
  "index.ts": "faab4c66a6760b2b7dcad74a87fea771bb16ca1350e1d09ad51c2339e0c24cb8",
  "rewards.ts": "a575ac3d843d854210bca232c4ee5d414cc257babb280910cad01fd34276db54"
};
const versions = {
  cosmetics_hotfix: { version: 6, hash: v6["index.ts"] },
  migration: { version: 3, hash: "c384a6227c4c22b2218637269bd47cfca7fde879a718d9031a84f650fdae7beb" },
  save_hotfix: { version: 4, hash: "baa5a6a4960b701908341d7723d761a28141d36b667d0aad34e689d8a44e5a09" },
  codes_hotfix: { version: 5, hash: "029b1ae51e8ca3ad6fb529df916ca0153f1070ee4a868a69b013ab12ffec5164" },
};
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
  for (const [action, status] of [["session.check", 401], ["profile.get", 401], ["code.redeem", 401], ["maps.list", 200], ["announcements.list", 200], ["live.get", 200]]) {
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
  const mode = process.env.CYBER_RELEASE_MODE ?? "migration";
  assert(Object.hasOwn(versions, mode), "UNEXPECTED_RELEASE_MODE");
  const hotfix = mode !== "migration";
  const expected = versions[mode];
  const before = await (await management("", "application/json")).json();
  assert(before.slug === "cyberrails-api" && before.version === expected.version && before.status === "ACTIVE" &&
    before.verify_jwt === false, "UNEXPECTED_ACTIVE_VERSION");
  const form = await (await management("/body", "multipart/form-data")).formData();
  const entries = [...form].filter(([key, part]) =>
    (part.name || key).replaceAll("\\", "/").split("/").at(-1) === "index.ts"
  );
  assert(entries.length === 1, "UNEXPECTED_ACTIVE_PACKAGE");
  const part = entries[0][1];
  const source = typeof part === "string" ? part : await part.text();
  const activeHash = createHash("sha256").update(source).digest("hex");
  assert(activeHash === expected.hash, "ACTIVE_PACKAGE_CHANGED");

  if (mode === "cosmetics_hotfix") {
    for (const [name, hash] of Object.entries(v6)) {
      const matches = [...form].filter(([key, item]) => (item.name || key).split("/").at(-1) === name);
      assert(matches.length === 1, "UNEXPECTED_V6_PACKAGE");
      const part = matches[0][1];
      const content = typeof part === "string" ? part : await part.text();
      assert(createHash("sha256").update(content).digest("hex") === hash, "V6_SOURCE_CHANGED");
    }
    annotations("Todos os cinco arquivos da versão 6 conferidos.");
  }
  if (!hotfix) {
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
  }
  if (!applyRelease) {
    assert(!hotfix, "HOTFIX_NEEDS_RELEASE_MODE");
    await client.query("ROLLBACK");
    annotations("Ensaio concluído com rollback. Função e dados preservados.");
  } else {
    const payload = new FormData();
    payload.set("metadata", new Blob([JSON.stringify({
      name: "cyberrails-api", entrypoint_path: "cyberrails-api/index.ts", verify_jwt: false,
    })], { type: "application/json" }));
    for (const path of [
      "cyberrails-api/index.ts", "cyberrails-api/community.ts", "cyberrails-api/rewards.ts",
      "cyberrails-api/storage.ts", "_shared/firebase-auth.ts",
    ]) {
      const file = new URL("../supabase/functions/" + path, import.meta.url);
      payload.append("file", new Blob([readFileSync(file)], { type: "application/typescript" }), path);
    }
    const response = await fetch(`https://api.supabase.com/v1/projects/${project}/functions/deploy?slug=cyberrails-api`, {
      method: "POST", headers: { Authorization: "Bearer " + token }, body: payload,
      signal: AbortSignal.timeout(100000), redirect: "error",
    });
    assert(response.ok, "DEPLOY_HTTP_" + response.status);
    deployed = true;
    const after = await (await management("", "application/json")).json();
    assert(after.version > before.version && after.status === "ACTIVE" && after.verify_jwt === false, "DEPLOY_NOT_ACTIVE");
    for (let attempt = 0; ; attempt++) {
      try { await publicSmoke(); break; } catch (error) {
        if (attempt === 3) throw error;
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
    if (client) await client.query("COMMIT");
    annotations("Função v" + after.version + (hotfix ? " ativa. Correção publicada e rotas verificadas." :
      " ativa. Dez recordes conciliados e rotas públicas verificadas."));
  }
} catch (error) {
  if (client) await client.query("ROLLBACK").catch(() => {});
  const code = /^[A-Z0-9_]+$/.test(error.message) ? error.message : error.code || "RELEASE_FAILED";
  console.error("::error::" + code + (deployed ? " após publicação da função. Conferir versão ativa." : ""));
  process.exitCode = 1;
} finally {
  if (client) await client.end().catch(() => {});
}
