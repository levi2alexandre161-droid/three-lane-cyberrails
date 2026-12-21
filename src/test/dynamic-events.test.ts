import { describe, expect, it } from "vitest";
import { advanceEvents, createEventClock, eventLabel, mapClimate } from "../game/sim/dynamicEvents";
import { createSim, step } from "../game/sim/sim";

describe("visual event clock", () => {
  it("starts every 35–45 running seconds and lasts 12–15 seconds", () => {
    const clock = createEventClock(91);
    advanceEvents(clock, 0);
    for (let i = 0; i < 50; i++) {
      const start = clock.next;
      expect(start - clock.start).toBeGreaterThanOrEqual(35);
      expect(start - clock.start).toBeLessThanOrEqual(45);
      advanceEvents(clock, start - 0.01);
      expect(clock.kind).toBeNull();
      advanceEvents(clock, start);
      expect(clock.kind).not.toBeNull();
      expect(clock.duration).toBeGreaterThanOrEqual(12);
      expect(clock.duration).toBeLessThanOrEqual(15);
      advanceEvents(clock, start + 1);
      expect(clock.intensity).toBe(1);
      advanceEvents(clock, start + clock.duration);
      expect(clock.kind).toBeNull();
      expect(clock.intensity).toBe(0);
    }
  });
  it("uses an independent deterministic clock and covers all three events", () => {
    const a = createEventClock(77), b = createEventClock(77);
    const kinds = new Set();
    advanceEvents(a, 0); advanceEvents(b, 0);
    for (let i = 0; i < 60; i++) {
      advanceEvents(a, a.next); advanceEvents(b, b.next);
      expect(a).toEqual(b); kinds.add(a.kind);
    }
    expect(kinds).toEqual(new Set(["drones", "express", "weather"]));
  });
  it("freezes when running time does not advance and resets for a new run", () => {
    const clock = createEventClock(7);
    advanceEvents(clock, 0); advanceEvents(clock, clock.next + 2);
    const frozen = { ...clock };
    advanceEvents(clock, clock.start);
    advanceEvents(clock, clock.start + 1);
    const paused = { ...clock };
    for (let i = 0; i < 100; i++) advanceEvents(clock, clock.start + 1);
    expect(clock).toEqual(paused);
    expect(clock.next).toBe(frozen.next);
    Object.assign(clock, createEventClock(8)); advanceEvents(clock, 0);
    expect(clock.kind).toBeNull(); expect(clock.next).toBeGreaterThanOrEqual(35);
  });
  it("matches the existing map themes with Portuguese banners", () => {
    expect(mapClimate("Natal")).toBe("snow");
    expect(mapClimate("Deserto")).toBe("desert");
    expect(mapClimate("Estação Central")).toBe("city");
    expect(eventLabel("weather", "snow")).toBe("❄️ NEVASCA BRILHANTE");
    expect(eventLabel("weather", "desert")).toBe("✨ POEIRA DOURADA");
  });
  it("leaves physics, obstacle and coin generation identical with events enabled", () => {
    const plain = createSim(19), withEvents = createSim(19);
    const clock = createEventClock(19);
    for (let i = 0; i < 15000; i++) {
      step(plain, 1 / 60); step(withEvents, 1 / 60);
      advanceEvents(clock, i / 60);
      expect(withEvents).toEqual(plain);
    }
  });
});