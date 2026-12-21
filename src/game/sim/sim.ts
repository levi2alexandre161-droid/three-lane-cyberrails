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
const MAX_APPROACH = 14;
export const BARRIER_POOL = 14;

export type EntityKind = "train" | "barrier" | "bar" | "coin";
export type DeathCause = "coin" | "train" | "obstacle";
export type Action = "left" | "right" | "jump" | "slide";

export interface Entity {
  id: number;
  kind: EntityKind;
  lane: number; // 0..2
  z: number; // centre
  len: number; // size along z
  vz: number; // own world velocity (0 = parked, positive = oncoming)
  variant: number;
  contacted?: boolean;
  coinLine?: number | undefined;
  y?: number;
  ramp?: number; // horizontal length ahead of the train nose
}

interface SoloState {
  roof: boolean;
  slope: number;
  follow: number[];
  classicLeft: number;
  infill?: { at: number; lane: number };
}

export interface SimState {
  solo?: SoloState;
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
  nextTrainMoving: boolean | null;
  dizzyUntil: number;
  boostUntil: number;
  // Predicted occupancy at the player, including moving trains.
  windows: { a: number; b: number; lanes: number[]; barrierIds?: number[] }[];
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
    nextTrainMoving: null,
    dizzyUntil: 0,
    boostUntil: 0,
    windows: [],
    dead: false,
    cause: null,
    seed: seed >>> 0 || 1,
  };
}

export function createSoloSim(seed: number, speedMul = 1): SimState {
  return { ...createSim(seed, speedMul), solo: { roof: false, slope: 0, follow: [], classicLeft: 0 } };
}

function rand(s: SimState): number {
  // mulberry32
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function grounded(s: SimState) {
  return s.y <= 0.001 || !!(s.solo?.roof || s.solo?.slope);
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
    } else if (grounded(s)) {
      if (s.solo) {
        s.solo.roof = false;
        s.solo.slope = 0;
      }
      s.vy = JUMP_V;
      s.slideT = 0;
    }
  } else if (a === "slide") {
    if (!grounded(s)) s.vy = FAST_FALL_V;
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
): Entity {
  const entity = {
    id: s.nextId++,
    kind,
    lane,
    z,
    len,
    vz,
    coinLine,
    variant: Math.floor(rand(s) * 3),
  };
  s.entities.push(entity);
  return entity;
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

// Original cycle, shared with duels. Solo also reserves space for complete formations.
function classicSpacing(s: SimState) {
  return Math.max(11, 20 - s.time * 0.08);
}

function spawnClassic(s: SimState) {
  s.nextSpawnAt += classicSpacing(s);
  if (rand(s) < 0.55 && spawnTrains(s)) s.lastFullCoinsAt = -Infinity;
  else spawnSoftRow(s);
}

function spawnSolo(s: SimState, solo: SoloState) {
  // A row can need three slots of either barrier type. Never spawn invisible hazards.
  let low = 0;
  let high = 0;
  for (const e of s.entities) {
    if (e.kind === "barrier") low++;
    if (e.kind === "bar") high++;
  }
  if (Math.max(low, high) > BARRIER_POOL - LANES.length) {
    s.nextSpawnAt = s.distance + 1;
    return;
  }
  const first = s.entities.length;
  const eta = arrival(s, -SPAWN_Z, 0);
  const speed = Math.min(MAX_SPEED, BASE_SPEED + ACCEL * (eta + 1)) * s.speedMul;
  s.windows = s.windows.filter((w) => w.b > s.time - TRAIN_MARGIN - 0.05);
  const special =
    solo.follow.length > 0 ||
    (solo.classicLeft === 0 && availableWindow(s, -SPAWN_Z - COIN_R, -SPAWN_Z) !== null);
  if (special) {
    spawnFormation(s, solo, eta, Math.min(MAX_SPEED, BASE_SPEED + ACCEL * eta) * s.speedMul);
    solo.classicLeft = 2;
    s.lastFullCoinsAt = -Infinity;
  } else {
    if (solo.classicLeft) solo.classicLeft--;
    spawnClassic(s);
  }

  // An empty roll must not cost an entire interval. Retry the original soft
  // generator, with a bounded fallback to a single avoidable trio.
  for (let retry = 0; retry < 2 && first === s.entities.length; retry++) spawnSoftRow(s);
  if (first === s.entities.length) addCoinLine(s, Math.floor(rand(s) * 3), SPAWN_Z);

  let depth = 0;
  let tailClearance = 0;
  let blocked = 0;
  let approaching = 0;
  let exit = eta;
  for (let i = first; i < s.entities.length; i++) {
    const e = s.entities[i]!;
    blocked |= 1 << e.lane;
    const back = -e.z + e.len / 2;
    const leaves = arrival(s, back + PLAYER_HALF_D, e.vz);
    exit = Math.max(exit, leaves);
    depth = Math.max(depth, back + SPAWN_Z - e.vz * (leaves - s.time));
    if (e.vz > 0) {
      approaching |= 1 << e.lane;
      // A following train must never materialize in front of an approaching one.
      const clear = arrival(s, back + SPAWN_Z, e.vz);
      tailClearance = Math.max(tailClearance, back + SPAWN_Z - e.vz * (clear - s.time));
    }
  }
  if (special) s.windows.push({ a: eta, b: exit, lanes: [] });
  // A full jump after a forced dodge, a lane change after an open row.
  const oneLane = blocked === 1 || blocked === 2 || blocked === 4;
  const reaction = blocked === 7 || solo.follow.length ? 0.84 : oneLane ? 0.28 : 0.38;
  // Leave enough distance that even the fastest oncoming train cannot catch
  // this row before the row is recycled behind the camera.
  const clearance = (DESPAWN_Z * MAX_APPROACH) / (speed + MAX_APPROACH) + 0.5;
  const gap = Math.max(speed * reaction + 2 * PLAYER_HALF_D, clearance);
  const interval = Math.max(classicSpacing(s), tailClearance + 1, depth + gap);
  s.nextSpawnAt = Math.max(s.nextSpawnAt, s.distance + interval);

  // Use a free rail for a classic trio while the train traverses the spawn plane.
  if (approaching && interval - depth > speed * 1.65 + 4) {
    const free = [0, 1, 2].filter((lane) => !(approaching & (1 << lane)));
    const lane = free[Math.floor(rand(s) * free.length)]!;
    solo.infill = { at: s.distance + (interval + depth) / 2 - COIN_SPACING, lane };
  }
}

function spawnFormation(s: SimState, solo: SoloState, eta: number, crossingSpeed: number) {
  const rolls = LANES.map(() => rand(s));
  const lines = rolls.filter((r) => r < 0.3).length;
  const pick = rand(s);
  const lane = Math.floor(rand(s) * 3);
  const others = [0, 1, 2].filter((i) => i !== lane);
  function barrier(i: number, high = false, offset = 0) {
    add(s, high ? "bar" : "barrier", i, SPAWN_Z - offset - 0.2, 0.4);
  }
  function coins(i: number, offset = 0, arc = false) {
    const line = s.nextId;
    for (let j = 0; j < 3; j++) {
      const z = SPAWN_Z - offset - COIN_R - j * COIN_SPACING;
      const coin = add(s, "coin", i, z, 2 * COIN_R, 0, line);
      if (arc) {
        const dt = ((j - 1) * COIN_SPACING) / crossingSpeed;
        coin.y = COIN_Y + JUMP_V ** 2 / (2 * GRAVITY) - GRAVITY * dt ** 2 / 2;
      }
    }
  }
  function trains(lanes: number[], pairedJump = false) {
    let len = 10 + 3 * Math.floor(rand(s) * 3);
    const vz = rand(s) < 0.8 ? 0 : 5 + rand(s) * 9;
    // Reserve the ramp inside this wave. Keep pairs level for lateral jumps.
    const ramp = !vz && (s.seed >>> 0) % 5 < 2 ? Math.max(9, crossingSpeed * 0.38) : 0;
    if (ramp && lanes.length === 2) len = Math.max(len, crossingSpeed * 0.96);
    const lead = ramp + vz * (eta - s.time);
    for (const i of lanes) {
      const train = add(s, "train", i, SPAWN_Z - lead - len / 2, len, vz);
      if (ramp) train.ramp = ramp;
    }
    // A short gap inside a train-only formation fits the existing jump arc.
    if (pairedJump && ramp && lanes.length === 1) {
      const back = lead + len + crossingSpeed * 0.42;
      add(s, "train", lanes[0]!, SPAWN_Z - back - 8, 16);
    }
    return ramp;
  }

  if (solo.follow.length) {
    trains([solo.follow.shift()!]);
  } else if (lines === 2 && pick < 0.25) { // M1
    trains([1]);
    coins(0);
    coins(2);
  } else if (lines === 1 && pick < 0.2) { // M2
    coins(lane, 0, true);
    add(s, "barrier", lane, SPAWN_Z - COIN_R - COIN_SPACING, 0.4);
  } else if (lines === 1 && pick < 0.4) { // T2
    trains([0, 2]);
    coins(1);
  } else if (!lines && pick < 0.1) { // T1
    trains([1]);
  } else if (!lines && pick < 0.2) { // T3
    trains(rand(s) < 0.5 ? [0, 1] : [1, 2]);
  } else if (!lines && pick < 0.3) { // T4
    trains([lane]);
    if (lane === 0 || (lane === 1 && rand(s) < 0.5)) others.reverse();
    solo.follow = others.slice(0, rand(s) < 0.5 ? 1 : 2);
  } else if (!lines && pick < 0.4) { // C1
    const ramp = trains(others);
    barrier(lane, false, ramp);
  } else if (lines === 2 && pick < 0.5) { // C2
    for (let i = 0; i < 3; i++) barrier(i);
    for (const i of others) coins(i, 1.5);
  } else if (!lines && pick < 0.5) { // C3
    barrier(lane);
    solo.follow = [lane];
  } else if (!lines && pick < 0.8) {
    trains(rand(s) < 0.4 ? others : [lane], true);
  } else {
    rolls.forEach((r, i) => {
      if (r < 0.3) coins(i);
      else if (r < 0.62) barrier(i, r >= 0.48);
    });
  }
}

function addCoinLine(s: SimState, lane: number, z: number) {
  const coinLine = s.nextId;
  for (let i = 0; i < 3; i++) {
    add(s, "coin", lane, z - i * COIN_SPACING, COIN_R * 2, 0, coinLine);
  }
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
  const barrierIds: number[] = [];
  rolls.forEach((r, lane) => {
    if (r < 0.3) {
      addCoinLine(s, lane, z);
    } else if (
      window &&
      r < 0.62 &&
      !s.entities.some(
        (e) => e.kind === "train" && e.lane === lane && Math.abs(e.z - z) <= e.len / 2 + 0.2,
      )
    ) {
      barrierIds.push(s.nextId);
      add(s, r < 0.48 ? "barrier" : "bar", lane, z, 0.4);
    }
  });
  if (coinLanes || barrierIds.length) {
    s.lastFullCoinsAt = coinLanes === LANES.length ? s.distance + offset : -Infinity;
  }
  if (window && barrierIds.length) s.windows.push({ ...window, lanes: [], barrierIds });
  if (coinLanes === LANES.length) {
    s.windows.push({
      a: arrival(s, -z - COIN_R - PLAYER_HALF_D, 0),
      b: arrival(s, -z + 2 * COIN_SPACING + COIN_R + PLAYER_HALF_D, 0),
      lanes: [],
    });
  }
}

// The track scrolls equally for every object. Only the train's own travel closes this gap.
function nearestBarrier(s: SimState, lane: number, front: number) {
  let barrier: Entity | undefined;
  let gap = Infinity;
  for (const e of s.entities) {
    if (e.lane !== lane || (e.kind !== "barrier" && e.kind !== "bar")) continue;
    const distance = e.z - e.len / 2 - front;
    if (distance >= -1e-8 && distance < gap) {
      gap = Math.max(0, distance);
      barrier = e;
    }
  }
  return { gap, barrier };
}

function spawnTrains(s: SimState): boolean {
  const len = [10, 13, 16][Math.floor(rand(s) * 3)] ?? 13;
  // Keep the roll if spacing rejects a spawn, so retries don't favor parked trains.
  s.nextTrainMoving ??= rand(s) >= 0.8;
  const vz = s.nextTrainMoving ? 5 + rand(s) * 9 : 0;
  const front = s.solo && vz ? SPAWN_Z - vz * (arrival(s, -SPAWN_Z, 0) - s.time) : SPAWN_Z;
  const z = front - len / 2;
  const enter = arrival(s, -front - PLAYER_HALF_D, vz);
  const exit = arrival(s, -front + len + PLAYER_HALF_D, vz);
  const free = [0, 1, 2].filter(
    (lane) =>
      !s.windows.some((w) => w.a > enter && w.lanes.includes(lane)) &&
      !s.entities.some(
        (e) => e.lane === lane && e.kind !== "coin" && Math.abs(e.z - z) < (len + e.len) / 2,
      ),
  );
  if (free.length === 0) return false;
  const first = free[Math.floor(rand(s) * free.length)] ?? 0;
  const others = free.filter((l) => l !== first);
  const second = others[Math.floor(rand(s) * others.length)] ?? first;
  const pair = others.length > 0 && rand(s) < 0.4;
  // Never more than MAX_ABREAST trains side by side, anywhere on the track and at any moment.
  const options = [...(pair ? [[first, second]] : []), [first], ...others.map((l) => [l])];
  for (const lanes of options) {
    // Reserve the full passage of the group, including any train pinned to a barrier.
    let end = exit;
    const stops: number[] = [];
    for (const lane of lanes) {
      const { gap, barrier } = nearestBarrier(s, lane, front);
      if (!barrier || gap > vz * (exit - s.time)) continue;
      end = Math.max(end, arrival(s, -front - gap + len + PLAYER_HALF_D, 0));
      stops.push(barrier.id);
    }
    const margin = TRAIN_MARGIN + 2 / 60;
    const conflict = s.windows.some((w) => {
      if (w.barrierIds?.some((id) => stops.includes(id))) return false;
      return enter < w.b + margin && end > w.a - margin;
    });
    if (conflict || !abreastOk(s, lanes, z, len, vz)) continue;
    s.nextTrainMoving = null;
    for (const lane of lanes) add(s, "train", lane, z, len, vz);
    s.windows.push({ a: enter, b: end, lanes });
    return true;
  }
  return false;
}

function abreastOk(s: SimState, lanes: number[], z: number, len: number, vz: number): boolean {
  const all = [
    ...s.entities.filter((e) => e.kind === "train"),
    ...lanes.map((lane) => ({ lane, z, len, vz })),
  ];
  if (all.length <= MAX_ABREAST) return true;
  const gaps = all.map((t) => nearestBarrier(s, t.lane, t.z + t.len / 2).gap);
  const STEP = 0.05;
  const life = (DESPAWN_Z - (z - len / 2)) / s.speed;
  for (let tau = 0; tau <= life; tau += STEP) {
    const live = all
      .map((t, i) => ({
        lane: t.lane,
        len: t.len,
        z: t.z + s.speed * tau + Math.min(t.vz * tau, gaps[i]!),
      }))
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

function sweepLegacyRows(s: SimState) {
  s.windows = s.windows.filter((w) => w.b > s.time - TRAIN_MARGIN - 0.05);
  // Sweep whole coin lines so a passing train cannot leave isolated coins behind.
  const trains = s.entities.filter((e) => e.kind === "train");
  if (trains.length > 0) {
    const swept = new Set<number>();
    for (const e of s.entities) {
      if (e.kind !== "coin") continue;
      if (
        trains.some((t) => t.lane === e.lane && Math.abs(t.z - e.z) < (t.len + e.len) / 2 + 0.5)
      ) {
        swept.add(e.coinLine ?? e.id);
      }
    }
    if (swept.size) s.entities = s.entities.filter((e) => !swept.has(e.coinLine ?? e.id));
  }
}

function overlaps(s: SimState, e: Entity): boolean {
  const ex = LANES[e.lane] ?? 0;
  const halfW = e.kind === "coin" ? COIN_R : OBSTACLE_HALF_W;
  if (Math.abs(s.x - ex) > halfW + PLAYER_HALF_W) return false;
  return Math.abs(e.z) <= e.len / 2 + PLAYER_HALF_D;
}

function hits(s: SimState, e: Entity): boolean {
  if (!overlaps(s, e)) return false;
  const bottom = s.y;
  const top = s.y + (s.slideT > 0 && s.y <= 0.001 ? SLIDE_H : PLAYER_H);
  if (e.kind === "train") return bottom < TRAIN_H;
  if (e.kind === "barrier") return bottom < BARRIER_H;
  if (e.kind === "bar") return top > BAR_BOTTOM;
  const y = e.y ?? COIN_Y;
  return bottom < y + COIN_R && top > y - COIN_R;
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

  // Move in track coordinates first. The common scroll then keeps a stopped train
  // flush against the back of the nearest barrier, even on a long frame.
  for (const train of s.entities) {
    if (train.kind !== "train" || train.vz <= 0) continue;
    const front = train.z + train.len / 2;
    const { gap } = nearestBarrier(s, train.lane, front);
    const travel = train.vz * dt;
    train.z += Math.min(travel, gap);
    if (travel >= gap) train.vz = 0;
  }
  for (const e of s.entities) e.z += s.speed * dt;
  s.entities = s.entities.filter((e) => e.z - e.len / 2 < DESPAWN_Z);
  if (!s.solo) {
    sweepLegacyRows(s);
  } else {
    s.solo.roof = false;
    s.solo.slope = 0;
    for (const train of s.entities) {
      if (train.kind !== "train") continue;
      const front = train.z + train.len / 2;
      const ramp = train.ramp ?? 0;
      if (front > train.len + PLAYER_HALF_D || front < -Math.max(ramp, PLAYER_HALF_D)) continue;
      const center = LANES[train.lane]!;
      if (Math.abs(s.x - center) > OBSTACLE_HALF_W + PLAYER_HALF_W) continue;
      const climbing = front < -PLAYER_HALF_D;
      const slope = ramp ? TRAIN_H / (ramp - PLAYER_HALF_D) : 0;
      const height = climbing ? (front + ramp) * slope : TRAIN_H;
      if (s.y > height) continue;
      // Compare the feet to the previous surface, even if a fast ramp overtakes a jump.
      const previous = ramp ? Math.min(TRAIN_H, (front + ramp - s.speed * dt) * slope) : TRAIN_H;
      if (oldY + 1e-6 < previous) {
        if (climbing && Math.abs(oldX - center) > OBSTACLE_HALF_W + PLAYER_HALF_W) s.x = oldX;
        continue;
      }
      s.y = height;
      s.vy = 0;
      s.solo.roof = !climbing;
      s.solo.slope = climbing ? slope : 0;
      break;
    }
  }
  if (s.slideT > 0 && grounded(s)) s.slideT = Math.max(0, s.slideT - dt);

  if (s.solo?.infill && s.distance >= s.solo.infill.at) {
    addCoinLine(s, s.solo.infill.lane, SPAWN_Z);
    delete s.solo.infill;
  }
  if (s.solo && s.distance >= s.nextSpawnAt) {
    spawnSolo(s, s.solo);
  } else if (s.distance >= s.nextSpawnAt) {
    spawnClassic(s);
  }

  for (const e of s.entities) {
    if (!hits(s, e)) continue;
    if (e.kind === "train") {
      const center = LANES[e.lane] ?? 0;
      const alreadyAlongside = e.z - (s.speed + e.vz) * dt >= -e.len / 2 - PLAYER_HALF_D;
      if (alreadyAlongside && Math.abs(oldX - center) > OBSTACLE_HALF_W + PLAYER_HALF_W) {
        s.x = oldX;
        // Keep a rising side jump against the wall until the feet clear the roof.
        if (s.solo && s.vy > 0) continue;
        s.lane = e.lane + Math.sign(oldX - center);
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
