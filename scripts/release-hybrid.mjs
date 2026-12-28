import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { edgeFiles } from "./edge-package.mjs";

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
// Active v7 package immediately before the additive map release.
const v7 = {
  "firebase-auth.ts": "5f2083cd94fee8553db26a3ae522e322674d7a91e64d315c7743365a27e1cad6",
  "community.ts": "73fbf966214f6a7718a22bb19c808f56dc9c4d2f86e330b2c1fdb412bdd1d672",
  "storage.ts": "79b53e21abd991d8d896dcc18ca89e2c6c6b6137a946459b226bc6e858dc00c8",
  "index.ts": "85e650337dec0664a4c4f8f413b9d8ecbbd718c9722375d5db0355b9db5f3fe8",
  "rewards.ts": "2a8fd7a724285ece79dc65fc9b25542fe4e4640001acce82491349e8b618ca84",
};
const v8 = {
  "index.ts": "f0db592272ed59242ff51d170fea15c98ebad46e44eeed02529e2fa3148743e5",
  "community.ts": "cbc786705f248c97a66b08e55ce2dacfe5ad900d1e04bf5ea14792f1dc2f27ad",
  "maps.ts": "ac57070f687e91e7c94a70568b9cd958714402f73e21737372469e1e84621390",
  "storage.ts": v7["storage.ts"],
  "rewards.ts": v7["rewards.ts"],
  "firebase-auth.ts": v7["firebase-auth.ts"],
};
const v11 = {
  "index.ts": "629c604cd4b103b64156d7a16bc36d391d844c228c68886a60ebcae171dcca6c",
  "community.ts": "381f322e712ac34db709afa2f96bc396edde3293e9e4ffaa0d3c3a953ea56d22",
  "maps.ts": "ac57070f687e91e7c94a70568b9cd958714402f73e21737372469e1e84621390",
  "ranked.ts": "56eb703febef92ce64763a571ccd24422a0f7352e2713981afcc892a99a6c2e4",
  "rewards.ts": "1630c74ca2a2aeb6bbf4e9cbb1344cc471049f07958919ae9597689bc283e859",
  "storage.ts": "80344b33b8d2bf67e8a50d35358772ae6b046348b63fbc87865187b1cee7b85e",
  "anime-events.ts": "ad33b806375dacb4ade513abaf0850af412f0d155cfe37b2d1375dc4003fe57b",
  "capes.ts": "908a05997f2d5e8f2fa4dc795c288f3434a5af971da8246f6ccb3c25447c50f4",
  "firebase-auth.ts": "5f2083cd94fee8553db26a3ae522e322674d7a91e64d315c7743365a27e1cad6",
  "competitive.ts": "b9687e3c500a55dd2a53eb2cfc500f8d7e0fee6078ba32b2af972fc9bab17e87",
  "sim.ts": "1347e96f7e52376120345b31f0e780441f4d3f1f7d82c11e806979877bee400b",
  "soloEvents.ts": "06281cc248eb351956d3697f14c6998c02ebb498602672f62732dc789b487cdc",
};
const onlineBase = "934cd84c550a6b16322e05a5a5e985cd94139bf5";
const onlineChanges = new Set(["cyberrails-api/community.ts", "cyberrails-api/players-online.ts", "cyberrails-api/ranked.ts"]);
const baselineSource = (path) => execFileSync("git", ["show", onlineBase + ":supabase/functions/" + path]);
const hashSource = (source) => createHash("sha256").update(source).digest("hex");
const versions = {
  online_update: { version: 13 },
  audit_update: { version: 12, hash: v11["index.ts"] },
  ranked_update: { version: 11, hash: v11["index.ts"] },
  complete_update: { version: 8, hash: v8["index.ts"] },
  maps_hotfix: { version: 7, hash: v7["index.ts"] },
  cosmetics_hotfix: { version: 6, hash: v6["index.ts"] },
  migration: { version: 3, hash: "c384a6227c4c22b2218637269bd47cfca7fde879a718d9031a84f650fdae7beb" },
  save_hotfix: { version: 4, hash: "baa5a6a4960b701908341d7723d761a28141d36b667d0aad34e689d8a44e5a09" },
  codes_hotfix: { version: 5, hash: "029b1ae51e8ca3ad6fb529df916ca0153f1070ee4a868a69b013ab12ffec5164" },
};
const v12 = {
  ...v11,
  "ranked.ts": "cd80eed6a967d599ad5195749825f5d41713c7f010d77d582079b99d294f94df",
  "competitive.ts": "8c066bb6013fbb8e645ddaf561f72bf346479574b856d543e4c6142031f1fdfc",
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
let restorePackage;
try {
  assert(token, "MISSING_TOKEN");
  const applyRelease = process.env.CYBER_APPLY_RELEASE === "true";
  const mode = process.env.CYBER_RELEASE_MODE ?? "migration";
  assert(Object.hasOwn(versions, mode), "UNEXPECTED_RELEASE_MODE");
  const hotfix = mode !== "migration";
  const expected = versions[mode];
  const completeUpdate = mode === "complete_update";
  const rankedUpdate = mode === "ranked_update";
  const auditUpdate = mode === "audit_update";
  const onlineUpdate = mode === "online_update";
  const auditChecks = auditUpdate || onlineUpdate;
  const fullPackage = completeUpdate || rankedUpdate || auditChecks;
  const before = await (await management("", "application/json")).json();
  // Restoring the verified v8 source creates a new Supabase revision.
  const versionAccepted = fullPackage
    ? Number.isInteger(before.version) && before.version >= expected.version
    : before.version === expected.version;
  assert(before.slug === "cyberrails-api" && versionAccepted && before.status === "ACTIVE" &&
    before.verify_jwt === false, "UNEXPECTED_ACTIVE_VERSION");
  const form = await (await management("/body", "multipart/form-data")).formData();
  const entries = [...form].filter(([key, part]) =>
    (part.name || key).replaceAll("\\", "/").split("/").at(-1) === "index.ts"
  );
  assert(entries.length === 1, "UNEXPECTED_ACTIVE_PACKAGE");
  const part = entries[0][1];
  const source = typeof part === "string" ? part : await part.text();
  const expectedHash = onlineUpdate ? hashSource(baselineSource("cyberrails-api/index.ts")) : expected.hash;
  assert(hashSource(source) === expectedHash, "ACTIVE_PACKAGE_CHANGED");

  const onlineReference = onlineUpdate ? Object.fromEntries(
    edgeFiles.filter(path => path !== "cyberrails-api/players-online.ts").map(path => [path.split("/").at(-1),
      hashSource(baselineSource(path))]),
  ) : null;
  const reference = onlineReference ?? (auditUpdate ? v12 : rankedUpdate ? v11 : completeUpdate ? v8 : mode === "maps_hotfix" ? v7 : mode === "cosmetics_hotfix" ? v6 : null);
  if (reference) {
    if (fullPackage) {
      const packageNames = [...form].filter(([key, item]) =>
        key !== "metadata" || (typeof item !== "string" && item.name && item.name !== "metadata"),
      ).map(([key, item]) => (item.name || key).split("/").at(-1));
      assert(packageNames.length === Object.keys(reference).length, "UNEXPECTED_ACTIVE_PACKAGE");
    }
    for (const [name, hash] of Object.entries(reference)) {
      const matches = [...form].filter(([key, item]) => (item.name || key).split("/").at(-1) === name);
      assert(matches.length === 1, "UNEXPECTED_ACTIVE_PACKAGE");
      const part = matches[0][1];
      const content = typeof part === "string" ? part : await part.text();
      assert(createHash("sha256").update(content).digest("hex") === hash, "ACTIVE_SOURCE_CHANGED");
    }
    annotations("Todos os arquivos esperados da versão ativa conferidos.");
  }
  if (mode === "maps_hotfix" || fullPackage) {
    const originals = new Map();
    const previousFiles = rankedUpdate || auditChecks ? edgeFiles.filter(path => Object.hasOwn(reference, path.split("/").at(-1))) : ["cyberrails-api/index.ts", "cyberrails-api/community.ts",
      "cyberrails-api/rewards.ts", "cyberrails-api/storage.ts", "_shared/firebase-auth.ts",
      ...(completeUpdate ? ["cyberrails-api/maps.ts"] : [])];
    for (const path of previousFiles) {
      const name = path.split("/").at(-1);
      const [, part] = [...form].find(([key, item]) => (item.name || key).split("/").at(-1) === name);
      originals.set(path, typeof part === "string" ? part : await part.text());
    }
    restorePackage = async () => {
      const previous = new FormData();
      previous.set("metadata", new Blob([JSON.stringify({
        name: "cyberrails-api", entrypoint_path: "cyberrails-api/index.ts", verify_jwt: false,
      })], { type: "application/json" }));
      for (const [path, source] of originals)
        previous.append("file", new Blob([source], { type: "application/typescript" }), path);
      const response = await fetch(`https://api.supabase.com/v1/projects/${project}/functions/deploy?slug=cyberrails-api`, {
        method: "POST", headers: { Authorization: "Bearer " + token }, body: previous,
        signal: AbortSignal.timeout(100000), redirect: "error",
      });
      assert(response.ok, "RESTORE_HTTP_" + response.status);
      await publicSmoke();
      annotations("Pacote anterior restaurado após falha na validação.");
    };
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
    if (onlineUpdate) annotations("Versão e pacote de produção compatíveis com a publicação da Central. Nenhuma gravação executada.");
    else {
      assert(!hotfix, "HOTFIX_NEEDS_RELEASE_MODE");
      await client.query("ROLLBACK");
      annotations("Ensaio concluído com rollback. Função e dados preservados.");
    }
  } else {
    if (auditChecks) {
      const current = await (await management("", "application/json")).json();
      assert(current.id === before.id && current.version === before.version, "ACTIVE_VERSION_CHANGED_DURING_CHECK");
    }
    const payload = new FormData();
    payload.set("metadata", new Blob([JSON.stringify({
      name: "cyberrails-api", entrypoint_path: "cyberrails-api/index.ts", verify_jwt: false,
    })], { type: "application/json" }));
    const files = fullPackage ? edgeFiles : [
      "cyberrails-api/index.ts", "cyberrails-api/community.ts", "cyberrails-api/rewards.ts",
      "cyberrails-api/storage.ts", "_shared/firebase-auth.ts",
      ...(mode === "maps_hotfix" ? ["cyberrails-api/maps.ts"] : []),
    ];
    for (const path of files) {
      const file = new URL("../supabase/functions/" + path, import.meta.url);
      const sourceFile = onlineUpdate && !onlineChanges.has(path)
        ? baselineSource(path) : readFileSync(file);
      payload.append("file", new Blob([sourceFile], { type: "application/typescript" }), path);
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
    if (mode === "maps_hotfix" || fullPackage) {
      const res = await fetch(`https://${project}.supabase.co/functions/v1/cyberrails-api`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "maps.list", input: {} }),
        signal: AbortSignal.timeout(10000), redirect: "error",
      });
      assert(res.ok, "MAPS_SMOKE_HTTP_" + res.status);
      const names = (await res.json()).map((map) => map.name);
      for (const name of ["Metrô Subterrâneo", "Cidade Futurista", "Deserto com Tempestade"])
        assert(names.includes(name), "MISSING_FEATURE_MAP");
    }
    if (fullPackage) {
      const route = await fetch(`https://${project}.supabase.co/functions/v1/cyberrails-api`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ranked.profile", input: {} }),
        signal: AbortSignal.timeout(10000), redirect: "error",
      });
      assert(route.status === 401, "RANKED_AUTH_SMOKE");
      execFileSync(process.execPath, ["--experimental-strip-types", "scripts/check-production-login.mjs"], {
        stdio: "inherit",
        env: { ...process.env, CYBER_CHECK_RANKED: "true", CYBER_CHECK_BOT_V2: rankedUpdate || auditChecks ? "true" : "false",
          CYBER_CHECK_AUDIT: auditChecks ? "true" : "false", CYBER_CHECK_ONLINE: onlineUpdate ? "true" : "false" },
      });
    }
    if (client) await client.query("COMMIT");
    annotations("Função v" + after.version + (hotfix ? " ativa. Correção publicada e rotas verificadas." :
      " ativa. Dez recordes conciliados e rotas públicas verificadas."));
  }
} catch (error) {
  if (client) await client.query("ROLLBACK").catch(() => {});
  if (deployed && restorePackage) {
    try { await restorePackage(); }
    catch { console.error("::error::RESTORE_FAILED"); }
  }
  const code = /^[A-Z0-9_]+$/.test(error.message) ? error.message : error.code || "RELEASE_FAILED";
  console.error("::error::" + code + (deployed ? " após publicação da função. Conferir versão ativa." : ""));
  process.exitCode = 1;
} finally {
  if (client) await client.end().catch(() => {});
}
