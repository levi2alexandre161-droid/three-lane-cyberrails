import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import pg from "pg";

const uid = "cyberrails-release-check-" + randomUUID();
const credentials = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
if (credentials.project_id !== "cyber-rails") throw Error("WRONG_FIREBASE_PROJECT");
const auth = getAuth(initializeApp({credential: cert(credentials)}));
const apiKey = readFileSync("src/lib/firebase.ts", "utf8").match(/apiKey:\s*"([^"]+)"/)?.[1];
if (!apiKey) throw Error("FIREBASE_WEB_CONFIG_MISSING");
let stage = "FIREBASE_TEST_IDENTITY";
let failed = false;
let db;
const code = "TEST-" + randomUUID().replaceAll("-", "").toUpperCase();
try {
  const customToken = await auth.createCustomToken(uid);
  stage = "FIREBASE_TEST_SIGN_IN";
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=" + encodeURIComponent(apiKey), {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({token: customToken, returnSecureToken: true}),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error("HTTP_" + response.status);
  const session = await response.json();
  if (!session.idToken || (session.localId !== undefined && session.localId !== uid)) throw Error("INVALID_IDENTITY");
  stage = "EDGE_TEST_SESSION";
  const endpoint = "https://almobnenbknzdioyhkpm.supabase.co/functions/v1/cyberrails-api";
  const call = (action, input = {}) => fetch(endpoint, {
      method: "POST",
      headers: {"Authorization": "Bearer " + session.idToken, "Content-Type": "application/json"},
      body: JSON.stringify({action,input}),
      signal: AbortSignal.timeout(15000),
    });
  for (const action of ["session.check", "account.permissions"]) {
    const verification = await call(action);
    if (!verification.ok) throw Error("HTTP_" + verification.status);
    const body = await verification.json();
    if (body.uid !== uid || body.suspended !== false ||
      (action === "account.permissions" && body.admin !== false)) throw Error("INVALID_SESSION");
  }
  if (process.env.CYBER_CHECK_PROMO === "true") {
    stage = "PROMO_TEST_SETUP";
    const url = new URL(process.env.SUPABASE_DATABASE_URL);
    if (decodeURIComponent(url.username) !== "postgres.almobnenbknzdioyhkpm" ||
      url.hostname !== "aws-1-us-east-2.pooler.supabase.com" || url.port !== "5432")
      throw Error("WRONG_DATABASE");
    url.search = "";
    db = new pg.Client({
      connectionString: url.toString(), ssl: {
        ca: process.env.SUPABASE_CA_CERT.trim(), rejectUnauthorized: true,
      },
      connectionTimeoutMillis: 15000, statement_timeout: 15000,
    });
    await db.connect();
    stage = "PROMO_TEST_PROFILE";
    const profile = await call("profile.ensure");
    if (!profile.ok) throw Error("HTTP_" + profile.status);
    if ((await profile.json()).profile?.coins !== 0) throw Error("NONEMPTY_TEST_PROFILE");
    stage = "FEATURE_MAPS_EQUIP";
    const listed = await call("maps.list");
    if (!listed.ok) throw Error("HTTP_" + listed.status);
    const maps = await listed.json();
    for (const name of ["Metrô Subterrâneo", "Cidade Futurista", "Deserto com Tempestade"])
      if (!maps.some((map) => map.name === name && map.is_free && map.published)) throw Error("MISSING_FEATURE_MAP");
    const metro = maps.find((map) => map.name === "Metrô Subterrâneo");
    if (!(await call("inventory.equip", {kind:"map",id:metro.id})).ok) throw Error("MAP_EQUIP_FAILED");
    stage = "COSMETIC_PERMISSIONS";
    for (const action of ["owner.badge.save", "owner.badge.archive", "badges.grant", "owner.star.grant"]) {
      if ((await call(action)).status !== 403) throw Error("INVALID_PERMISSION");
    }
    if ((await call("inventory.equip", {kind:"star",id:"solar"})).status !== 409) throw Error("INVALID_INVENTORY");
    stage = "PROMO_TEST_CODE";
    await db.query(`
      insert into cyberrails_game.codes
        (id,reward_coins,reward_tokens,active,uses,max_uses,created_by,created_at,expires_at,
          reward_skins,reward_capes,reward_trails,original_fields)
      values ($1,17,2,true,0,1,$2,now()::text,(now() + interval '3 minutes')::text,
          ARRAY['soberano-eclipse'],ARRAY['aurora'],'{}'::text[],'{}'::jsonb)
    `, [code, uid]);
    stage = "PROMO_TEST_REDEEM";
    const redeemed = await call("code.redeem", { code });
    if (!redeemed.ok) throw Error("HTTP_" + redeemed.status);
    const receipt = await redeemed.json();
    if (receipt.coins !== 17 || receipt.tokens !== 2 || receipt.balance !== 17 ||
      receipt.token_balance !== 2) throw Error("WRONG_REWARD");
    const duplicate = await call("code.redeem", { code });
    if (duplicate.status !== 409) throw Error("WRONG_DUPLICATE_STATUS");
    stage = "COSMETIC_EQUIP";
    for (const [kind,id] of [["skin","soberano-eclipse"],["cape","aurora"]]) {
      if (!(await call("inventory.equip",{kind,id})).ok) throw Error("EQUIP_FAILED");
    }
    const after = await call("profile.get");
    if (!after.ok) throw Error("HTTP_" + after.status);
    const {profile: final} = await after.json();
    if (final?.equipped_skin !== "soberano-eclipse" || final.equipped_cape !== "aurora" ||
        final.equipped_map !== metro.id ||
        final.owned_stars?.length !== 0) throw Error("INVALID_INVENTORY");
    if (final?.coins !== 17 || final?.christmas_tokens !== 2) throw Error("WRONG_FINAL_BALANCE");
  }

} catch (e) {
  failed = true;
  const detail = /^(HTTP_[0-9]{3}|NONEMPTY_TEST_PROFILE|WRONG_DATABASE|WRONG_REWARD|WRONG_DUPLICATE_STATUS|WRONG_FINAL_BALANCE)$/.test(e.message)
    ? e.message : /^[0-9A-Z]{5}$/.test(e.code ?? "") ? "SQLSTATE_" + e.code : "CHECK_FAILED";
  console.error("::error::" + stage + " " + detail);
} finally {
  if (db) {
    try {
      await db.query("BEGIN");
      await db.query("delete from cyberrails_game.redemptions where code_id=$1 and uid=$2", [code, uid]);
      await db.query("delete from cyberrails_game.codes where id=$1 and created_by=$2", [code, uid]);
      await db.query("delete from cyberrails_game.profiles where uid=$1", [uid]);
      await db.query("COMMIT");
    } catch {
      failed = true;
      await db.query("ROLLBACK").catch(() => {});
      console.error("::error::PROMO_TEST_CLEANUP_FAILED");
    } finally {
      await db.end().catch(() => {});
    }
  }
  try { await auth.deleteUser(uid); } catch (e) {
    if (e.code !== "auth/user-not-found") {
      failed = true;
      console.error("::error::FIREBASE_TEST_CLEANUP_FAILED");
    }
  }
}
if (!failed) {
  console.log("::notice::Token real do Firebase aceito. Permissões comuns corretas. Conta temporária removida.");
  if (process.env.CYBER_CHECK_PROMO === "true")
    console.log("::notice::Resgate de teste creditou moedas e tokens em produção. Segundo resgate recusado. Dados de teste removidos.");
}
process.exit(failed ? 1 : 0);
