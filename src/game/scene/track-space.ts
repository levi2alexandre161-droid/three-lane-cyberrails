// The sim keeps the runner at z=0. Project each fixed world anchor into that same frame.
export const TRACK_PERIOD = 280;
export const TRACK_TILE = 40;
export const BEHIND_RUNNER = 30;

export function trackAnchorZ(anchor: number, distance: number, period = TRACK_PERIOD) {
  return (anchor + distance % period) % period + BEHIND_RUNNER - period;
}

export const trackTileAnchors = Array.from({ length: TRACK_PERIOD / TRACK_TILE }, (_, i) => i * TRACK_TILE);
