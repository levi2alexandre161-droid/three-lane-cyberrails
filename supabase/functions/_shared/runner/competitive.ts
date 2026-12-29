import { applyAction, createSim, grounded, step, type Action, type SimState } from "./sim.ts";
import type { CourseVersion } from "./course.ts";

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

export const MODES = ["online", "easy", "medium", "hard", "tournament"] as const;
export type RankedMode = (typeof MODES)[number];
export type Outcome = "win" | "loss" | "draw";
export const RANKED_HZ = 60;
export const RANKED_LIMIT = RANKED_HZ * 90;
export const RANKED_ACTIONS: readonly Action[] = ["left", "right", "jump", "slide"];

export function rankIndex(points: number) {
  return RANKS.reduce((index, rank, i) => (points >= rank.min ? i : index), 0);
}

export function rankedOutcome(player: number, opponent: number): Outcome {
  return player === opponent ? "draw" : player > opponent ? "win" : "loss";
}

export function rankedDelta(mode: RankedMode, outcome: Outcome, points: number, paid = true) {
  if (!paid || outcome === "draw" || mode === "easy" || mode === "tournament") return 0;
  if (outcome === "loss") return mode === "medium" ? 0 : -Math.min(80, points);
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

export function inspectRankedReplay(seed: number, ticks: number, moves: string, version: CourseVersion = 1) {
  if (
    !Number.isInteger(ticks) ||
    ticks < 1 ||
    ticks > RANKED_LIMIT ||
    moves.length > 12000 ||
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
  return next === moves.length && (state.dead || ticks === RANKED_LIMIT)
    ? { ticks, distance: Math.floor(state.distance), precision: avoided.size } : null;
}

export type BotDifficulty = "easy" | "medium" | "hard";

export function isBotMode(mode: string): mode is BotDifficulty {
  return mode === "easy" || mode === "medium" || mode === "hard";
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

export function botScore(seed: number, difficulty: BotDifficulty, version = 1, track: CourseVersion = 1) {
  const state = createSim(seed, 1, track);
  for (let tick = 0; tick < RANKED_LIMIT; tick++) {
    botTick(state, difficulty, tick, version);
    if (state.dead) return tick + 1;
  }
  return RANKED_LIMIT;
}
