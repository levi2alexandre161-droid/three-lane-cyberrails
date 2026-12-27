import { describe, expect, it } from "vitest";
import { FEATURE_MAPS, isFeatureMap } from "../../supabase/functions/cyberrails-api/maps";

describe("new map catalogue", () => {
  it("offers three distinct free maps with persistent IDs", () => {
    expect(FEATURE_MAPS.map((map) => map.name)).toEqual([
      "Metrô Subterrâneo",
      "Cidade Futurista",
      "Deserto com Tempestade",
    ]);
    expect(new Set(FEATURE_MAPS.map((map) => map.id)).size).toBe(3);
    expect(FEATURE_MAPS.every((map) => map.is_free && map.published && isFeatureMap(map.id))).toBe(
      true,
    );
    expect(isFeatureMap("unknown")).toBe(false);
  });
});
