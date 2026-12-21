import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onValueWritten } from 'firebase-functions/v2/database';
import { validateSettlement } from './settlement.js';

initializeApp({ databaseURL: 'https://cyber-rails-default-rtdb.firebaseio.com/' });

// No HTTP endpoint, secret in the app, or client permission to change coins.
export const settleCyberDuel = onValueWritten({
  ref: '/duels/{code}/settlements/{uid}',
  instance: 'cyber-rails-default-rtdb',
  region: 'us-central1',
  retry: true,
  maxInstances: 5,
}, async (event) => {
  if (!event.data.after.exists()) return;
  const code = event.params.code;
  const roomRef = getDatabase().ref(`duels/${code}`);
  const room = (await roomRef.get()).val();
  if (!room?.host || !room?.guest) return;
  const ids = [room.host, room.guest];
  const runIds = ids.map((uid) => room.settlements?.[uid]?.runId);
  if (runIds.some((id) => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id))) return;
  const store = getFirestore();
  const receipt = store.doc(`duelReceipts/${code}`);
  const result = await store.runTransaction(async (tx) => {
    const prior = await tx.get(receipt);
    if (prior.exists()) return prior.data().result;
    // All reads precede all writes, including both run-consumption guards.
    const runs = await Promise.all(runIds.map((id) => tx.get(store.doc(`runs/${id}`))));
    const consumed = await Promise.all(runIds.map((id) => tx.get(store.doc(`duelConsumedRuns/${id}`))));
    if (consumed.some((d) => d.exists)) return null;
    const entries = runs.map((snap, index) => {
      const run = snap.data();
      return { uid: ids[index], runId: runIds[index], run: run ? { ...run, startedMs: run.started_at?.toMillis(), finishedMs: run.finished_at?.toMillis() } : null };
    });
    const validated = validateSettlement(room, entries);
    if (!validated) return null;
    const winnerRef = validated.winner ? store.doc(`profiles/${validated.winner}`) : null;
    const winnerProfile = winnerRef ? await tx.get(winnerRef) : null;
    if (winnerRef && (!winnerProfile.exists || !Number.isSafeInteger(winnerProfile.data().coins))) return null;
    if (winnerRef) tx.update(winnerRef, { coins: FieldValue.increment(validated.bonus) });
    tx.create(receipt, { members: ids, runIds, result: validated, createdAt: FieldValue.serverTimestamp() });
    runIds.forEach((runId) => tx.create(store.doc(`duelConsumedRuns/${runId}`), { room: code }));
    return validated;
  });
  // Retries re-publish the receipt without paying twice after a partial RTDB failure.
  if (result) await roomRef.child('result').set(result);
});

export { claimDailyMission } from './missions.js';
