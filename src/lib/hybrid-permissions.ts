import { auth } from "./firebase";
import { hybridRequest } from "./hybrid-backend";

export async function readHybridPermissions(expectedUid: string): Promise<{ admin: boolean }> {
  if (auth().currentUser?.uid !== expectedUid) throw new Error("Sessão inválida.");
  const result = await hybridRequest<{ admin: boolean }>("account.permissions");
  if (auth().currentUser?.uid !== expectedUid) throw new Error("Sessão alterada.");
  if (typeof result.admin !== "boolean") throw new Error("Permissões inválidas.");
  return result;
}
