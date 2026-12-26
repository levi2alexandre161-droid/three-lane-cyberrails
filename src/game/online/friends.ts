import { hybridEnabled, hybridRequest, watchHybrid } from "@/lib/hybrid-backend";
import { deleteDoc, collection, doc, getDoc, onSnapshot, query, runTransaction, setDoc, updateDoc, where, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Profile } from "@/lib/types";
import { normalizeFriendCode, validFriendCode, pairId } from "./rules";
import type { FriendRequest, SocialProfile } from "./types";

// Sidecar documents: existing profiles and their strict field whitelist stay unchanged.
export async function ensureSocial(uid: string, profile: Profile): Promise<SocialProfile> {
  if (hybridEnabled) return hybridRequest<SocialProfile>("social.ensure", {}, uid);
  const socialRef = doc(db(), "socialProfiles", uid);
  for (let tries = 0; tries < 12; tries++) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const candidate = "CR" + [...bytes].map((v) => alphabet[v % 36]).join("");
    const result = await runTransaction(db(), async (tx) => {
      const existing = await tx.get(socialRef);
      const code = existing.exists() ? String(existing.data()["code"]) : candidate;
      const codeRef = doc(db(), "friendCodes", code);
      const reservation = await tx.get(codeRef);
      if (reservation.exists() && reservation.data()["uid"] !== uid) return null;
      const next: SocialProfile = { uid, code, name: profile.display_name, skin: profile.equipped_skin, best: profile.best_time_ms };
      if (!reservation.exists()) tx.set(codeRef, { uid });
      tx.set(socialRef, next);
      return next;
    });
    if (result) return result;
  }
  throw new Error("Não foi possível gerar seu código. Tente novamente.");
}

export function watchFriends(uid: string, receive: (rows: FriendRequest[]) => void, error: (e: Error) => void) {
  if (hybridEnabled) return watchHybrid("friends.list", receive, error, uid);
  return onSnapshot(query(collection(db(), "friendRequests"), where("members", "array-contains", uid)),
    (snap) => receive(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as FriendRequest)), error);
}
export async function readSocial(uid: string) {
  if (hybridEnabled) return hybridRequest<SocialProfile | null>("social.get", { uid });
  const snap = await getDoc(doc(db(), "socialProfiles", uid));
  return snap.exists() ? snap.data() as SocialProfile : null;
}
export async function sendFriend(uid: string, raw: string) {
  if (!validFriendCode(raw)) throw new Error("Use um código de 6 caracteres, como #CR8492.");
  if (hybridEnabled) return hybridRequest<void>("friends.send", { code: normalizeFriendCode(raw) }, uid);
  const code = await getDoc(doc(db(), "friendCodes", normalizeFriendCode(raw)));
  const to = code.data()?.["uid"] as string | undefined;
  if (!to) throw new Error("Jogador não encontrado.");
  if (to === uid) throw new Error("Esse é seu próprio código.");
  const target = doc(db(), "friendRequests", pairId(uid, to));
  await runTransaction(db(), async (tx) => {
    const previous = await tx.get(target);
    if (previous.exists() && previous.data()["status"] !== "declined") throw new Error("Vocês já são amigos ou têm um pedido pendente.");
    tx.set(target, { from: uid, to, members: [uid, to].sort(), status: "pending" });
  });
}
export async function answerFriend(request: FriendRequest, accept: boolean) {
  if (hybridEnabled) return hybridRequest<void>("friends.answer", { id: request.id, accept }, request.to);
  await updateDoc(doc(db(), "friendRequests", request.id), { status: accept ? "accepted" : "declined" });
}
export async function inviteFriend(uid: string, to: string, code: string) {
  if (hybridEnabled) return hybridRequest<void>("invites.send", { to, code }, uid);
  await setDoc(doc(collection(db(), "duelInvites")), { from: uid, to, code, friendship: pairId(uid, to), createdAt: serverTimestamp() });
}
export function watchInvites(uid: string, receive: (rows: { id: string; from: string; code: string }[]) => void, error: (e: Error) => void) {
  if (hybridEnabled) return watchHybrid("invites.list", receive, error, uid, 5000);
  return onSnapshot(query(collection(db(), "duelInvites"), where("to", "==", uid)), (snap) => {
    receive(snap.docs.map((d) => ({ id: d.id, from: String(d.data()["from"]), code: String(d.data()["code"]) })));
  }, error);
}
export async function dismissInvite(uid: string, id: string) {
  if (hybridEnabled) return hybridRequest<void>("invites.dismiss", { id }, uid);
  await deleteDoc(doc(db(), "duelInvites", id));
}
