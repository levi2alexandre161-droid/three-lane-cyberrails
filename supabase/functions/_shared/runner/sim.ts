import { createSoloEvents, updateSoloEvents } from "./soloEvents.ts";
import { COURSE_LANE_WIDTH, COURSE_TRAIN_HEIGHT, COURSE_VERSION, LOW_DECK, MIXED_SOLO_COURSE_VERSION, ONCOMING_SOLO_COURSE_VERSION, EXPANDED_SOLO_COURSE_VERSION, SPACED_SOLO_COURSE_VERSION, BALANCED_SOLO_COURSE_VERSION, SOLO_COURSE_VERSION, SETPIECES, buildSection, expandedSection, freightDetour, gateLift, liftHeight, nextCourseSection, rebalanceSoloSection, sidingOffset, validSection,
  type Course, type CourseSection, type CourseVersion, type SignalRole, type SoloCourseVersion, type Setpiece } from "./course.ts";

// Pure game rules: no React, no three.js. The scene only draws this state.
// The player stays at z = 0 and runs toward -z; everything else moves toward +z.

export const LANE_W = COURSE_LANE_WIDTH;
export const LANES = [-LANE_W, 0, LANE_W] as const;
export const BASE_SPEED = 14;
export const MAX_SPEED = 30;
export const ACCEL = 0.16; // m/s gained per second survived
const SOLO_ACCEL = 0.145;
export const BALANCED_SOLO_PACE = { initial: 15, maximum: 34, acceleration: 0.17 } as const;
const LEGACY_SOLO_PACE = { initial: BASE_SPEED, maximum: MAX_SPEED, acceleration: SOLO_ACCEL } as const;
const COMPETITIVE_PACE = { initial: BASE_SPEED, maximum: MAX_SPEED, acceleration: ACCEL } as const;
export const LANE_SWITCH_SPEED = 15;
export const JUMP_V = 17.6;
export const GRAVITY = 47;
export const FAST_FALL_V = -34;
export const SLIDE_TIME = 0.7;
export const PLAYER_H = 1.7;
export const SLIDE_H = 0.7;
export const PLAYER_HALF_W = 0.35;
export const PLAYER_HALF_D = 0.3;
export const SPAWN_Z = -110;
export const DESPAWN_Z = 30;
export const TRAIN_MARGIN = 1; // minimum clear seconds between obstacle groups
export const MAX_ABREAST = 2; // trains allowed side by side at any point of the track
export const TRAIN_H = COURSE_TRAIN_HEIGHT;
export const LOW_PLATFORM_H = LOW_DECK;
export const LOW_PLATFORM_LEN = 18;
const TRAIN_LENGTHS = [20, 26, 32];
const SOLO_TRAIN_LENGTH = 36;
// Height scales with the square of launch speed when gravity stays fixed.
const SOLO_JUMP_V = 17.9 * Math.sqrt(0.97 * 0.985);
const SOLO_GRAVITY = 47;
const SOLO_COIN_COUNT = 4;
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

export type EntityKind = "train" | "barrier" | "bar" | "coin" | "token" | "rocket" | "signal";
export type DeathCause = "coin" | "train" | "obstacle";
export type Action = "left" | "right" | "jump" | "slide";
export type SoloCoinMode = "nocoin" | "yescoin";
export const TRAINING_LABELS = { nerdola: "Nerdola", rows: "Três fileiras", "rows-bar": "Três fileiras com barreira", mixed: "Mista", precision: "Precisão" } as const;
export type TrainingMode = keyof typeof TRAINING_LABELS;
const BOARD_DURATION = 12;
const ROCKET_DURATION = 6;
const ROCKET_HEIGHT = 5.4;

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
  wall?: boolean;
  carrier?: Entity | undefined;
  carrierId?: number;
  y?: number | undefined;
  platform?: "blue" | "white-low" | undefined;
  broken?: boolean;
  star?: boolean;
  ramp?: number | undefined; // horizontal length ahead of the train nose
  trainHeight?: number | undefined;
  signalGate?: boolean | undefined;
  jumpableBar?: boolean | undefined;
  airborneCoin?: boolean | undefined;
  railOffset?: number | undefined;
  fromSiding?: number | undefined;
  rampBase?: number | undefined;
  lift?: true | undefined;
  movesVertically?: "opening" | "closing" | undefined;
  signal?: SignalRole | undefined;
  passed?: boolean | undefined;
}

export function entityX(entity: Entity) {
  return (LANES[entity.lane] ?? 0) + (entity.railOffset ?? 0);
}

export function trainHeight(entity: Entity) {
  return entity.platform === "white-low" && !entity.lift ? LOW_PLATFORM_H : entity.trainHeight ?? TRAIN_H;
}

interface SoloState {
  coinMode?: SoloCoinMode;
  generation: SoloCourseVersion;
  immortal: boolean;
  collect: boolean;
  roof: boolean;
  events: ReturnType<typeof createSoloEvents> | null;
  points: number;
  stars: number;
  collected: number;
  tokens: number;
  shieldUntil: number;
  christmas: boolean;
  bursts: number;
  extraSeed: number;
  slope: number;
  follow: number[];
  classicLeft: number;
  nextNerdolaAt?: number;
  nerdolaTraining?: boolean;
  training?: TrainingMode;
  trainingWave?: number;
  mixedWave?: number;
  oncomingWaves?: true;
  expanded?: number;
  spacedRowBarriers?: true;
  firstDetourLane?: number;
  precisionEnd?: number;
  precisionMisses?: number;
  precisionPassed?: number;
  precisionFeedback?: { label:string; clean:boolean; time:number };
  precisionCheckpoints?: { end:number; label:string }[];
  precisionPreviousMisses?: number;
  boardUsed: boolean;
  boardUntil: number;
  rocketUntil: number;
  rocketLaunch?: { at: number; x: number; y: number; z: number; height: number };
  nextRocketAt: number;
  shieldContact?: number | undefined;
  boardContact?: number | undefined;
  infill?: { at: number; lane: number };
  trackVariations?: boolean;
  lastRecovery?: number;
  comboMask?: number;
  comboDeadline?: number;
  lateralBoostUntil?: number;
}

export interface SimState {
  solo?: SoloState;
  course?: Course;
  nearMissAt?: number;
  scenery?: (Setpiece & { at: number })[];
  onTrain: boolean;
  time: number; // seconds survived
  jumpBufferedUntil?: number | undefined;
  noCoinTime?: number; // Solo: first ordinary coin contact, in seconds
  speed: number;
  speedMul: number;
  distance: number;
  lane: number;
  x: number;
  y: number;
  vy: number;
  slideT: number;
  entities: Entity[];
  pool: EntityPool;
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

// Recycled slots are implementation details, not part of a run snapshot.
class EntityPool {
  #slots = Array.from({ length: 192 }, emptyEntity);
  acquire() { return this.#slots.pop() ?? emptyEntity(); }
  release(entity: Entity) { this.#slots.push(entity); }
}

function emptyEntity(): Entity {
  return { id: 0, kind: "coin", lane: 0, z: 0, len: 0, vz: 0, variant: 0 };
}

export function createSim(seed = 1, speedMul = 1, version: CourseVersion = 1): SimState {
  return {
    ...(version === 2 ? { course: { seed: (seed ^ 0xa3b17319) >>> 0, recent: [], section: 0, lastIntensity: 0 } } : {}),
    time: 0,
    onTrain: false,
    speed: BASE_SPEED * speedMul,
    speedMul,
    distance: 0,
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    slideT: 0,
    entities: [],
    pool: new EntityPool(),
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

export function createSoloSim(seed: number, speedMul = 1, events = true, christmas = false, coinMode?: SoloCoinMode, version: SoloCourseVersion = 1): SimState {
  const rebalanced = version >= BALANCED_SOLO_COURSE_VERSION;
  return {
    ...createSim(seed, speedMul, version === 1 ? 1 : COURSE_VERSION),
    ...(rebalanced ? { speed: BALANCED_SOLO_PACE.initial * speedMul } : {}),
    ...(version >= SOLO_COURSE_VERSION ? { nextSpawnAt: 4 * speedMul } : {}),
    solo: {
      generation: version,
      ...(coinMode ? { coinMode } : {}),
      ...(version >= MIXED_SOLO_COURSE_VERSION ? { mixedWave: 0 } : {}),
      ...(version >= ONCOMING_SOLO_COURSE_VERSION ? { oncomingWaves: true } : {}),
      ...(version >= EXPANDED_SOLO_COURSE_VERSION ? { expanded: 0 } : {}),
      ...(version >= SPACED_SOLO_COURSE_VERSION ? { spacedRowBarriers: true } : {}),
      ...(rebalanced ? { firstDetourLane: (seed >>> 0) % LANES.length } : {}),
      immortal: false,
      collect: false,
      roof: false,
      slope: 0,
      follow: [],
      classicLeft: 0,
      points: 0,
      stars: 0,
      collected: 0,
      tokens: 0,
      shieldUntil: 0,
      boardUsed: false,
      boardUntil: 0,
      rocketUntil: 0,
      nextRocketAt: 35,
      christmas,
      bursts: 0,
      extraSeed: seed ^ 0x124abf,
      events: events ? createSoloEvents(seed) : null,
    },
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

export function grounded(s: SimState) {
  return s.y <= 0.001 || s.onTrain || !!s.solo?.slope;
}

export function shieldTime(s: SimState) {
  const solo = s.solo;
  if (!solo) return 0;
  const end = solo.events?.kind === "shield" ? solo.events.end : 0;
  return Math.max(0, Math.max(solo.shieldUntil, end) - s.time);
}

export function activateBoard(s: SimState) {
  const solo = s.solo;
  if (!solo || s.dead || solo.boardUsed || solo.rocketUntil > s.time) return false;
  solo.boardUsed = true;
  solo.boardUntil = s.time + BOARD_DURATION;
  return true;
}

function consumeShield(s: SimState, solo: SoloState) {
  solo.shieldUntil = 0;
  if (solo.events?.kind === "shield") {
    solo.events.kind = null;
    solo.events.end = s.time;
  }
}

export function applyAction(s: SimState, a: Action): void {
  if (s.dead) return;
  if ((s.solo?.rocketUntil ?? 0) > s.time && (a === "jump" || a === "slide")) return;
  const solo = s.solo?.trackVariations ? s.solo : undefined;
  const oldLane = s.lane;
  const oldVy = s.vy;
  const oldSlide = s.slideT;
  if (a === "left") s.lane = Math.max(0, s.lane - 1);
  else if (a === "right") s.lane = Math.min(2, s.lane + 1);
  else if (a === "jump") {
    if (s.boostUntil > 0 && s.time <= s.boostUntil + 1e-9) {
      s.jumpBufferedUntil = undefined;
      s.boostUntil = 0;
      s.vy = JUMP_V * 1.25;
      s.slideT = 0;
    } else if (grounded(s) && s.vy <= 0) {
      s.jumpBufferedUntil = undefined;
      s.onTrain = false;
      if (s.solo) {
        s.solo.roof = false;
        s.solo.slope = 0;
      }
      s.vy = s.solo ? SOLO_JUMP_V : JUMP_V;
      s.slideT = 0;
    } else {
      s.jumpBufferedUntil = s.time + 0.15;
    }
  } else if (a === "slide") {
    s.jumpBufferedUntil = undefined;
    if (!grounded(s) || s.vy > 0) s.vy = FAST_FALL_V;
    s.slideT = SLIDE_TIME;
  }
  if (solo && s.time >= (solo.lateralBoostUntil ?? 0)) {
    const move = s.lane !== oldLane ? 1 : a === "jump" && s.vy > oldVy ? 2 : a === "slide" && oldSlide <= 0 ? 4 : 0;
    if (move) {
      if (s.time > (solo.comboDeadline ?? 0)) {
        solo.comboMask = 0;
        solo.comboDeadline = s.time + 2.5;
      } else if (!solo.comboDeadline) solo.comboDeadline = s.time + 2.5;
      solo.comboMask = (solo.comboMask ?? 0) | move;
      if (solo.comboMask === 7) {
        solo.lateralBoostUntil = s.time + 0.85;
        solo.comboMask = 0;
        solo.comboDeadline = 0;
      }
    }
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
  variant = Math.floor(rand(s) * 3),
): Entity {
  const entity = s.pool.acquire();
  entity.id = s.nextId++;
  entity.kind = kind;
  entity.lane = lane;
  entity.z = z;
  entity.len = len;
  entity.vz = vz;
  entity.coinLine = coinLine;
  entity.variant = variant;
  entity.trainHeight = undefined;
  entity.signalGate = undefined;
  entity.jumpableBar = undefined;
  entity.airborneCoin = undefined;
  entity.railOffset = entity.fromSiding = entity.rampBase = entity.signal = entity.movesVertically = entity.passed = entity.lift = undefined;
  entity.y = entity.platform = entity.ramp = undefined;
  entity.contacted = entity.broken = entity.star = entity.wall = false;
  entity.carrier = undefined;
  s.entities.push(entity);
  return entity;
}

function paceFor(s: SimState) {
  if (!s.solo) return COMPETITIVE_PACE;
  return s.solo.generation >= BALANCED_SOLO_COURSE_VERSION ? BALANCED_SOLO_PACE : LEGACY_SOLO_PACE;
}

function denseSolo(s: SimState) {
  return s.solo?.generation === SOLO_COURSE_VERSION && !s.solo.training && !s.solo.nerdolaTraining;
}

function waveOrigin(s: SimState) {
  // Keep a constant spawn plane throughout the run so all wave reservations share the same coordinates.
  return denseSolo(s) ? -Math.min(-SPAWN_Z, Math.max(64, 64 * s.speedMul)) : SPAWN_Z;
}

function sideTrainOffset(s: SimState, front: number, from: number) {
  return denseSolo(s) ? sidingOffset(front, from, -waveOrigin(s)) : sidingOffset(front, from);
}

function speedAt(s: SimState, time: number) {
  const { initial, maximum, acceleration } = paceFor(s);
  return Math.min(maximum, initial + acceleration * time) * s.speedMul;
}

function startRocket(s: SimState, solo: SoloState, pickup: Entity) {
  pickup.broken = true;
  solo.rocketUntil = s.time + ROCKET_DURATION;
  solo.rocketLaunch = { at: s.time, x: LANES[pickup.lane]!, y: pickup.y ?? COIN_Y, z: pickup.z, height: s.y };
  s.onTrain = false;
  solo.roof = false;
  solo.slope = 0;
  s.slideT = 0;

  // Each group fills just one of the three lanes. The first group is off the launch lane.
  const order = s.lane === 0 ? [1, 2, 0] : s.lane === 1 ? [0, 1, 2] : [1, 0, 2];
  const { initial, maximum, acceleration } = paceFor(s);
  const speedCapAt = (maximum - initial) / acceleration;
  for (let row = 0; row < 4; row++) {
    const line = s.nextId;
    const lane = order[row % order.length]!;
    for (let i = 0; i < 5; i++) {
      const after = 1.12 + row * 1.16 + i * 0.125;
      const acceleratingFor = Math.max(0, Math.min(after, speedCapAt - s.time));
      const distance = s.speed * after + acceleration * s.speedMul * acceleratingFor * (after - acceleratingFor / 2);
      const coin = add(s, "coin", lane, -distance, COIN_R * 2, 0, line, 0);
      coin.y = ROCKET_HEIGHT + 0.85;
      coin.airborneCoin = true;
    }
  }
}

// Solve distance = v*t + a*t²/2, then coast at the map's speed cap.
function arrival(s: SimState, distance: number, vz: number): number {
  const pace = paceFor(s);
  const acceleration = pace.acceleration * s.speedMul;
  const speed = s.speed + vz;
  const cap = pace.maximum * s.speedMul + vz;
  const rampTime = (cap - speed) / acceleration;
  const rampDistance = ((speed + cap) * rampTime) / 2;
  if (distance >= rampDistance) return s.time + rampTime + (distance - rampDistance) / cap;
  return s.time + (2 * distance) / (speed + Math.sqrt(speed * speed + 2 * acceleration * distance));
}

function trainWindowMargin(s: SimState) {
  // Allow two simulation ticks for rounding at the boundaries.
  return (denseSolo(s) ? 0.76 : TRAIN_MARGIN) + 2 / 60;
}

function availableWindow(s: SimState, front: number, back: number, vz = 0) {
  const a = arrival(s, front - PLAYER_HALF_D, vz);
  const b = arrival(s, back + PLAYER_HALF_D, vz);
  const margin = trainWindowMargin(s);
  if (s.windows.some((w) => a < w.b + margin && b > w.a - margin)) return null;
  return { a, b };
}

// Original cycle, shared with duels. Solo also reserves space for complete formations.
function classicSpacing(s: SimState) {
  if (denseSolo(s)) return Math.max(8, 14 - s.time * 0.06);
  return Math.max(11, 20 - s.time * 0.08);
}

function spawnClassic(s: SimState) {
  s.nextSpawnAt += classicSpacing(s);
  if (rand(s) < (s.solo ? 0.35 : 0.55) && spawnTrains(s)) s.lastFullCoinsAt = -Infinity;
  else spawnSoftRow(s);
}

export function placeCourseSection(s: SimState, section: CourseSection, origin = SPAWN_Z) {
  if (section.setpiece) (s.scenery ??= []).push({ ...section.setpiece, at: s.distance - origin });
  for (const item of section.items) {
    const z = origin - item.at;
    if (item.kind === "train") {
      const train = add(s, "train", item.lane, z - item.length / 2, item.length);
      if (item.height === LOW_PLATFORM_H) train.platform = "white-low";
      train.trainHeight = item.height;
      if (item.ramp) {
        train.ramp = item.ramp;
        train.rampBase = item.base;
      }
      train.lift = item.lift;
      train.fromSiding = item.siding;
      if (item.siding) train.railOffset = sideTrainOffset(s, z, item.siding);
    } else if (item.kind === "bar") {
      const gate = add(s, "bar", item.lane, z, 0.4);
      gate.movesVertically = item.moving;
      if (item.moving) gate.y = gateLift(-z, item.moving);
    } else if (item.kind === "barrier") {
      add(s, "barrier", item.lane, z, 0.4);
    } else if (item.kind === "signal") {
      add(s, "signal", item.lane, z, 0.2, 0, undefined, 0).signal = item.role;
    } else {
      const coin = add(s, "coin", item.lane, z, 2 * COIN_R, 0, undefined, 0);
      coin.y = item.y;
      coin.railOffset = item.offset;
    }
  }
}

function spawnCourse(s: SimState, course: Course) {
  const plane = waveOrigin(s);
  const dense = denseSolo(s);
  const eta = arrival(s, -plane, 0);
  const speed = speedAt(s, eta + 2.8);
  const solo = s.solo;
  const expanded = solo?.expanded;
  const firstDetourLane = solo?.firstDetourLane;
  const addition = expanded !== undefined && expanded % 2 === 0
    ? expandedSection(SETPIECES[Math.floor(expanded / 2) % SETPIECES.length]!, (course.seed & 1) === 1, speed)
    : dense && expanded !== undefined && expanded % 8 === 1
      ? buildSection("fork", (course.seed & 1) === 1, speed, 1)
      : null;
  const laneTime = LANE_W / LANE_SWITCH_SPEED;
  const jumpTime = 2 * (solo ? SOLO_JUMP_V : JUMP_V) / GRAVITY;
  let section = addition && validSection(addition, speed, laneTime, jumpTime)
    ? addition : nextCourseSection(course, eta, speed, laneTime, jumpTime);
  const detour = firstDetourLane !== undefined && expanded !== undefined && expanded % 4 === 3;
  if (firstDetourLane !== undefined && expanded !== undefined) {
    const index = Math.floor(expanded / 4);
    section = detour ? freightDetour((firstDetourLane + index) % LANES.length, index, speed)
      : rebalanceSoloSection(section, speed, eta, expanded % 8 === 0);
  }
  if (solo && expanded !== undefined) solo.expanded = expanded + 1;
  let depth = section.depth;
  let recovery = section.recovery;
  let lead = 0;
  if (dense) {
    const hazards = section.items.filter(item => item.kind !== "signal");
    if (hazards.length) {
      lead = Math.min(...hazards.map(item => item.kind === "train" ? item.at - item.ramp : item.at - 0.35));
      const tail = Math.max(...hazards.map(item => item.kind === "train" ? item.at + item.length : item.at + 0.35));
      depth = tail - lead;
    }
    recovery = speed * (expanded !== undefined && expanded % 8 === 0 ? 0.98 : mixedRecovery(s));
  }
  placeCourseSection(s, section, plane + lead);
  if (solo && !detour && s.time >= solo.nextRocketAt && !s.entities.some(e => e.kind === "rocket")) {
    const lane = (section.safeLane + 1) % LANES.length;
    const z = plane + 2;
    if (!s.entities.some(e => e.lane === lane && e.kind !== "signal" && Math.abs(e.z - z) < e.len / 2 + (e.ramp ?? 0) + 1)) {
      add(s, "rocket", lane, z, 0.9, 0, undefined, 0);
      solo.nextRocketAt = s.time + 65;
    }
  }
  s.nextSpawnAt = s.distance + depth + recovery;
}

const TRAINING_WAVES = ["rows", "rows-bar", "nerdola"] as const;
const MIXED_WAVES = ["classic", "course", "rows", "course", "rows-bar", "course", "nerdola", "course"] as const;
const MIXED_WAVES_WITH_ONCOMING = ["oncoming", ...MIXED_WAVES] as const;
const DENSE_WAVES = ["oncoming", "rows", "course", "rows-bar", "course", "nerdola", "course", "classic", "course"] as const;
const MIXED_RECOVERY = 1.2;

function mixedRecovery(s: SimState) {
  if (denseSolo(s)) return 0.88 - Math.min(1, s.time / 100) * 0.08;
  return paceFor(s) === BALANCED_SOLO_PACE ? 1.16 - Math.min(1, s.time / 105) * 0.18 : MIXED_RECOVERY;
}

function spawnOncoming(s: SimState) {
  const vz = MAX_APPROACH;
  const plane = waveOrigin(s);
  const length = denseSolo(s) ? 28 : SOLO_TRAIN_LENGTH;
  // Start farther away so the moving train reaches the player at the reserved wave time.
  const eta = arrival(s, -plane, 0);
  const front = plane - vz * (eta - s.time);
  const back = -front + length;
  const leaves = arrival(s, back + PLAYER_HALF_D, vz);
  const lanes = [0, 1, 2].filter(lane =>
    barrierGap(nearestBarrier(s, lane, front, true), front) > vz * (leaves - s.time));
  if (!lanes.length) {
    s.nextSpawnAt = s.distance + s.speed * 0.15;
    return;
  }
  const lane = lanes[Math.floor(rand(s) * lanes.length)]!;
  add(s, "train", lane, front - length / 2, length, vz);
  // The next row must spawn behind the train and leave time to recover after it passes.
  const tailAtSpawn = arrival(s, back + plane, vz);
  const clearance = back + plane - vz * (tailAtSpawn - s.time);
  const depth = back + plane - vz * (leaves - s.time);
  s.nextSpawnAt = s.distance + Math.max(clearance + 1, depth + speedAt(s, leaves) * mixedRecovery(s));
}

function spawnNamedWave(s: SimState, wave: typeof TRAINING_WAVES[number], recovery: number) {
  const first = s.entities.length;
  const plane = waveOrigin(s);
  const speed = speedAt(s, arrival(s, -plane, 0));
  if (wave === "nerdola") spawnLowPlatforms(s, speed);
  else spawnThreeRows(s, speed, wave === "rows-bar");
  const depth = Math.max(...s.entities.slice(first).map(e => -e.z + e.len / 2 + plane));
  s.nextSpawnAt = s.distance + depth + Math.max(8, speed * recovery);
}

function spawnMixedSolo(s: SimState, solo: SoloState, course: Course, index: number) {
  // Finish linked classic rows before switching to a new section.
  if (solo.follow.length) {
    spawnSolo(s, solo);
    return;
  }
  const waves = denseSolo(s) ? DENSE_WAVES : solo.oncomingWaves ? MIXED_WAVES_WITH_ONCOMING : MIXED_WAVES;
  const wave = waves[index % waves.length]!;
  const firstId = s.nextId;
  if (wave === "oncoming") spawnOncoming(s);
  else if (wave === "course") spawnCourse(s, course);
  else if (wave === "classic") spawnSolo(s, solo);
  else spawnNamedWave(s, wave, mixedRecovery(s));
  if (s.nextId !== firstId) solo.mixedWave = index + 1;
}

function spawnSolo(s: SimState, solo: SoloState) {
  const training = solo.training ?? (solo.nerdolaTraining ? "nerdola" : undefined);
  if (training === "precision") {
    const index = solo.trainingWave ?? 0;
    const z = SPAWN_Z;
    if (index === 1) {
      add(s, "train", 1, z - 8, 16, 0, undefined, 0);
      add(s, "signal", 0, z + 9, 0.2, 0, undefined, 0).signal = "clear";
      add(s, "signal", 2, z + 9, 0.2, 0, undefined, 0).signal = "clear";
    } else {
      for (const lane of [0, 1, 2]) {
        add(s, index === 0 ? "barrier" : "bar", lane, z, 0.4, 0, undefined, 0);
        add(s, "signal", lane, z + 9, 0.2, 0, undefined, 0).signal = index === 0 ? "jump" : "lower";
      }
    }
    solo.trainingWave = index + 1;
    (solo.precisionCheckpoints ??= []).push({end:s.distance-z+(index===1?18:2),
      label:["Salto","Troca de trilho","Deslize"][index]!});
    s.nextSpawnAt = index === 2 ? Infinity : s.distance + 24 + s.speed;
    if (index === 2) solo.precisionEnd = s.distance - z + 5;
    return;
  }
  if (training) {
    const wave = training === "mixed" ? TRAINING_WAVES[(solo.trainingWave ?? 0) % TRAINING_WAVES.length]! : training;
    solo.trainingWave = (solo.trainingWave ?? 0) + 1;
    spawnNamedWave(s, wave, 0.9);
    return;
  }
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
  const plane = waveOrigin(s);
  const eta = arrival(s, -plane, 0);
  const speed = speedAt(s, eta + 1);
  pruneWindows(s);
  const nerdolaDue = solo.mixedWave === undefined && s.time >= (solo.nextNerdolaAt ?? 20) && !solo.follow.length &&
    availableWindow(s, -plane - COIN_R, -plane) !== null;
  const special =
    nerdolaDue || solo.follow.length > 0 ||
    (solo.classicLeft === 0 && availableWindow(s, -plane - COIN_R, -plane) !== null);
  if (special) {
    if (nerdolaDue) {
      spawnLowPlatforms(s, speedAt(s, eta));
      solo.nextNerdolaAt = s.time + 35;
    } else spawnFormation(s, solo, eta, speedAt(s, eta));
    solo.classicLeft = 2;
    s.lastFullCoinsAt = -Infinity;
  } else {
    if (solo.classicLeft) solo.classicLeft--;
    spawnClassic(s);
  }

  // An empty roll must not cost an entire interval. Retry the original soft
  // generator, with a bounded fallback to a single avoidable trio.
  for (let retry = 0; retry < 2 && first === s.entities.length; retry++) spawnSoftRow(s);
  if (first === s.entities.length) addCoinLine(s, Math.floor(rand(s) * 3), plane);

  const trains = s.entities.slice(first).filter((e) => e.kind === "train");
  for (const train of trains) {
    if (s.entities.some((e) => e.carrier === train && e.carrierId === train.id)) continue;
    if (roofRoll(solo) < 0.825) addRoofCoins(s, solo, train);
  }
  if (s.time >= 5 && s.entities[first]!.id > 1) addExtras(s, solo, first, speed);
  if (s.time >= solo.nextRocketAt && !s.entities.some(e => e.kind === "rocket")) {
    const z = plane + 4;
    for (let offset = 0; offset < LANES.length; offset++) {
      const lane = (s.lane + offset) % LANES.length;
      if (s.entities.some(e => e.lane === lane && !e.broken && Math.abs(z - e.z) < e.len / 2 + (e.ramp ?? 0) + 5)) continue;
      add(s, "rocket", lane, z, 0.9, 0, undefined, 0);
      solo.nextRocketAt = s.time + 65;
      break;
    }
  }

  let depth = 0;
  let tailClearance = 0;
  let blocked = 0;
  let approaching = 0;
  let exit = eta;
  for (let i = first; i < s.entities.length; i++) {
    const e = s.entities[i]!;
    if (e.kind === "token" || e.kind === "rocket") continue;
    blocked |= 1 << e.lane;
    const back = -e.z + e.len / 2;
    const leaves = arrival(s, back + PLAYER_HALF_D, e.vz);
    exit = Math.max(exit, leaves);
    depth = Math.max(depth, back + plane - e.vz * (leaves - s.time));
    if (e.vz > 0) {
      approaching |= 1 << e.lane;
      // A following train must never materialize in front of an approaching one.
      const clear = arrival(s, back + plane, e.vz);
      tailClearance = Math.max(tailClearance, back + plane - e.vz * (clear - s.time));
    }
  }
  if (special) s.windows.push({ a: eta, b: exit, lanes: [] });
  // A full jump after a forced dodge, a lane change after an open row.
  const oneLane = blocked === 1 || blocked === 2 || blocked === 4;
  const reaction = solo.mixedWave !== undefined ? mixedRecovery(s) : blocked === 7 || solo.follow.length ? 0.84 : oneLane ? 0.28 : 0.38;
  // Keep a tail buffer so an approaching train cannot catch this row near the runner.
  const clearance = ((denseSolo(s) ? 14 : DESPAWN_Z) * MAX_APPROACH) / (speed + MAX_APPROACH) + 0.5;
  const gap = Math.max(speed * reaction + 2 * PLAYER_HALF_D, clearance);
  const interval = Math.max(classicSpacing(s), tailClearance + 1, depth + gap);
  s.nextSpawnAt = Math.max(s.nextSpawnAt, s.distance + interval);

  // Use a free rail for a classic trio while the train traverses the spawn plane.
  if (solo.mixedWave === undefined && approaching && interval - depth > speed * 1.65 + 4) {
    const free = [0, 1, 2].filter((lane) => !(approaching & (1 << lane)));
    const lane = free[Math.floor(rand(s) * free.length)]!;
    solo.infill = { at: s.distance + (interval + depth) / 2 - 1.5 * COIN_SPACING, lane };
  }
}

// Use a separate seed so rooftop coins do not change the classic formation rolls.
function roofRoll(solo: SoloState) {
  solo.extraSeed = (Math.imul(solo.extraSeed, 1664525) + 1013904223) >>> 0;
  return solo.extraSeed / 4294967296;
}

function addRoofCoins(s: SimState, solo: SoloState, train: Entity, full = false) {
  const margin = COIN_SPACING / 2;
  const max = Math.max(1, Math.floor((train.len - 2 * margin) / COIN_SPACING) + 1);
  const sizes = [1, 2, 5, 6, max];
  const count = full ? max : Math.min(max, sizes[Math.floor(roofRoll(solo) * sizes.length)]!);
  const offset = Math.floor(roofRoll(solo) * (max - count + 1));
  const line = s.nextId;
  for (let i = 0; i < count; i++) {
    const z = train.z + train.len / 2 - margin - (offset + i) * COIN_SPACING;
    const coin = add(s, "coin", train.lane, z, COIN_R * 2, train.vz, line, 0);
    coin.carrier = train;
    coin.carrierId = train.id;
    coin.y = trainHeight(train) + COIN_Y;
    coin.wall = true;
  }
}

// Keep optional roof obstacles on roofs without coins.
function addExtras(s: SimState, solo: SoloState, first: number, speed: number) {
  const row = s.entities.slice(first);
  const roof = row.find((e) => e.kind === "train" && !e.vz && !e.platform &&
    !row.some((coin) => coin.carrier === e && coin.carrierId === e.id));
  const free = LANES.map((_, i) => i).filter((lane) => !row.some((e) => e.lane === lane));
  if (roof && free.length && roof.len > speed * 0.7 && roofRoll(solo) < 0.38) {
    const kind = roofRoll(solo) < 0.5 ? "barrier" : "bar";
    add(s, kind, roof.lane, roof.z - roof.len * 0.18, 0.4, 0, undefined, 0).y = trainHeight(roof);
  }
}

export function spawnLowPlatforms(s: SimState, crossingSpeed = s.speed) {
  // Leave room for a precisely timed single jump over the central coin line.
  // The leading extra coin consumes part of the available airborne distance.
  const length = Math.max(4, crossingSpeed * 0.55 - COIN_SPACING) * 1.035;
  // Restore the original approximate roof coin spacing.
  const count = Math.round((length - 1.2) / 2.4) + 1;
  const spacing = (length - 1.2) / (count - 1);
  const front = waveOrigin(s) - COIN_SPACING;
  for (const lane of [0, 2]) {
    const platform = add(s, "train", lane, front - length / 2, length, 0, undefined, 0);
    platform.platform = "white-low";
    const line = s.nextId;
    for (let i = 0; i < count; i++) {
      const offset = 0.6 + i * spacing + (i === 0 ? 0.4 : 0);
      const coin = add(s, "coin", lane, front - offset, COIN_R * 2, 0, line, 0);
      coin.y = LOW_PLATFORM_H + COIN_Y;
      coin.carrier = platform;
      coin.carrierId = platform.id;
    }
  }
  const line = s.nextId;
  let middleScale = 1;
  if (s.solo?.coinMode === "nocoin" || s.solo?.mixedWave !== undefined) {
    // Shorten the center row while keeping every coin. Budget for the hitbox edges and a 30 FPS input frame.
    const middleSpan = Math.floor((length - 0.6 + COIN_SPACING) / COIN_SPACING) * COIN_SPACING;
    const jumpSpan = crossingSpeed * 0.46 - 2 * (COIN_R + PLAYER_HALF_D);
    middleScale = Math.min(1, Math.max(0, jumpSpan) / middleSpan);
  }
  for (let offset = -COIN_SPACING; offset <= length - 0.6; offset += COIN_SPACING) {
    const z = front - offset - (middleScale - 1) * (offset + COIN_SPACING);
    add(s, "coin", 1, z, COIN_R * 2, 0, line, 0);
  }
}

function spawnFormation(s: SimState, solo: SoloState, eta: number, crossingSpeed: number) {
  const plane = waveOrigin(s);
  const rolls = LANES.map(() => rand(s));
  const lines = rolls.filter((r) => r < 0.3).length;
  const pick = rand(s);
  const lane = Math.floor(rand(s) * 3);
  const others = [0, 1, 2].filter((i) => i !== lane);
  function barrier(i: number, high = false, offset = 0) {
    const gate = add(s, high ? "bar" : "barrier", i, plane - offset - 0.2, 0.4);
    if (solo.trackVariations && offset === 0 && gate.variant === 2) gate.signalGate = true;
  }
  function coins(i: number, offset = 0, wall?: "arc" | "flat") {
    const line = s.nextId;
    const count = SOLO_COIN_COUNT;
    for (let j = 0; j < count; j++) {
      const z = plane - offset - COIN_R - j * COIN_SPACING;
      // The extra coin must not consume the next formation's random draw.
      const coin = add(s, "coin", i, z, 2 * COIN_R, 0, line, j === 3 ? 0 : undefined);
      if (!wall) continue;
      coin.wall = true;
      coin.y = COIN_Y;
      if (wall === "arc") {
        const dt = ((j - 1.5) * COIN_SPACING) / crossingSpeed;
        coin.y = COIN_Y + SOLO_JUMP_V ** 2 / (2 * SOLO_GRAVITY) - SOLO_GRAVITY * dt ** 2 / 2;
      }
    }
  }
  function trains(lanes: number[], pairedJump = false) {
    rand(s); // Preserve the existing random sequence for the rest of the formation.
    const len = SOLO_TRAIN_LENGTH;
    const vz = rand(s) < 0.8 ? 0 : 5 + rand(s) * 9;
    // Reserve the ramp inside this wave. Keep pairs level for lateral jumps.
    const ramp = !vz && (s.seed >>> 0) % 5 < 2 ? Math.max(9, crossingSpeed * 0.38) : 0;
    const lead = ramp + vz * (eta - s.time);
    for (const i of lanes) {
      const train = add(s, "train", i, plane - lead - len / 2, len, vz);
      if (ramp) train.ramp = ramp;
      else if (solo.trackVariations && lanes.length === 1 && !pairedJump && train.variant === 1)
        train.trainHeight = TRAIN_H - 0.2;
    }
    // A short gap inside a train-only formation fits the existing jump arc.
    if (pairedJump && ramp && lanes.length === 1) {
      const back = lead + len + crossingSpeed * 0.42;
      add(s, "train", lanes[0]!, plane - back - len / 2, len);
    }
    return ramp;
  }

  if (!solo.follow.length && lines === 3 && pick >= 0.15) {
    spawnThreeRows(s, crossingSpeed, true);
  } else if (solo.follow.length) {
    trains([solo.follow.shift()!]);
  } else if (lines === 2 && pick < 0.25) { // M1
    trains([1]);
    coins(0);
    coins(2);
  } else if (lines === 1 && pick < 0.2) { // M2
    coins(lane, 0, "arc");
    add(s, "barrier", lane, plane - COIN_R - 1.5 * COIN_SPACING, 0.4);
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
    // Leave room to land after an ordinary jump before the first pickup.
    for (const i of others) coins(i, crossingSpeed * 0.44, "flat");
  } else if (!lines && pick < 0.5) { // C3
    barrier(lane);
    solo.follow = [lane];
  } else if (!lines && pick < 0.8) {
    trains(rand(s) < 0.4 ? others : [lane], true);
  } else if (!lines && pick < 0.88) {
    const ramp = Math.max(10, crossingSpeed * 0.45);
    const length = SOLO_TRAIN_LENGTH;
    const front = plane - ramp;
    const left = add(s, "train", 0, front - length / 2, length);
    left.platform = "blue";
    left.ramp = ramp;
    // Right edge starts 4 m later, ends 8 m later. The center stays empty.
    add(s, "train", 2, front - 4 - (length + 4) / 2, length + 4);
    const line = s.nextId;
    for (let j = 0; j < SOLO_COIN_COUNT; j++) {
      const along = ramp * 0.5 + (j - 1.5) * COIN_SPACING;
      const coin = add(s, "coin", 0, plane - along, 2 * COIN_R, 0, line, j === 3 ? 0 : undefined);
      // Coins are lethal. Keep the curved line above a running player's head.
      coin.y = (TRAIN_H * along) / (ramp - PLAYER_HALF_D) + 2.45 + (j === 1 || j === 2 ? 0.35 : 0);
    }
  } else if (!lines && pick < 0.96) { // NO COIN compacto
    const front = plane - COIN_SPACING;
    const len = SOLO_TRAIN_LENGTH;
    const left = add(s, "train", 0, front - len / 2, len);
    const right = add(s, "train", 2, front - len / 2, len);
    addRoofCoins(s, solo, left, true);
    addRoofCoins(s, solo, right, true);
    coins(1);
  } else if (!lines) {
    barrier(others[0]!);
    barrier(others[1]!, true, crossingSpeed * 0.45);
  } else {
    rolls.forEach((r, i) => {
      if (r < 0.3) coins(i);
      else if (r < 0.62) barrier(i, r >= 0.48);
    });
  }
}

function spawnThreeRows(s: SimState, speed: number, withBars: boolean) {
  const plane = waveOrigin(s);
  const spacing = 1.35;
  // Size the transition in seconds so a quick dive works even at high speed.
  const spaced = s.solo?.spacedRowBarriers || s.solo?.training;
  const barGap = spaced ? Math.max(speed * 0.48, 4.5) : Math.max(speed * 0.24, 2.3);
  const barZ = plane - spacing * 2 - barGap;
  for (let lane = 0; lane < LANES.length; lane++) {
    const ground = s.nextId;
    for (let i = 0; i < 3; i++) add(s, "coin", lane, plane - i * spacing, COIN_R * 2, 0, ground, 0);
    if (!withBars) continue;
    add(s, "bar", lane, barZ, 0.4, 0, undefined, 0).jumpableBar = true;
    const raised = s.nextId;
    for (let i = -1; i <= 1; i++) {
      const coin = add(s, "coin", lane, barZ + i * 0.85, COIN_R * 2, 0, raised, 0);
      coin.y = i === 0 ? BAR_BOTTOM + 1 + COIN_R + 0.55 : SLIDE_H + COIN_R + 0.27;
    }
  }
}

function addCoinLine(s: SimState, lane: number, z: number) {
  const coinLine = s.nextId;
  for (let i = 0; i < (s.solo ? SOLO_COIN_COUNT : 3); i++) {
    add(s, "coin", lane, z - i * COIN_SPACING, COIN_R * 2, 0, coinLine, i === 3 ? 0 : undefined);
  }
}

function spawnSoftRow(s: SimState): void {
  const plane = waveOrigin(s);
  // Each track rolls independently, as in the original generator.
  const rolls = LANES.map(() => rand(s));
  const coinChance = s.solo ? 0.42 : 0.3;
  const coinLanes = rolls.filter((r) => r < coinChance).length;
  let offset = 0;
  if (coinLanes && Number.isFinite(s.lastFullCoinsAt)) {
    // Give the player a full jump cycle plus time to land and jump again.
    const eta = arrival(s, -plane, 0);
    const speed = speedAt(s, eta + 1);
    const gap = s.distance - s.lastFullCoinsAt;
    offset = Math.max(speed * 0.15, speed - gap);
    s.nextSpawnAt += offset;
  }
  const z = plane - offset;

  // Obstacles keep their safety margin. Ordinary coin lines follow the original cadence.
  const window = availableWindow(s, -z - 0.2, -z + 0.2);
  const barrierIds: number[] = [];
  rolls.forEach((r, lane) => {
    if (r < coinChance) {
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
      b: arrival(s, -z + (s.solo ? SOLO_COIN_COUNT - 1 : 2) * COIN_SPACING + COIN_R + PLAYER_HALF_D, 0),
      lanes: [],
    });
  }
}

// The track scrolls equally for every object. Only the train's own travel closes this gap.
function nearestBarrier(s: SimState, lane: number, front: number, includeMovingGates = false) {
  let barrier: Entity | undefined;
  let gap = Infinity;
  for (const e of s.entities) {
    if (e.lane !== lane || (e.kind !== "barrier" && e.kind !== "bar")) continue;
    if (e.y && !(includeMovingGates && (e.movesVertically || e.signalGate))) continue;
    const distance = e.z - e.len / 2 - front;
    if (distance >= -1e-8 && distance < gap) {
      gap = Math.max(0, distance);
      barrier = e;
    }
  }
  return barrier;
}

function barrierGap(barrier: Entity | undefined, front: number) {
  return barrier ? Math.max(0, barrier.z - barrier.len / 2 - front) : Infinity;
}

function spawnTrains(s: SimState): boolean {
  const rolledLength = TRAIN_LENGTHS[Math.floor(rand(s) * 3)]!;
  const len = s.solo ? SOLO_TRAIN_LENGTH : rolledLength;
  // Keep the roll if spacing rejects a spawn, so retries don't favor parked trains.
  s.nextTrainMoving ??= rand(s) >= 0.8;
  const vz = s.nextTrainMoving ? 5 + rand(s) * 9 : 0;
  const plane = waveOrigin(s);
  const front = s.solo && vz ? plane - vz * (arrival(s, -plane, 0) - s.time) : plane;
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
      const barrier = nearestBarrier(s, lane, front);
      if (!barrier) continue;
      const gap = barrierGap(barrier, front);
      if (gap > vz * (enter - s.time)) continue;
      end = Math.max(end, arrival(s, -front - gap + len + PLAYER_HALF_D, 0));
      stops.push(barrier.id);
    }
    const margin = trainWindowMargin(s);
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
  // Reuse one prediction per train across all time samples.
  const predicted = all.map(t => {
    const front = t.z + t.len / 2;
    const barrier = nearestBarrier(s, t.lane, front);
    return { train: t, gap: barrierGap(barrier, front), z: t.z };
  });
  const STEP = 0.05;
  const life = (DESPAWN_Z - (z - len / 2)) / s.speed;
  for (let tau = 0; tau <= life; tau += STEP) {
    for (const p of predicted) {
      p.z = p.train.z + s.speed * tau + Math.min(p.train.vz * tau, p.gap);
    }
    for (const t of predicted) {
      if (t.z - t.train.len / 2 >= DESPAWN_Z) continue;
      let seen = 0;
      for (const o of predicted) {
        if (o.z - o.train.len / 2 >= DESPAWN_Z) continue;
        if (Math.abs(o.z - t.z) < (o.train.len + t.train.len) / 2 + 2.6) seen |= 1 << o.train.lane;
      }
      if (seen === 0b111) return false;
    }
  }
  return true;
}

function pruneWindows(s: SimState) {
  let live = 0;
  for (const w of s.windows) {
    if (w.b > s.time - TRAIN_MARGIN - 0.05) s.windows[live++] = w;
  }
  s.windows.length = live;
}

function sweepLegacyRows(s: SimState) {
  pruneWindows(s);
  // Keep the duel's whole-line sweep, without copying the entity list every tick.
  let swept = false;
  for (const t of s.entities) {
    if (t.kind !== "train") continue;
    for (const e of s.entities) {
      if (e.kind !== "coin" || e.broken || e.lane !== t.lane) continue;
      if (Math.abs(t.z - e.z) >= (t.len + e.len) / 2 + 0.5) continue;
      swept = true;
      const line = e.coinLine ?? e.id;
      for (const c of s.entities) if ((c.coinLine ?? c.id) === line) c.broken = true;
    }
  }
  if (swept) compact(s, 0);
}

function compact(s: SimState, scroll: number) {
  let live = 0;
  for (const e of s.entities) {
    e.z += scroll;
    if (!e.broken && e.z - e.len / 2 < DESPAWN_Z) s.entities[live++] = e;
    else s.pool.release(e);
  }
  s.entities.length = live;
}

// Broad phase uses the full extent, including a ramp beyond the nose.
function distant(e: Entity) {
  return e.z - e.len / 2 > 15 || e.z + e.len / 2 + (e.ramp ?? 0) < -15;
}

function overlaps(s: SimState, e: Entity): boolean {
  const ex = entityX(e);
  const halfW = e.kind === "coin" || e.kind === "token" || e.kind === "rocket" ? COIN_R : OBSTACLE_HALF_W;
  if (Math.abs(s.x - ex) > halfW + PLAYER_HALF_W) return false;
  return Math.abs(e.z) <= e.len / 2 + PLAYER_HALF_D;
}

function hits(s: SimState, e: Entity): boolean {
  if (e.kind === "signal") return false;
  if (!overlaps(s, e)) return false;
  const bottom = s.y;
  const top = s.y + (s.slideT > 0 && grounded(s) ? SLIDE_H : PLAYER_H);
  if (e.kind === "train") return bottom < trainHeight(e);
  const floor = e.y ?? 0;
  if (e.kind === "barrier") return top > floor && bottom < floor + BARRIER_H;
  if (e.kind === "bar") return top > floor + BAR_BOTTOM && (!e.jumpableBar || bottom < floor + BAR_BOTTOM + 1);
  const y = e.y ?? COIN_Y;
  return bottom < y + COIN_R && top > y - COIN_R;
}

function deflectFrontImpact(s: SimState, solo: SoloState, train: Entity) {
  for (const lane of [train.lane - 1, train.lane + 1]) {
    const target = LANES[lane];
    if (target === undefined) continue;
    const blocked = s.entities.some(e => {
    if (e.broken || e.star || e.lane !== lane || e.kind === "token" || e.kind === "rocket" || e.kind === "signal") return false;
      const clearance = e.len / 2 + PLAYER_HALF_D;
      return e.z >= -clearance - (s.speed + e.vz) * 0.12 && e.z <= clearance;
    });
    if (blocked) continue;
    s.x = target;
    s.lane = lane;
    s.onTrain = false;
    solo.roof = false;
    solo.slope = 0;
    return;
  }

  // The impact can also happen in a corridor with no free neighboring lane.
  s.y = trainHeight(train);
  s.vy = 0;
  s.slideT = 0;
  s.onTrain = true;
  solo.roof = true;
  solo.slope = 0;
}

// Keep the arc above a hurdle and the curve above a ramp, but never put a
// collectible inside a solid object. All parked objects share the same scroll.
function obstructed(s: SimState, coin: Entity) {
  const y = coin.y ?? COIN_Y;
  for (const e of s.entities) {
    if (e.lane !== coin.lane || e.broken) continue;
    if (e.kind === "coin" || e.kind === "token" || e.kind === "rocket" || e.kind === "signal") continue;
    const front = e.z + e.len / 2;
    const ramp = e.ramp ?? 0;
    if (coin.z < e.z - e.len / 2 - COIN_R || coin.z > front + ramp + COIN_R) continue;
    const floor = e.y ?? 0;
    if (e.kind === "train") {
      const base = e.rampBase ?? 0;
      const top = e.rampBase === undefined ? TRAIN_H : trainHeight(e);
      const height = ramp && coin.z >= front ? base + (top - base) *
        Math.min(1, (front + ramp - coin.z + COIN_R) / (ramp - PLAYER_HALF_D)) : trainHeight(e);
      if (y - COIN_R <= height) return true;
    } else if (e.kind === "bar" ? y + COIN_R >= floor + BAR_BOTTOM && (!e.jumpableBar || y - COIN_R <= floor + BAR_BOTTOM + 1) : y - COIN_R <= floor + BARRIER_H && y + COIN_R >= floor) {
      return true;
    }
  }
  return false;
}

function resolveFloor(s: SimState, oldX: number, oldY: number, scroll: number) {
  const solo = s.solo;
  s.onTrain = false;
  if (solo) {
    solo.roof = false;
    solo.slope = 0;
  }
  let bestHeight = -1;
  let bestClimbing = false;
  let bestSlope = 0;
  for (const train of s.entities) {
    if (train.kind !== "train" || distant(train)) continue;
    const front = train.z + train.len / 2;
    const ramp = train.ramp ?? 0;
    if (front > train.len + PLAYER_HALF_D || front < -Math.max(ramp, PLAYER_HALF_D)) continue;
    const center = entityX(train);
    if (Math.abs(s.x - center) > OBSTACLE_HALF_W + PLAYER_HALF_W) continue;
    const climbing = front < -PLAYER_HALF_D;
    const roofHeight = trainHeight(train);
    const base = train.rampBase ?? 0;
    const slope = ramp ? ((train.rampBase === undefined ? TRAIN_H : roofHeight) - base) / (ramp - PLAYER_HALF_D) : 0;
    const height = climbing ? base + (front + ramp) * slope : roofHeight;
    if (s.y > height) continue;
    // Compare the feet to the previous surface, even if a fast ramp overtakes a jump.
    const previous = ramp ? Math.min(roofHeight, base + (front + ramp - scroll) * slope) : roofHeight;
    if (oldY + 1e-6 < previous) {
      if (climbing && Math.abs(oldX - center) > OBSTACLE_HALF_W + PLAYER_HALF_W) s.x = oldX;
      continue;
    }
    if (height > bestHeight) {
      bestHeight = height;
      bestClimbing = climbing;
      bestSlope = slope;
    }
    if (!s.course) break;
  }
  if (bestHeight >= 0) {
    s.y = bestHeight;
    s.vy = 0;
    s.onTrain = !bestClimbing || (!!s.course && !solo);
    if (solo) {
      solo.roof = s.onTrain;
      solo.slope = bestClimbing ? bestSlope : 0;
    }
  }
}

export function step(s: SimState, dtRaw: number): void {
  // At 1.6x a long frame can skip an entire barrier.
  const elapsed = Math.min(dtRaw, 0.05);
  const ticks = Math.ceil(elapsed * 60);
  for (let i = 0; i < ticks && !s.dead; i++) advance(s, elapsed / ticks);
}

function advance(s: SimState, dt: number): void {
  if (s.jumpBufferedUntil !== undefined) {
    if (s.time > s.jumpBufferedUntil) s.jumpBufferedUntil = undefined;
    else if (grounded(s) && s.vy <= 0) applyAction(s, "jump");
  }
  const oldX = s.x;
  let oldY = s.y;
  const diving = s.slideT > 0 && s.vy < 0;
  s.time += dt;
  if (s.boostUntil && s.time > s.boostUntil + 1e-9) {
    s.dizzyUntil = s.boostUntil + DIZZY_DURATION;
    s.boostUntil = 0;
  }
  s.speed = speedAt(s, s.time);
  const solo = s.solo;
  if (solo?.events) updateSoloEvents(solo.events, s.time);
  if (solo) solo.points += dt * (solo.events?.kind === "storm" ? 2 : 1);
  s.distance += s.speed * dt;
  if (s.scenery?.length && s.scenery[0]!.at + s.scenery[0]!.length < s.distance - 34) s.scenery.shift();
  const checkpoint = solo?.precisionCheckpoints?.[0];
  if (solo && checkpoint && s.distance >= checkpoint.end) {
    solo.precisionCheckpoints!.shift();
    const current = solo.precisionMisses ?? 0;
    const clean = current === (solo.precisionPreviousMisses ?? 0);
    solo.precisionPreviousMisses = current;
    solo.precisionFeedback = { label:checkpoint.label, clean, time:s.time };
    if (clean) solo.precisionPassed = (solo.precisionPassed ?? 0)+1;
  }
  if (solo?.precisionEnd !== undefined && s.distance >= solo.precisionEnd) {
    s.dead = true;
    return;
  }

  // player
  const tx = LANES[s.lane] ?? 0;
  const dx = tx - s.x;
  const lateralBoost = s.time < (solo?.lateralBoostUntil ?? 0) ? 1.13 : 1;
  const maxStep = LANE_SWITCH_SPEED * lateralBoost * dt;
  s.x += Math.abs(dx) <= maxStep ? dx : Math.sign(dx) * maxStep;
  const flying = !!solo && solo.rocketUntil > s.time;
  if (flying) {
    const launch = solo.rocketLaunch;
    if (launch) {
      const rise = Math.min(1, (s.time - launch.at) / 0.74);
      s.y = launch.height + (ROCKET_HEIGHT - launch.height) * rise * rise * (3 - 2 * rise);
    }
    s.vy = 0;
    s.onTrain = false;
    s.slideT = 0;
  } else if (s.y > 0 || s.vy > 0) {
    s.vy -= (solo ? SOLO_GRAVITY : GRAVITY) * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      s.y = 0;
      s.vy = 0;
    }
  }

  let movingLanes = 0;
  // Move in track coordinates first. The common scroll then keeps a stopped train
  // flush against the back of the nearest barrier, even on a long frame.
  for (const train of s.entities) {
    if (train.kind !== "train" || train.vz <= 0) continue;
    const front = train.z + train.len / 2;
    movingLanes |= 1 << train.lane;
    const barrier = nearestBarrier(s, train.lane, front);
    const gap = barrierGap(barrier, front);
    const travel = train.vz * dt;
    const displacement = Math.min(travel, gap);
    train.z += displacement;
    for (const coin of s.entities) {
      if (coin.carrier === train && coin.carrierId === train.id) {
        coin.z += displacement;
        coin.vz = travel >= gap ? 0 : train.vz;
      }
    }
    if (travel >= gap) train.vz = 0;
  }
  compact(s, s.speed * dt);
  if (s.course) {
    for (const e of s.entities) {
      if (e.fromSiding) e.railOffset = sideTrainOffset(s, e.z + e.len / 2, e.fromSiding);
      if (e.movesVertically) e.y = gateLift(-e.z, e.movesVertically);
      if (e.lift) {
        const front = e.z + e.len / 2;
        const previous = trainHeight(e);
        const height = liftHeight(front, e.len);
        // A standing rider shares the lift's vertical displacement before floor resolution.
        if (s.onTrain && Math.abs(oldY - previous) < 1e-5 && Math.abs(s.x - entityX(e)) < OBSTACLE_HALF_W + PLAYER_HALF_W &&
          front >= -PLAYER_HALF_D && front <= e.len + PLAYER_HALF_D) {
          s.y += height - previous;
          oldY = height;
        }
        e.trainHeight = height;
      }
    }
  } else if (!solo) sweepLegacyRows(s);
  if (!flying) resolveFloor(s, oldX, oldY, s.speed * dt);
  if (s.slideT > 0 && grounded(s)) s.slideT = Math.max(0, s.slideT - dt);

  if (s.solo?.infill && s.distance >= s.solo.infill.at) {
    addCoinLine(s, s.solo.infill.lane, SPAWN_Z);
    delete s.solo.infill;
  }
  if (s.distance >= s.nextSpawnAt) {
    if (solo?.training || solo?.nerdolaTraining) spawnSolo(s, solo);
    else if (s.course && solo?.mixedWave !== undefined) spawnMixedSolo(s, solo, s.course, solo.mixedWave);
    else if (s.course) spawnCourse(s, s.course);
    else if (solo) spawnSolo(s, solo);
    else spawnClassic(s);
  }

  // Resolve pickups before hazards. Visible stars stay safe after the event.
  if (solo) {
    if (solo.christmas) solo.tokens = Math.floor((s.time + 1e-9) / 20);
    const fever = solo.events?.kind === "stars";
    const protectedRun = flying || shieldTime(s) > 0;
    if (solo.shieldContact !== undefined && !s.entities.some(e => e.id === solo.shieldContact && overlaps(s, e)))
      solo.shieldContact = undefined;
    if (solo.boardContact !== undefined && !s.entities.some(e => e.id === solo.boardContact && overlaps(s, e)))
      solo.boardContact = undefined;
    for (const e of s.entities) {
      if (e.kind === "rocket") {
        if (!flying && !e.broken && !distant(e) && hits(s, e)) startRocket(s, solo, e);
        continue;
      }
      if (e.airborneCoin && solo.rocketUntil <= s.time) {
        e.broken = true;
        continue;
      }
      if (e.signalGate) {
        const travel = Math.max(0, Math.min(1, (-e.z - 24) / 28));
        e.y = (0.5 + 0.5 * Math.sin(s.time * 3 + (e.id % 11))) * travel * 1.45;
      }
      const front = e.z + e.len / 2;
      if (solo.trackVariations && !protectedRun && !s.dead && !e.broken && e.kind === "train" && !e.ramp
        && front >= -0.7 && front <= 0.45 && s.y < trainHeight(e) * 0.65 && s.time < s.dizzyUntil
        && s.time - (solo.lastRecovery ?? -10) > 4
        && Math.abs(s.x - entityX(e)) > OBSTACLE_HALF_W + PLAYER_HALF_W
        && Math.abs(s.x - entityX(e)) < OBSTACLE_HALF_W + PLAYER_HALF_W + 0.55) {
        solo.lastRecovery = s.time;
        s.dizzyUntil = Math.max(s.time, s.dizzyUntil - 0.55);
      }
      if (e.kind === "coin" && (fever || e.star)) {
        // Once placed, only a moving train can change the clearance.
        const check = !e.star || (movingLanes & (1 << e.lane));
        e.star = true;
        if (check && obstructed(s, e)) e.broken = true;
        else if (!distant(e) && hits(s, e)) {
          e.broken = true;
          solo.stars++;
        }
        continue;
      }
      if (solo.coinMode === "yescoin" && e.kind === "coin" && !e.broken &&
        (!flying || e.airborneCoin) && !distant(e) && hits(s, e)) {
        e.broken = true;
        solo.collected++;
        if (shieldTime(s) > 0) consumeShield(s, solo);
      }
      if (!solo.coinMode && !protectedRun && e.kind === "coin" && !e.broken && (solo.collect || e.wall) && !distant(e) && hits(s, e)) {
        e.broken = true;
        if (solo.collect) solo.collected++;
        else solo.points++;
      }
    }
  }
  for (const e of s.entities) {
    if (e.broken || e.star || e.kind === "token" || e.kind === "rocket" || distant(e) || !hits(s, e)) continue;
    if (solo) {
      if (e.id === solo.shieldContact || e.id === solo.boardContact) continue;
      const inFlight = solo.rocketUntil > s.time;
      if (inFlight && !e.airborneCoin) {
        if (e.kind === "coin") e.broken = true;
        continue;
      }
      if (solo.coinMode === "nocoin" && e.kind === "coin") {
        if (solo.collect) {
          e.broken = true;
          solo.collected++;
          continue;
        }
        s.noCoinTime = s.time;
        e.contacted = true;
        e.broken = true;
        s.dead = true;
        s.cause = "coin";
        return;
      }
      const shield = shieldTime(s) > 0;
      const board = !inFlight && solo.boardUntil > s.time;
      if (e.kind === "coin" && (shield || board)) {
        e.broken = true;
        if (shield) consumeShield(s, solo);
        else if (solo.collect) solo.collected++;
        else solo.points++;
        continue;
      }
      if ((shield || board) && (!e.contacted || e.kind === "train")) {
        if (shield) {
          consumeShield(s, solo);
          if (e.kind !== "train") solo.shieldContact = e.id;
        } else {
          solo.boardUntil = 0;
          if (e.kind !== "train") solo.boardContact = e.id;
        }
        const center = entityX(e);
        const side = oldX - center;
        const halfWidth = OBSTACLE_HALF_W + PLAYER_HALF_W;
        const lateral = side * (s.x - oldX) < 0 && Math.abs(s.x - center) < Math.abs(side);
        if (lateral && (e.kind !== "train" || Math.abs(side) > halfWidth)) {
          s.x = center + Math.sign(side) * Math.max(Math.abs(side), halfWidth + 0.001);
          s.lane = Math.max(0, Math.min(LANES.length - 1, e.lane + Math.sign(side)));
        } else if (e.kind === "train") {
          deflectFrontImpact(s, solo, e);
        }
        if (e.kind === "train") {
          e.contacted = true;
          solo.bursts++;
        }
        continue;
      }
      if (e.kind === "coin" && (solo.collect || e.wall)) {
        e.broken = true;
        if (solo.collect) solo.collected++;
        else solo.points++;
        continue;
      }
    }
    if (solo?.immortal) {
      e.broken = true;
      solo.bursts++;
      continue;
    }
    if (solo && e.kind === "coin") {
      s.noCoinTime ??= s.time;
      e.broken = true;
      continue;
    }
    if (solo?.training === "precision" && !e.contacted) solo.precisionMisses = (solo.precisionMisses ?? 0) + 1;
    if (e.kind === "train") {
      const center = entityX(e);
      const alreadyAlongside = e.z - (s.speed + e.vz) * dt >= -e.len / 2 - PLAYER_HALF_D;
      if (alreadyAlongside && Math.abs(oldX - center) > OBSTACLE_HALF_W + PLAYER_HALF_W) {
        s.x = oldX;
        // Keep a rising side jump against the wall until the feet clear the roof.
        if (s.vy > 0) continue;
        s.lane = e.lane + Math.sign(oldX - center);
        if (e.contacted) {
          if (!solo) continue;
          s.dead = true;
          s.cause = "train";
          return;
        }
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
    if (e.kind === "barrier" && diving && oldY >= (e.y ?? 0) + BARRIER_H) {
      s.y = (e.y ?? 0) + BARRIER_H;
      s.vy = 0;
      s.boostUntil = s.time + BOOST_WINDOW;
    } else {
      s.dizzyUntil = s.time + DIZZY_DURATION;
    }
  }
  if (s.course && !s.dead && s.time >= s.dizzyUntil && s.time - (s.nearMissAt ?? -10) >= 2.5) {
    for (const e of s.entities) {
      if (e.contacted || e.passed || (e.kind !== "train" && e.kind !== "bar" && e.kind !== "barrier")) continue;
      const front = e.z + e.len / 2;
      if (front < PLAYER_HALF_D || front > PLAYER_HALF_D + s.speed * dt) continue;
      e.passed = true;
      const sideGap = Math.abs(s.x - entityX(e)) - OBSTACLE_HALF_W - PLAYER_HALF_W;
      const heightGap = e.kind === "train" ? s.y - trainHeight(e)
        : e.kind === "bar" ? (e.y ?? 0) + BAR_BOTTOM - (s.y + (s.slideT > 0 && grounded(s) ? SLIDE_H : PLAYER_H))
          : s.y - (e.y ?? 0) - BARRIER_H;
      if ((sideGap > 0 && sideGap <= 0.64 && Math.abs(heightGap) < 3) ||
          (sideGap <= 0 && heightGap > 0.04 && heightGap <= 0.53)) {
        s.nearMissAt = s.time;
        break;
      }
    }
  }
}
