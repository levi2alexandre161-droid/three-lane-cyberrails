import { describe, expect, it } from "vitest";
import { BEHIND_RUNNER, TRACK_PERIOD, TRACK_TILE, trackAnchorZ, trackTileAnchors } from "../game/scene/track-space";

describe("track coordinates", () => {
  it.each([0, 39.98, 40.02, 279.94, 280.05, 9823.21])(
    "keeps the tiled ground contiguous at distance %s", distance => {
      const edges = trackTileAnchors.map(anchor => trackAnchorZ(anchor, distance)).sort((a, b) => a - b);
      expect(edges[0]).toBeLessThanOrEqual(BEHIND_RUNNER - TRACK_PERIOD + TRACK_TILE);
      expect(edges.at(-1)! + TRACK_TILE).toBeGreaterThanOrEqual(BEHIND_RUNNER);
      for (let i = 1; i < edges.length; i++) expect(edges[i]! - edges[i - 1]!).toBeCloseTo(TRACK_TILE);
    },
  );

  it("moves a fixed decoration and the same ground point by the same distance", () => {
    const tree = 46;
    const treeOnTile = 6;
    const tile = 40;
    for (const distance of [0, 20, 200, 281, 10010]) {
      const decoration = trackAnchorZ(tree, distance);
      const point = trackAnchorZ(tile, distance) + treeOnTile;
      const delta = decoration - point;
      expect(Math.min(Math.abs(delta), Math.abs(delta + TRACK_PERIOD))).toBeLessThan(0.00001);
    }
  });
});
