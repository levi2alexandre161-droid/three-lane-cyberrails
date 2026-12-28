import { afterEach, expect, test } from "vitest";
import { clockReading, defaultLayout, hudBox, hudRect, readHudLayout, saveHudLayout } from "../game/solo-hud-layout";

afterEach(() => localStorage.clear());

test("clock separates decimals from seconds and gives stopped time priority", () => {
  expect(clockReading(0, false)).toEqual({ whole: "0", decimal: ".00", state: "ready" });
  expect(clockReading(54.389, false)).toEqual({ whole: "54", decimal: ".38", state: "live" });
  expect(clockReading(54.38, true)).toEqual({ whole: "54", decimal: ".38", state: "frozen" });
});

test.each([
  [59.99, "59", ".99"],
  [60, "01:00", ".00"],
  [80.2, "01:20", ".20"],
  [3599.99, "59:59", ".99"],
  [3600, "1:00:00", ".00"],
  [3725.06, "1:02:05", ".06"],
  [360005.01, "100:00:05", ".01"],
])("clock formats elapsed time across boundaries (%s seconds)", (duration, whole, decimal) => {
  expect(clockReading(duration, true)).toEqual({ whole, decimal, state: "frozen" });
});

test("saved stretched layouts remain on screen after rotation", () => {
  const base = { width: 132, height: 42 };
  const landscape = { width: 628, height: 320 };
  const portrait = { width: 320, height: 628 };
  const clock = hudBox({ x: 999, y: 999, width: 200, height: 50 }, base, landscape);
  saveHudLayout({ ...defaultLayout, clock, opacity: 0.65, photoX: 80 });
  expect(readHudLayout()).toMatchObject({ clock, opacity: 0.65, photoX: 80 });
  const rect = hudRect(readHudLayout().clock, base, portrait, 0);
  expect(rect.x + rect.width).toBe(portrait.width);
  expect(rect.y + rect.height).toBe(portrait.height);
  expect(rect.width / rect.height).toBe(4);
});

test("removing a photo does not bring back a legacy clock photo", () => {
  const legacyPhoto = "data:image/jpeg;base64,AAAA";
  expect(readHudLayout(legacyPhoto).photo).toBe(legacyPhoto);
  saveHudLayout(defaultLayout);
  expect(readHudLayout(legacyPhoto).photo).toBeUndefined();
});
