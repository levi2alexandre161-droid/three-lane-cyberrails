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
export const TRAIN_MARGIN = 0.75; // seconds with every lane train-free between train groups
export const MAX_ABREAST = 2; // trains allowed side by side at any point of the track
export const TRAIN_H = 3.1;
export const BARRIER_H = 0.95;
export const BAR_BOTTOM = 1.1;
export const COIN_Y = 0.8;
export const COIN_R = 0.35;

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
  // when a train group covers z = 0
  trainWindows: { a: number; b: number; lanes: number[] }[];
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
    trainWindows: [],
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
    if (s.y <= 0.001) {
      s.vy = JUMP_V;
      s.slideT = 0;
    }
  } else if (a === "slide") {
    if (s.y > 0.001) s.vy = FAST_FALL_V;
    s.slideT = SLIDE_TIME;
  }
}

function add(s: SimState, kind: EntityKind, lane: number, z: number, len: number, vz = 0): void {
  s.entities.push({ id: s.nextId++, kind, lane, z, len, vz, variant: Math.floor(rand(s) * 3) });
}

function spawnSoftRow(s: SimState): void {
  for (let lane = 0; lane < 3; lane++) {
    const r = rand(s);
    if (r < 0.3) {
      // coin line: touching any of them ends the run
      for (let i = 0; i < 3; i++) add(s, "coin", lane, SPAWN_Z - i * 1.6, COIN_R * 2);
    } else if (r < 0.48) add(s, "barrier", lane, SPAWN_Z, 0.4);
    else if (r < 0.62) add(s, "bar", lane, SPAWN_Z, 0.4);
  }
}

function spawnTrains(s: SimState): boolean {
  const len = [10, 13, 16][Math.floor(rand(s) * 3)] ?? 13;
  const r = rand(s);
  // parked, oncoming, or running the same way as the player (slower, so it is caught up)
  const vz = r < 0.3 ? 0 : r < 0.72 ? 5 + rand(s) * 9 : -s.speed * (0.3 + rand(s) * 0.25);
  const rel = s.speed + vz;
  const z = SPAWN_Z - len / 2;
  const tEnter = s.time + (-(z + len / 2) - 1) / rel;
  const tExit = s.time + (-(z - len / 2) + 1) / rel;
  // Lanes of trains that were spawned earlier but arrive later: sharing one would mean driving through it.
  const taken = new Set<number>();
  for (const w of s.trainWindows) {
    if (tEnter < w.b + TRAIN_MARGIN && tExit > w.a - TRAIN_MARGIN) return false;
    if (w.a > tEnter) for (const l of w.lanes) taken.add(l);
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
  s.trainWindows.push({ a: tEnter, b: tExit, lanes });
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
  const halfW = e.kind === "coin" ? COIN_R : 0.95;
  if (Math.abs(s.x - ex) > halfW + PLAYER_HALF_W) return false;
  if (Math.abs(e.z) > e.len / 2 + PLAYER_HALF_D) return false;
  const bottom = s.y;
  const top = s.y + (s.slideT > 0 && s.y <= 0.001 ? SLIDE_H : PLAYER_H);
  if (e.kind === "train") return bottom < TRAIN_H;
  if (e.kind === "barrier") return bottom < BARRIER_H;
  if (e.kind === "bar") return top > BAR_BOTTOM && bottom < BAR_BOTTOM + 0.5;
  return bottom < COIN_Y + COIN_R && top > COIN_Y - COIN_R;
}

export function step(s: SimState, dtRaw: number): void {
  if (s.dead) return;
  const dt = Math.min(dtRaw, 0.05);
  s.time += dt;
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
  s.trainWindows = s.trainWindows.filter((w) => w.b > s.time - 1);
  // a train sweeps away whatever lies on its track
  const trains = s.entities.filter((e) => e.kind === "train");
  if (trains.length > 0) {
    s.entities = s.entities.filter(
      (e) =>
        e.kind === "train" ||
        !trains.some((t) => t.lane === e.lane && Math.abs(t.z - e.z) < t.len / 2 + e.len / 2 + 0.5),
    );
  }

  // spawning: rows get closer together as the run speeds up
  while (s.distance >= s.nextSpawnAt) {
    const gap = Math.max(11, 20 - s.time * 0.08);
    s.nextSpawnAt += gap;
    if (!(rand(s) < 0.55 && spawnTrains(s))) spawnSoftRow(s);
  }

  for (const e of s.entities) {
    if (hits(s, e)) {
      s.dead = true;
      s.cause = e.kind === "coin" ? "coin" : e.kind === "train" ? "train" : "obstacle";
      return;
    }
  }
}
