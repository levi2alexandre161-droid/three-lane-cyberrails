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
  if (body?.action === "profile.get") {
    // The UID is taken exclusively from the verified Firebase token.
    if (body.input && Object.keys(body.input).length !== 0) return reply(400, { error: "INVALID_REQUEST" });
    const databaseUrl = Deno.env.get("SUPABASE_DB_URL");
    if (!databaseUrl) return reply(503, { error: "BACKEND_UNAVAILABLE" });
    let sql;
    try {
      const { default: postgres } = await import("npm:postgres@3.4.7");
      sql = postgres(databaseUrl, { max: 1, connect_timeout: 10, idle_timeout: 5, prepare: false });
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
