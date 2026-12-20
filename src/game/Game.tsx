import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Pause,
  Play,
  RotateCcw,
  Home,
  ShoppingBag,
  Ticket,
  Trophy,
  Shield,
  LogIn,
  LogOut,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CoinIcon, PlayerName } from "@/components/Badges";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { attempt, equipMap, finishRun, startRun } from "@/lib/api";
import { useSignOut } from "@/lib/auth";
import { announcementsQuery, DEFAULT_MAP, mapsQuery, useMe } from "@/lib/data";
import { useGameAudio } from "./audio";
import { GameSettings, readPreferences } from "./Settings";
import GameCanvas, { type Phase } from "./scene/GameCanvas";
import { formatTime, multiplierFor, rewardFor } from "./sim/reward";
import {
  applyAction,
  createSim,
  step,
  type Action,
  type DeathCause,
  type SimState,
} from "./sim/sim";

interface Result {
  ms: number;
  cause: DeathCause;
  reward: number;
  saved: "guest" | "saving" | "saved" | "failed";
  newRecord: boolean;
  coins?: number;
}

const CAUSE_TEXT: Record<DeathCause, string> = {
  coin: "Você pegou uma moeda!",
  train: "Você bateu em um trem!",
  obstacle: "Você bateu em um obstáculo!",
};

const KEYS: Record<string, Action> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "jump",
  KeyW: "jump",
  Space: "jump",
  ArrowDown: "slide",
  KeyS: "slide",
};

export function Game() {
  const { user, me } = useMe();
  const queryClient = useQueryClient();
  const signOut = useSignOut();
  const maps = useQuery(mapsQuery).data ?? [];
  const announcements = useQuery(announcementsQuery).data ?? [];

    const unlockedMaps = maps.filter((m) => m.is_free || me?.ownedMaps.includes(m.id));
  const available = unlockedMaps.some((m) => m.id === DEFAULT_MAP.id)
    ? unlockedMaps
    : [DEFAULT_MAP, ...unlockedMaps];
  const map =
    available.find((m) => m.id === me?.profile.equipped_map) ??
    available.find((m) => m.is_free) ??
    available[0] ??
    DEFAULT_MAP;
  const skinId = me?.profile.equipped_skin ?? "volt";

  const sim = useRef<SimState>(createSim(1));
  const phaseRef = useRef<Phase>("menu");
  const actions = useRef<Action[]>([]);
  const runId = useRef<Promise<string | null>>(Promise.resolve(null));
  const [phase, setPhaseState] = useState<Phase>("menu");
  const [settings, setSettings] = useState(readPreferences);
  const { unlock, hit } = useGameAudio(phase === "running", settings);
  const fps = useRef<HTMLSpanElement>(null);
  const settingsButton = <GameSettings value={settings} onChange={setSettings} />;
  const [result, setResult] = useState<Result | null>(null);
  const timeEl = useRef<HTMLSpanElement>(null);
  const multEl = useRef<HTMLSpanElement>(null);
  const rewardEl = useRef<HTMLSpanElement>(null);

  const setPhase = useCallback((p: Phase) => {
    if (p === "running") unlock();
    phaseRef.current = p;
    setPhaseState(p);
  }, [unlock]);

  const start = useCallback(() => {
    sim.current = createSim(Date.now(), Number(map.speed_mul) || 1);
    actions.current.length = 0;
    setResult(null);
    setPhase("running");
    runId.current = user ? startRun(user.id).catch(() => null) : Promise.resolve(null);
  }, [map.speed_mul, user, setPhase]);

  const onFrame = useCallback((s: SimState) => {
    const ms = s.time * 1000;
    if (timeEl.current) timeEl.current.textContent = formatTime(ms);
    if (multEl.current) multEl.current.textContent = `x${multiplierFor(ms).toFixed(1)}`;
    if (rewardEl.current) rewardEl.current.textContent = String(rewardFor(ms));
  }, []);

  const onDeath = useCallback(
    (s: SimState) => {
      const ms = Math.floor(s.time * 1000);
      const base: Result = {
        ms,
        cause: s.cause ?? "obstacle",
        reward: rewardFor(ms),
        saved: user ? "saving" : "guest",
        newRecord: false,
      };
      setResult(base);
      setPhase("over");
      hit(base.cause);
      if (!user) return;
      void runId.current.then(async (id) => {
        if (!id) return setResult({ ...base, saved: "failed" });
        const { data, error } = await attempt(() => finishRun(user.id, id, ms));
        if (error || !data) {
          return setResult({ ...base, saved: "failed" });
        }
        setResult({
          ...base,
          ms: data.duration_ms,
          reward: data.reward,
          coins: data.coins,
          newRecord: data.new_record,
          saved: "saved",
        });
        void queryClient.invalidateQueries({ queryKey: ["me"] });
        void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      });
    },
    [user, queryClient, setPhase, hit],
  );

  // dev-only hook for scripted checks: window.__game.sim() / .start() / .act("left")
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __game?: unknown }).__game = {
      sim: () => sim.current,
      phase: () => phaseRef.current,
      start,
      act: (a: Action) => actions.current.push(a),
      advance: (seconds: number) => {
        for (let i = 0; i < seconds * 60 && !sim.current.dead; i++) step(sim.current, 1 / 60);
      },
      apply: (a: Action) => applyAction(sim.current, a),
    };
  }, [start]);

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.code === "KeyP" || e.code === "Escape") {
        if (phaseRef.current === "running") setPhase("paused");
        else if (phaseRef.current === "paused") setPhase("running");
        return;
      }
      const a = KEYS[e.code];
      if (!a) return;
      if (phaseRef.current === "running") {
        e.preventDefault();
        if (!e.repeat) actions.current.push(a);
      } else if (
        (e.code === "Space" || e.code === "Enter") &&
        phaseRef.current !== "paused" &&
        target?.tagName !== "BUTTON" &&
        target?.tagName !== "A"
      ) {
        e.preventDefault();
        start();
      }
    };
    const hidden = () => {
      if (document.hidden && phaseRef.current === "running") setPhase("paused");
    };
    window.addEventListener("keydown", down);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [setPhase, start]);

  // swipe
  const swipe = useRef<{ x: number; y: number; id: number; fired: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId, fired: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const sw = swipe.current;
    if (!sw || sw.fired || sw.id !== e.pointerId || phaseRef.current !== "running") return;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    sw.fired = true;
    actions.current.push(
      Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "jump" : "slide",
    );
  };
  const onPointerUp = () => {
    swipe.current = null;
  };

  const selectMap = async (id: string) => {
    if (!user) return;
       const targetId = id === DEFAULT_MAP.id ? "" : id;
    const { error } = await attempt(() => equipMap(user.id, targetId));
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["me"] });
  };

  const best = me?.profile.best_time_ms ?? 0;

  return (
    <div
      className="fixed inset-0 touch-none overflow-hidden select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <GameCanvas
        key={map.id}
        settings={settings}
        fps={fps}
        sim={sim}
        phase={phaseRef}
        actions={actions}
        onFrame={onFrame}
        onDeath={onDeath}
        skinId={skinId}
        trail={me?.profile.equipped_trail ?? null}
        rank={me?.rank ?? null}
        map={map}
      />

      {settings.showFps && (
        <span ref={fps} className="panel pointer-events-none absolute bottom-2 left-2 z-10 px-2 py-1 font-mono text-xs text-azure" />
      )}

      {/* HUD */}
      {(phase === "running" || phase === "paused") && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-5">
          <div className="panel px-4 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Tempo
            </div>
            <span
              ref={timeEl}
              data-testid="hud-time"
              className="font-display text-3xl font-bold tabular-nums sm:text-4xl"
            >
              00:00.0
            </span>
          </div>
          <div className="flex items-start gap-2">
            <div className="panel px-4 py-2 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Multiplicador
              </div>
              <span
                ref={multEl}
                data-testid="hud-mult"
                className="font-display text-2xl font-bold text-azure tabular-nums"
              >
                x1.0
              </span>
              <div className="flex items-center justify-end gap-1 text-sm font-semibold text-gold">
                <CoinIcon className="size-4" />+
                <span ref={rewardEl} data-testid="hud-reward">
                  0
                </span>
              </div>
            </div>
            <Button
              variant="secondary"
              size="icon"
              className="pointer-events-auto size-12 rounded-xl"
              aria-label="Pausar"
              onClick={() => setPhase(phase === "running" ? "paused" : "running")}
            >
              {phase === "running" ? <Pause className="size-5!" /> : <Play className="size-5!" />}
            </Button>
          </div>
        </div>
      )}

      {/* MENU */}
      {phase === "menu" && (
        <div className="absolute inset-0 touch-pan-y overflow-y-auto bg-linear-to-t from-background via-background/70 to-background/20">
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col gap-4 px-4 py-5">
            <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <Logo />
              {user ? (
                <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                  <LogOut /> Sair
                </Button>
              ) : (
                <Button asChild variant="secondary" size="sm">
                  <Link to="/auth">
                    <LogIn /> Entrar
                  </Link>
                </Button>
              )}
            </header>

            <div className="flex-1" />

            <section className="rise-in panel p-5">
              <h1 className="text-3xl font-bold leading-tight">
                Corra. Desvie. <span className="text-brand">Não pegue moedas.</span>
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Uma moeda encerra a corrida. Quanto mais tempo você sobreviver sem tocar em nenhuma,
                maior a recompensa.
              </p>

              {me ? (
                <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-muted/60 p-3">
                  <div className="min-w-0">
                    <PlayerName name={me.profile.display_name} badges={me.badges} rank={me.rank} />
                    <div className="mt-1 text-xs text-muted-foreground">
                      Recorde:{" "}
                      <span className="font-semibold text-foreground">{formatTime(best)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 font-display text-xl font-bold text-gold">
                    <CoinIcon /> {me.profile.coins}
                  </div>
                </div>
              ) : (
                <p className="mt-4 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
                  Você está jogando como visitante.{" "}
                  <Link
                    to="/auth"
                    className="font-semibold text-azure underline-offset-4 hover:underline"
                  >
                    Entre
                  </Link>{" "}
                  para guardar moedas e o seu recorde.
                </p>
              )}

              {available.length > 1 && me && (
                <label className="mt-3 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Mapa
                  <select
                    className="mt-1 block h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium normal-case tracking-normal text-foreground"
                    value={map.id}
                    onChange={(e) => void selectMap(e.target.value)}
                  >
                    {available.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <Button variant="hero" size="xl" className="mt-4 w-full" onClick={start}>
                <Play /> Jogar
              </Button>

              <nav className="mt-3 grid grid-cols-3 gap-2">
                <Button asChild variant="secondary" className="h-12">
                  <Link to="/loja">
                    <ShoppingBag /> Loja
                  </Link>
                </Button>
                <Button asChild variant="secondary" className="h-12">
                  <Link to="/codigos">
                    <Ticket /> Códigos
                  </Link>
                </Button>
                <Button asChild variant="secondary" className="h-12">
                  <Link to="/ranking">
                    <Trophy /> Ranking
                  </Link>
                </Button>
              </nav>
              <div className="mt-2">{settingsButton}</div>
              {me?.isAdmin && (
                <Button asChild variant="gold" className="mt-2 h-11 w-full">
                  <Link to="/admin">
                    <Shield /> Painel Admin
                  </Link>
                </Button>
              )}
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Celular: deslize para os lados, para cima (pular) e para baixo (deslizar). PC: setas
                ou WASD, espaço pula, P pausa.
              </p>
            </section>

            {announcements.length > 0 && (
              <section className="rise-in panel p-4">
                <h2 className="text-xs font-semibold uppercase tracking-widest text-gold">
                  Anúncios
                </h2>
                <ul className="mt-2 space-y-2">
                  {announcements.map((a) => (
                    <li key={a.id} className="text-sm">
                      <span className="font-semibold">{a.title}</span>
                      {a.body ? <span className="text-muted-foreground"> — {a.body}</span> : null}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      {/* PAUSE */}
      {phase === "paused" && (
        <div className="absolute inset-0 grid touch-pan-y place-items-center overflow-y-auto bg-background/70 p-4 backdrop-blur-sm">
          <div className="rise-in panel w-full max-w-xs p-6 text-center">
            <h2 className="text-2xl font-bold">Pausado</h2>
            <div className="mt-5 grid gap-2">
              <Button variant="hero" size="lg" onClick={() => setPhase("running")}>
                <Play /> Continuar
              </Button>
              {settingsButton}
              <Button variant="secondary" size="lg" onClick={start}>
                <RotateCcw /> Reiniciar
              </Button>
              <Button variant="ghost" size="lg" onClick={() => setPhase("menu")}>
                <Home /> Menu
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER */}
      {phase === "over" && result && (
        <div className="absolute inset-0 grid touch-pan-y place-items-center overflow-y-auto bg-background/75 p-4 backdrop-blur-sm">
          <div className="rise-in panel w-full max-w-sm p-6 text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-destructive">
              Fim da corrida
            </p>
            <h2 className="mt-1 text-2xl font-bold">{CAUSE_TEXT[result.cause]}</h2>
            {result.newRecord && (
              <p className="mx-auto mt-3 w-fit rounded-full bg-gold-gradient px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold-foreground">
                Novo recorde pessoal!
              </p>
            )}
            <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Tempo
                </dt>
                <dd
                  data-testid="result-time"
                  className="font-display text-lg font-bold tabular-nums"
                >
                  {formatTime(result.ms)}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Multiplicador
                </dt>
                <dd className="font-display text-lg font-bold text-azure">
                  x{multiplierFor(result.ms).toFixed(1)}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Recompensa
                </dt>
                <dd
                  data-testid="result-reward"
                  className="flex items-center justify-center gap-1 font-display text-lg font-bold text-gold"
                >
                  <CoinIcon className="size-4" /> {result.reward}
                </dd>
              </div>
            </dl>
            <p className="mt-3 min-h-5 text-sm text-muted-foreground">
              {result.saved === "guest" && (
                <>
                  <Link
                    to="/auth"
                    className="font-semibold text-azure underline-offset-4 hover:underline"
                  >
                    Entre na sua conta
                  </Link>{" "}
                  para receber as moedas e salvar o recorde.
                </>
              )}
              {result.saved === "saving" && "Salvando recompensa..."}
              {result.saved === "saved" &&
                `Recompensa salva. Você tem ${result.coins ?? 0} moedas.`}
              {result.saved === "failed" && "Não foi possível salvar esta corrida."}
            </p>
            <div className="mt-4 grid gap-2">
              <Button variant="hero" size="lg" onClick={start}>
                <RotateCcw /> Jogar de novo
              </Button>
              <Button variant="ghost" size="lg" onClick={() => setPhase("menu")}>
                <Home /> Menu
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
