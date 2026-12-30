// Creator-only reward clock; never passed to the world simulation.
export const CREATOR_CLOCK_RATES = [1, 2, 5, 10, 15, 20, 50] as const;
export type CreatorClockRate = typeof CREATOR_CLOCK_RATES[number];
export type CreatorClock = { rate: CreatorClockRate; lastMs: number; shownMs: number; bonusPoints: number };
export const newCreatorClock = (): CreatorClock => ({ rate: 1, lastMs: 0, shownMs: 0, bonusPoints: 0 });

export function advanceCreatorClock(clock: CreatorClock, actualMs: number, pointsRate = 1) {
  const delta = Math.max(0, actualMs - clock.lastMs);
  clock.shownMs += delta * clock.rate;
  clock.bonusPoints += delta * (clock.rate - 1) * pointsRate / 1000;
  clock.lastMs = Math.max(clock.lastMs, actualMs);
  return clock.shownMs;
}

// Real time is still checked separately against the server-issued receipt.
export function validBoostedClock(actualMs: number, boostedMs: unknown): boostedMs is number {
  return typeof boostedMs === "number" && Number.isSafeInteger(actualMs) && actualMs > 0 &&
    Number.isSafeInteger(boostedMs) && boostedMs > actualMs && boostedMs <= actualMs * 50;
}
