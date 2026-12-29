import { describe, expect, it } from "vitest";
import {
  botScore,
  botTick,
  encodeMove,
  inspectRankedReplay,
  RANKED_HZ,
  RANKED_LIMIT,
  SKILLED_BOT_VERSION,
  rankIndex,
  RANKS,
  rankedDelta,
  rankedOutcome,
  replayRanked,
} from "../../supabase/functions/_shared/runner/competitive";
import { createSim } from "@/game/sim/sim";

describe("patentes competitivas", () => {
  it("usa todos os marcos da arte aprovada e troca de patente no ponto exato", () => {
    expect(RANKS.map(({ min }) => min)).toEqual([0, 1000, 2500, 5000, 9000, 15000, 25000, 40000]);
    for (let i = 1; i < RANKS.length; i++) {
      expect(rankIndex(RANKS[i]!.min - 1)).toBe(i - 1);
      expect(rankIndex(RANKS[i]!.min)).toBe(i);
    }
  });

  it("aplica limites por dificuldade e impede saldo negativo", () => {
    expect(rankedDelta("easy", "win", 500)).toBe(0);
    expect(rankedDelta("easy", "loss", 500)).toBe(0);
    expect(rankedDelta("medium", "win", 500)).toBe(25);
    expect(rankedDelta("medium", "loss", 500)).toBe(0);
    for (const mode of ["hard", "impossible", "online"] as const) {
      expect(rankedDelta(mode, "win", 500)).toBe(200);
      expect(rankedDelta(mode, "loss", 500)).toBe(-80);
      expect(rankedDelta(mode, "loss", 43)).toBe(-43);
      expect(rankedDelta(mode, rankedOutcome(90, 90), 500)).toBe(0);
    }
  });

  it("diferencia o desempenho dos bots e rejeita uma corrida encerrada artificialmente", () => {
    const scores = (["easy", "medium", "hard"] as const).map((mode) =>
      [2, 4, 6, 9, 11].reduce((sum, seed) => sum + botScore(seed, mode), 0),
    );
    expect(scores[1]!).toBeGreaterThan(scores[0]!);
    expect(scores[2]!).toBeGreaterThan(scores[1]!);
    expect(replayRanked(42, 1, "")).toBeNull();
    expect(replayRanked(42, 5400, "")).toBeNull();
    expect(replayRanked(42, 2, "00000001")).toBeNull();
  });

  it("faz a Difícil se movimentar mais e a Impossível reagir por toda a corrida", () => {
    const seeds = [1, 3, 7, 11, 19, 30, 2282150917, 4288038418];
    function race(seed: number, difficulty: "hard" | "impossible", version: number) {
      const state = createSim(seed, 1, 2);
      const actions = { left: 0, right: 0, jump: 0, slide: 0 };
      let ticks = 0;
      let lastMove = 0;
      let longestPause = 0;
      let moves = "";
      for (; ticks < RANKED_LIMIT && !state.dead; ticks++) {
        const move = botTick(state, difficulty, ticks, version);
        if (!move) continue;
        actions[move]++;
        moves += encodeMove(ticks, move);
        longestPause = Math.max(longestPause, ticks - lastMove);
        lastMove = ticks;
      }
      return { ticks, moves, actions, longestPause: Math.max(longestPause, ticks - lastMove) };
    }
    const oldHard = seeds.map(seed => race(seed, "hard", 2));
    const hard = seeds.map(seed => race(seed, "hard", SKILLED_BOT_VERSION));
    const impossible = seeds.map(seed => race(seed, "impossible", SKILLED_BOT_VERSION));
    const total = (runs: ReturnType<typeof race>[]) => runs.reduce((ticks, run) => ticks + run.ticks, 0);
    const activity = (runs: ReturnType<typeof race>[]) =>
      runs.reduce((sum, run) => sum + run.moves.length / 4, 0) / total(runs);
    expect(activity(hard)).toBeGreaterThan(activity(oldHard) * 1.3);
    expect(activity(impossible)).toBeGreaterThan(activity(hard));
    expect(total(impossible)).toBeGreaterThanOrEqual(total(hard));
    impossible.forEach((run, index) => {
      expect(run.ticks).toBeGreaterThan(70 * RANKED_HZ);
      expect(run.longestPause).toBeLessThan(3 * RANKED_HZ);
      expect(Object.values(run.actions).every(count => count > 0)).toBe(true);
      expect(inspectRankedReplay(seeds[index]!, run.ticks, run.moves, 2)?.ticks).toBe(run.ticks);
      expect(botScore(seeds[index]!, "impossible", SKILLED_BOT_VERSION, 2)).toBe(run.ticks);
    });
  });
});
