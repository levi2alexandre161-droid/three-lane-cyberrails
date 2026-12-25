import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.10.0";

const project = "cyber-rails";
const issuer = "https://securetoken.google.com/" + project;
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

export async function verifyFirebaseUser(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  if (!/^Bearer [^\s]+$/i.test(header)) throw new Error("UNAUTHENTICATED");
  const { payload } = await jwtVerify(header.slice(7), keys, {
    issuer, audience: project, algorithms: ["RS256"],
    requiredClaims: ["sub", "iat", "exp", "auth_time"],
  });
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128 ||
      typeof payload.iat !== "number" || payload.iat > now ||
      typeof payload.auth_time !== "number" || payload.auth_time > now) {
    throw new Error("UNAUTHENTICATED");
  }
  return { uid: payload.sub, email: typeof payload.email === "string" ? payload.email : null,
    displayName: typeof payload.name === "string" ? payload.name : null,
    emailVerified: payload.email_verified === true };
}
