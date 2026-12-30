import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Crown, Medal } from "lucide-react";
import { toast } from "sonner";
import { PlayerName, RankTag } from "@/components/Badges";
import { PlayerInsignia } from "@/components/Insignia";
import { SiteShell } from "@/components/SiteShell";
import { Button } from "@/components/ui/button";

import { DEFAULT_MAP, leaderboardQuery, mapsQuery, rankingNextUpdateAt, useMe } from "@/lib/data";
import { hybridEnabled, hybridRequest } from "@/lib/hybrid-backend";
import { PublicProfile } from "@/components/CommunityTools";
import type { SoloCoinMode } from "@/game/sim/sim";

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

function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms));
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor(total / 60000) % 60;
  const seconds = Math.floor(total / 1000) % 60;
  const tenths = Math.floor(total / 100) % 10;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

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

async function shareRecordImage(ms: number, name: string) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const gradient = ctx.createLinearGradient(0, 0, 960, 540);
    gradient.addColorStop(0, "#081528");
    gradient.addColorStop(1, "#291950");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 960, 540);
    ctx.strokeStyle = "#54ddff";
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, 888, 468);
    ctx.textAlign = "center";
    ctx.fillStyle = "#7be7ff";
    ctx.font = "bold 35px system-ui";
    ctx.fillText("CYBER RAILS · NO COIN", 480, 145);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 96px system-ui";
    ctx.fillText(formatTime(ms), 480, 265, 800);
    ctx.font = "bold 33px system-ui";
    ctx.fillText(name, 480, 345, 780);
    ctx.font = "22px system-ui";
    ctx.fillText(window.location.host, 480, 434, 780);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Image unavailable");
    const file = new File([blob], "meu-recorde-cyber-rails.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "Meu recorde no Cyber Rails" });
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return;
    toast.error("Não foi possível compartilhar a imagem.");
  }
}

type ArchivePeriod = "global" | "week" | "map";
type CourseResult = { course_version?: number | string | null };
type ArchivePlayer = CourseResult & { id: string; display_name: string; best_time_ms: number; position: number };
type CoinPlayer = CourseResult & { id: string; display_name: string; coins_collected: number; position: number };
type Race = CourseResult & { id: string; duration_ms: string | number; finished_at: string; map_id: string | null };

function courseLabel(result: CourseResult) {
  return result.course_version ? `Percurso v${result.course_version}` : "Versão não registrada";
}

function scoreText(player: ArchivePlayer | CoinPlayer) {
  if ("coins_collected" in player) {
    const count = player.coins_collected;
    return `${count.toLocaleString("pt-BR")} ${count === 1 ? "moeda" : "moedas"}`;
  }
  return formatTime(player.best_time_ms);
}

function Ranking() {
  const { user, me } = useMe();
  const [mode, setMode] = useState<SoloCoinMode>("nocoin");
  const noCoin = mode === "nocoin";
  const [period, setPeriod] = useState<ArchivePeriod>("global");
  const [map, setMap] = useState(DEFAULT_MAP.id);
  const [showHistory, setShowHistory] = useState(false);
  const [profileTarget, setProfileTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!hybridEnabled) return;
    const target = new URLSearchParams(window.location.search).get("perfil");
    if (target && target.length <= 128) setProfileTarget(target);
  }, []);
  const { data: maps } = useQuery({ ...mapsQuery, enabled: hybridEnabled && noCoin && (period === "map" || showHistory) });
  const mapList = [DEFAULT_MAP, ...(maps ?? []).filter(item => item.id !== DEFAULT_MAP.id && item.published)];
  const global = useQuery({ ...leaderboardQuery, enabled: noCoin && period === "global" });
  const archive = useQuery({
    queryKey: ["ranking-archive", period, period === "map" ? map : null],
    queryFn: () => hybridRequest<ArchivePlayer[]>("ranking.archive", period === "map" ? { period, map } : { period }),
    enabled: hybridEnabled && noCoin && period !== "global", staleTime: 300_000, retry: false,
  });
  const yesCoin = useQuery({
    queryKey: ["leaderboard-yescoin"],
    queryFn: () => hybridRequest<CoinPlayer[]>("ranking.yescoin", {}),
    enabled: hybridEnabled && !noCoin, staleTime: 300_000, retry: false,
  });
  const history = useQuery({
    queryKey: ["run-history", user?.id],
    queryFn: () => hybridRequest<Race[]>("run.history", {}, user?.id),
    enabled: hybridEnabled && noCoin && !!user && showHistory, staleTime: 30_000, retry: false,
  });
  const { data, isLoading, error, isFetching, dataUpdatedAt } = !noCoin ? yesCoin : period === "global" ? global : archive;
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
      title="Placar TOP 100"
      subtitle={!noCoin ? "As maiores quantidades de moedas coletadas em uma única corrida."
        : period === "global" ? "Os 100 maiores tempos de sobrevivência. Os dez primeiros recebem uma tag." : "Tempos de sobrevivência registrados no servidor."}
    >
      <div className="mb-4 flex gap-2" aria-label="Modo do placar">
        {([["nocoin", "NoCoin"], ["yescoin", "YesCoin"]] as const).map(([id, label]) =>
          <Button key={id} size="sm" variant={mode === id ? "hero" : "secondary"}
            aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</Button>
        )}
      </div>
      {!noCoin && !hybridEnabled && <p className="text-muted-foreground">O placar YesCoin está disponível no jogo online com o backend atual.</p>}
      {noCoin && hybridEnabled && <div className="mb-4 flex flex-wrap gap-2" aria-label="Classificações">
        {([["global", "Global"], ["week", "Semana"], ["map", "Por mapa"]] as const).map(([id, name]) =>
          <Button key={id} size="sm" variant={period === id ? "hero" : "secondary"}
            aria-pressed={period === id} onClick={() => setPeriod(id)}>{name}</Button>
        )}
        {period === "map" && <select aria-label="Mapa do ranking" className="rounded-md border bg-background px-2"
          value={map} onChange={event => setMap(event.currentTarget.value)}>
          {mapList.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
      </div>}
      {noCoin && period === "week" && <p className="mb-3 text-xs text-muted-foreground">A semana começa na segunda-feira às 00:00 UTC.</p>}
      {noCoin && period === "map" && <p className="mb-3 text-xs text-muted-foreground">A classificação usa corridas Solo registradas com mapa.</p>}
      {noCoin && period === "global" && dataUpdatedAt > 0 && (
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
                {player && hybridEnabled
                  ? <button type="button" className="max-w-full truncate underline-offset-2 hover:underline" onClick={() => setProfileTarget(player.id)}>{player.display_name}</button>
                  : <span className="truncate">{player?.display_name ?? "–"}</span>}
                {player && <PlayerInsignia uid={player.id} showName />}
              </div>
              {player && <span className="text-xs font-bold tabular-nums">{scoreText(player)}</span>}
              {player && player.course_version !== undefined && <span className="text-[10px] text-muted-foreground">{courseLabel(player)}</span>}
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
                <span className="inline-flex min-w-0 flex-wrap items-center gap-1">{hybridEnabled && <button type="button"
                  className="text-xs underline underline-offset-2" aria-label={`Abrir perfil de ${p.display_name}`} onClick={() => setProfileTarget(p.id)}>Perfil</button>}<PlayerName
                  name={p.display_name}
                  badges={[]}
                  rank={noCoin && period === "global" ? p.position : null}
                  showTitle={false}
                  className={first ? "text-lg" : ""}
                /><PlayerInsignia uid={p.id} showName /></span>
                {p.course_version !== undefined && <span className="text-xs text-muted-foreground">{courseLabel(p)}</span>}
              </span>
              <span
                className={`font-display font-bold tabular-nums ${first ? "text-2xl text-gold" : "text-lg"}`}
              >
                {scoreText(p)}
              </span>
            </li>
          );
        })}
      </ol>
      {noCoin && period === "global" && user && me && (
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
          {me.profile.best_time_ms > 0 && <Button variant="secondary" size="sm"
            onClick={() => void shareRecordImage(me.profile.best_time_ms, me.profile.display_name)}>Compartilhar imagem</Button>}
        </div>
      )}
      {noCoin && hybridEnabled && user && <section className="panel mt-4 p-4" aria-label="Melhores corridas">
        <Button variant="secondary" aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>Minhas melhores corridas</Button>
        {showHistory && <div className="mt-3">
          {history.isLoading && <p>Carregando corridas…</p>}
          {history.error && <p role="status">O histórico está indisponível.</p>}
          {history.data?.length === 0 && <p>Nenhuma corrida salva.</p>}
          {!!history.data?.length && <ol className="grid gap-2">
            {history.data.map(race => <li key={race.id} className="flex justify-between gap-2 border-b py-1 text-sm">
              <span>{mapList.find(item => item.id === race.map_id)?.name ?? "Mapa não registrado"}
                <small className="block text-muted-foreground">{courseLabel(race)}</small>
              </span>
              <time dateTime={race.finished_at}>{new Date(race.finished_at).toLocaleDateString("pt-BR")}</time>
              <strong className="tabular-nums">{formatTime(Number(race.duration_ms))}</strong>
            </li>)}
          </ol>}
        </div>}
      </section>}
      <PublicProfile target={profileTarget} viewer={user?.id} close={() => setProfileTarget(null)} />
    </SiteShell>
  );
}
