import { get, ref, runTransaction, onDisconnect, update, serverTimestamp } from "firebase/database";
import { auth, realtime } from "@/lib/firebase";
import type { MapRow } from "@/lib/types";
import type { DuelPlayer, DuelRoom } from "./types";
import { validRoomCode } from "./rules";
// The room rules check the current Firebase token, which can lag behind a newly verified email.
async function checkRoomAuthentication(uid: string) {
  const user = auth().currentUser;
  if (!user || user.uid !== uid)
    throw new Error("Sua sessão expirou. Entre novamente para jogar 1v1.");
  try {
    const token = await user.getIdTokenResult(true);
    if (token.claims["email_verified"] !== true) {
      throw new Error(
        "Confirme seu e-mail para jogar 1v1. Se já confirmou, saia e entre na conta novamente.",
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Confirme seu e-mail")) throw error;
    throw new Error("Não foi possível confirmar sua conta. Confira sua conexão e tente novamente.");
  }
}

function roomError(error: unknown, action: "criar" | "entrar") {
  const message = error instanceof Error ? error.message : "";
  const code =
    typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  if (/permission.denied/i.test(code + " " + message)) {
    return new Error(
      `Não foi possível ${action} a sala. O Realtime Database recusou o acesso. Confira a instância e as regras publicadas.`,
    );
  }
  if (/network|unavailable|disconnected/i.test(code + " " + message)) {
    return new Error(
      "Não foi possível conectar ao Realtime Database. Confira sua internet e tente novamente.",
    );
  }
  return error instanceof Error
    ? error
    : new Error(`Não foi possível ${action} a sala. Tente novamente.`);
}

async function advertiseCourseVersion(code: string, uid: string) {
  try {
    await update(ref(realtime(), `duels/${code}/players/${uid}`), { courseVersion: 2 });
  } catch {
    // Room creation is already committed. Without the optional flag both players use the old course.
  }
}

export async function createRoom(uid: string, player: DuelPlayer, map: MapRow) {
  await checkRoomAuthentication(uid);
  try {
    let deniedRead: Error | undefined;
    for (let tries = 0; tries < 12; tries++) {
      const code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 9000));
      const target = ref(realtime(), `duels/${code}`);
      // Avoid writing to an existing room, which the rules correctly forbid.
      try {
        if ((await get(target)).exists()) continue;
      } catch (error) {
        // An existing started room is readable only by its players.
        if (error instanceof Error && /permission.denied/i.test(error.message)) {
          deniedRead = error;
          continue;
        }
        throw error;
      }
      let result;
      try {
        result = await runTransaction(
          target,
          (old) => {
            if (old !== null) return;
            return {
              host: uid,
              seed: (crypto.getRandomValues(new Uint32Array(1))[0]! % 1000000000) + 1,
              map,
              createdAt: serverTimestamp(),
              players: { [uid]: player },
            };
          },
          { applyLocally: false },
        );
      } catch (error) {
        // Another player may have claimed the code between the read and transaction.
        const collision = await get(target).then(snapshot => snapshot.exists(), readError => {
          if (readError instanceof Error && /permission.denied/i.test(readError.message)) return true;
          throw readError;
        });
        if (collision) continue;
        throw error;
      }
      if (result.committed) {
        await advertiseCourseVersion(code, uid);
        return code;
      }
    }
    throw deniedRead ?? new Error("Não há código livre agora. Tente novamente.");
  } catch (error) {
    throw roomError(error, "criar");
  }
}
export async function joinRoom(uid: string, player: DuelPlayer, code: string) {
  if (!validRoomCode(code)) throw new Error("Digite os 4 dígitos da sala.");
  await checkRoomAuthentication(uid);
  try {
    const target = ref(realtime(), `duels/${code}`);
    const snap = await get(target);
    if (!snap.exists()) throw new Error("Sala não encontrada.");
    const current = snap.val() as DuelRoom;
    if (current.host === uid) throw new Error("Você já é o criador desta sala.");
    const result = await runTransaction(
      ref(realtime(), `duels/${code}/guest`),
      (guest) => {
        if (guest && guest !== uid) return;
        return uid;
      },
      { applyLocally: false },
    );
    if (!result.committed) throw new Error("Sala cheia.");
    await update(ref(realtime(), `duels/${code}/players/${uid}`), player);
    await advertiseCourseVersion(code, uid);
  } catch (error) {
    throw roomError(error, "entrar");
  }
}
export async function registerDisconnect(code: string, uid: string) {
  const operation = onDisconnect(ref(realtime(), `duels/${code}/players/${uid}/connected`));
  await operation.set(false);
  return () => operation.cancel();
}
