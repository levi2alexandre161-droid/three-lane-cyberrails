import { activateBoard, applyAction, createSoloSim, step, type Action, type SimState } from "./sim.ts";
import type { SoloCourseVersion } from "./course.ts";

export type YesCoinAction = Action | "board";
export type YesCoinReplay = { ticks: number; moves: string };

const actions = ["left", "right", "jump", "slide", "board"] as const;
const maxActionsPerTick = 8;
const tickSeconds = 1 / 60;
const maxTicks = 60 * 60 * 60 * 4;
const moveWidth = 6;
export const YESCOIN_MAX_MOVES_LENGTH = 96_000;

export function createYesCoinSim(seed: number, speedMul: number, christmas: boolean, version: SoloCourseVersion = 1) {
  const state = createSoloSim(seed, speedMul, true, christmas, "yescoin", version);
  state.solo!.trackVariations = true;
  return state;
}

export function yesCoinMs(ticks: number) {
  return Math.floor(ticks * 1000 / 60);
}

function applyMove(state: SimState, action: YesCoinAction) {
  if (action === "board") activateBoard(state);
  else applyAction(state, action);
}

export class YesCoinRecorder {
  #ticks = 0;
  #moves = "";
  #elapsed = 0;
  #pending: YesCoinAction[] = [];
  #recordable = true;

  frame(state: SimState, delta: number, input: readonly YesCoinAction[]) {
    for (const action of input) {
      if (this.#pending.length >= maxActionsPerTick) break;
      this.#pending.push(action);
    }
    this.#elapsed += delta;
    while (this.#elapsed + 1e-9 >= tickSeconds && !state.dead) {
      for (const action of this.#pending) {
        if (this.#recordable) {
          this.#moves += this.#ticks.toString(36).padStart(moveWidth - 1, "0") + actions.indexOf(action);
          if (this.#moves.length > YESCOIN_MAX_MOVES_LENGTH) this.#recordable = false;
        }
        applyMove(state, action);
      }
      this.#pending.length = 0;
      step(state, tickSeconds);
      this.#ticks++;
      this.#elapsed -= tickSeconds;
    }
  }

  replay(): YesCoinReplay | null {
    return this.#recordable && this.#ticks <= maxTicks ? { ticks: this.#ticks, moves: this.#moves } : null;
  }
}

export function isYesCoinReplay(value: unknown): value is YesCoinReplay {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { ticks, moves } = value as YesCoinReplay;
  return Object.keys(value).length === 2 &&
    Number.isSafeInteger(ticks) && ticks > 0 && ticks <= maxTicks &&
    typeof moves === "string" && moves.length <= YESCOIN_MAX_MOVES_LENGTH &&
    /^(?:[0-9a-z]{5}[0-4])*$/.test(moves);
}

export function replayYesCoin(seed: number, speedMul: number, christmas: boolean, { ticks, moves }: YesCoinReplay, version: SoloCourseVersion = 1) {
  const state = createYesCoinSim(seed, speedMul, christmas, version);
  let offset = 0;
  let nextTick = moves ? parseInt(moves.slice(0, moveWidth - 1), 36) : Infinity;
  for (let tick = 0; tick < ticks && !state.dead; tick++) {
    let count = 0;
    while (nextTick === tick) {
      if (++count > maxActionsPerTick) return null;
      applyMove(state, actions[Number(moves[offset + moveWidth - 1])]!);
      offset += moveWidth;
      nextTick = offset < moves.length ? parseInt(moves.slice(offset, offset + moveWidth - 1), 36) : Infinity;
      if (nextTick < tick) return null;
    }
    step(state, tickSeconds);
    if (state.dead && tick === ticks - 1 && offset === moves.length) return state.solo!;
  }
  return null;
}
