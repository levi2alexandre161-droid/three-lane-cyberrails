import { describe, expect, it } from "vitest";
import { multiplierFor, rewardFor } from "@/game/sim/reward";
import { applyAction, createSim, LANES, SPAWN_Z, step, TRAIN_MARGIN } from "@/game/sim/sim";

describe("reward", () => {
  it("grows the multiplier the longer the run lasts", () => {
    expect(multiplierFor(9_999)).toBe(1);
    expect(multiplierFor(10_000)).toBe(1.5);
    expect(multiplierFor(60_000)).toBe(4);
    expect(multiplierFor(10 * 60_000)).toBe(10);
  });
  it("pays more for longer survival", () => {
    expect(rewardFor(5_000)).toBe(5);
    expect(rewardFor(25_000)).toBe(50);
    expect(rewardFor(60_000)).toBe(240);
  });
});

describe("sim", () => {
  it("never shows three trains side by side, only two", () => {
    for (const seed of [3, 7, 11, 19, 42]) {
      const s = createSim(seed);
      for (let i = 0; i < 60 * 300; i++) {
        step(s, 1 / 60);
        s.dead = false; // ghost run: keep generating
        s.cause = null;
        const trains = s.entities.filter((e) => e.kind === "train" && e.z - e.len / 2 < 2);
        for (const t of trains) {
          const lanes = new Set(
            trains
              .filter((o) => Math.abs(o.z - t.z) < (o.len + t.len) / 2 + 1)
              .map((o) => o.lane),
          );
          expect(lanes.size).toBeLessThanOrEqual(2);
        }
      }
    }
  });
  it("collecting a coin ends the run", () => {
    const s = createSim(1);
    s.entities.push({ id: 999, kind: "coin", lane: 1, z: -3, len: 0.7, vz: 0, variant: 0 });
    for (let i = 0; i < 60 && !s.dead; i++) step(s, 1 / 60);
    expect(s.dead).toBe(true);
    expect(s.cause).toBe("coin");
  });
  it("jumping clears a coin and a barrier, sliding clears a bar", () => {
    const s = createSim(1);
    s.nextSpawnAt = 1e9;
    s.entities.push({ id: 1, kind: "coin", lane: 1, z: -4, len: 0.7, vz: 0, variant: 0 });
    s.entities.push({ id: 2, kind: "barrier", lane: 1, z: -5, len: 0.4, vz: 0, variant: 0 });
    applyAction(s, "jump");
    for (let i = 0; i < 50; i++) step(s, 1 / 60);
    expect(s.dead).toBe(false);
    s.entities.push({ id: 3, kind: "bar", lane: 1, z: -3, len: 0.4, vz: 0, variant: 0 });
    applyAction(s, "slide");
    for (let i = 0; i < 30; i++) step(s, 1 / 60);
    expect(s.dead).toBe(false);
  });
  it("a train kills, changing lane avoids it", () => {
    const a = createSim(1);
    a.nextSpawnAt = 1e9;
    a.entities.push({ id: 1, kind: "train", lane: 1, z: -15, len: 10, vz: 8, variant: 0 });
    for (let i = 0; i < 120 && !a.dead; i++) step(a, 1 / 60);
    expect(a.cause).toBe("train");
    const b = createSim(1);
    b.nextSpawnAt = 1e9;
    b.entities.push({ id: 1, kind: "train", lane: 1, z: -15, len: 10, vz: 8, variant: 0 });
    applyAction(b, "left");
    for (let i = 0; i < 120; i++) step(b, 1 / 60);
    expect(b.dead).toBe(false);
    expect(b.x).toBe(LANES[0]);
  });
  it("spawns trains that move in both directions and never blocks all lanes", () => {
    const s = createSim(7);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 240; i++) {
      step(s, 1 / 60);
      s.dead = false; // ghost run: keep generating
      s.cause = null;
      const lanes = new Set<number>();
      for (const e of s.entities) {
        if (e.kind !== "train") continue;
        seen.add(e.vz > 0 ? "oncoming" : e.vz < 0 ? "same" : "parked");
        if (Math.abs(e.z) < e.len / 2 + 0.3) lanes.add(e.lane);
        expect(e.z).toBeGreaterThan(SPAWN_Z - 40);
      }
      expect(lanes.size).toBeLessThan(3);
    }
    expect([...seen].sort()).toEqual(["oncoming", "parked", "same"]);
    expect(TRAIN_MARGIN).toBeGreaterThan(0.4);
  });
});
