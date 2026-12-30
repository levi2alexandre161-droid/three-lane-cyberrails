export type CourseVersion = 1 | 2;
export const COURSE_VERSION = 2;
export const courseVersion = (value: unknown): CourseVersion => value === 2 ? 2 : 1;
export const MIXED_SOLO_COURSE_VERSION = 3;
export const ONCOMING_SOLO_COURSE_VERSION = 4;
export const EXPANDED_SOLO_COURSE_VERSION = 5;
export const SPACED_SOLO_COURSE_VERSION = 6;
export const BALANCED_SOLO_COURSE_VERSION = 7;
export const SOLO_COURSE_VERSION = 8;
export type SoloCourseVersion = CourseVersion | typeof MIXED_SOLO_COURSE_VERSION | typeof ONCOMING_SOLO_COURSE_VERSION | typeof EXPANDED_SOLO_COURSE_VERSION | typeof SPACED_SOLO_COURSE_VERSION | typeof BALANCED_SOLO_COURSE_VERSION | typeof SOLO_COURSE_VERSION;
export const soloCourseVersion = (value: unknown): SoloCourseVersion =>
  value === SOLO_COURSE_VERSION || value === BALANCED_SOLO_COURSE_VERSION || value === SPACED_SOLO_COURSE_VERSION || value === EXPANDED_SOLO_COURSE_VERSION || value === ONCOMING_SOLO_COURSE_VERSION || value === MIXED_SOLO_COURSE_VERSION ? value : courseVersion(value);
export const DUEL_TICK = 1 / 60;

type Pattern = "straight" | "siding" | "fork" | "steps" | "gates" | "slalom" | "yard";
type CoinShape = "curve" | "wave" | "diagonal" | "arc";
export type SignalRole = "clear" | "siding" | "upper" | "lower" | "gate" | "jump" | "blocked" | "roof-end";
export const SIGNAL_ROLES: readonly SignalRole[] = ["clear", "siding", "upper", "lower", "gate", "jump", "blocked", "roof-end"];
export const SETPIECES = ["crossing", "station", "lift", "secret", "ocean", "hologram"] as const;
export type SetpieceKind = typeof SETPIECES[number];
export type Setpiece = {kind: SetpieceKind; lane: number; length: number};

export type Landmark =
  | { kind: "coin"; lane: number; at: number; y: number; offset: number }
  | { kind: "signal"; lane: number; at: number; role: SignalRole }
  | { kind: "train"; lane: number; at: number; length: number; height: number; ramp: number; base: number; siding?: number; lift?: true }
  | { kind: "bar"; lane: number; at: number; moving?: "closing" | "opening" }
  | { kind: "barrier"; lane: number; at: number };
export type CourseSection = {
  pattern: Pattern;
  intensity: 0 | 1 | 2;
  items: Landmark[];
  safeLane: number;
  depth: number;
  recovery: number;
  setpiece?: Setpiece;
};
export type Course = { seed: number; recent: Pattern[]; section: number; lastIntensity: number };

export const COURSE_REACTION = 0.5;
export const COURSE_LANE_WIDTH = 2.3;
export const LOW_DECK = 0.6;
export const COURSE_TRAIN_HEIGHT = 2.728;
const LENGTH = 24;
const SIDING_START = 104;
const SIDING_END = 46;

export function gateLift(distance: number, motion: "opening" | "closing" = "closing") {
  if (motion === "opening") return 2.4 * (1 - smooth((distance - 16) / 27));
  // The panel stays shut for the crossing, lifts after the player has cleared it.
  return 2.4 * (smooth((distance - 28) / 23) + smooth((-distance - 2) / 12));
}

export function sidingOffset(front: number, from: number, start = SIDING_START) {
  return from * smooth((-front - SIDING_END) / (start - SIDING_END));
}

export function signalAspect(role: SignalRole, distance: number) {
  if (role === "blocked") return "red";
  if (role === "siding") return distance > SIDING_END ? "amber" : "red";
  if (role === "gate") return distance > 27 ? "amber" : "green";
  if (role === "lower" || role === "upper" || role === "jump" || role === "roof-end") return "amber";
  return "green";
}

const smooth = (value: number) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

function roll(course: Course) {
  course.seed = (Math.imul(course.seed, 1664525) + 1013904223) >>> 0;
  return course.seed / 4294967296;
}

export function buildSection(pattern: Pattern, mirror: boolean, speed: number, intensity: 0 | 1 | 2, safeSide = 0): CourseSection {
  const items: Landmark[] = [];
  const lane = (i: number) => mirror ? 2 - i : i;
  const train = (i: number, at: number, length: number, height = COURSE_TRAIN_HEIGHT, ramp = 0, base = 0, siding?: number) =>
    items.push({ kind: "train", lane: lane(i), at, length, height, ramp, base, ...(siding === undefined ? {} : { siding }) });
  const bar = (i: number, at: number, moving?: "closing" | "opening") =>
    items.push({ kind: "bar", lane: lane(i), at, ...(moving ? { moving } : {}) });
  const signal = (i: number, role: SignalRole, target = 0) => items.push({ kind: "signal", lane: lane(i), at: target - 9, role });
  const coins = (i: number, at: number, shape: CoinShape, to = i, raise = 0) => {
    for (let n = 0; n < 7; n++) {
      const t = n / 6;
      const y = shape === "arc" ? 0.8 + 1.3 * 4 * t * (1 - t)
        : shape === "wave" ? 0.9 + 0.4 * Math.sin(n * 1.25) : 0.8;
      const position = i + (to - i) * t;
      const nearest = Math.round(position);
      const sideways = shape === "curve" ? Math.sin(t * Math.PI * 2) * 0.45 : (position - nearest) * COURSE_LANE_WIDTH;
      items.push({ kind: "coin", lane: lane(nearest), at: at + n * 1.6, y: y + raise, offset: mirror ? -sideways : sideways });
    }
  };
  let safe = safeSide === 1 ? 2 : 0;
  const opposite = 2 - safe;
  switch (pattern) {
    case "straight":
      train(1, 5, LENGTH);
      coins(opposite, 1, intensity ? "wave" : "curve");
      break;
    case "siding":
      train(opposite, 0, 29, COURSE_TRAIN_HEIGHT, 0, 0, lane(opposite) === 2 ? 3.35 : -3.35);
      signal(opposite, "siding");
      coins(1, 4, "wave");
      break;
    case "fork": {
      const lowRamp = 5;
      const platform = 10;
      const ramp = Math.max(9, speed * 0.34);
      train(opposite, lowRamp, platform, LOW_DECK, lowRamp);
      train(opposite, lowRamp + platform + ramp, LENGTH, COURSE_TRAIN_HEIGHT, ramp, LOW_DECK);
      bar(1, 8);
      signal(opposite, "upper");
      signal(1, "lower");
      break;
    }
    case "steps": {
      // Meter lengths keep the timing equivalent from the slowest to the fastest map.
      const deck = Math.max(5, speed * 0.56);
      const gap = speed * (intensity === 2 ? 0.29 : 0.24);
      train(opposite, 4, deck, LOW_DECK, 4);
      train(opposite, 4 + deck + gap, deck, LOW_DECK);
      if (intensity === 2) train(opposite, 4 + 2 * (deck + gap), deck, LOW_DECK);
      signal(opposite, "jump");
      coins(1, 4, "arc");
      break;
    }
    case "gates": {
      const openingAt = 6 + Math.max(6, speed * 0.3);
      bar(1, 6, "closing");
      bar(opposite, openingAt, "opening");
      signal(1, "lower");
      signal(opposite, "gate", openingAt);
      if (intensity === 2) coins(1, 10 + speed * 1.05, "wave");
      break;
    }
    case "slalom":
      safe = 1;
      coins(0, 0, "arc");
      coins(2, 4, "curve");
      items.push({ kind: "barrier", lane: lane(0), at: 3.9 });
      bar(2, 8.2);
      break;
    case "yard": {
      safe = 1;
      const ramp = Math.max(8, speed * 0.38);
      train(0, ramp, 29, COURSE_TRAIN_HEIGHT, ramp);
      train(2, 9, 24);
      coins(0, ramp + 5, "wave", 0, COURSE_TRAIN_HEIGHT);
      break;
    }
  }
  if (pattern === "straight" && intensity === 0) {
    // Two outer tracks remain free except the optional wave on the far side.
    items.push({ kind: "coin", lane: lane(opposite), at: 14, y: 0.8, offset: 0.4 });
  } else if (pattern === "gates" && intensity !== 2) {
    coins(1, 12 + speed, "diagonal", opposite);
  }
  if (pattern !== "straight" || intensity > 0) signal(safe, "clear");
  const depth = items.reduce((tail, item) => Math.max(tail, item.at + (item.kind === "train" ? item.length : 0.7)), 0);
  const recovery = intensity === 2 ? 1.35 : intensity === 1 ? 1.06 : 1.58;
  return { pattern, items, intensity, depth, recovery: speed * recovery, safeLane: lane(safe) };
}

export function validSection(section: CourseSection, speed: number, laneChangeSeconds: number, jumpSeconds: number) {
  // A free rail accepts both grounded and jumping players and contains no lethal coins.
  const clearX = section.safeLane * COURSE_LANE_WIDTH;
  if (section.items.some(item => {
    if (item.kind === "signal") return false;
    const center = item.lane * COURSE_LANE_WIDTH;
    if (item.kind === "coin") return Math.abs(center + item.offset - clearX) <= 0.7;
    const siding = item.kind === "train" ? item.siding ?? 0 : 0;
    return Math.min(center, center + siding) - 1.3 <= clearX && Math.max(center, center + siding) + 1.3 >= clearX;
  })) return false;
  if (section.recovery / speed < COURSE_REACTION + 2 * laneChangeSeconds + 0.12) return false;
  for (const item of section.items) {
    if (item.kind !== "train") continue;
    if (item.siding && SIDING_END / speed < COURSE_REACTION + 2 * laneChangeSeconds) return false;
    if (item.base && !section.items.some(other => other.kind === "train" && other.lane === item.lane &&
      Math.abs(other.at + other.length - item.at + item.ramp) < 1e-6 && other.height === item.base)) return false;
    if (section.pattern === "steps" && !item.ramp) {
      const previous = section.items.reduce<Extract<Landmark, { kind: "train" }> | undefined>((nearest, other) =>
        other.kind === "train" && other.lane === item.lane && other.at < item.at &&
        (!nearest || other.at > nearest.at) ? other : nearest, undefined);
      if (previous?.kind !== "train") return false;
      // Take off 0.1 s before the edge, clear the nose, land before the next takeoff.
      const gap = (item.at - previous.at - previous.length) / speed;
      if (gap < 0.19 || gap + 0.16 >= jumpSeconds || item.length / speed < jumpSeconds - gap) return false;
    }
  }
  return true;
}

export function nextCourseSection(course: Course, time: number, speed: number, laneChangeSeconds: number, jumpSeconds: number) {
  const segment = course.section++;
  const level = time >= 92 ? 2 : time >= 27 ? 1 : 0;
  const intensity = (course.lastIntensity === 2 || segment % 5 === 4 ? 0 : level && roll(course) < 0.25 ? 1 : level) as 0 | 1 | 2;
  const pool: Pattern[] = intensity === 0 ? ["straight", "siding", "slalom", "fork"]
    : intensity === 1 ? ["siding", "fork", "steps", "gates", "slalom", "yard"]
    : ["steps", "gates", "fork", "siding", "yard"];
  const candidates = pool.filter(item => !course.recent.includes(item));
  const pattern = candidates[Math.floor(roll(course) * candidates.length)] ?? pool[0]!;
  const mirror = roll(course) < 0.5;
  const side = Math.floor(roll(course) * 2);
  const planned = buildSection(pattern, mirror, speed, intensity, side);
  const section = validSection(planned, speed, laneChangeSeconds, jumpSeconds) ? planned
    : buildSection("straight", mirror, speed, 0, side);
  course.recent = [...course.recent.slice(-1), section.pattern];
  course.lastIntensity = section.intensity;
  return section;
}


export function liftHeight(front: number, length: number) {
  return LOW_DECK + 0.65 * smooth((front - 1) / 9) * (1 - smooth((front - length + 8) / 6));
}

export function expandedSection(kind: SetpieceKind, mirror: boolean, speed: number): CourseSection {
  const outside = mirror ? 2 : 0;
  const clear = 2 - outside;
  const items: Landmark[] = [];
  const train = (lane: number, at: number, length: number, height = COURSE_TRAIN_HEIGHT, ramp = 0, lift?: true) =>
    items.push({ kind: "train", lane, at, length, height, ramp, base: 0, ...(lift ? {lift} : {}) });
  let length = 46;
  switch (kind) {
    case "crossing":
      train(outside, 18, 14);
      train(1, 34, 12);
      items.push({kind: "signal", lane: clear, at: -6, role: "clear"});
      break;
    case "station":
      train(outside, 10, 29, LOW_DECK, 6);
      items.push({kind: "bar", lane: 1, at: 24});
      items.push({kind: "signal", lane: outside, at: 1, role: "upper"});
      break;
    case "lift":
      train(outside, 9, 30, LOW_DECK, 7, true);
      items.push({kind: "signal", lane: outside, at: 0, role: "upper"});
      break;
    case "secret":
      train(outside, 10, 28, LOW_DECK, 6);
      items.push({kind: "bar", lane: 1, at: 17});
      for (let i = 0; i < 5; i++) items.push({kind: "coin", lane: outside, at: 20+i*2.8, y: LOW_DECK + 2.4, offset: 0});
      break;
    case "ocean":
      length = 64;
      train(outside, 18, 26, COURSE_TRAIN_HEIGHT, 9);
      break;
    case "hologram":
      length = 39;
      break;
  }
  return {pattern:"straight", items, safeLane:clear, intensity:1, depth:length, recovery:speed*1.35,
    setpiece:{kind, lane: kind === "hologram" ? 1 : outside, length}};
}

export const FREIGHT_HEIGHT = 3.9;

export function freightDetour(safeLane: number, index: number, speed: number): CourseSection {
  const items: Landmark[] = [];
  const lanes = [0, 1, 2].filter(lane => lane !== safeLane);
  if (index % 2) lanes.reverse();
  const stagger = index % 3 === 1 ? speed * 0.2 : 0;
  let depth = 0;
  lanes.forEach((lane, i) => {
    const at = i * stagger;
    const length = 19 + ((index + i) % 3) * 4;
    items.push({ kind: "train", lane, at, length, height: FREIGHT_HEIGHT, ramp: 0, base: 0 });
    items.push({ kind: "signal", lane, at: at - 12, role: "blocked" });
    depth = Math.max(depth, at + length);
  });
  return { pattern: "yard", intensity: 2, items, safeLane, depth, recovery: speed * 1.08 };
}

export function rebalanceSoloSection(section: CourseSection, speed: number, elapsed: number, rest: boolean): CourseSection {
  const items = section.items.filter(item => item.kind !== "signal" || item.role !== "clear");
  if (section.pattern === "fork" || section.pattern === "yard") {
    const index = items.findIndex(item => item.kind === "train" && item.height === COURSE_TRAIN_HEIGHT && item.ramp > 0);
    const roof = items[index];
    if (roof?.kind === "train") {
      const length = Math.min(roof.length, Math.max(18, speed * 0.8));
      items[index] = { ...roof, length };
      items.push({ kind: "signal", lane: roof.lane, at: roof.at + length - speed * 0.56, role: "roof-end" });
    }
  }
  if (section.setpiece?.kind === "hologram") {
    const lane = 2 - section.safeLane;
    items.push({ kind: "train", lane, at: 26, length: 18, height: COURSE_TRAIN_HEIGHT, ramp: 0, base: 0 });
    items.push({ kind: "signal", lane, at: 14, role: "blocked" });
  }
  const depth = items.reduce((end, item) => Math.max(end, item.at + (item.kind === "train" ? item.length : 0.7)), section.setpiece?.length ?? 0);
  const reduction = 0.08 + Math.min(1, elapsed / 100) * 0.2;
  const recovery = rest ? Math.max(1.23, section.recovery / speed - 0.08) : Math.max(0.98, section.recovery / speed - reduction);
  return { ...section, items, depth, recovery: speed * recovery };
}
