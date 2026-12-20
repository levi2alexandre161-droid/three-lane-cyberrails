// Pure trusted settlement checks. No score supplied by the browser determines the prize.
export const BONUS = 1000;
export function validateSettlement(room, entries) {
  if (!room || !room.host || !room.guest || room.host === room.guest || !Number.isFinite(room.startAt)) return null;
  const ids = [room.host, room.guest];
  if (entries.length !== 2 || entries[0].runId === entries[1].runId) return null;
  const scores = [];
  for (const uid of ids) {
    const entry = entries.find((r) => r.uid === uid);
    const state = room.states?.[uid];
    if (!entry || !state?.finished || state.mode !== 'dead' || !room.players?.[uid]?.connected) return null;
    const run = entry.run;
    if (!run || run.user_id !== uid || !Number.isInteger(run.duration_ms) || run.duration_ms < 0) return null;
    if (!Number.isFinite(run.startedMs) || !Number.isFinite(run.finishedMs)) return null;
    if (run.startedMs < room.startAt - 1000 || run.startedMs > room.startAt + 15000) return null;
    if (run.finishedMs < run.startedMs || run.duration_ms > run.finishedMs - run.startedMs + 10000) return null;
    if (run.duration_ms !== state.score) return null;
    // Match the existing reward formula (integer seconds and half-step multipliers).
    const seconds = Math.floor(run.duration_ms / 1000);
    const reward = Math.floor(seconds * Math.min(10, 1 + Math.floor(seconds / 10) * 0.5));
    if (run.reward !== reward) return null;
    scores.push({ uid, score: run.duration_ms });
  }
  const tied = scores[0].score === scores[1].score;
  const winner = tied ? '' : scores[0].score > scores[1].score ? scores[0].uid : scores[1].uid;
  return { winner, bonus: tied ? 0 : BONUS, status: tied ? 'draw' : 'paid' };
}
