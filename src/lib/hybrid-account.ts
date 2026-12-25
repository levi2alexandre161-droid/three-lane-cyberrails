import { verifyHybridSession } from "./hybrid-session";
import { ensureHybridProfile } from "./hybrid-profile";
import { readHybridPermissions } from "./hybrid-permissions";
import { auth } from "./firebase";

export async function initializeHybridAccount(uid: string) {
  await verifyHybridSession(uid);
  const profile = await ensureHybridProfile(uid);
  const permissions = await readHybridPermissions(uid);
  if (auth().currentUser?.uid !== uid) throw new Error("Sessão alterada.");
  return { profile, permissions };
}
