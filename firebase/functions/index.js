import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onValueWritten } from 'firebase-functions/v2/database';
import { settleHybrid } from './hybrid-settlement.js';
import postgres from 'postgres';
import { validateSettlement } from './settlement.js';

initializeApp({ databaseURL: 'https://cyber-rails-default-rtdb.firebaseio.com/' });

const hybrid = process.env.CYBERRAILS_BACKEND === "supabase";
let pool;
function duelPool() {
  const url = new URL(process.env.CYBERRAILS_DUEL_DATABASE_URL);
  if (!url.hostname.endsWith(".pooler.supabase.com") ||
      !decodeURIComponent(url.username).endsWith(".almobnenbknzdioyhkpm") || url.search)
    throw new Error("Wrong duel database");
  return pool ??= postgres(url.toString(), {max:2,prepare:false,idle_timeout:10,ssl:{rejectUnauthorized:true}});
}

// No HTTP endpoint, secret in the app, or client permission to change coins.
export const settleCyberDuel = onValueWritten({
  ref: '/duels/{code}/settlements/{uid}',
  instance: 'cyber-rails-default-rtdb',
  region: 'us-central1',
  retry: true,
  secrets: hybrid ? ["CYBERRAILS_DUEL_DATABASE_URL"] : [],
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
  if (hybrid) {
    const result = await settleHybrid(duelPool(),room,code,ids,runIds);
    if (result) await roomRef.child('result').set(result);
    return;
  }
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

// Server-only shared leaderboard; independent of the duel settlement function.
export const refreshGlobalRanking = onSchedule({
  schedule: 'every 5 minutes',
  timeZone: 'UTC',
  region: 'us-central1',
  maxInstances: 1,
}, async (event) => {
  if (hybrid) return;
  const store = getFirestore();
  const slot = Math.floor(Date.parse(event.scheduleTime) / 300000) * 300000;
  if (!Number.isFinite(slot)) throw new Error('Invalid schedule time');
  const target = store.doc('ranking_cache/global');
  const snap = await store.collection('ranking').orderBy('best_time_ms', 'desc').limit(100).get();
  const players = snap.docs.map((d, i) => ({
    id: d.id,
    display_name: String(d.get('display_name') ?? 'Jogador'),
    best_time_ms: Number(d.get('best_time_ms') ?? 0),
    position: i + 1,
  }));
  await store.runTransaction(async tx => {
    const previous = await tx.get(target);
    if ((previous.get('slot') ?? -1) >= slot) return;
    tx.set(target, { players, slot, updated_at: FieldValue.serverTimestamp(), next_update_ms: slot + 300000 });
  });
});

 
// Owner-managed creator codes. No client can grant itself a code.
export const manageCreatorCode = onCall({ region: 'us-central1', maxInstances: 5 }, async (request) => {
  if (hybrid) throw new HttpsError("failed-precondition", "Use a API do jogo.");
  const auth = request.auth;
  if (!auth || auth.uid !== 'ZA1beawdjWWozW9QTCtb8raS5YI2' || auth.token.email_verified !== true ||
      String(auth.token.email).toLowerCase() !== 'levi2alexandre161@gmail.com') {
    throw new HttpsError('permission-denied', 'Somente o dono pode administrar códigos.');
  }
  const { uid, active } = request.data ?? {};
  const code = String(request.data?.code ?? '').trim().toUpperCase();
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(uid) ||
      !/^[A-Z0-9_-]{3,40}$/.test(code) || typeof active !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Código ou jogador inválido.');
  }
  const store = getFirestore();
  await store.runTransaction(async tx => {
    const ref = store.doc('creator_codes/' + code);
    const stats = store.doc('creator_stats/' + uid);
    const [profile, promoter, existing, current, suspension, ownerSuspension] = await Promise.all([
      tx.get(store.doc('profiles/' + uid)), tx.get(store.doc('promoters/' + uid)),
      tx.get(ref), tx.get(stats), tx.get(store.doc('game_suspensions/' + uid)),
      tx.get(store.doc('game_suspensions/' + auth.uid))
    ]);
    if (ownerSuspension.exists || !profile.exists || suspension.exists ||
        (uid !== auth.uid && promoter.get('isAdmin') !== true)) {
      throw new HttpsError('failed-precondition', 'Influenciador não autorizado.');
    }
    if (existing.exists && existing.get('uid') !== uid) throw new HttpsError('already-exists', 'Código ocupado.');
    const previous = current.get('code');
    if (previous && previous !== code && !active) throw new HttpsError('failed-precondition', 'Código não é o atual.');
    if (previous && previous !== code) {
      const old = store.doc('creator_codes/' + previous);
      const oldSnap = await tx.get(old);
      if (oldSnap.exists && oldSnap.get('uid') === uid) tx.update(old, { active: false });
    }
    tx.set(ref, { uid, active, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    tx.set(stats, { code, active, display_name: String(profile.get('display_name') ?? 'Criador') }, { merge: true });
  });
  return { code, active };
});

 
// One immutable referral per verified account; rewards are settled separately.
export const activateCreatorCode = onCall({ region: 'us-central1', maxInstances: 5 }, async (request) => {
  if (hybrid) throw new HttpsError("failed-precondition", "Use a API do jogo.");
  const auth = request.auth;
  if (!auth || auth.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Entre com uma conta verificada.');
  }
  const code = String(request.data?.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw new HttpsError('invalid-argument', 'Código inválido.');
  const store = getFirestore();
  return store.runTransaction(async tx => {
    const referral = store.doc('creator_referrals/' + auth.uid);
    const [prior, entry, profile, suspended] = await Promise.all([
      tx.get(referral), tx.get(store.doc('creator_codes/' + code)),
      tx.get(store.doc('profiles/' + auth.uid)), tx.get(store.doc('game_suspensions/' + auth.uid))
    ]);
    if (!profile.exists || suspended.exists) throw new HttpsError('permission-denied', 'Conta não autorizada.');
    if (prior.exists) throw new HttpsError('already-exists', 'Você já ativou um código de criador.');
    if (!entry.exists || entry.get('active') !== true) throw new HttpsError('not-found', 'Código indisponível.');
    const uid = entry.get('uid');
    if (typeof uid !== 'string' || uid === auth.uid) throw new HttpsError('failed-precondition', 'Você não pode usar seu próprio código.');
    const stats = store.doc('creator_stats/' + uid);
    const [creator, creatorSuspended, promoter, current] = await Promise.all([
      tx.get(store.doc('profiles/' + uid)), tx.get(store.doc('game_suspensions/' + uid)),
      tx.get(store.doc('promoters/' + uid)), tx.get(stats)
    ]);
    if (!creator.exists || creatorSuspended.exists || current.get('code') !== code ||
        current.get('active') !== true || (uid !== 'ZA1beawdjWWozW9QTCtb8raS5YI2' && promoter.get('isAdmin') !== true)) {
      throw new HttpsError('failed-precondition', 'Criador indisponível.');
    }
    tx.create(referral, {
      uid: auth.uid, creator_uid: uid, code,
      display_name: String(profile.get('display_name') ?? 'Jogador'),
      status: 'registered', created_at: FieldValue.serverTimestamp()
    });
    tx.set(stats, { registered_count: FieldValue.increment(1) }, { merge: true });
    return { code, status: 'registered' };
  });
});


// Owner-only milestone acknowledgement; delivery remains manual.
export const markCreatorMilestoneDelivered = onCall({ region: 'us-central1', maxInstances: 5 }, async request => {
  if (hybrid) throw new HttpsError("failed-precondition", "Use a API do jogo.");
  const auth = request.auth;
  if (!auth || auth.uid !== 'ZA1beawdjWWozW9QTCtb8raS5YI2' || auth.token.email_verified !== true ||
      String(auth.token.email).toLowerCase() !== 'levi2alexandre161@gmail.com') {
    throw new HttpsError('permission-denied', 'Somente o dono pode confirmar entregas.');
  }
  const { uid, goal } = request.data ?? {};
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(uid) || ![5,10,25,50,75,100].includes(goal)) {
    throw new HttpsError('invalid-argument', 'Meta inválida.');
  }
  const store = getFirestore();
  return store.runTransaction(async tx => {
    const ref = store.doc('creator_stats/' + uid);
    const [stats, ownerSuspension, creatorSuspension, profile, settings] = await Promise.all([
      tx.get(ref), tx.get(store.doc('game_suspensions/' + auth.uid)),
      tx.get(store.doc('game_suspensions/' + uid)),
      tx.get(store.doc('profiles/' + uid)),
      tx.get(store.doc('creator_settings/global'))
    ]);
    if (ownerSuspension.exists || creatorSuspension.exists || !stats.exists ||
        (stats.get('registered_count') ?? 0) < goal) {
      throw new HttpsError('failed-precondition', 'Meta indisponível.');
    }
    const delivered = stats.get('delivered_goals') ?? [];
    if (delivered.includes(goal)) return { goal, delivered: true };
    const defaults = {5:25000,10:50000,25:100000,50:250000,75:500000,100:1000000};
    const amount = settings.get('goals')?.[goal] ?? defaults[goal];
    const balance = profile.get('coins');
    if (!profile.exists || !Number.isSafeInteger(amount) || amount < 0 || amount > 10000000 ||
        !Number.isSafeInteger(balance) || !Number.isSafeInteger(balance + amount)) {
      throw new HttpsError('failed-precondition', 'Recompensa ou saldo inválido.');
    }
    tx.update(store.doc('profiles/' + uid), { coins: FieldValue.increment(amount) });
    tx.create(store.doc('creator_stats/' + uid + '/deliveries/' + goal), {
      goal, amount, delivered_by: auth.uid, delivered_at: FieldValue.serverTimestamp()
    });
    tx.update(ref, { delivered_goals: FieldValue.arrayUnion(goal),
      last_delivery_at: FieldValue.serverTimestamp(),
      ...(goal === 100 ? { custom_items_pending: true } : {}) });
    return { goal, delivered: true };
  });
});
