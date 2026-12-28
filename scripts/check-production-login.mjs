import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import pg from "pg";
import { setTimeout as wait } from "node:timers/promises";

const uid = "cyberrails-release-check-" + randomUUID();
const credentials = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
if (credentials.project_id !== "cyber-rails") throw Error("WRONG_FIREBASE_PROJECT");
const auth = getAuth(initializeApp({credential: cert(credentials)}));
const apiKey = readFileSync("src/lib/firebase.ts", "utf8").match(/apiKey:\s*"([^"]+)"/)?.[1];
if (!apiKey) throw Error("FIREBASE_WEB_CONFIG_MISSING");
let stage = "FIREBASE_TEST_IDENTITY";
let failed = false;
let db;
let rankedMatchId;
const checkBotV2 = process.env.CYBER_CHECK_BOT_V2 === "true";
const checkRanked = process.env.CYBER_CHECK_RANKED === "true";
const checkAudit = process.env.CYBER_CHECK_AUDIT === "true";
const checkOnline = process.env.CYBER_CHECK_ONLINE === "true";
const code = "TEST-" + randomUUID().replaceAll("-", "").toUpperCase();
try {
  if (checkOnline) await auth.createUser({ uid, email: uid + "@example.com", emailVerified: true });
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
  if (checkRanked || process.env.CYBER_CHECK_PROMO === "true") {
    stage = "TEMPORARY_PROFILE_SETUP";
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
    stage = "TEMPORARY_PROFILE";
    const profile = await call("profile.ensure");
    if (!profile.ok) throw Error("HTTP_" + profile.status);
    if ((await profile.json()).profile?.coins !== 0) throw Error("NONEMPTY_TEST_PROFILE");
  }
  if (checkRanked) {
    stage = "RANKED_PROFILE";
    const rating = await call("ranked.profile");
    if (!rating.ok) throw Error("HTTP_" + rating.status);
    if ((await rating.json()).points !== 0) throw Error("NONEMPTY_TEST_PROFILE");
    stage = "RANKED_START";
    const started = await call("ranked.start", { mode: "easy", ...(checkBotV2 ? { botVersion: 2 } : {}) });
    if (!started.ok) throw Error("HTTP_" + started.status);
    const {match} = await started.json();
    if (!match || typeof match.id !== "string") throw Error("INVALID_MATCH");
    rankedMatchId = match.id;
    if (match.mode !== "easy" || !Number.isSafeInteger(match.seed) || match.submitted || (checkBotV2 && match.botVersion !== 2)) throw Error("INVALID_MATCH");

    stage = "RANKED_FINISH";
    const { createSim } = await import("../supabase/functions/_shared/runner/sim.ts");
    const { RANKED_HZ, RANKED_LIMIT, tickRanked } = await import("../supabase/functions/_shared/runner/competitive.ts");
    const sim = createSim(match.seed);
    let ticks = 0;
    while (!sim.dead && ticks < RANKED_LIMIT) {
      tickRanked(sim);
      ticks++;
    }
    await wait(Math.max(0, match.starts - Date.now() + Math.ceil(ticks * 1000 / RANKED_HZ) + 350));
    const input = { id: match.id, ticks, moves: "" };
    const finished = await call("ranked.submit", input);
    if (!finished.ok) throw Error("HTTP_" + finished.status);
    const receipt = (await finished.json()).match?.result;
    if (receipt?.points !== 0 || receipt?.delta !== 0) throw Error("INVALID_RANKED_RESULT");
    stage = "RANKED_RETRY";
    const again = await call("ranked.submit", input);
    if (!again.ok) throw Error("HTTP_" + again.status);
    const repeated = (await again.json()).match?.result;
    if (repeated?.points !== receipt.points || repeated?.delta !== receipt.delta ||
      repeated?.outcome !== receipt.outcome) throw Error("INVALID_RANKED_RETRY");
    stage = "RANKED_RELOAD";
    const after = await call("ranked.profile");
    if (!after.ok) throw Error("HTTP_" + after.status);
    const updated = await after.json();
    if (updated.points !== 0 || updated.ai.wins + updated.ai.losses + updated.ai.draws !== 1) throw Error("INVALID_RANKED_STATS");
  }
  if (checkAudit) {
    async function checked(action, input = {}, status = 200) {
      stage = "AUDIT_" + action.replaceAll(".", "_").toUpperCase();
      const result = await call(action, input);
      if (result.status !== status) throw Error("HTTP_" + result.status);
      return await result.json();
    }
    const progress = await checked("progression.get");
    if (progress.level !== 1 || progress.seasonPoints !== 0 ||
        !progress.rewards?.some(item => item.id === "distance-2000" && item.skin === "sentinela-da-pista"))
      throw Error("INVALID_PROGRESSION");
    await checked("progression.claim", { id: "distance-2000" }, 409);
    const tournament = await checked("ranked.tournament");
    if (tournament.attempts !== 0 || !Array.isArray(tournament.board)) throw Error("INVALID_TOURNAMENT");
    const replay = await checked("replay.best");
    if (typeof replay.moves !== "string" || !(replay.ticks > 0)) throw Error("INVALID_REPLAY");
    const visibility = await checked("profile.visibility.get");
    if (visibility.profile !== "private" || visibility.ghost !== "private") throw Error("INVALID_VISIBILITY");
    await checked("owner.suggestions", {}, 403);
    const preset = await checked("appearance.save", { slot: 1, name: "Teste de publicação" });
    if (preset[0]?.id !== 1 || preset[0]?.gear?.skin !== "corredor") throw Error("INVALID_PRESET");
    await checked("appearance.delete", { slot: 1 });
    if (!Array.isArray(await checked("run.history"))) throw Error("INVALID_RUN_HISTORY");
  }
  if (checkOnline) {
    const sessionId = randomUUID();
    stage = "ONLINE_SYNC";
    const sync = await call("online.sync", { session: sessionId, status: "lobby" });
    if (!sync.ok) throw Error("HTTP_" + sync.status);
    const summary = await sync.json().catch(() => null);
    if (!summary || !Array.isArray(summary.invites)) throw Error("INVALID_ONLINE_SUMMARY");
    if (!Number.isInteger(summary.total)) throw Error("INVALID_ONLINE_COUNT");
    if (summary.total < 1) throw Error("ONLINE_COUNT_MISSING");
    async function directory() {
      const response = await call("online.directory", { search: uid.slice(0, 24) });
      if (!response.ok) throw Error("HTTP_" + response.status);
      return (await response.json()).players;
    }
    stage = "ONLINE_DIRECTORY";
    if (!(await directory()).some(player => player.uid === uid && player.status === "lobby"))
      throw Error("ONLINE_PLAYER_MISSING");
    stage = "ONLINE_LEAVE";
    const leave = await call("online.leave", { session: sessionId });
    if (!leave.ok) throw Error("HTTP_" + leave.status);
    if ((await directory()).some(player => player.uid === uid)) throw Error("ONLINE_PLAYER_STILL_LISTED");
  }
  if (process.env.CYBER_CHECK_PROMO === "true") {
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
  const detail = /^(HTTP_[0-9]{3}|NONEMPTY_TEST_PROFILE|WRONG_DATABASE|WRONG_REWARD|WRONG_DUPLICATE_STATUS|WRONG_FINAL_BALANCE|INVALID_RANKED_(RESULT|RETRY|STATS)|INVALID_MATCH|INVALID_PROGRESSION|INVALID_TOURNAMENT|INVALID_REPLAY|INVALID_VISIBILITY|INVALID_PRESET|INVALID_RUN_HISTORY|INVALID_ONLINE_(SUMMARY|COUNT)|ONLINE_(COUNT_MISSING|PLAYER_MISSING|PLAYER_STILL_LISTED))$/.test(e.message)
    ? e.message : /^[0-9A-Z]{5}$/.test(e.code ?? "") ? "SQLSTATE_" + e.code : "CHECK_FAILED";
  console.error("::error::" + stage + " " + detail);
} finally {
  if (db) {
    try {
      await db.query("BEGIN");
      if (checkRanked) {
        const activeId = "competitive:active:" + uid;
        const active = await db.query("select original_fields->'id'->>'stringValue' as id from cyberrails_game.ranking_cache where id=$1", [activeId]);
        const matchIds = [...new Set([rankedMatchId, active.rows[0]?.id].filter(Boolean))];
        if (matchIds.length) await db.query(
          "delete from cyberrails_game.ranking_cache where id=any($1::text[]) and original_fields->'players'->'arrayValue'->'values'=$2::jsonb",
          [matchIds.map(id => "competitive:match:" + id), JSON.stringify([{stringValue: uid}])],
        );
        await db.query("delete from cyberrails_game.ranking_cache where id in ($1,$2)", [activeId, "competitive:queue:" + uid]);
      }
      if (checkOnline) await db.query("delete from cyberrails_game.ranking_cache where id=$1", ["online:presence:" + uid]);
      if (checkAudit) await db.query("delete from cyberrails_game.ranking_cache where id=$1", ["replay:best:" + uid]);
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
  if (checkRanked) console.log("::notice::Partida contra IA iniciada, validada e reenviada em conta temporária. Dados de teste removidos.");
  if (checkOnline) console.log("::notice::Central Online conferida com conta temporária verificada: presença, busca e desconexão.");
  if (checkAudit) console.log("::notice::Progressão, torneio, replay, privacidade, combinações e histórico conferidos em produção.");
  if (process.env.CYBER_CHECK_PROMO === "true")
    console.log("::notice::Resgate de teste creditou moedas e tokens em produção. Segundo resgate recusado. Dados de teste removidos.");
}
process.exit(failed ? 1 : 0);
