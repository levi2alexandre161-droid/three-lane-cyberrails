import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Crown, Medal } from "lucide-react";
import { toast } from "sonner";
import { PlayerName, RankTag } from "@/components/Badges";
import { PlayerInsignia } from "@/components/Insignia";
import { SiteShell } from "@/components/SiteShell";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/game/sim/reward";
import { leaderboardQuery, rankingNextUpdateAt, useMe } from "@/lib/data";

export const Route = createFileRoute("/ranking")({
  head: () => ({
    meta: [
      { title: "Ranking TOP 100 — CYBER RAILS" },
      { name: "description", content: "Os 100 melhores tempos de sobrevivência do CYBER RAILS." },
      { property: "og:title", content: "Ranking TOP 100 — CYBER RAILS" },
      { property: "og:description", content: "Veja quem sobreviveu mais tempo sem pegar moedas no CYBER RAILS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Ranking,
});

function formatTimeRecord(seconds: number) {
  return formatTime(Math.round(seconds * 1000));
}

export async function shareRecord(timeInSeconds: number) {
  const tempoFormatado = formatTimeRecord(timeInSeconds);
  const text = `🚀 Fiz ${tempoFormatado} no CYBER RAILS! Duvido você bater o meu recorde! Jogue agora:`;
  const url = window.location.origin;
  try {
    if (typeof navigator.share === "function") {
      await navigator.share({ title: "CYBER RAILS", text, url });
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast.success("Recorde copiado!");
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return;
    toast.error("Não foi possível compartilhar o recorde.");
  }
}

function Ranking() {
  const { user, me } = useMe();
  const { data, isLoading, error, isFetching, dataUpdatedAt } = useQuery(leaderboardQuery);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [dataUpdatedAt]);
  const secondsLeft = Math.max(0, Math.min(300, Math.ceil(((rankingNextUpdateAt() || dataUpdatedAt + 5 * 60 * 1000) - now) / 1000)));
  const countdown = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;
  return (
    <SiteShell
      clean
      title="Ranking TOP 100"
      subtitle="Os 100 maiores tempos de sobrevivência. Os dez primeiros recebem uma tag."
    >
      {dataUpdatedAt > 0 && (
        <div className="mb-4 text-center text-sm text-muted-foreground">
          Nova atualização do Top em:{" "}
          <span className="font-display font-bold tabular-nums text-primary">
            {isFetching ? "Atualizando..." : secondsLeft === 0 ? "Aguardando atualização..." : countdown}
          </span>
        </div>
      )}
      {isLoading && <p className="text-muted-foreground">Carregando...</p>}
      {error && <p className="text-destructive">Não foi possível carregar o ranking.</p>}
      {data && data.length === 0 && (
        <p className="panel p-6 text-center text-muted-foreground">
          Ainda não há recordes. Seja o primeiro!
        </p>
      )}
      {!!data?.length && (
        <div className="mb-5 grid grid-cols-3 items-end gap-1.5 sm:gap-3" aria-label="Pódio do Top Global">
          {[2, 1, 3].map(position => {
            const player = data.find(row => row.position === position);
            const appearance = position === 1 ? "min-h-40 border-amber-300/60 text-amber-300 shadow-glow"
              : position === 2 ? "min-h-32 border-slate-300/50 text-slate-200" : "min-h-28 border-orange-400/50 text-orange-300";
            return <div key={position} className={`clear-panel flex min-w-0 flex-col items-center justify-end gap-1 rounded-xl border p-2 text-center ${appearance}`}>
              {position === 1 ? <Crown className="size-6" /> : <Medal className="size-5" />}
              <span className="text-xs font-semibold">Top {position}</span>
              <div className="flex max-w-full min-w-0 flex-col items-center justify-center gap-1 text-xs sm:text-sm">
                <span className="truncate">{player?.display_name ?? "–"}</span>
                {player && <PlayerInsignia uid={player.id} showName />}
              </div>
              {player && <span className="text-xs font-bold tabular-nums">{formatTime(player.best_time_ms)}</span>}
            </div>;
          })}
        </div>
      )}
      <ol className="ranking-podium grid gap-3">
        {data?.filter(p => p.position > 3).map((p) => {
          const first = p.position === 1;
          return (
            <li
              key={p.id}
              data-testid="rank-row"
              data-position={p.position}
              className={`clear-panel rank-card grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 px-4 ${first ? "border-gold bg-gold/10 py-5 shadow-glow" : "py-3"} ${p.id === user?.id ? "border-primary" : ""}`}
            >
              <span
                className={`font-display font-bold tabular-nums ${first ? "text-3xl text-gold" : "text-xl text-muted-foreground"}`}
              >
                {p.position}º
              </span>
              <span className="grid min-w-0 gap-1">
                {p.position <= 3 && (
                  <span className="podium-label flex items-center gap-1 text-xs font-semibold uppercase tracking-wider">
                    {first ? <Crown className="size-5" /> : <Medal className="size-5" />} {first ? "Líder · Ouro" : p.position === 2 ? "Top 2 · Prata" : "Top 3 · Bronze"}
                  </span>
                )}
                <span className="inline-flex min-w-0 flex-wrap items-center gap-1"><PlayerName
                  name={p.display_name}
                  badges={[]}
                  rank={p.position}
                  showTitle={false}
                  className={first ? "text-lg" : ""}
                /><PlayerInsignia uid={p.id} showName /></span>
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
          className="panel mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-primary px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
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
          {me.profile.best_time_ms > 0 && (
            <Button
              variant="secondary"
              size="sm"
              className="col-span-2 sm:col-span-1"
              onClick={() => void shareRecord(me.profile.best_time_ms / 1000)}
            >
              Compartilhar Recorde
            </Button>
          )}
        </div>
      )}
    </SiteShell>
  );
}
