import { validateSettlement } from "./settlement.js";

// Read the trusted RTDB snapshot from the trigger, never an HTTP request.
// Both run rows carry the same receipt, so even a failed RTDB publish is retryable.
export async function settleHybrid(sql, room, code, ids, runIds) {
  if (ids[0] === ids[1] || runIds[0] === runIds[1]) return null;
  return sql.begin(async (tx) => {
    const profiles = await tx`select uid,coins from cyberrails_game.profiles
      where uid=any(${ids}::text[]) order by uid for update`;
    if (profiles.length !== 2) return null;
    const rows =
      await tx`select * from cyberrails_game.runs where id=any(${runIds}::text[]) order by id for update`;
    if (rows.length !== 2) return null;
    const ordered = runIds.map((id) => rows.find((row) => row.id === id));
    if (
      ordered.some(
        (r, i) => r?.user_id !== ids[i] || !r.finished_at || !r.original_fields.hybrid_receipt,
      )
    )
      return null;
    const key = JSON.stringify([code, room.startAt, ...ids, ...runIds]);
    const prior = ordered.map((r) => r.original_fields.hybrid_duel);
    if (prior.some(Boolean)) return prior.every((p) => p?.key === key) ? prior[0].result : null;
    const banned =
      await tx`select 1 from cyberrails_game.game_suspensions where id=any(${ids}::text[])`;
    if (banned.length) return null;
    const entries = ordered.map((r, i) => ({
      uid: ids[i],
      runId: r.id,
      run: {
        user_id: r.user_id,
        duration_ms: Number(r.duration_ms),
        reward: Number(r.reward),
        startedMs: Date.parse(r.started_at),
        finishedMs: Date.parse(r.finished_at),
      },
    }));
    const result = validateSettlement(room, entries);
    if (!result) return null;
    if (result.winner) {
      const coins = Number(profiles.find((p) => p.uid === result.winner).coins) + result.bonus;
      if (!Number.isSafeInteger(coins)) throw new Error("Invalid balance");
      await tx`update cyberrails_game.profiles set coins=${coins},
        original_fields=original_fields || ${tx.json({ coins: { integerValue: String(coins) } })} where uid=${result.winner}`;
    }
    await tx`update cyberrails_game.runs set original_fields=original_fields ||
      ${tx.json({ hybrid_duel: { key, result } })} where id=any(${runIds}::text[])`;
    return result;
  });
}
