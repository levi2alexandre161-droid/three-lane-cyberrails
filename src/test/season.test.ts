import { describe, expect, it } from "vitest";
import {
  applyAction,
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
    expect(right?.platform).toBe("white");
    expect(s.entities.some((e) => e.lane === 1)).toBe(false);
    expect(right!.z + right!.len / 2).toBeLessThan(left!.z + left!.len / 2);
    expect(right!.z - right!.len / 2).toBeLessThan(left!.z - left!.len / 2);
    expect(s.entities.filter((e) => e.kind === "coin")).toHaveLength(3);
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

  it("resolves gifts first, exactly once, then expires protection after eight seconds", () => {
    const s = course();
    put(s, "train");
    put(s, "token", 0.8);
    tick(s, 1);
    expect(shieldTime(s)).toBeCloseTo(8);
    put(s, "coin", 0.8);
    put(s, "barrier");
    tick(s, 479);
    expect(s.solo?.tokens).toBe(1);
    expect(s.solo?.bursts).toBe(4);
    expect(s.dead).toBe(false);
    tick(s, 2);
    expect(shieldTime(s)).toBe(0);
    put(s, "train");
    tick(s, 1);
    expect(s.cause).toBe("train");
  });

  it("collects on a roof and leaves the train intact", () => {
    const s = course();
    put(s, "train");
    put(s, "token", TRAIN_H + 0.8);
    s.y = TRAIN_H;
    tick(s, 10);
    expect(s.solo?.tokens).toBe(1);
    expect(s.onTrain).toBe(true);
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

  it("doubles travel and points without advancing the survival clock twice", () => {
    const turbo = course(),
      normal = course();
    turbo.solo!.events = { seed: 2, kind: "turbo", end: 8, next: 22 };
    tick(turbo, 60);
    tick(normal, 60);
    expect(turbo.time).toBeCloseTo(1);
    expect(turbo.distance).toBeCloseTo(normal.distance * 2);
    expect(turbo.solo!.points).toBeCloseTo(2);
  });
});
