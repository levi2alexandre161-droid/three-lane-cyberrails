import SkinPreview from "@/components/SkinPreview";
import { readRunnerStyle } from "@/game/runner-style";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import GameCanvas, { type Phase } from "@/game/scene/GameCanvas";
import { readPreferences, GameSettings } from "@/game/Settings";
import { availableSkin } from "@/game/catalog";
import { RankDisplay, type RankedProfile } from "@/game/RankDisplay";
import { ProgressionPanel } from "@/game/ProgressionPanel";
import { DEFAULT_MAP, useMe } from "@/lib/data";
import { BackendError, hybridEnabled, hybridRequest, watchHybrid } from "@/lib/hybrid-backend";
import type { GlobalAnimeEvent } from "../../supabase/functions/_shared/anime-events";
import { COURSE_VERSION, courseVersion, type CourseVersion } from "../../supabase/functions/_shared/runner/course";
import { useSwipeActions } from "@/game/useSwipeActions";
import { createSim, grounded, SLIDE_TIME, type Action } from "@/game/sim/sim";
import type { GhostState } from "@/game/online/types";
import {
  BOT_MODES,
  botTick,
  encodeMove,
  isBotMode,
  rankIndex,
  rankedDelta,
  rankedLimit,
  rankedMoveLength,
  recordedMove,
  RANKED_HZ,
  RANKED_LIMIT,
  SKILLED_BOT_VERSION,
  tickRanked,
  type Outcome,
  type RankedMode,
} from "../../supabase/functions/_shared/runner/competitive";

export const Route = createFileRoute("/ranqueado")({ ssr: false, component: RankedPage });

const labels = { online: "Online", easy: "Fácil", medium: "Médio", hard: "Difícil", impossible: "Impossível", tournament: "Torneio No Coin", ghost: "Treino com fantasma" };
const keys = { KeyW: "jump", KeyA: "left", KeyS: "slide", KeyD: "right" } as const;
type Result = { points: number; delta: number; outcome: Outcome; tournamentTicks?: number };
type Match = {
  id: string;
  seed: number;
  mode: RankedMode | "ghost";
  starts: number;
  serverTime: number;
  submitted: boolean;
  botVersion?: number;
  courseVersion?: CourseVersion | undefined;
  limitTicks?: number | undefined;
  direct?: boolean;
  result: Result | null;
};
type Reply = { queued: boolean; match: Match | null };
type RecordedRival = { seed: number; ticks: number; moves: string; name: string; skin: string | null; courseVersion?: CourseVersion; limitTicks?: number };
type Tournament = { start: string; end: string; attempts: number; board: { uid: string; display_name: string; ticks: number }[] };

function RankedPage() {
  const { user } = useMe();
  return <RankedSession key={user?.id ?? "guest"} />;
}

function RankedSession() {
  const { user, me, ready, loading } = useMe();
  const uid = user?.id;
  const queryClient = useQueryClient();
  const rating = useQuery({
    queryKey: ["ranked", uid],
    queryFn: () => hybridRequest<RankedProfile>("ranked.profile", {}, uid),
    enabled: hybridEnabled && !!uid && !!me,
    retry: false,
  });
  const [match, setMatch] = useState<Match | null>(null);
  const tickLimit = match?.limitTicks ?? (match && match.mode !== "ghost"
    ? rankedLimit(match.mode, match.botVersion)
    : RANKED_LIMIT);
  const maxMoveLength = rankedMoveLength(tickLimit);
  const [queued, setQueued] = useState(false);
  const [busy, setBusy] = useState(false);
  const [startingMode, setStartingMode] = useState<RankedMode | null>(null);
  const [showTournament, setShowTournament] = useState(false);
  const [friendCode, setFriendCode] = useState("");
  const replay = useRef<RecordedRival | null>(null);
  const replayCursor = useRef({ offset: 0 });
  const tournament = useQuery({
    queryKey: ["tournament", uid],
    queryFn: () => hybridRequest<Tournament>("ranked.tournament", {}, uid),
    enabled: !!uid && hybridEnabled && showTournament,
    retry: false,
  });
  const startInFlight = useRef(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [settings, setSettings] = useState(readPreferences);
  const [countdown, setCountdown] = useState(0);
  const clock = useRef(0);
  const sim = useRef(createSim());
  const phase = useRef<Phase>("menu");
  const actions = useRef<Action[]>([]);
  const fps = useRef<HTMLSpanElement>(null);
  const banner = useRef<HTMLDivElement>(null);
  const animeAnnouncement = useRef<HTMLDivElement>(null);
  const animeCommand = useRef<GlobalAnimeEvent | null>(null);
  const timer = useRef<HTMLSpanElement>(null);
  const rivalTimer = useRef<HTMLSpanElement>(null);
  const [lastKey, setLastKey] = useState<{ code: keyof typeof keys; stroke: number } | null>(null);
  const swipeHandlers = useSwipeActions(phase, actions, () => setLastKey(null), settings.swipeThreshold);
  const ghost = useRef<GhostState | null>(null);
  const bot = useRef(createSim());
  const timing = useRef({
    ticks: 0,
    accumulator: 0,
    moves: "",
    submitted: false,
    pending: [] as Action[],
  });
  const started = useRef<string | null>(null);
  const resumeDeadline = useRef<number | null>(null);
  const [pendingResult, setPendingResult] = useState(false);
  const cancelQueue = useRef(false);

  const accept = (reply: Reply) => {
    setQueued(reply.queued);
    if (!reply.match) return;
    if (started.current !== reply.match.id) {
      started.current = reply.match.id;
      const track = courseVersion(reply.match.courseVersion);
      sim.current = createSim(reply.match.seed, 1, track);
      bot.current = createSim(reply.match.seed, 1, track);
      ghost.current = null;
      setLastKey(null);
      actions.current = [];
      timing.current = {
        ticks: 0,
        accumulator: 0,
        moves: "",
        submitted: false,
        pending: [],
      };
      clock.current = performance.now() + Math.max(0, reply.match.starts - reply.match.serverTime);
      resumeDeadline.current =
        reply.match.serverTime > reply.match.starts + 8_000 ? reply.match.starts : null;
      phase.current =
        reply.match.submitted || reply.match.result || resumeDeadline.current ? "over" : "paused";
    }
    setMatch(reply.match);
    if (reply.match.result) {
      setPendingResult(false);
      setResult(reply.match.result);
      void queryClient.invalidateQueries({ queryKey: ["ranked", uid] });
      if (reply.match.mode === "tournament") void queryClient.invalidateQueries({ queryKey: ["tournament", uid] });
    }
  };
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(() => {
    if (!uid || !rating.data || !hybridEnabled) return;
    let active = true;
    void hybridRequest<Reply>("ranked.status", {}, uid)
      .then((value) => {
        if (active && !startInFlight.current && !started.current && !value.match?.result)
          acceptRef.current(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid, !!rating.data]);

  useEffect(() => {
    if (
      !uid ||
      result ||
      (!queued && !pendingResult && !match?.submitted && !resumeDeadline.current)
    )
      return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const reply = await hybridRequest<Reply>(
          queued ? "ranked.queue" : "ranked.status",
          !queued && match ? { id: match.id } : {},
          uid,
        );
        if (active && !cancelQueue.current) acceptRef.current(reply);
      } catch (e) {
        if (active) setError(String(e instanceof Error ? e.message : e));
      }
      if (active)
        timeout = setTimeout(() => {
          void tick();
        }, 2300);
    };
    timeout = setTimeout(() => {
      void tick();
    }, 1500);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [uid, queued, pendingResult, match?.id, match?.submitted, result]);

  useEffect(() => {
    if (!match || phase.current !== "paused") return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((clock.current - performance.now()) / 1000));
      setCountdown(remaining);
      if (!remaining && phase.current === "paused") phase.current = "running";
    };
    tick();
    const interval = setInterval(tick, 70);
    return () => clearInterval(interval);
  }, [match?.id]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (
        !Object.hasOwn(keys, event.code) ||
        phase.current !== "running" ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest("input, select, textarea"))
      )
        return;
      const code = event.code as keyof typeof keys;
      event.preventDefault();
      actions.current.push(keys[code]);
      setLastKey((previous) => ({ code, stroke: (previous?.stroke ?? 0) + 1 }));
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  async function start(mode: RankedMode) {
    if (!uid || busy || queued || startInFlight.current) return;
    startInFlight.current = true;
    setBusy(true);
    setStartingMode(mode);
    cancelQueue.current = false;
    setError("");
    setResult(null);
    try {
      const reply = await hybridRequest<Reply>(
        "ranked.start",
        { mode, courseVersion: COURSE_VERSION, ...(isBotMode(mode)
          ? { botVersion: mode === "hard" || mode === "impossible" ? SKILLED_BOT_VERSION : 2 } : {}) },
        uid,
      );
      if (!reply.match && !(mode === "online" && reply.queued)) {
        throw new Error("O servidor não abriu a partida. Tente novamente.");
      }
      accept(reply);
    } catch (e) {
      setError(mode === "impossible" && e instanceof BackendError && e.code === "INVALID_REQUEST"
        ? "A IA Impossível ainda não está disponível neste servidor."
        : e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      startInFlight.current = false;
      setStartingMode(null);
      setBusy(false);
    }
  }

  async function startGhost(code?: string) {
    if (!uid || busy || queued || startInFlight.current) return;
    startInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const rival = await hybridRequest<RecordedRival>("replay.best",
        { courseVersion: COURSE_VERSION, longRuns: true, ...(code ? { code } : {}) }, uid);
      replay.current = rival;
      replayCursor.current.offset = 0;
      setResult(null);
      setPendingResult(false);
      const now = Date.now();
      accept({ queued: false, match: {
        id: "ghost:" + now, seed: rival.seed, mode: "ghost", starts: now + 3000,
        serverTime: now, submitted: false, result: null, courseVersion: rival.courseVersion,
        limitTicks: rival.limitTicks,
      } });
    } catch (failure) {
      setError(failure instanceof BackendError && failure.status === 404
        ? "Ainda não há um fantasma disponível para essa conta."
        : failure instanceof Error ? failure.message : "Não foi possível abrir o fantasma.");
    } finally {
      startInFlight.current = false;
      setBusy(false);
    }
  }

  async function submit() {
    if (!uid || !match || timing.current.submitted) return;
    phase.current = "over";
    timing.current.submitted = true;
    if (match.mode === "ghost") {
      const ticks = timing.current.ticks;
      const rival = replay.current?.ticks ?? 0;
      setResult({ points: rating.data?.points ?? 0, delta: 0, outcome: ticks === rival ? "draw" : ticks > rival ? "win" : "loss" });
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { ticks, moves } = timing.current;
      const reply = await hybridRequest<Reply>(
        "ranked.submit",
        { id: match.id, ticks, moves },
        uid,
      );
      setPendingResult(!reply.match?.result);
      accept(reply);
    } catch (e) {
      timing.current.submitted = false;
      setError(e instanceof Error ? e.message : "Não foi possível enviar a corrida.");
    } finally {
      setBusy(false);
    }
  }

  const playing = Boolean(
    match && !match.submitted && !result && !pendingResult && !resumeDeadline.current,
  );
  useEffect(() => {
    if (!uid || !playing) return;
    let initialized = false;
    return watchHybrid<{ anime?: GlobalAnimeEvent | null }>(
      "live.get",
      ({ anime }) => {
        if (initialized && anime) animeCommand.current = anime;
        initialized = true;
      },
      () => {},
      uid,
      5000,
    );
  }, [uid, playing]);
  const promotion =
    result &&
    result.delta > 0 &&
    rankIndex(result.points) > rankIndex(result.points - result.delta);
  return (
    <main className={playing ? "relative min-h-dvh bg-slate-950 text-slate-50" : "site-shell relative min-h-dvh bg-background text-foreground"}>
      {playing && match && (
        <div className="fixed inset-0 touch-none select-none" {...swipeHandlers}>
          <div
            ref={animeAnnouncement}
            hidden
            role="status"
            className="pointer-events-none absolute inset-x-4 top-20 z-20 mx-auto max-w-fit rounded-lg border border-amber-300/60 bg-slate-950/85 px-3 py-2 text-sm text-amber-100"
          />
          <GameCanvas
            settings={settings}
            fps={fps}
            eventBanner={banner}
            anime={{ command: animeCommand, announcement: animeAnnouncement }}
            title={null}
            rank={null}
            sim={sim}
            phase={phase}
            actions={actions}
            onFrame={(state) => {
              if (timer.current) {
                const label = state.time.toFixed(1) + " s";
                if (timer.current.textContent !== label) timer.current.textContent = label;
              }
              if (rivalTimer.current && ghost.current) {
                const rival = ghost.current;
                const label = `${(rival.score / 1000).toFixed(1)} s${rival.finished ? " · encerrou" : ""}`;
                if (rivalTimer.current.textContent !== label)
                  rivalTimer.current.textContent = label;
              }
            }}
            onDeath={() => {
              void submit();
            }}
            onLaunched={() => {}}
            onSunk={undefined}
            skinId={availableSkin(me?.profile.equipped_skin)}
            map={DEFAULT_MAP}
            trail={me?.profile.equipped_trail ?? null}
            cape={me?.profile.equipped_cape ?? null}
            star={me?.profile.equipped_star ?? null}
            {...(isBotMode(match.mode) || match.mode === "ghost"
              ? { ghost: { state: ghost, skin: match.mode === "ghost" ? availableSkin(replay.current?.skin) : "corredor", title: null, ai: true } }
              : {})}
            rankedStep={(delta, pressed) => {
              const run = timing.current;
              for (const action of pressed) run.pending.push(action);
              run.accumulator += delta;
              while (
                run.accumulator >= 1 / RANKED_HZ &&
                !sim.current.dead &&
                run.ticks < tickLimit
              ) {
                run.accumulator -= 1 / RANKED_HZ;
                const next = run.pending.shift();
                const move = run.moves.length < maxMoveLength ? next : undefined;
                if (move) run.moves += encodeMove(run.ticks, move);
                tickRanked(sim.current, move);
                const recording = match.mode === "ghost" ? replay.current : null;
                if ((isBotMode(match.mode) || recording) && !bot.current.dead) {
                  if (recording && run.ticks < recording.ticks) {
                    tickRanked(bot.current, recordedMove(recording.moves, run.ticks, replayCursor.current));
                    if (run.ticks + 1 >= recording.ticks) bot.current.dead = true;
                  } else if (isBotMode(match.mode)) botTick(bot.current, match.mode, run.ticks, match.botVersion);
                  const rival = bot.current;
                  ghost.current = {
                    lane: rival.lane,
                    x: rival.x,
                    y: rival.y,
                    roll: 1 - rival.slideT / SLIDE_TIME,
                    speed: rival.speed,
                    distance: rival.distance,
                    score: Math.floor(rival.time * 1000),
                    mode: rival.dead
                      ? "dead"
                      : !grounded(rival)
                        ? "air"
                        : rival.slideT
                          ? "slide"
                          : "run",
                    finished: rival.dead,
                  };
                }
                run.ticks++;
              }
              if (run.ticks >= tickLimit) sim.current.dead = true;
            }}
          />
          <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap items-start justify-between gap-2 text-sm font-bold sm:text-lg">
            <span className="rounded-lg bg-slate-950/80 px-4 py-2">
              Você · <span ref={timer}>0.0 s</span>
              <span className="block text-xs font-medium text-cyan-200">
                {rating.data?.points ?? 0} pontos ranqueados
              </span>
            </span>
            {(isBotMode(match.mode) || match.mode === "ghost") && (
              <span className="rounded-lg bg-slate-950/80 px-4 py-2 text-cyan-200">
                {match.mode === "ghost" ? replay.current?.name ?? "Fantasma" : "IA " + labels[match.mode]} · <span ref={rivalTimer}>0.0 s</span>
              </span>
            )}
            <span ref={fps} />
          </div>
          {countdown > 0 && (
            <p className="pointer-events-none absolute inset-0 grid place-items-center text-7xl font-bold text-cyan-200">
              {countdown}
            </p>
          )}
          {phase.current === "running" && lastKey && (
            <div
              aria-label="Controles do teclado W A S D"
              className="pointer-events-none absolute inset-x-4 bottom-5 mx-auto grid w-fit grid-cols-3 gap-1 text-center font-mono"
            >
              {(Object.keys(keys) as (keyof typeof keys)[]).map((code) => (
                <kbd
                  key={code === lastKey.code ? `${code}-${lastKey.stroke}` : code}
                  className={`rounded-md border border-slate-500 bg-slate-950/85 px-4 py-2 ${code === "KeyW" ? "col-start-2" : "row-start-2"} ${code === lastKey.code ? "motion-safe:animate-[wasd-tap_260ms_ease-out]" : ""}`}
                >
                  {code.slice(-1)}
                </kbd>
              ))}
            </div>
          )}
          {busy && phase.current === "over" && !error && (
            <p
              role="status"
              className="absolute inset-x-4 bottom-10 mx-auto w-fit rounded-lg bg-slate-950/90 p-3"
            >
              Registrando o resultado…
            </p>
          )}
          {error && (
            <div className="absolute bottom-24 inset-x-4 rounded-xl bg-slate-950 p-4" role="alert">
              {error}{" "}
              <button
                type="button"
                disabled={busy}
                onClick={() => void submit()}
                className="underline"
              >
                Reenviar resultado
              </button>
            </div>
          )}
        </div>
      )}
      {!playing && (
        <div className="mx-auto max-w-3xl space-y-5 p-5">
          <header className="flex items-center justify-between gap-3">
            <Link className="text-cyan-200" to="/">
              ← Lobby
            </Link>
            <GameSettings value={settings} onChange={setSettings} />
          </header>
          <h1 className="text-3xl font-bold">Ranqueado</h1>
          {rating.data && (
            <section className="rounded-2xl border border-cyan-400/30 bg-slate-900 p-4">
              <RankDisplay points={result?.points ?? rating.data.points} />
              <p className="mt-3 text-sm text-slate-300">
                Vitórias online {rating.data.online.wins} · Vitórias contra IA {rating.data.ai.wins}
              </p>
              {uid && <div className="mt-3"><ProgressionPanel uid={uid} /></div>}
            </section>
          )}
          {result && (
            <section
              role="status"
              className={`rounded-2xl border border-amber-300/60 bg-slate-900 p-4 ${promotion ? "motion-safe:animate-[rank-rise_600ms_ease-out]" : ""}`}
            >
              <strong>
                {match?.mode === "tournament" ? "Resultado do torneio" : result.outcome === "win"
                  ? "Vitória"
                  : result.outcome === "loss"
                    ? "Derrota"
                    : "Empate"}
              </strong>{" "}
              · {result.delta > 0 ? "+" : ""}
              {result.delta} pontos
              <p className="mt-1 text-sm text-slate-300">
                {match?.mode === "tournament" ? `${((result.tournamentTicks ?? 0) / RANKED_HZ).toFixed(2)} s registrados`
                  : match?.direct ? "Desafio direto com resultado validado. Vale 0 pontos de patente."
                  : match?.mode === "ghost" ? "Treino com fantasma concluído."
                  : match?.mode === "easy"
                  ? "IA Fácil é treino e vale 0 pontos."
                  : result.outcome === "draw"
                    ? "Empate mantém o saldo."
                    : match?.mode === "medium" && result.outcome === "loss"
                      ? "Na IA Média, só a vitória vale pontos."
                      : result.outcome === "loss" && result.delta === 0
                        ? "Seu saldo já estava em zero."
                        : `Saldo confirmado: ${result.points.toLocaleString("pt-BR")} pontos.`}
              </p>
              {promotion && <p className="mt-1 text-amber-200">Nova patente!</p>}
              {result.outcome === "win" && <div className="mt-2 h-40 overflow-hidden rounded-lg" aria-label="Pose de vitória">
                <SkinPreview skinId={availableSkin(me?.profile.equipped_skin)} pose={readRunnerStyle(uid).victory} />
              </div>}
            </section>
          )}
          {!ready ? (
            <p role="status">Conectando à sua conta…</p>
          ) : !uid ? (
            <p>Entre na sua conta para disputar.</p>
          ) : !hybridEnabled ? (
            <p>Ranqueado indisponível nesta versão.</p>
          ) : !me ? (
            <p role="status">
              {loading
                ? "Carregando seu perfil…"
                : "Seu perfil está indisponível. Volte ao lobby e tente novamente."}
            </p>
          ) : rating.isError && !rating.data ? (
            <div className="space-y-2">
              <p role="alert" className="text-red-200">
                {rating.error instanceof BackendError && rating.error.status === 404
                  ? "O servidor desta versão ainda não tem o modo ranqueado."
                  : "Não foi possível carregar a classificação."}
              </p>
              <button
                type="button"
                className="underline"
                disabled={rating.isFetching}
                onClick={() => void rating.refetch()}
              >
                Tentar novamente
              </button>
            </div>
          ) : !rating.data ? (
            <p role="status">Carregando sua classificação…</p>
          ) : queued ? (
            <p role="status">
              Procurando jogador de classificação próxima…{" "}
              <button
                className="underline"
                type="button"
                onClick={() => {
                  cancelQueue.current = true;
                  void hybridRequest("ranked.cancel", {}, uid)
                    .then(() => {
                      setQueued(false);
                      return hybridRequest<Reply>("ranked.status", {}, uid);
                    })
                    .then((reply) => {
                      if (reply.match && !reply.match.result) accept(reply);
                    })
                    .catch((e: Error) => {
                      cancelQueue.current = false;
                      setError(e.message);
                    });
                }}
              >
                Cancelar
              </button>
            </p>
          ) : (match?.submitted || pendingResult || resumeDeadline.current) && !result ? (
            <p role="status">Aguardando a validação dos resultados.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2" aria-busy={startingMode !== null}>
              {startingMode && (
                <p role="status" className="sm:col-span-2">
                  Abrindo partida · {labels[startingMode]}…
                </p>
              )}
              {(["online", ...BOT_MODES] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  disabled={busy || !rating.data}
                  className="rounded-xl border border-slate-600 bg-slate-900 px-4 py-3 text-left hover:border-cyan-300 disabled:opacity-50"
                  onClick={() => void start(mode)}
                >
                  <strong>{mode === "online" ? "Contra jogador" : "IA " + labels[mode]}</strong>
                  <span className="block text-sm text-slate-300">
                    {mode === "easy"
                      ? "Treino · 0 pontos"
                      : mode === "medium"
                        ? "Treino · +25 na vitória"
                        : `+${rankedDelta(mode, "win", 0)} na vitória · até −80 na derrota`}
                  </span>
                  {(mode === "hard" || mode === "impossible") && (
                    <span className="block text-sm text-slate-300">
                      {mode === "hard" ? "Até 3 min 30 s" : "Até 6 min"}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          {uid && me && hybridEnabled && rating.data && !queued && !(match && !result) && <>
            <section className="grid gap-2 rounded-xl border border-slate-600 p-4">
              <button className="w-fit text-left font-semibold text-cyan-200" type="button" aria-expanded={showTournament}
                onClick={() => setShowTournament(!showTournament)}>Torneio No Coin semanal</button>
              {showTournament && <>
                <p className="text-sm">Três largadas na mesma pista. Vale seu melhor tempo antes de tocar numa moeda ou bater. A prova dura até 90 s e tem classificação própria.</p>
                {tournament.data && <>
                  <p className="text-sm">{tournament.data.attempts}/3 tentativas usadas · encerra em {new Date(tournament.data.end).toLocaleString("pt-BR")}</p>
                  <button className="w-fit rounded bg-cyan-900 px-3 py-2 disabled:opacity-50" type="button"
                    disabled={busy || tournament.data.attempts >= 3} onClick={() => void start("tournament")}>Correr no torneio</button>
                  <ol className="grid gap-1 text-sm">{tournament.data.board.map((row, i) => <li key={row.uid}>
                    {i + 1}º · {row.display_name} · {(row.ticks / RANKED_HZ).toFixed(2)} s
                  </li>)}</ol>
                </>}
                {tournament.isError && <p role="status" className="text-sm">Torneio indisponível nesta versão da API.</p>}
              </>}
            </section>
            <section className="grid gap-2 rounded-xl border border-slate-600 p-4">
              <h2 className="font-semibold">Treinar com fantasma</h2>
              <button className="w-fit rounded border px-3 py-2" type="button" disabled={busy} onClick={() => void startGhost()}>Meu melhor replay</button>
              <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void startGhost(friendCode); }}>
                <label className="grid gap-1 text-sm">Código de amigo
                  <input className="w-32 rounded border bg-slate-900 p-2" maxLength={7} required value={friendCode}
                    onChange={event => setFriendCode(event.currentTarget.value.trim().toUpperCase())} />
                </label>
                <button className="rounded border px-3 py-2" type="submit" disabled={busy}>Treinar</button>
              </form>
            </section>
          </>}
          {error && (
            <p role="alert" className="text-red-200">
              {error}
            </p>
          )}
        </div>
      )}
    </main>
  );
}
