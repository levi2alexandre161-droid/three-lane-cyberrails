// Pure game rules: no React, no three.js. The scene only draws this state.
// The player stays at z = 0 and runs toward -z; everything else moves toward +z.

export const LANE_W = 2.3;
export const LANES = [-LANE_W, 0, LANE_W] as const;
export const BASE_SPEED = 14;
export const MAX_SPEED = 30;
export const ACCEL = 0.16; // m/s gained per second survived
export const LANE_SWITCH_SPEED = 15;
export const JUMP_V = 11;
export const GRAVITY = 30;
export const FAST_FALL_V = -20;
export const SLIDE_TIME = 0.7;
export const PLAYER_H = 1.7;
export const SLIDE_H = 0.7;
export const PLAYER_HALF_W = 0.35;
export const PLAYER_HALF_D = 0.3;
export const SPAWN_Z = -110;
export const DESPAWN_Z = 30;
export const TRAIN_MARGIN = 1; // minimum clear seconds between obstacle groups
export const MAX_ABREAST = 2; // trains allowed side by side at any point of the track
export const TRAIN_H = 3.1;
export const BARRIER_H = 0.95;
export const BAR_BOTTOM = 1.1;
export const COIN_Y = 0.8;
export const COIN_R = 0.35;
const DIZZY_DURATION = 3;
const BOOST_WINDOW = 0.2;
const OBSTACLE_HALF_W = 0.95;
const COIN_SPACING = 1.6;

export type EntityKind = "train" | "barrier" | "bar" | "coin";
export type DeathCause = "coin" | "train" | "obstacle";
export type Action = "left" | "right" | "jump" | "slide";

export interface Entity {
  id: number;
  kind: EntityKind;
  lane: number; // 0..2
  z: number; // centre
  len: number; // size along z
  vz: number; // own world velocity (+ = toward the player, - = running away)
  variant: number;
  contacted?: boolean;
  coinLine?: number | undefined;
}

export interface SimState {
  time: number; // seconds survived
  speed: number;
  speedMul: number;
  distance: number;
  lane: number;
  x: number;
  y: number;
  vy: number;
  slideT: number;
  entities: Entity[];
  nextId: number;
  nextSpawnAt: number; // distance at which the next row spawns
  lastFullCoinsAt: number;
  dizzyUntil: number;
  boostUntil: number;
  // Predicted occupancy at the player, including moving trains.
  windows: { a: number; b: number; lanes: number[] }[];
  dead: boolean;
  cause: DeathCause | null;
  seed: number;
}

export function createSim(seed = 1, speedMul = 1): SimState {
  return {
    time: 0,
    speed: BASE_SPEED * speedMul,
    speedMul,
    distance: 0,
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    slideT: 0,
    entities: [],
    nextId: 1,
    nextSpawnAt: 30,
    lastFullCoinsAt: -Infinity,
    dizzyUntil: 0,
    boostUntil: 0,
    windows: [],
    dead: false,
    cause: null,
    seed: seed >>> 0 || 1,
  };
}

function rand(s: SimState): number {
  // mulberry32
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function applyAction(s: SimState, a: Action): void {
  if (s.dead) return;
  if (a === "left") s.lane = Math.max(0, s.lane - 1);
  else if (a === "right") s.lane = Math.min(2, s.lane + 1);
  else if (a === "jump") {
    if (s.boostUntil > 0 && s.time <= s.boostUntil + 1e-9) {
      s.boostUntil = 0;
      s.vy = JUMP_V * 1.25;
      s.slideT = 0;
    } else if (s.y <= 0.001) {
      s.vy = JUMP_V;
      s.slideT = 0;
    }
  } else if (a === "slide") {
    if (s.y > 0.001) s.vy = FAST_FALL_V;
    s.slideT = SLIDE_TIME;
  }
}

function add(
  s: SimState,
  kind: EntityKind,
  lane: number,
  z: number,
  len: number,
  vz = 0,
  coinLine?: number,
): void {
  s.entities.push({
    id: s.nextId++,
    kind,
    lane,
    z,
    len,
    vz,
    coinLine,
    variant: Math.floor(rand(s) * 3),
  });
}

// Solve distance = v*t + a*t²/2, then coast at the map's speed cap.
function arrival(s: SimState, distance: number, vz: number): number {
  const acceleration = ACCEL * s.speedMul;
  const speed = s.speed + vz;
  const cap = MAX_SPEED * s.speedMul + vz;
  const rampTime = (cap - speed) / acceleration;
  const rampDistance = ((speed + cap) * rampTime) / 2;
  if (distance >= rampDistance) return s.time + rampTime + (distance - rampDistance) / cap;
  return s.time + (2 * distance) / (speed + Math.sqrt(speed * speed + 2 * acceleration * distance));
}

function availableWindow(s: SimState, front: number, back: number, vz = 0) {
  const a = arrival(s, front - PLAYER_HALF_D, vz);
  const b = arrival(s, back + PLAYER_HALF_D, vz);
  // Allow two simulation ticks for rounding at the boundaries.
  const margin = TRAIN_MARGIN + 2 / 60;
  if (s.windows.some((w) => a < w.b + margin && b > w.a - margin)) return null;
  return { a, b };
}

function spawnSoftRow(s: SimState): void {
  // Each track rolls independently, as in the original generator.
  const rolls = LANES.map(() => rand(s));
  const coinLanes = rolls.filter((r) => r < 0.3).length;
  let offset = 0;
  if (coinLanes && Number.isFinite(s.lastFullCoinsAt)) {
    // Give the player a full jump cycle plus time to land and jump again.
    const eta = arrival(s, -SPAWN_Z, 0);
    const speed = Math.min(MAX_SPEED, BASE_SPEED + ACCEL * (eta + 1)) * s.speedMul;
    const gap = s.distance - s.lastFullCoinsAt;
    offset = Math.max(speed * 0.15, speed - gap);
    s.nextSpawnAt += offset;
  }
  const z = SPAWN_Z - offset;

  // Obstacles keep their safety margin. Ordinary coin lines follow the original cadence.
  const window = availableWindow(s, -z - 0.2, -z + 0.2);
  let hasBarrier = false;
  rolls.forEach((r, lane) => {
    if (r < 0.3) {
      const coinLine = s.nextId;
      for (let i = 0; i < 3; i++) {
        add(s, "coin", lane, z - i * COIN_SPACING, COIN_R * 2, 0, coinLine);
      }
    } else if (window && r < 0.62) {
      add(s, r < 0.48 ? "barrier" : "bar", lane, z, 0.4);
      hasBarrier = true;
    }
  });
  if (coinLanes || hasBarrier) {
    s.lastFullCoinsAt = coinLanes === LANES.length ? s.distance + offset : -Infinity;
  }
  if (window && hasBarrier) s.windows.push({ ...window, lanes: [] });
  if (coinLanes === LANES.length) {
    s.windows.push({
      a: arrival(s, -z - COIN_R - PLAYER_HALF_D, 0),
      b: arrival(s, -z + 2 * COIN_SPACING + COIN_R + PLAYER_HALF_D, 0),
      lanes: [],
    });
  }
}

function spawnTrains(s: SimState): boolean {
  const len = [10, 13, 16][Math.floor(rand(s) * 3)] ?? 13;
  const r = rand(s);
  const vz = r < 0.3 ? 0 : r < 0.72 ? 5 + rand(s) * 9 : -s.speed * (0.3 + rand(s) * 0.25);
  const z = SPAWN_Z - len / 2;
  const window = availableWindow(s, -SPAWN_Z, -SPAWN_Z + len, vz);
  if (!window) return false;
  // A faster train must not overtake a slower train on the same track.
  const taken = new Set<number>();
  for (const w of s.windows) {
    if (w.a > window.a) for (const lane of w.lanes) taken.add(lane);
  }
  const free = [0, 1, 2].filter((l) => !taken.has(l));
  if (free.length === 0) return false;
  const first = free[Math.floor(rand(s) * free.length)] ?? 0;
  const others = free.filter((l) => l !== first);
  const second = others[Math.floor(rand(s) * others.length)] ?? first;
  const pair = others.length > 0 && rand(s) < 0.4;
  // Never more than MAX_ABREAST trains side by side, anywhere on the track and at any moment.
  const options = [...(pair ? [[first, second]] : []), [first], ...others.map((l) => [l])];
  const lanes = options.find((o) => abreastOk(s, o, z, len, vz));
  if (!lanes) return false;
  for (const lane of lanes) add(s, "train", lane, z, len, vz);
  s.windows.push({ ...window, lanes });
  return true;
}

// Plays the trains forward (they keep their speed, so their gaps are exact) and checks that
// no train ever has trains alongside it on more than MAX_ABREAST lanes, itself included.
function abreastOk(s: SimState, lanes: number[], z: number, len: number, vz: number): boolean {
  const all = [
    ...s.entities.filter((e) => e.kind === "train"),
    ...lanes.map((lane) => ({ lane, z, len, vz })),
  ];
  if (all.length <= MAX_ABREAST) return true;
  const STEP = 0.05;
  const life = (DESPAWN_Z - (z - len / 2)) / (s.speed + vz);
  for (let tau = 0; tau <= life; tau += STEP) {
    const live = all
      .map((t) => ({ lane: t.lane, len: t.len, z: t.z + (s.speed + t.vz) * tau }))
      .filter((t) => t.z - t.len / 2 < DESPAWN_Z);
    for (const t of live) {
      const seen = new Set<number>();
      for (const o of live) {
        if (Math.abs(o.z - t.z) < (o.len + t.len) / 2 + 2.6) seen.add(o.lane);
      }
      if (seen.size > MAX_ABREAST) return false;
    }
  }
  return true;
}

function hits(s: SimState, e: Entity): boolean {
  const ex = LANES[e.lane] ?? 0;
  const halfW = e.kind === "coin" ? COIN_R : OBSTACLE_HALF_W;
  if (Math.abs(s.x - ex) > halfW + PLAYER_HALF_W) return false;
  if (Math.abs(e.z) > e.len / 2 + PLAYER_HALF_D) return false;
  const bottom = s.y;
  const top = s.y + (s.slideT > 0 && s.y <= 0.001 ? SLIDE_H : PLAYER_H);
  if (e.kind === "train") return bottom < TRAIN_H;
  if (e.kind === "barrier") return bottom < BARRIER_H;
  if (e.kind === "bar") return top > BAR_BOTTOM;
  return bottom < COIN_Y + COIN_R && top > COIN_Y - COIN_R;
}

export function step(s: SimState, dtRaw: number): void {
  // At 1.6x a long frame can skip an entire barrier.
  const elapsed = Math.min(dtRaw, 0.05);
  const ticks = Math.ceil(elapsed * 60);
  for (let i = 0; i < ticks && !s.dead; i++) advance(s, elapsed / ticks);
}

function advance(s: SimState, dt: number): void {
  const oldX = s.x;
  const oldY = s.y;
  const diving = s.slideT > 0 && s.vy < 0;
  s.time += dt;
  if (s.boostUntil && s.time > s.boostUntil + 1e-9) {
    s.dizzyUntil = s.boostUntil + DIZZY_DURATION;
    s.boostUntil = 0;
  }
  s.speed = Math.min(MAX_SPEED, BASE_SPEED + ACCEL * s.time) * s.speedMul;
  s.distance += s.speed * dt;

  // player
  const tx = LANES[s.lane] ?? 0;
  const dx = tx - s.x;
  const maxStep = LANE_SWITCH_SPEED * dt;
  s.x += Math.abs(dx) <= maxStep ? dx : Math.sign(dx) * maxStep;
  if (s.y > 0 || s.vy > 0) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      s.y = 0;
      s.vy = 0;
    }
  }
  if (s.slideT > 0 && s.y <= 0.001) s.slideT = Math.max(0, s.slideT - dt);

  // world
  for (const e of s.entities) e.z += (s.speed + e.vz) * dt;
  s.entities = s.entities.filter((e) => e.z - e.len / 2 < DESPAWN_Z);
  s.windows = s.windows.filter((w) => w.b > s.time - TRAIN_MARGIN - 0.05);
  // Sweep whole coin lines so a passing train cannot leave isolated coins behind.
  const trains = s.entities.filter((e) => e.kind === "train");
  if (trains.length > 0) {
    const swept = new Set<number>();
    for (const e of s.entities) {
      if (e.kind === "train") continue;
      if (
        trains.some((t) => t.lane === e.lane && Math.abs(t.z - e.z) < (t.len + e.len) / 2 + 0.5)
      ) {
        swept.add(e.coinLine ?? e.id);
      }
    }
    if (swept.size) s.entities = s.entities.filter((e) => !swept.has(e.coinLine ?? e.id));
  }

  if (s.distance >= s.nextSpawnAt) {
    s.nextSpawnAt += Math.max(11, 20 - s.time * 0.08);
    if (rand(s) < 0.55 && spawnTrains(s)) s.lastFullCoinsAt = -Infinity;
    else spawnSoftRow(s);
  }

  for (const e of s.entities) {
    if (!hits(s, e)) continue;
    if (e.kind === "train") {
      const center = LANES[e.lane] ?? 0;
      const alreadyAlongside = e.z - (s.speed + e.vz) * dt >= -e.len / 2 - PLAYER_HALF_D;
      if (alreadyAlongside && Math.abs(oldX - center) > OBSTACLE_HALF_W + PLAYER_HALF_W) {
        s.lane = e.lane + Math.sign(oldX - center);
        s.x = oldX;
        if (e.contacted) continue;
      } else {
        s.dead = true;
        s.cause = "train";
        return;
      }
    } else if (e.contacted) continue;

    e.contacted = true;
    if (e.kind === "coin" || s.time + 1e-9 < s.dizzyUntil || s.boostUntil > 0) {
      s.dead = true;
      s.cause = e.kind === "coin" ? "coin" : e.kind === "train" ? "train" : "obstacle";
      return;
    }
    if (e.kind === "barrier" && diving && oldY >= BARRIER_H) {
      s.y = BARRIER_H;
      s.vy = 0;
      s.boostUntil = s.time + BOOST_WINDOW;
    } else {
      s.dizzyUntil = s.time + DIZZY_DURATION;
    }
  }
}
