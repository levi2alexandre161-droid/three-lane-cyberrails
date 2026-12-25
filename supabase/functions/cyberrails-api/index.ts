import { verifyFirebaseUser } from "../_shared/firebase-auth.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { error: "METHOD_NOT_ALLOWED" });
  let user;
  try { user = await verifyFirebaseUser(request); }
  catch { return reply(401, { error: "UNAUTHENTICATED" }); }
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 16384) return reply(413, { error: "REQUEST_TOO_LARGE" });
    body = JSON.parse(raw);
  } catch { return reply(400, { error: "INVALID_REQUEST" }); }
  if (body?.action === "session.check") return reply(200, { uid: user.uid });
  if (body?.action === "profile.get" || body?.action === "profile.ensure" || body?.action === "account.permissions" || body?.action === "ranking.top" || body?.action === "ranking.mine" || body?.action === "run.start") {
    // The UID is taken exclusively from the verified Firebase token.
    if (body.input && Object.keys(body.input).length !== 0) return reply(400, { error: "INVALID_REQUEST" });
    const databaseUrl = Deno.env.get("SUPABASE_DB_URL");
    if (!databaseUrl) return reply(503, { error: "BACKEND_UNAVAILABLE" });
    let sql;
    try {
      const { default: postgres } = await import("npm:postgres@3.4.7");
      sql = postgres(databaseUrl, { max: 1, connect_timeout: 10, idle_timeout: 5, prepare: false });
      if (body.action === "run.start") {
        const id = crypto.randomUUID();
        const started = new Date().toISOString();
        const original = {user_id:{stringValue:user.uid},started_at:{timestampValue:started},finished_at:{nullValue:null},duration_ms:{nullValue:null},reward:{nullValue:null}};
        const rows = await sql`INSERT INTO cyberrails_game.runs(id,user_id,started_at,original_fields) SELECT ${id},${user.uid},${started},${sql.json(original)} WHERE EXISTS(SELECT 1 FROM cyberrails_game.profiles WHERE uid=${user.uid}) AND NOT EXISTS(SELECT 1 FROM cyberrails_game.game_suspensions WHERE id=${user.uid}) RETURNING id`;
        if (!rows.length) return reply(403, { error: "ACCOUNT_UNAVAILABLE" });
        return reply(200, { id });
      }
      if (body.action === "ranking.top" || body.action === "ranking.mine") {
        const blocked = await sql`SELECT 1 FROM cyberrails_game.game_suspensions WHERE id=${user.uid}`;
        if (blocked.length) return reply(403, { error: "ACCOUNT_SUSPENDED" });
        if (body.action === "ranking.mine") {
          const rows = await sql`SELECT CASE WHEN p.best_time_ms > 0 THEN (SELECT count(*) + 1 FROM cyberrails_game.ranking r WHERE r.best_time_ms > p.best_time_ms) ELSE NULL END AS position FROM cyberrails_game.profiles p WHERE p.uid=${user.uid}`;
          return reply(200, { position: rows[0]?.position == null ? null : Number(rows[0].position) });
        }
        const snapshot = await sql.begin(async tx => {
          await tx`SELECT pg_advisory_xact_lock(720261225)`;
          const slots = await tx`SELECT floor(extract(epoch FROM clock_timestamp()) / 300)::bigint AS slot`;
          const slot = Number(slots[0].slot);
          const key = "hybrid_global";
          const cached = await tx`SELECT original_fields FROM cyberrails_game.ranking_cache WHERE id=${key}`;
          const value = cached[0]?.original_fields;
          if (value?.slot === slot && Array.isArray(value.players)) return value;
          const rows = await tx`SELECT uid AS id,display_name,best_time_ms FROM cyberrails_game.ranking ORDER BY best_time_ms DESC,uid ASC LIMIT 100`;
          const result = { slot, next_update_ms: (slot + 1) * 300000, players: rows.map((p,i) => ({id:p.id,display_name:p.display_name,best_time_ms:Number(p.best_time_ms),position:i+1})) };
          await tx`INSERT INTO cyberrails_game.ranking_cache(id,original_fields) VALUES(${key},${tx.json(result)}) ON CONFLICT(id) DO UPDATE SET original_fields=EXCLUDED.original_fields`;
          return result;
        });
        return reply(200, snapshot);
      }
      if (body.action === "account.permissions") {
        const rows = await sql`SELECT EXISTS(SELECT 1 FROM cyberrails_game.game_suspensions WHERE id=${user.uid}) AS suspended, EXISTS(SELECT 1 FROM cyberrails_game.user_roles WHERE id=${user.uid} AND original_fields->'role'->>'stringValue'='admin') AS admin, COALESCE((SELECT original_fields->'badges'->'arrayValue'->'values' FROM cyberrails_game.player_badges WHERE id=${user.uid}), '[]'::jsonb) AS badges`;
        if (rows[0].suspended) return reply(403, { error: "ACCOUNT_SUSPENDED" });
        return reply(200, { admin: rows[0].admin === true, badges: (Array.isArray(rows[0].badges) ? rows[0].badges : []).map((v: { stringValue?: unknown }) => v?.stringValue).filter((v: unknown) => v === "admin" || v === "creator" || v === "verified") });
      }
      if (body.action === "profile.ensure") {
        const name = (user.displayName || user.email?.split("@")[0] || "Jogador").trim().slice(0,24) || "Jogador";
        const created = new Date().toISOString();
        const original = {display_name:{stringValue:name},email:user.email===null?{nullValue:null}:{stringValue:user.email},coins:{integerValue:"0"},best_time_ms:{integerValue:"0"},runs_count:{integerValue:"0"},equipped_skin:{stringValue:"corredor"},equipped_map:{nullValue:null},equipped_trail:{nullValue:null},owned_skins:{arrayValue:{values:[{stringValue:"corredor"}]}},owned_maps:{arrayValue:{}},last_run:{nullValue:null},last_code:{nullValue:null},created_at:{timestampValue:created}};
        await sql`INSERT INTO cyberrails_game.profiles(uid,display_name,email,coins,best_time_ms,runs_count,equipped_skin,owned_skins,owned_maps,owned_trails,christmas_tokens,created_at,original_fields) SELECT ${user.uid},${name},${user.email},0,0,0,'corredor',ARRAY['corredor']::text[],ARRAY[]::text[],ARRAY[]::text[],0,${created},${sql.json(original)} WHERE NOT EXISTS (SELECT 1 FROM cyberrails_game.game_suspensions WHERE id=${user.uid}) ON CONFLICT(uid) DO NOTHING`;
      }
      const rows = await sql`SELECT display_name,email,coins,best_time_ms,runs_count,equipped_skin,equipped_map,equipped_trail,owned_skins,owned_maps,owned_trails,christmas_tokens,owned_capes,equipped_cape,owned_holiday_badges,equipped_badge,created_at FROM cyberrails_game.profiles WHERE uid = ${user.uid} AND NOT EXISTS (SELECT 1 FROM cyberrails_game.game_suspensions WHERE id = ${user.uid})`;
      if (!rows.length) return reply(404, { error: "PROFILE_UNAVAILABLE" });
      const p = rows[0];
      const values = [p.coins,p.best_time_ms,p.runs_count,p.christmas_tokens].map(Number);
      if (!values.every(Number.isSafeInteger)) return reply(500, { error: "INVALID_PROFILE_NUMERIC" });
      return reply(200, { ...p, coins: values[0], best_time_ms: values[1], runs_count: values[2], christmas_tokens: values[3], owned_capes: p.owned_capes ?? [], owned_holiday_badges: p.owned_holiday_badges ?? [] });
    } catch { return reply(503, { error: "BACKEND_UNAVAILABLE" }); }
    finally { if (sql) await sql.end({ timeout: 2 }).catch(() => {}); }
  }
  return reply(404, { error: "UNKNOWN_ACTION" });
});
