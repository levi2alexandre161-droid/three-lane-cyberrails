import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";

// The browser supplies references only. Finished runs and duel receipts are immutable.
export const claimDailyMission = onCall(
  { region: "us-central1", maxInstances: 5 },
  async ({ auth, data }) => {
    if (!auth?.token.email_verified)
      throw new HttpsError("unauthenticated", "Confirme seu e-mail.");
    const uid = auth.uid;
    const { id, day, runs, room } = data ?? {};
    const today = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    if (day !== today || !["time", "gold", "duel"].includes(id))
      throw new HttpsError("invalid-argument", "Missão inválida ou expirada.");
    const db = getFirestore();
    const receipt = db.doc(`profiles/${uid}/dailyClaims/${day}-${id}`);
    const start = Date.parse(today + "T00:00:00-03:00");
    const todayOnly = (stamp) =>
      stamp && stamp.toMillis() >= start && stamp.toMillis() < start + 86400000;
    return db.runTransaction(async (tx) => {
      if ((await tx.get(receipt)).exists) return { coins: 0 };
      let complete = false;
      if (id === "duel") {
        if (typeof room !== "string" || !/^\d{4}$/.test(room))
          throw new HttpsError("invalid-argument", "Sala inválida.");
        const duel = (await tx.get(db.doc(`duelReceipts/${room}`))).data();
        complete = duel?.members.includes(uid) && todayOnly(duel.createdAt);
      } else {
        if (
          !Array.isArray(runs) ||
          !runs.length ||
          runs.length > 200 ||
          runs.some((key) => typeof key !== "string" || !/^[A-Za-z0-9]{20}$/.test(key))
        )
          throw new HttpsError("invalid-argument", "Corridas inválidas.");
        const refs = [...new Set(runs)].map((key) => db.doc(`runs/${key}`));
        const snapshots = await tx.getAll(...refs);
        let total = 0;
        for (const snap of snapshots) {
          const run = snap.data();
          if (run?.user_id !== uid || !todayOnly(run.finished_at)) continue;
          total +=
            id === "time"
              ? Math.min(run.duration_ms, run.finished_at.toMillis() - start)
              : run.reward;
        }
        complete = total >= (id === "time" ? 120000 : 50);
      }
      if (!complete) throw new HttpsError("failed-precondition", "Missão ainda não confirmada.");
      const coins = id === "duel" ? 500 : 150;
      tx.create(receipt, { coins, claimedAt: FieldValue.serverTimestamp() });
      tx.update(db.doc(`profiles/${uid}`), { coins: FieldValue.increment(coins) });
      return { coins };
    });
  },
);
