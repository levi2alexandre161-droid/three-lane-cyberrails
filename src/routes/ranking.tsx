import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Crown } from "lucide-react";
import { PlayerName, RankTag } from "@/components/Badges";
import { SiteShell } from "@/components/SiteShell";
import { formatTime } from "@/game/sim/reward";
import { leaderboardQuery, useMe } from "@/lib/data";

export const Route = createFileRoute("/ranking")({
  head: () => ({
    meta: [
      { title: "Ranking TOP 10 — Neon Rails" },
      { name: "description", content: "Os dez melhores tempos de sobrevivência do Neon Rails." },
      { property: "og:title", content: "Ranking TOP 10 — Neon Rails" },
      { property: "og:description", content: "Veja quem sobreviveu mais tempo sem pegar moedas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Ranking,
});

function Ranking() {
  const { user, me } = useMe();
  const { data, isLoading, error } = useQuery(leaderboardQuery);
  return (
    <SiteShell
      title="Ranking TOP 10"
      subtitle="Os dez maiores tempos de sobrevivência. Cada posição tem uma tag, que troca de dono sozinha."
    >
      {isLoading && <p className="text-muted-foreground">Carregando...</p>}
      {error && <p className="text-destructive">Não foi possível carregar o ranking.</p>}
      {data && data.length === 0 && (
        <p className="panel p-6 text-center text-muted-foreground">
          Ainda não há recordes. Seja o primeiro!
        </p>
      )}
      <ol className="grid gap-2">
        {data?.map((p) => {
          const first = p.position === 1;
          return (
            <li
              key={p.id}
              data-testid="rank-row"
              className={`panel grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 px-4 ${first ? "border-gold bg-gold/10 py-5 shadow-glow" : "py-3"} ${p.id === user?.id ? "border-primary" : ""}`}
            >
              <span
                className={`font-display font-bold tabular-nums ${first ? "text-3xl text-gold" : "text-xl text-muted-foreground"}`}
              >
                {p.position}º
              </span>
              <span className="grid min-w-0 gap-1">
                {first && (
                  <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-gold">
                    <Crown className="size-4" /> Líder do ranking
                  </span>
                )}
                <PlayerName
                  name={p.display_name}
                  badges={p.badges}
                  rank={p.position}
                  showTitle={false}
                  className={first ? "text-lg" : ""}
                />
              </span>
              <span
                className={`font-display font-bold tabular-nums ${first ? "text-2xl text-gold" : "text-lg"}`}
              >
                {formatTime(p.best_time_ms)}
              </span>
            </li>
          );
        })}
      </ol>
      {user && me && (
        <div
          data-testid="my-rank"
          className="panel mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-primary px-4 py-3"
        >
          <span className="grid min-w-0 gap-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Sua posição
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-display text-xl font-bold">
                {me.rank ? `${me.rank}º lugar` : "Sem recorde ainda"}
              </span>
              <RankTag rank={me.rank} />
            </span>
          </span>
          <span className="font-display text-lg font-bold tabular-nums">
            {formatTime(me.profile.best_time_ms)}
          </span>
        </div>
      )}
    </SiteShell>
  );
}
