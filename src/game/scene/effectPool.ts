// Visual-only fixed pool. Never writes simulation state or changes collision rules.
export const EFFECT_CAPACITY = 48;
export interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  gold: boolean;
}
export function createEffectPool(factor = 1) {
  return {
    factor,
    cursor: 0,
    slideDelay: 0,
    sparks: Array.from({ length: EFFECT_CAPACITY }, (): Spark => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 1,
      life: 0.45,
      gold: false,
    })),
  };
}
export type EffectPool = ReturnType<typeof createEffectPool>;
export function emitSparks(pool: EffectPool, x: number, y: number, z: number, gold: boolean, surface?: "land" | "slide") {
  const slide = surface === "slide";
  const count = pool.factor * (slide ? 2 : surface === "land" ? 12 : gold ? 10 : 6);
  const speed = surface === "land" ? 3.6 : slide ? 1.6 : 0.8;
  for (let i = 0; i < count; i++) {
    const p = pool.sparks[pool.cursor];
    pool.cursor = (pool.cursor + 1) % EFFECT_CAPACITY;
    if (!p) continue;
    const angle = (i * Math.PI * 2) / count;
    p.x = x + (slide ? (i ? -0.2 : 0.2) : 0);
    p.y = y;
    p.z = z;
    p.vx = Math.cos(angle) * speed;
    p.vz = slide ? 7 : Math.sin(angle) * speed;
    p.vy = gold ? 1.2 : 0.65;
    p.age = 0;
    p.life = slide ? 0.22 : gold ? 0.48 : 0.32;
    p.gold = gold;
  }
}
