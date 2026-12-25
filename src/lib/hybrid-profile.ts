import type { Profile } from "./types";
import { auth } from "./firebase";
import { hybridRequest } from "./hybrid-backend";

export async function readHybridProfile(expectedUid: string): Promise<Profile> {
  if (auth().currentUser?.uid !== expectedUid) throw new Error("Sessão inválida.");
  const profile = await hybridRequest<Profile>("profile.get");
  if (auth().currentUser?.uid !== expectedUid) throw new Error("Sessão alterada.");
  return profile;
}
