import { get, ref, runTransaction, onDisconnect, update, serverTimestamp } from "firebase/database";
import { realtime } from "@/lib/firebase";
import type { MapRow } from "@/lib/types";
import type { DuelPlayer, DuelRoom } from "./types";
import { validRoomCode } from "./rules";
export async function createRoom(uid: string, player: DuelPlayer, map: MapRow) {
  for (let tries = 0; tries < 12; tries++) {
    const code = String(1000 + crypto.getRandomValues(new Uint32Array(1))[0]! % 9000);
    const result = await runTransaction(ref(realtime(), `duels/${code}`), (old) => {
      if (old !== null) return;
      return { host: uid, seed: crypto.getRandomValues(new Uint32Array(1))[0]! % 1000000000 + 1, map, createdAt: serverTimestamp(), players: { [uid]: player } };
    }, { applyLocally: false });
    if (result.committed) return code;
  }
  throw new Error("Não há código livre agora. Tente novamente.");
}
export async function joinRoom(uid: string, player: DuelPlayer, code: string) {
  if (!validRoomCode(code)) throw new Error("Digite os 4 dígitos da sala.");
  const target = ref(realtime(), `duels/${code}`);
  const snap = await get(target);
  if (!snap.exists()) throw new Error("Sala não encontrada.");
  const current = snap.val() as DuelRoom;
  if (current.host === uid) throw new Error("Você já é o criador desta sala.");
  const result = await runTransaction(ref(realtime(), `duels/${code}/guest`), (guest) => {
    if (guest && guest !== uid) return;
    return uid;
  }, { applyLocally: false });
  if (!result.committed) throw new Error("Sala cheia.");
  await update(ref(realtime(), `duels/${code}/players/${uid}`), player);
}
export async function registerDisconnect(code: string, uid: string) {
  const operation = onDisconnect(ref(realtime(), `duels/${code}/players/${uid}/connected`));
  await operation.set(false);
  return () => operation.cancel();
}