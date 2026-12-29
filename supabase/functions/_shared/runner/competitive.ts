import { applyAction, createSim, grounded, LANES, PLAYER_HALF_D, step, type Action, type Entity, type SimState } from "./sim.ts";
import { COURSE_VERSION, type CourseVersion } from "./course.ts";

export const RANKS = [
  { name: "Bronze", min: 0, color: "#ed9356" },
  { name: "Prata", min: 1000, color: "#d2d9e4" },
  { name: "Ouro", min: 2500, color: "#ffc84d" },
  { name: "Platina", min: 5000, color: "#5af5ee" },
  { name: "Diamante", min: 9000, color: "#51a8ff" },
  { name: "Carmesim", min: 15000, color: "#ff4565" },
  { name: "Éter", min: 25000, color: "#c681ff" },
  { name: "Lenda", min: 40000, color: "#ffe39a" },
] as const;

export const BOT_MODES = ["easy", "medium", "hard", "impossible"] as const;
export const LEGACY_SKILLED_BOT_VERSION = 3;
export const ENDURANCE_BOT_VERSION = 4;
export const SKILLED_BOT_VERSION = 5;
export const MODES = ["online", ...BOT_MODES, "tournament"] as const;
export type RankedMode = (typeof MODES)[number];
export type Outcome = "win" | "loss" | "draw";
export const RANKED_HZ = 60;
export const RANKED_LIMIT = RANKED_HZ * 90;
const LEGACY_MOVE_LENGTH = 12000;
const IMPOSSIBLE_RACE_LIMIT = RANKED_HZ * 360;
export const RANKED_MAX_MOVES_LENGTH = IMPOSSIBLE_RACE_LIMIT * 4;
export const LONG_REPLAY_PREFIX = "replay:best:v2:long:";
export const RANKED_ACTIONS: readonly Action[] = ["left", "right", "jump", "slide"];

export function rankedLimit(mode: RankedMode, botVersion = 1) {
  if (botVersion === SKILLED_BOT_VERSION) {
    if (mode === "hard") return RANKED_HZ * 210;
    if (mode === "impossible") return IMPOSSIBLE_RACE_LIMIT;
  }
  if (botVersion === ENDURANCE_BOT_VERSION) {
    if (mode === "hard") return RANKED_HZ * 135;
    if (mode === "impossible") return RANKED_HZ * 150;
  }
  return RANKED_LIMIT;
}

export function rankedMoveLength(limit: number) {
  return limit > RANKED_HZ * 150 ? Math.min(limit * 4, RANKED_MAX_MOVES_LENGTH) : LEGACY_MOVE_LENGTH;
}

export function rankIndex(points: number) {
  return RANKS.reduce((index, rank, i) => (points >= rank.min ? i : index), 0);
}

export function rankedOutcome(player: number, opponent: number): Outcome {
  return player === opponent ? "draw" : player > opponent ? "win" : "loss";
}

export function rankedDelta(mode: RankedMode, outcome: Outcome, points: number, paid = true, botVersion = SKILLED_BOT_VERSION) {
  if (!paid || outcome === "draw" || mode === "easy" || mode === "tournament") return 0;
  if (outcome === "loss") return mode === "medium" ? 0 : -Math.min(80, points);
  if (mode === "impossible" && botVersion === SKILLED_BOT_VERSION) return 300;
  return mode === "medium" ? 25 : 200;
}

export function tickRanked(state: SimState, action?: Action) {
  if (action) applyAction(state, action);
  step(state, 1 / RANKED_HZ);
}

// Each token stores the tick in three base-36 characters and the action in one.
export function encodeMove(tick: number, action: Action) {
  return tick.toString(36).padStart(3, "0") + RANKED_ACTIONS.indexOf(action);
}

export function replayRanked(seed: number, ticks: number, moves: string): number | null {
  return inspectRankedReplay(seed, ticks, moves)?.ticks ?? null;
}

export function inspectRankedReplay(seed: number, ticks: number, moves: string, version: CourseVersion = 1, limit = RANKED_LIMIT) {
  if (
    !Number.isInteger(ticks) ||
    ticks < 1 ||
    ticks > limit ||
    moves.length > Math.min(ticks * 4, rankedMoveLength(limit)) ||
    !/^(?:[0-9a-z]{3}[0-3])*$/.test(moves)
  )
    return null;
  const state = createSim(seed, 1, version);
  const avoided = new Set<number>();
  let next = 0;
  let at = moves ? parseInt(moves.slice(0, 3), 36) : Infinity;
  for (let tick = 0; tick < ticks; tick++) {
    let action: Action | undefined;
    if (tick === at) {
      action = RANKED_ACTIONS[Number(moves[next + 3])];
      next += 4;
      at = next < moves.length ? parseInt(moves.slice(next, next + 3), 36) : Infinity;
      if (at <= tick) return null;
    }
    const lane = state.lane;
    const jumping = state.vy;
    const sliding = state.slideT;
    const threat = action && state.entities.find(entity =>
      entity.lane === lane && !entity.broken && (entity.kind === "train" || entity.kind === "bar" || entity.kind === "barrier") &&
      !entity.ramp && entity.z + entity.len / 2 < -2 &&
      entity.z + entity.len / 2 > -state.speed * 0.45);
    tickRanked(state, action);
    if (threat && !state.dead && (state.lane !== lane || state.vy > jumping + 0.5 || state.slideT > sliding + 0.05))
      avoided.add(threat.id);
    if (state.dead && tick !== ticks - 1) return null;
  }
  return next === moves.length && (state.dead || ticks === limit)
    ? { ticks, distance: Math.floor(state.distance), precision: avoided.size } : null;
}

export type BotDifficulty = typeof BOT_MODES[number];

export function isBotMode(mode: string): mode is BotDifficulty {
  return mode === "easy" || mode === "medium" || mode === "hard" || mode === "impossible";
}

export function recordedMove(moves: string, at: number, cursor: { offset: number }): Action | undefined {
  if (cursor.offset >= moves.length || parseInt(moves.slice(cursor.offset, cursor.offset + 3), 36) !== at) return;
  const action = RANKED_ACTIONS[Number(moves[cursor.offset + 3])];
  cursor.offset += 4;
  return action;
}

function repositionRival(
  state: SimState,
  difficulty: BotDifficulty,
  tick: number,
): Action | undefined {
  const interval = difficulty === "easy" ? 150 : difficulty === "medium" ? 120 : 96;
  if (tick % interval !== Math.floor(interval / 2) || !grounded(state) || state.slideT > 0) return;
  const laneClear = (lane: number) =>
    lane >= 0 &&
    lane <= 2 &&
    !state.entities.some(
      (entity) =>
        entity.lane === lane && entity.kind !== "signal" &&
        !entity.broken &&
        entity.z - entity.len / 2 < 0.6 &&
        -entity.z - entity.len / 2 < (state.speed + Math.max(0, entity.vz)) * 1.5,
    );
  if (!laneClear(state.lane)) return;
  // Give the lane change time to finish before another decision is needed.
  const side = Math.floor(tick / interval) % 2 === 0 ? -1 : 1;
  if (laneClear(state.lane + side)) return side < 0 ? "left" : "right";
  if (laneClear(state.lane - side)) return side > 0 ? "left" : "right";
  return;
}

export function botTick(state: SimState, difficulty: BotDifficulty, tick: number, version = 1) {
  if (difficulty === "impossible" || (difficulty === "hard" &&
    (version === LEGACY_SKILLED_BOT_VERSION || version === ENDURANCE_BOT_VERSION || version === SKILLED_BOT_VERSION))) {
    const action = skilledMove(state, difficulty, tick, version);
    tickRanked(state, action);
    return action;
  }
  const fatigueAfter = difficulty === "medium" ? 16 + (state.seed % 9) : 53 + (state.seed % 18);
  const fatigue = tick >= RANKED_HZ * fatigueAfter;
  const interval =
    difficulty === "easy" ? 22 : difficulty === "medium" ? (fatigue ? 25 : 13) : fatigue ? 17 : 6;
  let action: Action | undefined;
  if (tick % interval === 0) {
    const horizon = state.speed * (difficulty === "hard" && !fatigue ? 0.4 : 0.28);
    const nearest = (lane: number) => {
      let distance = Infinity;
      let kind = "";
      for (const entity of state.entities) {
        if (entity.kind === "signal") continue;
        const front = -entity.z - entity.len / 2;
        if (entity.lane !== lane || entity.z - entity.len / 2 > 0.5 || front >= distance) continue;
        distance = front - entity.vz * 0.28;
        kind = entity.kind;
      }
      return { distance, kind };
    };
    const ahead = nearest(state.lane);
    if (ahead.distance < horizon) {
      const left = state.lane > 0 ? nearest(state.lane - 1).distance : -Infinity;
      const right = state.lane < 2 ? nearest(state.lane + 1).distance : -Infinity;
      if (Math.max(left, right) > horizon + 1) action = left >= right ? "left" : "right";
      else if (ahead.kind === "bar") action = "slide";
      else if (ahead.kind !== "train" || difficulty === "hard") action = "jump";
    }
  }
  if (!action && version === 2) action = repositionRival(state, difficulty, tick);
  tickRanked(state, action);
  return action;
}

type Rival = {
  random: number;
  preview: SimState;
  hazards: Entity[];
  nextCheck: number;
  nextMove: number;
  lastMove: Action | undefined;
  fatigueAt: number;
};

const rivals = new WeakMap<SimState, Rival>();

function varied(rival: Rival) {
  rival.random = (Math.imul(rival.random, 1664525) + 1013904223) >>> 0;
  return rival.random / 4294967296;
}

function forecast(state: SimState, rival: Rival, ticks: number, move?: Action) {
  const preview = rival.preview;
  const { entities, pool, windows } = preview;
  for (const entity of entities) pool.release(entity);
  entities.length = windows.length = 0;
  // Nearby obstacles suffice for this horizon. Give copies to the real physics engine.
  Object.assign(preview, state, { entities, pool, windows, nextSpawnAt: Infinity });
  for (const entity of rival.hazards) entities.push(Object.assign(pool.acquire(), entity));
  if (move) applyAction(preview, move);
  let clearance = ticks;
  for (let i = 0; i < ticks; i++) {
    step(preview, 1 / RANKED_HZ);
    if (preview.dead) return i - 2 * ticks;
    if (preview.dizzyUntil > state.dizzyUntil || preview.boostUntil > state.boostUntil)
      clearance = Math.min(clearance, i - ticks);
  }
  return clearance;
}

const MOVEMENT_STYLES: readonly Action[] = ["left", "right", "jump", "right", "left", "slide"];

function skilledMove(state: SimState, difficulty: "hard" | "impossible", tick: number, version: number): Action | undefined {
  const impossible = difficulty === "impossible";
  const extended = version === SKILLED_BOT_VERSION;
  const endurance = extended || version === ENDURANCE_BOT_VERSION;
  let rival = rivals.get(state);
  if (!rival || tick === 0) {
    const fatigueAt = extended
      ? impossible ? 238 + state.seed % 90 : 120 + state.seed % 52
      : (endurance ? (impossible ? 116 : 93) : (impossible ? 70 : 46)) + state.seed % 15;
    rival = {
      random: state.seed,
      preview: createSim(),
      hazards: [],
      nextCheck: 0,
      nextMove: 16,
      lastMove: undefined,
      fatigueAt: fatigueAt * RANKED_HZ,
    };
    rivals.set(state, rival);
  }
  if (tick < rival.nextCheck) return;
  const fatigue = tick >= rival.fatigueAt;
  rival.nextCheck = tick + (impossible ? fatigue ? 12 : extended ? 4 : 5 : fatigue ? 15 : endurance ? 6 : 8);
  const horizon = impossible ? (fatigue ? (endurance ? 13 : 15) : (extended ? 56 : 46))
    : (fatigue ? (endurance ? 17 : 19) : (endurance ? 40 : 35));
  const settled = Math.abs(state.x - LANES[state.lane]!) < 0.10;
  const groundedNow = grounded(state) && state.vy <= 0;
  const options: Action[] = [];
  if (groundedNow) options.push("jump");
  if (state.slideT === 0) options.push("slide");
  if (settled && state.lane > 0) options.push("left");
  if (settled && state.lane < 2) options.push("right");

  const seconds = horizon / RANKED_HZ;
  rival.hazards.length = 0;
  for (const entity of state.entities) {
    if (entity.broken || entity.star || entity.kind === "signal" || entity.kind === "token" || entity.kind === "rocket") continue;
    if (entity.z - entity.len / 2 > PLAYER_HALF_D + 0.8) continue;
    if (entity.z + entity.len / 2 + (entity.ramp ?? 0) + (state.speed + Math.max(0, entity.vz) + 0.3) * seconds >= -1)
      rival.hazards.push(entity);
  }
  const risk = rival.hazards.length ? forecast(state, rival, horizon) : horizon;
  let move: Action | undefined;
  if (risk < horizon) {
    const contactIn = risk < -horizon ? risk + 2 * horizon : risk + horizon;
    let best = risk;
    for (const action of options) {
      // A jump timed close to a coin line can clear its last coin as well as the first.
      if (action === "jump" && contactIn > 18) continue;
      const clearance = forecast(state, rival, horizon, action);
      if (clearance > best) {
        best = clearance;
        move = action;
      }
    }
  } else if (tick >= rival.nextMove && settled && groundedNow && !state.slideT) {
    const start = Math.floor(varied(rival) * MOVEMENT_STYLES.length);
    for (let i = 0; i < MOVEMENT_STYLES.length; i++) {
      const action = MOVEMENT_STYLES[(start + i) % MOVEMENT_STYLES.length]!;
      if (action === rival.lastMove || !options.includes(action)) continue;
      if (!rival.hazards.length || forecast(state, rival, horizon, action) === horizon) {
        move = action;
        break;
      }
    }
  }
  if (move) {
    rival.lastMove = move;
    const vertical = move === "jump" || move === "slide";
    rival.nextMove = tick + (impossible ? 29 : 47) + Math.floor(varied(rival) * (impossible ? 28 : 40)) + (vertical ? 8 : 0);
  }
  return move;
}

export function botScore(seed: number, difficulty: BotDifficulty, version = 1, track: CourseVersion = 1) {
  const state = createSim(seed, 1, track);
  const limit = rankedLimit(difficulty, version);
  for (let tick = 0; tick < limit; tick++) {
    botTick(state, difficulty, tick, version);
    if (state.dead) return tick + 1;
  }
  return limit;
}

const ENDURANCE_SEEDS = {
  hard: [
    2317076805, 4190546400, 2853491647, 2460527380, 4001646950, 962285965, 3866940878, 2075030628,
    3069086410, 986461598, 1744066176, 149180265, 1760285108, 1438271750, 1115200561, 3952306140,
  ],
  impossible: [
    2361895422, 4190546400, 2460527380, 962285965, 2136294792, 2009049927, 250461969, 3866940878,
    2400445141, 2476693040, 2727179215, 687427298, 2075030628, 1684976755, 288288566, 2870180824,
  ],
} as const;

// [Course seed, verified collision tick] for v5 on course v2. The tests replay every entry.
const EXTENDED_RIVALS = {
  hard: [
    [695303521, 9752], [1869199966, 9673], [2440344690, 9828], [2541683309, 9890],
    [686203482, 9850], [264129858, 8441], [1733503929, 8523], [1761215997, 9602],
    [943513125, 10280], [845945759, 10829], [3194194217, 10550], [4112793716, 10685],
    [1816686915, 10968], [2831705542, 11655], [1105194791, 10588], [3281628828, 10258],
    [161872192, 11763], [262082033, 12212], [1946876235, 11713], [2027751735, 12493],
    [3916519954, 12490], [3848493372, 12078], [3468943460, 12133], [1403694059, 12520],
  ],
  impossible: [
    [3449812812, 17006], [943513125, 16697], [845945759, 16274], [1816686915, 15851],
    [686203482, 15735], [3281400751, 16646], [3827622340, 15182], [1972568705, 16192],
    [1869199966, 17619], [2440344690, 19214], [2831705542, 19277], [3313402088, 19478],
    [1105194791, 19166], [3281628828, 17461], [1946876235, 17654], [3634658862, 19152],
    [695303521, 19742], [2424490555, 19670], [161872192, 20826], [3194194217, 20655],
    [3104127106, 21197], [719284675, 21350], [2176930780, 21461], [1265208745, 21564],
  ],
} as const;

export function selectEnduranceRival(difficulty: "hard" | "impossible", entropy: number, version = SKILLED_BOT_VERSION) {
  if (version === SKILLED_BOT_VERSION) {
    const rivals = EXTENDED_RIVALS[difficulty];
    const [seed, ticks] = rivals[(entropy >>> 0) % rivals.length]!;
    return { seed, ticks };
  }
  const minimum = RANKED_HZ * (difficulty === "hard" ? 100 : 120);
  const ceiling = difficulty === "hard" ? RANKED_HZ * 120 : rankedLimit(difficulty, ENDURANCE_BOT_VERSION);
  const fallback = ENDURANCE_SEEDS[difficulty];
  let seed = entropy >>> 0 || 1;
  const check = (candidate: number) => {
    const ticks = botScore(candidate, difficulty, ENDURANCE_BOT_VERSION, COURSE_VERSION);
    return ticks >= minimum && ticks < ceiling ? { seed: candidate, ticks } : null;
  };
  // Bound the work on admission. Recheck a tested track when random tracks miss the timing window.
  for (let attempt = 0; attempt < 2; attempt++) {
    const rival = check(seed);
    if (rival) return rival;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0 || 1;
  }
  return check(fallback[seed % fallback.length]!);
}
