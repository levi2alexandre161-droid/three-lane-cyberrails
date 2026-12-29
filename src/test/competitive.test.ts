import { describe, expect, it } from "vitest";
import {
  botScore,
  botTick,
  encodeMove,
  ENDURANCE_BOT_VERSION,
  inspectRankedReplay,
  LEGACY_SKILLED_BOT_VERSION,
  RANKED_HZ,
  RANKED_LIMIT,
  SKILLED_BOT_VERSION,
  rankIndex,
  RANKS,
  rankedDelta,
  rankedLimit,
  rankedOutcome,
  replayRanked,
  selectEnduranceRival,
  tickRanked,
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
      expect(rankedDelta(mode, "win", 500)).toBe(mode === "impossible" ? 300 : 200);
      expect(rankedDelta(mode, "loss", 500)).toBe(-80);
      expect(rankedDelta(mode, "loss", 43)).toBe(-43);
      expect(rankedDelta(mode, rankedOutcome(90, 90), 500)).toBe(0);
    }
    expect(rankedDelta("impossible", "win", 500, true, ENDURANCE_BOT_VERSION)).toBe(200);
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
    const hard = seeds.map(seed => race(seed, "hard", LEGACY_SKILLED_BOT_VERSION));
    const impossible = seeds.map(seed => race(seed, "impossible", LEGACY_SKILLED_BOT_VERSION));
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
      expect(botScore(seeds[index]!, "impossible", LEGACY_SKILLED_BOT_VERSION, 2)).toBe(run.ticks);
    });
  });

  it.each([
    { difficulty: "hard", minimum: 135, duration: 210, oldDuration: 135 },
    { difficulty: "impossible", minimum: 245, duration: 360, oldDuration: 150 },
  ] as const)("admite um rival $difficulty cujo percurso respeita os tempos e pode ser reproduzido", ({
    difficulty, minimum, duration, oldDuration,
  }) => {
    const limit = rankedLimit(difficulty, SKILLED_BOT_VERSION);
    expect(limit).toBe(duration * RANKED_HZ);
    expect(rankedLimit(difficulty, LEGACY_SKILLED_BOT_VERSION)).toBe(RANKED_LIMIT);
    expect(rankedLimit(difficulty, ENDURANCE_BOT_VERSION)).toBe(oldDuration * RANKED_HZ);
    for (const mode of ["easy", "medium", "online", "tournament"] as const)
      expect(rankedLimit(mode, SKILLED_BOT_VERSION)).toBe(RANKED_LIMIT);

    const uniqueSeeds = new Set<number>();
    for (let entropy = 0; entropy < 24; entropy++) {
      const rival = selectEnduranceRival(difficulty, entropy);
      expect(rival).not.toBeNull();
      const { seed, ticks } = rival!;
      uniqueSeeds.add(seed);
      expect(ticks).toBeGreaterThanOrEqual(minimum * RANKED_HZ);
      expect(ticks).toBeLessThan(limit);
      const state = createSim(seed, 1, 2);
      let moves = "";
      let lastMove = 0;
      let elapsed = 0;
      let longestPause = 0;
      while (!state.dead && elapsed < limit) {
        const tick = elapsed++;
        const move = botTick(state, difficulty, tick, SKILLED_BOT_VERSION);
        if (!move) continue;
        longestPause = Math.max(longestPause, tick - lastMove);
        lastMove = tick;
        moves += encodeMove(tick, move);
      }
      expect(elapsed).toBe(ticks);
      expect(state.dead).toBe(true);
      if (difficulty === "impossible") expect(longestPause).toBeLessThan(4 * RANKED_HZ);
      expect(inspectRankedReplay(seed, ticks, moves, 2, limit)?.ticks).toBe(ticks);
      expect(inspectRankedReplay(seed, ticks - 1, moves, 2, limit)).toBeNull();
      expect(inspectRankedReplay(seed, ticks, moves, 2)).toBeNull();
    }
    expect(uniqueSeeds.size).toBe(24);
    const human = createSim(1, 1, 2);
    let ticks = 0;
    while (!human.dead && ticks < RANKED_LIMIT) {
      tickRanked(human);
      ticks++;
    }
    expect(ticks).toBeLessThan(RANKED_LIMIT);
    expect(inspectRankedReplay(1, ticks, "", 2, limit)?.ticks).toBe(ticks);
  }, 30_000);

  it("aceita um replay sobrevivente até o último quadro de seis minutos", () => {
    const seed = 4112793716;
    const limit = rankedLimit("impossible", SKILLED_BOT_VERSION);
    const runner = createSim(seed, 1, 2);
    let moves = "";
    for (let tick = 0; tick < limit; tick++) {
      const action = botTick(runner, "impossible", tick, SKILLED_BOT_VERSION);
      if (action) moves += encodeMove(tick, action);
    }
    expect(runner.dead).toBe(false);
    expect(inspectRankedReplay(seed, limit, moves, 2, limit)?.ticks).toBe(limit);
    expect(inspectRankedReplay(seed, limit - 1, moves, 2, limit)).toBeNull();
    expect(inspectRankedReplay(seed, limit + 1, moves, 2, limit)).toBeNull();
  });
});
