export const missions = [
  { id: "time", name: "Corredor Ágil", goal: 120, unit: "s de sobrevivência", reward: 150 },
  { id: "gold", name: "Caçador de Ouro", goal: 50, unit: "moedas ganhas em corridas", reward: 150 },
  { id: "duel", name: "Desafiante 1v1", goal: 1, unit: "partida online 1v1", reward: 500 },
] as const;

export type MissionId = (typeof missions)[number]["id"];

export function dayKey(now: Date) {
  return new Date(now.getTime() - 3 * 3600000).toISOString().slice(0, 10);
}

export function dailyProgress(day: string, saved?: Partial<Progress>): Progress {
  const current = saved?.day === day ? saved : undefined;
  const count = (id: MissionId, max: number) => {
    const value = current?.[id] ?? 0;
    return Number.isFinite(value) ? Math.max(0, Math.min(value, max)) : 0;
  };
  return {
    day,
    time: count("time", 120),
    gold: count("gold", 50),
    duel: count("duel", 1),
    room: typeof current?.room === "string" ? current.room : "",
    runs: Array.isArray(current?.runs)
      ? current.runs.filter((r) => typeof r?.id === "string" && Number.isFinite(r.ms)).slice(0, 200)
      : [],
    claimed: Array.isArray(current?.claimed) ? current.claimed : [],
  };
}

export type Progress = Record<MissionId, number> & {
  day: string;
  room: string;
  runs: { id: string; ms: number }[];
  claimed: MissionId[];
};
