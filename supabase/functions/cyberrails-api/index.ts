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
  // No database access until authorization and operation-specific checks are implemented.
  return reply(404, { error: "UNKNOWN_ACTION" });
});
