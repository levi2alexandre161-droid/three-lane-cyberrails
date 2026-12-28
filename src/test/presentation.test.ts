import { expect, test } from "vitest";
import { nextFrameDeadline, planPresentation, willPresent } from "../game/scene/presentation";

function presentedFrames(refresh: number, limit: number, frames: number, skipped: number[] = []) {
  let deadline: number | null = null;
  const presented: number[] = [];
  for (let frame = 0; frame < frames; frame++) {
    if (skipped.includes(frame)) continue;
    const timestamp = frame * 1000 / refresh + (frame % 3 === 1 ? 0.27 : 0);
    const next = nextFrameDeadline(deadline, timestamp, 1000 / limit);
    if (next !== null) {
      deadline = next;
      presented.push(frame);
    }
  }
  return presented;
}

test.each([[60, 60, 60], [120, 120, 120], [120, 60, 60], [90, 60, 60], [60, 120, 60], [60, 30, 30]])(
  "respects both a %s Hz screen and a %s FPS cap", (refresh, limit, count) => {
    expect(presentedFrames(refresh, limit, refresh)).toHaveLength(count);
  },
);

test("returns to every refresh after a dropped frame at 60 Hz", () => {
  expect(presentedFrames(60, 60, 8, [3])).toEqual([0, 1, 2, 4, 5, 6, 7]);
});

test("does not submit a burst of frames after a long suspension", () => {
  expect(nextFrameDeadline(200, 1012, 1000 / 60)).toBeCloseTo(1016.67);
});

test("skips draw preparation only for the camera and frame marked by the limiter", () => {
  const gameCamera = {};
  const previewCamera = {};
  planPresentation(gameCamera, 1, false);
  expect(willPresent(gameCamera, 1)).toBe(false);
  expect(willPresent(previewCamera, 1)).toBe(true);
  planPresentation(gameCamera, 2, true);
  expect(willPresent(gameCamera, 2)).toBe(true);
});
