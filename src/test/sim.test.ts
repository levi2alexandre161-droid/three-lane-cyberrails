import { describe, expect, it } from "vitest";
import { multiplierFor, rewardFor } from "@/game/sim/reward";
import { applyAction, createSim, createSoloSim, JUMP_V, LANES, LANE_SWITCH_SPEED, SPAWN_Z, step, TRAIN_MARGIN } from "@/game/sim/sim";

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
  it("reverses lane movement on the first tick, including during a slide", () => {
    const s = createSoloSim(110, 1, false);
    s.solo!.trackVariations = true;
    s.nextSpawnAt = Infinity;
    applyAction(s, "slide");
    applyAction(s, "right");
    const frame = 1 / 60;
    step(s, frame);
    expect(s.x).toBeCloseTo(LANE_SWITCH_SPEED * frame);
    step(s, frame);
    const before = s.x;
    applyAction(s, "left");
    step(s, frame);
    expect(s.x).toBeCloseTo(before - LANE_SWITCH_SPEED * frame);
    expect(s.slideT).toBeGreaterThan(0);
  });

  it("grants a lateral combo without increasing Solo forward speed", () => {
    const s = createSoloSim(110, 1, false), reference = createSoloSim(110, 1, false);
    s.solo!.trackVariations = true;
    s.nextSpawnAt = reference.nextSpawnAt = 1e9;
    applyAction(s, "left");
    applyAction(reference, "left");
    step(s, 1 / 60);
    step(reference, 1 / 60);
    expect(s.x).toBe(reference.x);
    applyAction(s, "jump");
    step(s, 1 / 60);
    step(reference, 1 / 60);
    applyAction(s, "slide");
    expect(s.solo?.lateralBoostUntil).toBeGreaterThan(s.time);
    applyAction(s, "right");
    for (let i = 0; i < 45; i++) {
      step(s, 1 / 60);
      step(reference, 1 / 60);
    }
    expect(s.x).toBe(LANES[1]);
    expect(s.speed).toBe(reference.speed);
    expect(s.distance).toBe(reference.distance);
  });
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
    expect(s.dizzyUntil).toBe(0);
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
  it("spawns only parked or oncoming trains and never blocks all lanes", () => {
    const s = createSim(7);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 240; i++) {
      step(s, 1 / 60);
      s.dead = false; // ghost run: keep generating
      s.cause = null;
      const lanes = new Set<number>();
      for (const e of s.entities) {
        if (e.kind !== "train") continue;
        seen.add(e.vz > 0 ? "oncoming" : e.vz === 0 ? "parked" : "invalid");
        if (Math.abs(e.z) < e.len / 2 + 0.3) lanes.add(e.lane);
        expect(e.z).toBeGreaterThan(SPAWN_Z - 40);
      }
      expect(lanes.size).toBeLessThan(3);
    }
    expect([...seen].sort()).toEqual(["oncoming", "parked"]);
    expect(TRAIN_MARGIN).toBeGreaterThan(0.4);
  });
});

describe("train movement", () => {
  it("rolls roughly 80% parked and 20% approaching on open tracks", () => {
    let moving = 0;
    let groups = 0;
    for (let seed = 1; seed <= 5000; seed++) {
      const s = createSim(seed);
      s.nextSpawnAt = 0;
      step(s, 1 / 60);
      const train = s.entities.find((e) => e.kind === "train");
      if (!train) continue;
      groups++;
      if (train.vz > 0) moving++;
    }
    expect(groups).toBeGreaterThan(2000);
    expect(moving / groups).toBeCloseTo(0.2, 1);
  });

  it.each(["bar", "barrier"] as const)(
    "stops flush against the nearest %s in its own lane",
    (kind) => {
      const s = createSim();
      s.nextSpawnAt = Infinity;
      const left = { id: 1, kind: "train" as const, lane: 0, z: -35, len: 10, vz: 12, variant: 0 };
      const right = { ...left, id: 2, lane: 2 };
      const barrier = { id: 3, kind, lane: 0, z: -29.47, len: 0.4, vz: 0, variant: 0 };
      s.entities.push(left, right, { ...barrier, id: 4, z: -22 }, barrier);
      step(s, 0.05);
      for (let i = 0; i < 30; i++) {
        expect(s.entities).toContain(barrier);
        expect(left.vz).toBe(0);
        expect(left.z + left.len / 2).toBeCloseTo(barrier.z - barrier.len / 2);
        expect(right.vz).toBe(12);
        step(s, 1 / 60);
      }
    },
  );
});

describe("impacts and recovery", () => {
  function course() {
    const s = createSim();
    s.nextSpawnAt = Infinity;
    return s;
  }

  function obstacle(
    s: ReturnType<typeof createSim>,
    kind: "bar" | "barrier" | "train" | "coin",
    lane = 1,
    z = -0.3,
  ) {
    s.entities.push({
      id: s.nextId++,
      kind,
      lane,
      z,
      len: kind === "train" ? 16 : kind === "coin" ? 0.7 : 0.4,
      vz: 0,
      variant: 0,
    });
  }

  it.each(["bar", "barrier"] as const)(
    "counts a %s once, then ends the run on another impact",
    (kind) => {
      const s = course();
      obstacle(s, kind);
      step(s, 1 / 60);
      expect(s.dizzyUntil - s.time).toBeCloseTo(3);
      for (let i = 0; i < 178; i++) step(s, 1 / 60);
      expect(s.dead).toBe(false);
      obstacle(s, "bar");
      step(s, 1 / 60);
      expect(s.cause).toBe("obstacle");
    },
  );

  it("recovers exactly three seconds after contact", () => {
    const s = course();
    obstacle(s, "bar");
    for (let i = 0; i < 180; i++) step(s, 1 / 60);
    obstacle(s, "barrier");
    step(s, 1 / 60);
    expect(s.dead).toBe(false);
    expect(s.dizzyUntil - s.time).toBeCloseTo(3);
  });

  it("requires a slide at the high bar and grants no boost there", () => {
    const s = course();
    obstacle(s, "bar");
    applyAction(s, "slide");
    step(s, 1 / 30);
    expect(s.dizzyUntil).toBe(0);
    s.y = 1.9;
    applyAction(s, "slide");
    obstacle(s, "bar");
    step(s, 1 / 60);
    expect(s.dizzyUntil).toBeGreaterThan(s.time);
    expect(s.boostUntil).toBe(0);
  });

  it.each([30, 60, 120])("rebounds from a dive onto a low barrier at %i FPS", (fps) => {
    const s = course();
    s.y = 1.05;
    obstacle(s, "barrier");
    applyAction(s, "slide");
    step(s, 1 / fps);
    expect(s.boostUntil).toBeGreaterThan(s.time);
    for (let i = 0; i < fps * 0.1; i++) step(s, 1 / fps);
    applyAction(s, "jump");
    expect(s.vy).toBeCloseTo(JUMP_V * 1.25);
    expect(s.dizzyUntil).toBe(0);
    expect(s.boostUntil).toBe(0);
  });

  it("chains a jump, dive and rebound with normal movement controls", () => {
    const s = course();
    obstacle(s, "barrier", 1, -5.6);
    applyAction(s, "jump");
    for (let i = 0; i < 21; i++) step(s, 1 / 60);
    applyAction(s, "slide");
    for (let i = 0; i < 4; i++) step(s, 1 / 60);
    applyAction(s, "jump");
    for (let i = 0; i < 24; i++) step(s, 1 / 60);
    expect(s.y).toBeGreaterThan(3);
    expect(s.dizzyUntil).toBe(0);
    expect(s.dead).toBe(false);
  });

  it.each([0.7, 1, 1.6])("can land and jump again between two full coin blocks at %sx", (mul) => {
    // This seed rolls three coin lines twice in a row.
    const s = createSim(4137, mul);
    s.nextSpawnAt = 0;
    s.time = 115;
    step(s, 1 / 60);
    expect(s.entities).toHaveLength(9);
    while (s.nextId === 10 && s.time < 117) step(s, 1 / 60);
    expect(s.entities).toHaveLength(18);
    expect(s.entities.every((e) => e.kind === "coin")).toBe(true);
    const first = s.entities[0]!;
    const second = s.entities[9]!;
    expect(first.z - second.z).toBeGreaterThanOrEqual(s.speed - 0.001);
    s.nextSpawnAt = Infinity;
    for (const block of [first, second]) {
      while (!s.dead && block.z < -0.25 * s.speed) step(s, 1 / 60);
      expect(s.y).toBe(0);
      applyAction(s, "jump");
      for (let i = 0; i < 45; i++) step(s, 1 / 60);
      expect(s.dead).toBe(false);
      expect(s.y).toBe(0);
    }
  });

  it("counts a missed rebound as a hit", () => {
    const s = course();
    s.y = 1.05;
    obstacle(s, "barrier");
    applyAction(s, "slide");
    for (let i = 0; i < 15; i++) step(s, 1 / 60);
    expect(s.dizzyUntil).toBeGreaterThan(s.time);
    expect(s.boostUntil).toBe(0);
  });

  it.each([30, 60, 120])("returns to the middle between trains at %i FPS", (fps) => {
    const s = course();
    obstacle(s, "train", 0, -4);
    obstacle(s, "train", 2, -4);
    applyAction(s, "left");
    for (let i = 0; i < fps * 0.2; i++) step(s, 1 / fps);
    expect(s.lane).toBe(1);
    expect(s.x).toBe(0);
    expect(s.dizzyUntil).toBeGreaterThan(s.time);
    applyAction(s, "left");
    for (let i = 0; i < fps * 0.2; i++) step(s, 1 / fps);
    expect(s.dead).toBe(false);
    applyAction(s, "right");
    for (let i = 0; i < fps * 0.2; i++) step(s, 1 / fps);
    expect(s.cause).toBe("train");
  });

  it("detects a thin obstacle even at top speed on a slow frame", () => {
    const s = createSim(1, 1.6);
    s.time = 110;
    obstacle(s, "barrier", 1, -1.2);
    step(s, 0.05);
    expect(s.dizzyUntil).toBeGreaterThan(s.time);
  });
});

describe("challenge spacing", () => {
  it.each([0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6])(
    "keeps a clear second between obstacle groups at %sx",
    (mul) => {
      const s = createSim(7, mul);
      const passages: { group: number; time: number }[] = [];
      const connected = new Map<number, number>();
      let rows = 0;
      let coinLines = 0;
      const groupById = new Map<number, number>();

      for (let i = 0; i < 150 * 30; i++) {
        const firstId = s.nextId;
        step(s, 1 / 30);
        s.dead = false;
        s.cause = null;
        if (s.nextId > firstId) {
          rows++;
          const row = s.entities.filter((e) => e.id >= firstId);
          for (const e of row) groupById.set(e.id, rows);
          for (const lane of [0, 1, 2]) {
            const coins = row.filter((e) => e.kind === "coin" && e.lane === lane);
            if (!coins.length) continue;
            expect(coins).toHaveLength(3);
            expect(coins[0]!.z - coins[1]!.z).toBeCloseTo(1.6);
            expect(coins[1]!.z - coins[2]!.z).toBeCloseTo(1.6);
            coinLines++;
          }
        }
        for (const e of s.entities) {
          if (e.kind === "coin") continue;
          const group = groupById.get(e.id)!;
          // A stopped train and the barrier it actually touches form one obstacle.
          if (e.kind === "train" && e.vz === 0) {
            const barrier = s.entities.find(
              (b) =>
                (b.kind === "bar" || b.kind === "barrier") &&
                b.lane === e.lane &&
                Math.abs(e.z + e.len / 2 - (b.z - b.len / 2)) < 0.0001,
            );
            if (barrier) connected.set(groupById.get(barrier.id)!, group);
          }
          if (Math.abs(e.z) <= e.len / 2 + 0.3) passages.push({ group, time: s.time });
        }
      }
      let lastExit = -Infinity;
      let lastGroup = 0;
      for (const passage of passages) {
        const group = connected.get(passage.group) ?? passage.group;
        if (group !== lastGroup) expect(passage.time - lastExit).toBeGreaterThanOrEqual(1);
        lastGroup = group;
        lastExit = passage.time;
      }
      expect(rows).toBeGreaterThan(30);
      expect(coinLines).toBeGreaterThan(50);
    },
  );
});
