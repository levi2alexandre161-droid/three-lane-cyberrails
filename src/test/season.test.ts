import { describe, expect, it } from "vitest";
import {
  applyAction,
  activateBoard,
  createSoloSim,
  LANES,
  shieldTime,
  step,
  TRAIN_H,
  type SimState,
  type EntityKind,
} from "@/game/sim/sim";
import { createSoloEvents, SOLO_EVENTS, updateSoloEvents } from "@/game/sim/soloEvents";

function course() {
  const s = createSoloSim(19, 1, false);
  s.nextSpawnAt = Infinity;
  return s;
}

function put(s: SimState, kind: EntityKind, y = 0, lane = 1) {
  s.entities.push({
    id: s.nextId++,
    lane,
    kind,
    y,
    z: -0.2,
    len: kind === "train" ? 26 : 0.5,
    vz: 0,
    variant: 0,
  });
}

function tick(s: SimState, frames: number) {
  for (let i = 0; i < frames; i++) step(s, 1 / 60);
}

describe("winter course", () => {
  it.each([0.7, 1, 1.6])("keeps the middle free and both platforms level at %sx", (mul) => {
    const s = createSoloSim(10, mul, false);
    s.nextSpawnAt = 0;
    s.lane = 0;
    s.x = LANES[0];
    step(s, 1 / 60);
    s.nextSpawnAt = Infinity;
    const [left, right] = s.entities;
    expect(left?.platform).toBe("blue");
    expect(right).toMatchObject({ kind: "train", lane: 2 });
    expect(right?.platform).toBeUndefined();
    expect(s.entities.some((e) => e.lane === 1)).toBe(false);
    expect(right!.z + right!.len / 2).toBeLessThan(left!.z + left!.len / 2);
    expect(right!.z - right!.len / 2).toBeLessThan(left!.z - left!.len / 2);
    expect(s.entities.filter((e) => e.kind === "coin" && !e.carrier)).toHaveLength(4);
    expect(s.entities.filter((e) => e.kind === "coin" && e.carrier === left)).toHaveLength(5);
    for (let i = 0; i < 1000 && !s.onTrain && !s.dead; i++) step(s, 1 / 60);
    expect(s.y).toBe(TRAIN_H);
    expect(s.dead).toBe(false);
  });

  it("can change between adjacent train roofs without jumping or hitting a wall", () => {
    const s = course();
    put(s, "train");
    put(s, "train", 0, 2);
    s.y = TRAIN_H;
    applyAction(s, "right");
    tick(s, 15);
    expect(s.x).toBe(LANES[2]);
    expect(s.onTrain).toBe(true);
    expect(s.dizzyUntil).toBe(0);
  });

  it("lets a sliding runner pass through a rooftop gate", () => {
    const s = course();
    s.y = TRAIN_H;
    put(s, "train");
    tick(s, 1);
    put(s, "bar", TRAIN_H);
    applyAction(s, "slide");
    tick(s, 10);
    expect(s.dizzyUntil).toBe(0);
    expect(s.y).toBe(TRAIN_H);
  });

  it("earns one token each 20 seconds on the Christmas map only", () => {
    const winter = createSoloSim(19, 1, false, true), normal = course();
    winter.nextSpawnAt = Infinity;
    tick(winter, 1199);
    expect(winter.solo?.tokens).toBe(0);
    tick(winter, 1);
    expect(winter.solo?.tokens).toBe(1);
    tick(winter, 1200);
    tick(normal, 2400);
    expect(winter.solo?.tokens).toBe(2);
    expect(normal.solo?.tokens).toBe(0);
    expect(shieldTime(winter)).toBe(0);
    expect(winter.entities).toHaveLength(0);
  });

  it("rolls all events, including early starts and consecutive events", () => {
    const clock = createSoloEvents(1);
    const seen = new Set();
    let consecutive = false;
    let early = false;
    for (let i = 0; i < 200; i++) {
      updateSoloEvents(clock, clock.next);
      seen.add(clock.kind);
      if (clock.next === clock.end) consecutive = true;
      if (createSoloEvents(i * 32181).next < 1) early = true;
    }
    expect(seen.size).toBe(Object.keys(SOLO_EVENTS).length);
    expect(early && consecutive).toBe(true);
  });

});

describe("solo event mechanics", () => {
  function active(kind: keyof typeof SOLO_EVENTS) {
    const s = course();
    s.solo!.events = { seed: 1, kind, next: 60, end: 15 };
    return s;
  }

  it("keeps stars safe after the clock expires and counts each only once", () => {
    const s = active("stars");
    s.solo!.events!.end = 0.04;
    put(s, "coin", 0.8);
    put(s, "coin", 0.8);
    s.entities[1]!.z = -4;
    tick(s, 1);
    expect(s.entities[1]?.star).toBe(true);
    tick(s, 24);
    expect(s.solo?.stars).toBe(2);
    expect(s.dead).toBe(false);
    put(s, "coin", 0.8);
    tick(s, 1);
    expect(s.cause).toBeNull();
    expect(s.dead).toBe(false);
    expect(s.noCoinTime).toBeDefined();
    expect(s.solo?.stars).toBe(2);
  });

  it("excludes blocked stars and retains an accessible arc", () => {
    const s = active("stars");
    put(s, "coin", 0.8, 0);
    put(s, "train", 0, 0);
    put(s, "coin", 0.8, 2);
    put(s, "barrier", 0, 2);
    put(s, "coin", 3.5, 2);
    tick(s, 2);
    expect(s.entities.filter((e) => e.star)).toMatchObject([{ lane: 2, y: 3.5 }]);
    expect(s.solo?.stars).toBe(0);
  });

  it("retires a star if a moving train catches it after the event", () => {
    const s = active("stars");
    s.solo!.events!.end = 0.04;
    put(s, "coin", 0.8, 0);
    put(s, "train", 0, 0);
    s.entities[0]!.z = -10;
    s.entities[1]!.z = -25;
    s.entities[1]!.vz = 10;
    tick(s, 1);
    expect(s.entities[0]?.star).toBe(true);
    tick(s, 14);
    expect(s.entities).toHaveLength(1);
    expect(s.entities[0]?.kind).toBe("train");
    expect(s.solo?.stars).toBe(0);
  });

  it("doubles only points in a snow storm", () => {
    const s = active("storm");
    const normal = course();
    tick(s, 60);
    tick(normal, 60);
    expect(s.time).toBeCloseTo(1);
    expect(s.solo?.points).toBeCloseTo(2);
    expect(s.distance).toBe(normal.distance);
  });

  it.each(["shield", "board"] as const)("uses the %s to deflect a head-on impact, leaving the train intact", protection => {
    for (const trainSpeed of [0, 10]) {
      const s = protection === "shield" ? active("shield") : course();
      if (protection === "board") activateBoard(s);
      put(s, "train");
      const train = s.entities[0]!;
      train.z = -train.len / 2 - 0.44;
      train.vz = trainSpeed;
      tick(s, 1);
      expect(s.x).toBe(LANES[0]);
      expect(s.lane).toBe(0);
      expect(shieldTime(s)).toBe(0);
      expect(s.solo?.boardUntil).toBe(0);
      expect(train.broken).toBeFalsy();
      tick(s, 15);
      expect(s.dead).toBe(false);
      put(s, "coin", 0.8, s.lane);
      tick(s, 1);
      expect(s.noCoinTime).toBeDefined();
    }
  });

  it("deflects onto the roof when an impact happens between two blocked lanes", () => {
    const s = active("shield");
    put(s, "train");
    const train = s.entities[0]!;
    train.z = -train.len / 2 - 0.44;
    put(s, "barrier", 0, 0);
    put(s, "barrier", 0, 2);
    tick(s, 1);
    expect(s.y).toBe(TRAIN_H);
    expect(s.onTrain).toBe(true);
    expect(shieldTime(s)).toBe(0);
    tick(s, 30);
    expect(s.dead).toBe(false);
    expect(s.y).toBe(TRAIN_H);
  });

  it.each([false, true])("a second side impact on the same train is fatal after a first hit with shield=%s", shield => {
    const s = shield ? active("shield") : course();
    put(s, "train", 0, 2);
    const train = s.entities[0]!;
    train.len = 130;
    train.z = -60;
    applyAction(s, "right");
    tick(s, 15);
    expect(s.dead).toBe(false);
    expect(s.lane).toBe(1);
    tick(s, 190);
    applyAction(s, "right");
    tick(s, 15);
    expect(s.dead).toBe(true);
    expect(s.cause).toBe("train");
  });

  it("spends the shield on an ordinary coin and leaves the clock running until the next one", () => {
    const s = active("shield");
    put(s, "coin", 0.8);
    tick(s, 1);
    expect(shieldTime(s)).toBe(0);
    expect(s.noCoinTime).toBeUndefined();
    put(s, "coin", 0.8, s.lane);
    tick(s, 1);
    expect(s.noCoinTime).toBeDefined();
  });

  it.each(["train", "barrier", "bar"] as const)("rebounds from the side of a %s and spends the shield", kind => {
    for (const side of [0, 2]) {
      const s = active("shield");
      put(s, kind, 0, side);
      const hazard = s.entities[0]!;
      hazard.z = kind === "train" ? -6 : -1.25;
      applyAction(s, side === 0 ? "left" : "right");
      for (let i = 0; i < 24; i++) {
        tick(s, 1);
        expect(Math.abs(s.x - LANES[side]!)).toBeGreaterThan(1.3);
      }
      expect(s.lane).toBe(1);
      expect(s.x).toBe(0);
      expect(s.dead).toBe(false);
      expect(hazard.broken).toBeFalsy();
      expect(shieldTime(s)).toBe(0);
    }
  });

  it("uses one board per run, keeps time through coins and breaks on an obstacle", () => {
    const s = course();
    expect(activateBoard(s)).toBe(true);
    for (let i = 0; i < 3; i++) {
      put(s, "coin", 0.8);
      tick(s, 1);
    }
    expect(s.noCoinTime).toBeUndefined();
    expect(s.solo?.points).toBeCloseTo(s.time + 3);
    expect(s.solo?.boardUntil).toBeGreaterThan(s.time);
    put(s, "train");
    tick(s, 2);
    expect(s.solo?.boardUntil).toBe(0);
    expect(s.dead).toBe(false);
    expect(activateBoard(s)).toBe(false);
    put(s, "coin", 0.8, s.lane);
    tick(s, 1);
    expect(s.noCoinTime).toBeDefined();
  });

  it("launches on rocket pickup, flies over a train and lands under ordinary physics", () => {
    const s = course();
    put(s, "rocket", 0.8);
    put(s, "train");
    tick(s, 1);
    expect(s.solo?.rocketUntil).toBeGreaterThan(s.time);
    tick(s, 35);
    expect(s.y).toBeGreaterThan(TRAIN_H + 1);
    expect(s.dead).toBe(false);
    tick(s, 390);
    expect(s.y).toBe(0);
    expect(s.dead).toBe(false);
    expect(s.entities.some(e => e.airborneCoin)).toBe(false);
  });

  it.each([0.7, 1, 1.6])("gives every sky row a dodge path at map speed %sx", speed => {
    const s = createSoloSim(19, speed, false);
    s.nextSpawnAt = Infinity;
    put(s, "rocket", 0.8);
    tick(s, 1);
    const coins = s.entities.filter(e => e.airborneCoin);
    expect(coins).toHaveLength(20);
    for (let group = 0; group < 4; group++) {
      const row = coins.slice(group * 5, group * 5 + 5);
      expect(new Set(row.map(coin => coin.lane)).size).toBe(1);
      expect(row.every(coin => coin.y! > TRAIN_H)).toBe(true);
    }
    while (!s.dead && s.time <= s.solo!.rocketUntil) {
      const next = s.entities.find(e => e.airborneCoin && !e.broken && e.z <= 0.68);
      if (next?.lane === s.lane && next.z >= -s.speed * 0.32)
        applyAction(s, s.lane === 0 ? "right" : "left");
      tick(s, 1);
    }
    expect(s.noCoinTime).toBeUndefined();
    expect(s.dead).toBe(false);
  });

  it("registers a hit on a sky coin without ending the rocket flight", () => {
    const s = course();
    put(s, "rocket", 0.8);
    tick(s, 1);
    applyAction(s, "left");
    tick(s, 90);
    expect(s.noCoinTime).toBeDefined();
    expect(s.solo!.rocketUntil).toBeGreaterThan(s.time);
    expect(s.dead).toBe(false);
  });
});

it("creator powers protect from hazards and safely remove ordinary coins", () => {
  const s = course();
  s.solo!.immortal = true;
  s.solo!.collect = true;
  put(s, "coin", 0.8);
  put(s, "train");
  tick(s, 2);
  expect(s.dead).toBe(false);
  expect(s.solo!.stars).toBe(0);
  expect(s.solo!.collected).toBe(1);
  expect(s.entities).toHaveLength(0);
});
