// Keep the schedule aligned after a missed refresh instead of delaying the next one.
export function nextFrameDeadline(deadline: number | null, now: number, interval: number): number | null {
  if (deadline === null) return now + interval;
  if (now + 0.8 < deadline) return null;
  const elapsedIntervals = Math.max(1, Math.floor((now + 0.8 - deadline) / interval) + 1);
  return deadline + elapsedIntervals * interval;
}

const decisions = new WeakMap<object, { at: number; draw: boolean }>();

export function planPresentation(camera: object, at: number, draw: boolean) {
  const decision = decisions.get(camera);
  if (decision) {
    decision.at = at;
    decision.draw = draw;
  } else {
    decisions.set(camera, { at, draw });
  }
}

// Isolated canvases such as the map preview do not install a frame limiter.
export function willPresent(camera: object, at: number) {
  const decision = decisions.get(camera);
  return decision?.at !== at || decision.draw;
}
