import { describe, expect, it } from "vitest";
import { createEffectPool, EFFECT_CAPACITY, emitSparks } from "../game/scene/effectPool";

describe("bounded visual effects", () => {
  it("reuses the same 48 objects across repeated bursts", () => {
    const pool = createEffectPool();
    const objects = [...pool.sparks];
    for (let i = 0; i < 100; i++) emitSparks(pool, 2, 0.8, 0, true);
    expect(pool.sparks).toHaveLength(EFFECT_CAPACITY);
    pool.sparks.forEach((spark, i) => expect(spark).toBe(objects[i]));
    expect(pool.cursor).toBe(1000 % EFFECT_CAPACITY);
  });
  it("spreads landing sparks and trails slide pairs from the same pool", () => {
    const pool = createEffectPool();
    const first = pool.sparks[0];
    emitSparks(pool, 0, 3.26, 0, false, "land");
    expect(pool.cursor).toBe(12);
    expect(first?.vx).toBeGreaterThan(0);
    expect(pool.sparks[6]?.vx).toBeLessThan(0);
    for (let i = 0; i < 20; i++) emitSparks(pool, 0, 0.06, 0, false, "slide");
    expect(pool.sparks[0]).toBe(first);
    expect(first?.vz).toBeGreaterThan(0);
    expect(first?.x).toBeGreaterThan(0);
    expect(pool.sparks[1]?.x).toBeLessThan(0);
  });

  it("creates a small jump burst and a gold contact burst at their origins", () => {
    const pool = createEffectPool();
    emitSparks(pool, -2.3, 0.1, 0, false);
    expect(pool.sparks.filter((p) => p.age === 0)).toHaveLength(6);
    expect(pool.sparks[0]).toMatchObject({ x: -2.3, y: 0.1, z: 0, gold: false });
    emitSparks(pool, 0, 0.8, 0.4, true);
    expect(pool.sparks.filter((p) => p.age === 0 && p.gold)).toHaveLength(10);
    expect(pool.sparks[6]).toMatchObject({ x: 0, y: 0.8, z: 0.4, gold: true });
  });
});

it.each([0, 0.5, 1])("scales all emissions by %s", (factor) => {
  const pool = createEffectPool(factor);
  emitSparks(pool, 0, 0, 0, false, "land");
  emitSparks(pool, 0, 0, 0, false, "slide");
  emitSparks(pool, 0, 0, 0, true);
  expect(pool.cursor).toBe(24 * factor);
});
