import { RANKS, rankIndex } from "../../supabase/functions/_shared/runner/competitive";

export function RankDisplay({ points, compact = false }: { points: number; compact?: boolean }) {
  const index = rankIndex(points);
  const rank = RANKS[index]!;
  const next = RANKS[index + 1];
  const percent = next ? ((points - rank.min) / (next.min - rank.min)) * 100 : 100;
  const emblem = ["bronze", "prata", "ouro", "platina", "diamante", "carmesim", "eter", "lenda"][
    index
  ];
  return (
    <div className="flex items-center gap-3">
      <img
        src={`/rank-emblems/${emblem}.webp`}
        width={412}
        height={412}
        alt={`Emblema ${rank.name}`}
        className={
          compact ? "size-12 shrink-0 mix-blend-screen" : "size-24 shrink-0 mix-blend-screen"
        }
      />
      <div className="min-w-0 flex-1">
        <p className="font-bold" style={{ color: rank.color }}>
          {rank.name}
        </p>
        <p className="tabular-nums">{points.toLocaleString("pt-BR")} pontos</p>
        {!compact && (
          <>
            <progress
              className="mt-2 w-full accent-cyan-400"
              value={percent}
              max={100}
              aria-label="Progresso da patente"
            />
            <p className="text-xs text-muted-foreground">
              {next
                ? `${(next.min - points).toLocaleString("pt-BR")} para ${next.name}`
                : "Patente máxima"}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export type RankedProfile = {
  points: number;
  online: { wins: number; losses: number; draws: number };
  ai: { wins: number; losses: number; draws: number };
};
