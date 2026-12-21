import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dailyTracker } from "../game/daily";
import { createSim } from "../game/sim/sim";

describe("daily missions", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-01T02:59:59Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("adds saved runs only once and separates profiles", () => {
    const player = dailyTracker("a");
    const { day } = player.read();
    player.finish(day, 20, "first", 60500);
    player.finish(day, 20, "first", 60500);
    expect(player.read()).toMatchObject({ time: 60.5, gold: 20 });
    player.finish(day, 30, "second", 59500);
    expect(dailyTracker("a").read()).toMatchObject({ time: 120, gold: 50 });
    expect(dailyTracker("b").read()).toMatchObject({ time: 0, gold: 0 });
  });

  it("clears receipts and ignores late callbacks at Brasília midnight", () => {
    const player = dailyTracker("a");
    const { day } = player.read();
    player.save({ ...player.read(), room: "1234", duel: 1, claimed: ["duel"] });
    expect(dailyTracker("a").read().claimed).toEqual(["duel"]);
    vi.advanceTimersByTime(1000);
    player.finish(day, 100, "old", 120000);
    expect(player.read()).toMatchObject({
      day: "2026-08-01",
      duel: 0,
      room: "",
      gold: 0,
      runs: [],
      claimed: [],
    });
  });

  it("keeps guest time separate and flushes partial seconds", () => {
    const guest = dailyTracker();
    const run = createSim(1);
    run.time = 2.5;
    guest.frame(run);
    guest.frame(run);
    run.time = 2.75;
    guest.frame(run, true);
    expect(guest.read().time).toBe(2.75);
    expect(dailyTracker("a").read().time).toBe(0);
  });
});
