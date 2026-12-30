import { expect, it } from "vitest";
import { advanceCreatorClock, newCreatorClock, validBoostedClock } from "../../supabase/functions/_shared/runner/creator-clock";
import { runReward } from "../game/sim/reward";

it("credits an hour at 50x after 72 seconds without modifying the simulation time", () => {
  const clock = newCreatorClock();
  clock.rate = 50;
  const real = 72000;
  expect(advanceCreatorClock(clock, real)).toBe(3600000);
  expect(Math.floor(real / 1000 + clock.bonusPoints)).toBe(3600);
  expect(runReward(clock.shownMs)).toBe(36000);
  expect(validBoostedClock(real, clock.shownMs)).toBe(true);
  expect(validBoostedClock(real, clock.shownMs + 1)).toBe(false);
});

it("applies rates prospectively and doesn't count a frozen clock twice", () => {
  const clock = newCreatorClock();
  advanceCreatorClock(clock, 10000);
  clock.rate = 5;
  expect(advanceCreatorClock(clock, 20000)).toBe(60000);
  expect(advanceCreatorClock(clock, 20000)).toBe(60000);
  clock.rate = 1;
  expect(advanceCreatorClock(clock, 21000)).toBe(61000);
  expect(clock.bonusPoints).toBe(40);
  expect(validBoostedClock(0, 1)).toBe(false);
  expect(validBoostedClock(1000, 1000)).toBe(false);
  expect(validBoostedClock(1000, Infinity)).toBe(false);
});
