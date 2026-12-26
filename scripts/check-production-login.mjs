import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const uid = "cyberrails-release-check-" + randomUUID();
const credentials = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
if (credentials.project_id !== "cyber-rails") throw Error("WRONG_FIREBASE_PROJECT");
const auth = getAuth(initializeApp({credential: cert(credentials)}));
const apiKey = readFileSync("src/lib/firebase.ts", "utf8").match(/apiKey:\s*"([^"]+)"/)?.[1];
if (!apiKey) throw Error("FIREBASE_WEB_CONFIG_MISSING");
let stage = "FIREBASE_TEST_IDENTITY";
let failed = false;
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
  for (const action of ["session.check", "account.permissions"]) {
    const verification = await fetch(endpoint, {
      method: "POST",
      headers: {"Authorization": "Bearer " + session.idToken, "Content-Type": "application/json"},
      body: JSON.stringify({action,input:{}}),
      signal: AbortSignal.timeout(15000),
    });
    if (!verification.ok) throw Error("HTTP_" + verification.status);
    const body = await verification.json();
    if (body.uid !== uid || body.suspended !== false ||
      (action === "account.permissions" && body.admin !== false)) throw Error("INVALID_SESSION");
  }
} catch (e) {
  failed = true;
  const detail = /^HTTP_[0-9]{3}$/.test(e.message) ? e.message : "CHECK_FAILED";
  console.error("::error::" + stage + " " + detail);
} finally {
  try { await auth.deleteUser(uid); } catch (e) {
    if (e.code !== "auth/user-not-found") {
      failed = true;
      console.error("::error::FIREBASE_TEST_CLEANUP_FAILED");
    }
  }
}
if (!failed) console.log("::notice::Token real do Firebase aceito. Permissões comuns corretas. Conta temporária removida.");
process.exit(failed ? 1 : 0);
