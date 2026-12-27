import { describe, expect, it } from "vitest";
import {
  botScore,
  rankIndex,
  RANKS,
  rankedDelta,
  rankedOutcome,
  replayRanked,
} from "../../supabase/functions/_shared/runner/competitive";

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
    for (const mode of ["hard", "online"] as const) {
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
});
