// Reward rule (mirrored in the database function finish_run): the longer a run
// lasts without touching a coin, the higher the multiplier.
export const MULT_STEP_SECONDS = 10;
export const MULT_STEP = 0.5;
export const MULT_MAX = 10;

export function multiplierFor(ms: number): number {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return Math.min(MULT_MAX, 1 + Math.floor(s / MULT_STEP_SECONDS) * MULT_STEP);
}

export function rewardFor(ms: number): number {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return Math.floor(s * multiplierFor(ms));
}

export const STAR_VALUE = 10;
export function runReward(ms: number, stars = 0, collected = 0) {
  return rewardFor(ms) + (stars + collected) * STAR_VALUE;
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const d = Math.floor((total % 1000) / 100);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${d}`;
}
