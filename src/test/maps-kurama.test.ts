import { describe, expect, it } from "vitest";
import { FEATURE_MAPS, isFeatureMap } from "../../supabase/functions/cyberrails-api/maps";
import { createAttackSequence, impactTarget, MISS_PAIRS } from "@/game/events/kurama/attackSequence";
import { chooseUnderworldDuration } from "@/game/events/kurama/Underworld";

describe("new map catalogue", () => {
  it("offers three distinct free maps with persistent IDs", () => {
    expect(FEATURE_MAPS.map((map) => map.name)).toEqual([
      "Metrô Subterrâneo", "Cidade Futurista", "Deserto com Tempestade",
    ]);
    expect(new Set(FEATURE_MAPS.map((map) => map.id)).size).toBe(3);
    expect(FEATURE_MAPS.every((map) => map.is_free && map.published && isFeatureMap(map.id))).toBe(true);
    expect(isFeatureMap("unknown")).toBe(false);
  });
});

describe("Kurama encounter choreography", () => {
  it("keeps the first two impacts clear of the track and the third centered", () => {
    const geometry = { mouth: [0, 6, -22] as [number, number, number], trackCenter: [0, 0, 0] as [number, number, number], laneSpacing: 2.3, trackHalfWidth: 3.45, projectileRadius: 1.5 };
    for (let i = 0; i < MISS_PAIRS.length; i++) {
      const attacks = createAttackSequence(() => (i + 0.1) / MISS_PAIRS.length);
      expect(attacks.map((attack) => attack.direction)).toEqual([...MISS_PAIRS[i]!, "center"]);
      for (const attack of attacks.slice(0, 2)) {
        const [x, y] = impactTarget(attack, geometry);
        expect(Math.abs(x) > geometry.trackHalfWidth + geometry.projectileRadius || y > 10).toBe(true);
      }
      expect(impactTarget(attacks[2]!, geometry)).toEqual([0, 0, 0]);
    }
  });
  it("keeps the underground segment between one and three minutes", () => {
    expect(chooseUnderworldDuration(() => 0)).toBe(60);
    expect(chooseUnderworldDuration(() => 0.999999)).toBe(180);
  });
});
