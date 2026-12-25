import type { BadgeKind } from "./types";
import { auth } from "./firebase";
import { hybridRequest } from "./hybrid-backend";

export async function readHybridPermissions(expectedUid: string): Promise<{ admin: boolean; badges: BadgeKind[] }> {
  if (auth().currentUser?.uid !== expectedUid) throw new Error("Sessão inválida.");
  const result = await hybridRequest<{ admin: boolean; badges: BadgeKind[] }>("account.permissions");
  if (auth().currentUser?.uid !== expectedUid) throw new Error("Sessão alterada.");
  if (typeof result.admin !== "boolean" || !Array.isArray(result.badges) || !result.badges.every(b => b === "admin" || b === "creator" || b === "verified")) throw new Error("Permissões inválidas.");
  return result;
}
