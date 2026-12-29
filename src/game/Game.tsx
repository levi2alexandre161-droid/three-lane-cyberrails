import { readRunnerStyle } from "./runner-style";
import { RunReplay } from "./scene/run-replay";
import { saveMoment } from "./moments";
import { MomentsGallery } from "@/components/MomentsGallery";
import { useSwipeActions } from "./useSwipeActions";
import type { GlobalAnimeEvent } from "../../supabase/functions/_shared/anime-events";
import { createYesCoinSim, YesCoinRecorder, yesCoinMs, type YesCoinReplay } from "../../supabase/functions/_shared/runner/yescoin";
import { SOLO_COURSE_VERSION, soloCourseVersion, DUEL_TICK, expandedSection, type SetpieceKind, type SoloCourseVersion } from "../../supabase/functions/_shared/runner/course";
import { BackendError, hybridEnabled, hybridRequest, watchHybrid } from "@/lib/hybrid-backend";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Users, Swords, CircleHelp, Camera, Compass, Film,
  Volume2,
  VolumeX,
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { collection, doc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { CoinIcon, PlayerName, RankTag } from "@/components/Badges";
import { PlayerInsignia, usePlayerInsignia } from "@/components/Insignia";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { attempt, claimGift, equipMap, finishRun, GameError, gameSuspended, startRun, startYesCoin, toAnnouncement } from "@/lib/api";
import { db } from "@/lib/firebase";
import { getFunctions, httpsCallable } from "firebase/functions";
import { useSignOut } from "@/lib/auth";
import { announcementsQuery, DEFAULT_MAP, mapsQuery, useMe } from "@/lib/data";
import { shareRecord } from "@/routes/ranking";
import { useGameAudio } from "./audio";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CreatorBar } from "./CreatorBar";
import { ChristmasCountdown } from "./ChristmasCountdown";
import { isChristmasMap } from "./christmas";
import { offlineMessage, readProfile, readStats, rememberProfile, saveLocalRun, useOnline, type Loadout } from "@/lib/offline";
import { FullscreenButton } from "./Fullscreen";
import { NewsDialog } from "./NewsDialog";
import { creatorOptions, isCreator, type CreatorOptions } from "./creator";
import { GameSettings, readPreferences } from "./Settings";
import { INTERFACE_SCALE } from "./interface-size";
import { SoloHud, wasdCodes, type WasdCode } from "./SoloHud";
import { clockReading, clockWidthFactor, readHudLayout, type HudSelection } from "./solo-hud-layout";
import { MovementTutorial } from "./MovementTutorial";
import { PlayerNickname } from "@/components/PlayerNickname";
import { SuggestionBox } from "@/components/CommunityTools";
import { canRetryRun, flushPendingRuns, queueRun, sendPendingRun } from "@/lib/run-outbox";
import { RankDisplay, type RankedProfile } from "./RankDisplay";
import GameCanvas, { type CaptureRequest, type ExploreCamera, type Phase } from "./scene/GameCanvas";
import { formatTime, multiplierFor, runReward, STAR_VALUE } from "./sim/reward";
import { SocialPanel } from "./online/SocialPanel";
import { useOnlinePresence } from "./online/OnlinePresence";
import { useDuel } from "./online/useDuel";
import { createRoom } from "./online/rooms";
import { inviteFriend } from "./online/friends";
import { duelCourseVersion, duelResult } from "./online/rules";
import type { DuelRoom } from "./online/types";
import type { MapRow } from "@/lib/types";
import { SOLO_EVENTS } from "./sim/soloEvents";
import { availableSkin, skinRow } from "./catalog";
import { usePromoter } from "@/lib/promoters";
import { runLocalEvent, takePromotionPractice, type LocalEvent } from "./promotionPractice";
import {
  applyAction,
  activateBoard,
  createSim,
  createSoloSim,
  shieldTime,
  step,
  type Action,
  type DeathCause,
  type SimState,
  type SoloCoinMode,
  TRAINING_LABELS,
  placeCourseSection,
  type TrainingMode,
} from "./sim/sim";

interface Result {
  mode?: SoloCoinMode;
  ms: number;
  cause: DeathCause | "finished";
  reward: number;
  saved: "offline" | "queued" | "guest" | "saving" | "saved" | "failed" | "practice";
  pendingId?: string;
  newRecord: boolean;
  coins?: number;
  tokens: number;
  stars: number;
  collected: number;
  points: number;
}

const CAUSE_TEXT: Record<DeathCause | "finished", string> = {
  finished: "Corrida encerrada pelo criador.",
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
  const runnerStyle = useMemo(()=>readRunnerStyle(user?.id),[user?.id]);
  const online = useOnline();
  const rankedProfile = useQuery({
    queryKey: ["ranked", user?.id],
    queryFn: () => hybridRequest<RankedProfile>("ranked.profile", {}, user?.id),
    enabled: hybridEnabled && online && !!me, staleTime: 60_000, retry: false,
  }).data;
  const { data: equippedTitle } = usePlayerInsignia(online ? user?.id : undefined);
  const promoter = usePromoter(online ? user?.id : undefined);
  const practice = useRef(false);
  const [training, setTraining] = useState<TrainingMode | "off">("off");
  const [creatorCodeOpen, setCreatorCodeOpen] = useState(false);
  const [creatorCodeInput, setCreatorCodeInput] = useState("");
  const [creatorCodeBusy, setCreatorCodeBusy] = useState(false);
  const [creatorCodeMessage, setCreatorCodeMessage] = useState("");
  const activateReferral = async () => {
    if (!online || !user || creatorCodeBusy) return;
    const code = creatorCodeInput.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
      setCreatorCodeMessage("Digite um código válido.");
      return;
    }
    setCreatorCodeBusy(true);
    setCreatorCodeMessage("");
    try {
      if (hybridEnabled) await hybridRequest("creator.activate", { code }, user.id);
      else await httpsCallable(getFunctions(db().app, "us-central1"), "activateCreatorCode")({ code });
      setCreatorCodeMessage("Código ativado com sucesso!");
    } catch (error) {
      const reason = error as { code?: string };
      setCreatorCodeMessage(error instanceof BackendError ? error.message : reason.code === "functions/already-exists" ? "Você já utilizou um código de criador." :
        reason.code === "functions/not-found" ? "Código indisponível." :
        "Não foi possível ativar o código. Confira sua conta e tente novamente.");
    } finally { setCreatorCodeBusy(false); }
  };
  const [live, setLive] = useState<{ name: string; message: string } | null>(null);
  useEffect(() => {
    if (!online) { setLive(null); return; }
    if (hybridEnabled) return;
    return onSnapshot(query(collection(db(), "promoter_live"), orderBy("at", "desc"), limit(1)), snapshot => {
      const notice = snapshot.docs[0]?.data();
      setLive(typeof notice?.["name"] === "string" && typeof notice?.["message"] === "string"
        ? { name: notice["name"], message: notice["message"] } : null);
    }, () => setLive(null));
  }, [online]);
  const cached = !online ? readProfile() : null;
  const accountCache = cached && (!user || cached.uid === user.id) ? cached : null;
  const statsKey = user ? "uid:" + user.id : cached ? "uid:" + cached.uid : "guest";
  const stats = !online ? readStats(statsKey) : null;
  const solo = useRef<{ local: boolean; key: string; submitted: number } | null>(null);
  const [creatorRun, setCreatorRun] = useState<CreatorOptions | null>(null);
  const [runGear, setRunGear] = useState<Loadout | null>(null);
  useEffect(() => {
    if (hybridEnabled) return;
    const disconnected = () => { if (solo.current) solo.current.local = true; };
    window.addEventListener("offline", disconnected);
    return () => window.removeEventListener("offline", disconnected);
  }, []);
  const queryClient = useQueryClient();
  const signOut = useSignOut();
  const maps = useQuery({ ...mapsQuery, enabled: online }).data ?? [];
  const announcements = useQuery({ ...announcementsQuery, enabled: online }).data ?? [];
  const { data: suspended } = useQuery({
    queryKey: ["game-suspension", user?.id],
    queryFn: () => user ? gameSuspended(user.id) : Promise.resolve(false),
    enabled: online && !!user,
  });
  useEffect(() => {
    if (!online) return;
    if (hybridEnabled) return;
    return onSnapshot(query(collection(db(), "announcements"), where("active", "==", true)), (snapshot) => {
      const messages = snapshot.docs.map((item) => toAnnouncement(item.id, item.data()))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
      queryClient.setQueryData(announcementsQuery.queryKey, messages);
    }, () => {});
  }, [online, queryClient]);
  const [duelMap, setDuelMap] = useState<MapRow | null>(null);
  const [guestMapId, setGuestMapId] = useState<string | null>(null);

  const unlockedMaps = maps.filter((m) => m.is_free || me?.ownedMaps.includes(m.id));
  const available = unlockedMaps.some((m) => m.id === DEFAULT_MAP.id)
    ? unlockedMaps
    : [DEFAULT_MAP, ...unlockedMaps];
  const selectedMap =
    (!user ? available.find((m) => m.id === guestMapId) : undefined) ??
    available.find((m) => m.id === me?.profile.equipped_map) ??
    available.find((m) => m.is_free) ??
    available[0] ??
    DEFAULT_MAP;
  const profile = me?.profile;
  useEffect(() => {
    if (online && user && profile && (!profile.equipped_map || selectedMap.id === profile.equipped_map)) {
      rememberProfile(user.id, { skin: availableSkin(profile.equipped_skin), trail: profile.equipped_trail, map: selectedMap, star:profile.equipped_star??null, cape: profile.equipped_cape ?? null });
    }
  }, [online, user, profile, selectedMap]);

  const [initialSim] = useState(() => createSim(1));
  const sim = useRef<SimState>(initialSim);
  const phaseRef = useRef<Phase>("menu");
  const animeCommand = useRef<GlobalAnimeEvent | null>(null);
  const animeAnnouncement = useRef<HTMLDivElement>(null);
  const animeConnected = useRef(false);
  useEffect(() => {
    if (!online) return;
    let initial = true;
    let last = 0;
    const apply = (at: number, kind: keyof typeof SOLO_EVENTS) => {
      if (initial) { initial = false; last = at; return; }
      if (!at || at <= last) return;
      last = at;
      const state = sim.current;
      const clock = state.solo?.events;
      if (!clock || state.solo?.coinMode === "yescoin" || phaseRef.current !== "running" || !(kind in SOLO_EVENTS)) return;
      clock.kind = kind;
      clock.end = state.time + 10;
      clock.next = clock.end + 10;
    };
    if (hybridEnabled) return watchHybrid<{
      anime?: GlobalAnimeEvent | null;
      event: { kind: keyof typeof SOLO_EVENTS; at: string } | null;
      live: typeof live;
      announcements: typeof announcements;
    }>("live.get", data => {
      if (animeConnected.current && data.anime) animeCommand.current = data.anime;
      animeConnected.current = true;
      setLive(data.live);
      queryClient.setQueryData(announcementsQuery.queryKey, data.announcements);
      if (data.event) apply(Date.parse(data.event.at), data.event.kind);
      else initial = false;
    }, () => setLive(null), undefined, 5000);
    return onSnapshot(doc(db(), "live_controls", "event"), snapshot => {
      const data = snapshot.data();
      apply(data?.["at"]?.toMillis?.() ?? 0, data?.["kind"]);
    }, () => {});
  }, [online, queryClient]);
  const actions = useRef<Action[]>([]);
  const replayBuffer = useMemo(()=>new RunReplay(),[]);
  const playback=useRef<{frames:SimState[]; original:SimState; cursor:number; time:number}|null>(null);
  const capture = useRef<CaptureRequest["current"]>(null);
  const [capturing,setCapturing]=useState(false);
  const exploreCamera=useRef<ExploreCamera>({x:0,z:7,heading:0});
  const exploreDrag=useRef<{id:number;x:number;y:number}|null>(null);
  const [visit,setVisit]=useState<SetpieceKind>("station");
  const precisionStatus=useRef<HTMLSpanElement>(null);
  const coinReplay = useRef<YesCoinRecorder | null>(null);
  const duelClock = useRef({ elapsed: 0, pending: [] as Action[] });
  const runId = useRef<Promise<string | null>>(Promise.resolve(null));
  const [phase, setPhaseState] = useState<Phase>("menu");
  const [preparing, setPreparing] = useState(false);
  const [chooseMode, setChooseMode] = useState(false);
  const preparingRef = useRef(false);
  const gear = (phase !== "menu" && runGear) ||
    (cached && (!user || cached.uid === user.id) ? cached : null);
  const map = duelMap ?? gear?.map ?? selectedMap;
  const skinId = availableSkin(gear?.skin ?? profile?.equipped_skin);
  const trail = gear ? gear.trail : profile?.equipped_trail ?? null;
  const cape = gear ? gear.cape ?? null : profile?.equipped_cape ?? null;
  const [settings, setSettings] = useState(readPreferences);
  const [hudLayout, setHudLayout] = useState(() => readHudLayout(settings.clockPhoto));
  const [hudSelection, setHudSelection] = useState<HudSelection | null>(null);
  const [pressedKeys, setPressedKeys] = useState<ReadonlySet<WasdCode>>(() => new Set());
  const reading = useRef(clockReading(0, false));
  const { unlock, hit, soundFrame, scene: cinematicSound, muted, toggleSound } = useGameAudio(
    phase === "running",
    settings,
  );
  const fps = useRef<HTMLSpanElement>(null);
  const settingsButton = <GameSettings value={settings} onChange={setSettings} />;
  const [result, setResult] = useState<Result | null>(null);
  const timeEl = useRef<HTMLSpanElement>(null);
  const multEl = useRef<HTMLSpanElement>(null);
  const rewardEl = useRef<HTMLSpanElement>(null);
  const duelTimeEl = useRef<HTMLSpanElement>(null);
  const eventHud = useRef<HTMLDivElement>(null);
  const tokenHud = useRef<HTMLDivElement>(null);
  const eventBanner = useRef<HTMLDivElement>(null);

  const setPhase = useCallback((p: Phase) => {
    if (p === "launch" || (p === "running" && phaseRef.current !== "launch")) unlock();
    if (phaseRef.current === "launch" && p !== "launch") cinematicSound("spray-stop");
    if (p === "menu") {
      playback.current=null;
      practice.current = false;
      coinReplay.current = null;
      setRunGear(null);
      sim.current = createSim(1);
    }
    if (p !== "running" && p !== "paused") setHudSelection(null);
    phaseRef.current = p;
    setPhaseState(p);
  }, [unlock, cinematicSound]);

  const finishIntro = useCallback(() => {
    if (phaseRef.current === "launch") setPhase(document.hidden ? "paused" : "running");
  }, [setPhase]);
  const finishDefeat = useCallback(() => {
    if (phaseRef.current === "defeat") setPhase("over");
  }, [setPhase]);

  const stopReplay = useCallback(()=>{
    if (!playback.current) return;
    sim.current=playback.current.original;
    playback.current=null;
    setPhase("over");
  },[setPhase]);
  const showReplay = ()=>{
    const frames=replayBuffer.clip();
    if(frames.length<2) return;
    playback.current={frames,original:sim.current,cursor:0,time:frames[0]!.time};
    sim.current=frames[0]!;
    setPhase("replay");
  };
  const replayFrame = (dt:number)=>{
    const replay=playback.current;
    if(!replay)return;
    replay.time+=dt*.83;
    if(replay.time>(replay.frames.at(-1)?.time ?? 0)+.32) {stopReplay();return;}
    while(replay.cursor+1<replay.frames.length && replay.frames[replay.cursor+1]!.time<=replay.time) replay.cursor++;
    const frame=replay.frames[replay.cursor]!;
    const next=replay.frames[replay.cursor+1];
    if (!next) { sim.current=frame; return; }
    const t=Math.max(0,Math.min(1,(replay.time-frame.time)/(next.time-frame.time)));
    sim.current={...frame,
      x:frame.x+(next.x-frame.x)*t, y:frame.y+(next.y-frame.y)*t,
      distance:frame.distance+(next.distance-frame.distance)*t,
    };
  };
  function photograph() {
    if (capture.current) return;
    setCapturing(true);
    capture.current = photo=>{
      if (!photo) {setCapturing(false);toast.error("Não foi possível capturar a imagem.");return;}
      void saveMoment(photo,map.name,user?.id).then(
        ()=>toast.success("Captura guardada na galeria."),
        (error:unknown)=>toast.error(error instanceof Error?error.message:"Não foi possível guardar a captura."),
      ).finally(()=>setCapturing(false));
    };
  }
  function visitScenery(kind:SetpieceKind) {
    const state=createSim(1);
    placeCourseSection(state,expandedSection(kind,false,16));
    for(const entity of state.entities) entity.z+=102;
    for(const marker of state.scenery ?? []) marker.at-=102;
    sim.current=state;
    exploreCamera.current={x:0,z:7,heading:0};
    setVisit(kind);
    setPhase("explore");
  }
  const lookAround = useCallback((command:"left"|"right"|"forward"|"back")=>{
    const view=exploreCamera.current;
    if (command==="left" || command==="right") view.heading+=command==="left"?-.2:.2;
    else {
      const move=command==="forward"?2:-2;
      view.z=Math.max(-48,Math.min(9,view.z-Math.cos(view.heading)*move));
      view.x=Math.max(-5,Math.min(5,view.x+Math.sin(view.heading)*move));
    }
  },[]);

  const beginDuel = useCallback((room: DuelRoom) => {
    if (!navigator.onLine) return;
    solo.current = null;
    coinReplay.current = null;
    practice.current = false;
    setCreatorRun(null);
    setRunGear(null);
    setDuelMap(room.map);
    sim.current = createSim(room.seed, room.map.speed_mul, duelCourseVersion(room.players));
    duelClock.current = { elapsed: 0, pending: [] };
    actions.current.length = 0;
    setResult(null);
    setPhase("running");
    runId.current = user ? startRun(user.id, undefined, "duel").catch(() => null) : Promise.resolve(null);
  }, [user, setPhase]);
  const stepDuel = (delta: number, input: Action[]) => {
    const run = duelClock.current;
    run.elapsed += delta;
    run.pending.push(...input);
    while (run.elapsed + 1e-9 >= DUEL_TICK && !sim.current.dead) {
      for (const action of run.pending) applyAction(sim.current, action);
      run.pending.length = 0;
      step(sim.current, DUEL_TICK);
      run.elapsed -= DUEL_TICK;
    }
  };
  const duel = useDuel(user?.id, beginDuel);
  const { activity: setOnlineActivity } = useOnlinePresence();
  useEffect(() => {
    setOnlineActivity(duel.code ? "duel" : phase === "running" || phase === "paused" || phase === "launch" ? "solo" : "lobby");
    return () => setOnlineActivity("lobby");
  }, [duel.code, phase, setOnlineActivity]);
  const opponentId = duel.room && user ? Object.keys(duel.room.players).find(id => id !== user.id) : undefined;
  const { data: opponentTitle } = usePlayerInsignia(online ? opponentId : undefined);
  useEffect(() => {
    if (duel.room?.result?.status === "paid") void queryClient.invalidateQueries({ queryKey: ["me"] });
  }, [duel.room?.result?.status, queryClient]);
  useEffect(() => {
    if ((!online || !user) && duel.code) { duel.leave(); setDuelMap(null); setResult(null); setPhase("menu"); }
  }, [online, user, duel.code, duel.leave, setPhase]);
  const exitDuel = () => { duel.leave(); setDuelMap(null); setResult(null); setPhase("menu"); };
  const [rematchBusy, setRematchBusy] = useState(false);
  async function rematchDuel() {
    if (!user || !duel.room || rematchBusy) return;
    const match = duel.room;
    const self = match.players[user.id];
    if (!self) return;
    setRematchBusy(true);
    try {
      const code = await createRoom(user.id, { ...self, ready: false, connected: true }, match.map);
      duel.setCode(code);
      setDuelMap(match.map);
      setResult(null);
      setPhase("menu");
      if (opponentId) {
        try {
          await inviteFriend(user.id, opponentId, code);
          toast.success("Convite de revanche enviado.");
        } catch {
          toast.info(`Sala ${code} criada. Compartilhe o código para a revanche.`);
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar a revanche.");
    } finally {
      setRematchBusy(false);
    }
  }

  const start = useCallback(async (mode: SoloCoinMode = "nocoin") => {
    if (preparingRef.current || duel.code || phaseRef.current === "launch" || phaseRef.current === "defeat" || (online && suspended)) return;
    const testGear = promoter && user ? takePromotionPractice(user.id) : null;
    const wasPractice = practice.current;
    const creator = training === "off" && isCreator(user) ? creatorOptions() : null;
    practice.current = training !== "off" || testGear !== null ||
      (mode === "yescoin" && !!(creator?.immortal || creator?.noRank));
    const christmas = isChristmasMap(map.name);
    let receipt: string | null = null;
    let seed = Date.now() >>> 0;
    let speedMul = Number(map.speed_mul) || 1;
    let winter = christmas && !practice.current;
    let version: SoloCourseVersion = training === "off" ? SOLO_COURSE_VERSION : 1;
    const legacyYesCoin = mode === "yescoin" && !hybridEnabled;
    const onlineRun = !legacyYesCoin && !practice.current && !!user && online && navigator.onLine;
    if (onlineRun && user) {
      preparingRef.current = true;
      setPreparing(true);
      unlock();
      try {
        if (mode === "yescoin") {
          const ticket = await startYesCoin(user.id, map.id, christmas);
          ({ id: receipt, seed, speedMul, christmas: winter } = ticket);
          version = soloCourseVersion(ticket.courseVersion);
        } else receipt = await startRun(user.id, christmas ? map.id : undefined, "solo");
      } catch (error) {
        practice.current = wasPractice;
        toast.error(error instanceof BackendError || error instanceof GameError
          ? error.message
          : "Não foi possível registrar a corrida online. Tente novamente.");
        return;
      } finally {
        preparingRef.current = false;
        setPreparing(false);
      }
    }
    solo.current = { local: !receipt && (!online || !navigator.onLine || (legacyYesCoin && !!user)), key: statsKey, submitted: 0 };
    runId.current = Promise.resolve(receipt);
    setRunGear({
      skin: availableSkin(testGear?.skin || (wasPractice ? accountCache?.skin ?? profile?.equipped_skin : skinId)),
      trail: testGear?.trail ?? (wasPractice ? (accountCache ? accountCache.trail : profile?.equipped_trail) : trail) ?? null,
      map,
      star: (wasPractice && accountCache ? accountCache.star : profile?.equipped_star) ?? null,
      cape: testGear?.cape ?? (wasPractice ? (accountCache ? accountCache.cape : profile?.equipped_cape) : cape) ?? null,
    });
    replayBuffer.reset();
    coinReplay.current = mode === "yescoin" ? new YesCoinRecorder() : null;
    sim.current = mode === "yescoin"
      ? createYesCoinSim(seed, speedMul, winter, version)
      : createSoloSim(seed, speedMul, training === "off", winter, "nocoin", version);
    if (sim.current.solo) sim.current.solo.trackVariations = true;
    if (training !== "off" && sim.current.solo) {
      sim.current.solo.training = training;
      sim.current.solo.events = null;
      sim.current.nextSpawnAt = 0;
    }
    if (training === "off" && testGear?.event) runLocalEvent(sim.current, testGear.event);
    setCreatorRun(creator);
    if (creator && sim.current.solo) {
      sim.current.solo.immortal = creator.immortal;
    }
    actions.current.length = 0;
    setResult(null);
    setChooseMode(false);
    reading.current = clockReading(0, false);
    setHudSelection(null);
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPhase(animate ? "launch" : "running");
  }, [map, profile, accountCache, skinId, trail, cape, online, promoter, suspended, statsKey, user, setPhase, duel.code, unlock, training, replayBuffer]);

  const restart = () => void start(sim.current.solo?.coinMode);
  const useBoard = useCallback(() => {
    if (coinReplay.current) coinReplay.current.frame(sim.current, 0, ["board"]);
    else activateBoard(sim.current);
  }, []);
  const boardControl = useRef<HTMLButtonElement>(null);
  const hud = useRef({
    clock: null as HTMLSpanElement | null,
    board: null as HTMLButtonElement | null, boardSeconds: -1, tick: -1, frozen: false, multiplier: -1, reward: -1,
    event: null as string | null, remaining: -1, score: -1, tokens: -1, stars: -1, shield: -1, tokenNotice: false, combo: false,
    coinCounter: null as HTMLSpanElement | null, collected: -1,
  });
  const coinCounter = useRef<HTMLSpanElement>(null);
  const onFrame = useCallback(
    (s: SimState) => {
      soundFrame(s, !duel.code, runnerStyle);
      if (!duel.code) replayBuffer.record(s);
      if (precisionStatus.current && s.solo?.training==="precision") {
        const next=s.entities.find(item=>item.kind==="signal" && item.z < 5 && item.z > -44);
        const cue = next?.signal==="jump"?"Salte":next?.signal==="clear"?"Troque de trilho":next?.signal==="lower"?"Agache":"Prepare-se";
        const feedback = s.solo.precisionFeedback;
        const text = feedback && s.time-feedback.time < 1.25
          ? feedback.label + (feedback.clean ? " concluído" : " com contato")
          : cue + " · " + (s.solo.precisionMisses ?? 0) + " toques";
        if (precisionStatus.current.textContent!==text) precisionStatus.current.textContent=text;
      }
      duel.publish(s);
      const ms = Math.floor((s.noCoinTime ?? s.time) * 1000 + 1e-6);
      const run = solo.current;
      if (s.solo && s.solo.coinMode !== "yescoin" && run && !run.local && user && s.solo.tokens > run.submitted) {
        const count = s.solo.tokens;
        run.submitted = count;
        void runId.current.then(async (id) => {
          if (!id || run.local) return;
          const { error } = await attempt(() => claimGift(user.id, id, count));
          if (!error) void queryClient.invalidateQueries({ queryKey: ["me"] });
        });
      }
      const prev = hud.current;
      const clock = timeEl.current;
      const mounted = prev.clock !== clock;
      prev.clock = clock;
      const counter = coinCounter.current;
      const collected = s.solo?.collected ?? 0;
      if (counter && (prev.coinCounter !== counter || prev.collected !== collected)) counter.textContent = String(collected);
      prev.coinCounter = counter;
      prev.collected = collected;
      if (s.solo && eventHud.current && tokenHud.current) {
        const { events, tokens, points, stars } = s.solo;
        const shield = Math.ceil(shieldTime(s));
        const rocket = Math.max(0, Math.ceil(s.solo.rocketUntil - s.time));
        const board = Math.max(0, Math.ceil(s.solo.boardUntil - s.time));
        const boardButton = boardControl.current;
        if (boardButton) {
          const state = board > 0 ? (rocket > 0 ? "suspended" : "active") : s.solo.boardUsed ? "spent" : "ready";
          if (prev.board !== boardButton || prev.boardSeconds !== board || boardButton.dataset["gear"] !== state) {
            prev.board = boardButton;
            prev.boardSeconds = board;
            const label = state === "active" ? `Prancha ativa · ${board}s` : state === "suspended" ? `Prancha suspensa · ${board}s`
              : state === "spent" ? "Prancha encerrada" : "Ativar prancha (B)";
            if (boardButton.textContent !== label) boardButton.textContent = label;
            if (boardButton.dataset["gear"] !== state) {
              boardButton.dataset["gear"] = state;
              boardButton.setAttribute("aria-pressed", String(state === "active"));
            }
          }
          const disabled = s.solo.boardUsed || rocket > 0;
          if (boardButton.disabled !== disabled) boardButton.disabled = disabled;
        }
        const kind = rocket > 0 ? "rocket" : events?.kind ?? null;
        const remaining = kind === "rocket" ? rocket : events && kind ? Math.ceil(events.end - s.time) : 0;
        if (mounted || prev.event !== kind || prev.remaining !== remaining) {
          prev.event = kind;
          prev.remaining = remaining;
          eventHud.current.textContent = kind === "rocket" ? `Foguete · ${remaining} s · Desvie das moedas` : kind ? SOLO_EVENTS[kind] + " · " + remaining + " s" : "";
        }
        const score = Math.floor(points);
        const tokenNotice = tokens > 0 && s.time - tokens * 20 < 2.5;
        const combo = s.time < (s.solo.lateralBoostUntil ?? 0);
        if (mounted || prev.score !== score || prev.tokens !== tokens || prev.stars !== stars || prev.shield !== shield || prev.tokenNotice !== tokenNotice || prev.combo !== combo) {
          prev.score = score;
          prev.tokens = tokens;
          prev.stars = stars;
          prev.shield = shield;
          prev.tokenNotice = tokenNotice;
          prev.combo = combo;
          const earned = tokenNotice ? " · +1 ❄ Token de Natal!" : "";
          tokenHud.current.textContent = `❄ ${tokens}${earned}${stars ? " · ★ " + stars : ""}${shield ? " · 🛡 " + shield + "s" : ""} · ${score} ${score === 1 ? "pt" : "pts"}${combo ? " · Impulso lateral" : ""}`;
        }
      }
      const frozen = s.noCoinTime !== undefined;
      const tick = Math.floor(ms / (duel.code ? 100 : 10));
      if (mounted || prev.tick !== tick || prev.frozen !== frozen) {
        prev.tick = tick;
        prev.frozen = frozen;
        if (duel.code) {
          const time = formatTime(ms);
          if (duelTimeEl.current) duelTimeEl.current.textContent = time;
          if (clock) clock.textContent = time;
        } else {
          const next = clockReading(ms / 1000, frozen);
          const before = reading.current;
          reading.current = next;
          if (clock) {
            if (mounted || before.whole !== next.whole) clock.firstElementChild!.textContent = next.whole;
            if (mounted || before.whole.length !== next.whole.length) {
              clock.style.setProperty("--clock-width-factor", String(clockWidthFactor(next.whole)));
            }
            if (mounted || before.decimal !== next.decimal) clock.lastElementChild!.textContent = next.decimal;
            if (mounted || before.state !== next.state) clock.dataset["state"] = next.state;
          }
        }
      }
      const multiplier = multiplierFor(ms);
      if (multEl.current && (mounted || prev.multiplier !== multiplier)) {
        prev.multiplier = multiplier;
        multEl.current.textContent = `x${multiplier.toFixed(1)}`;
      }
      const reward = runReward(ms, s.solo?.stars, s.solo?.collected);
      if (rewardEl.current && (mounted || prev.reward !== reward)) {
        prev.reward = reward;
        rewardEl.current.textContent = String(reward);
      }
    },
    [duel.publish, duel.code, soundFrame, user, queryClient, replayBuffer, runnerStyle],
  );

  const onDeath = useCallback(
    (s: SimState, finished = false) => {
      finished ||= s.solo?.training === "precision" && s.cause === null;
      duel.publish(s, true);
      const mode = s.solo?.coinMode;
      const replay = coinReplay.current?.replay();
      const ms = replay ? yesCoinMs(replay.ticks) : Math.floor((s.noCoinTime ?? s.time) * 1000 + 1e-6);
      const base: Result = {
        ...(mode ? { mode } : {}),
        ms,
        tokens: s.solo?.tokens ?? 0,
        stars: s.solo?.stars ?? 0,
        collected: s.solo?.collected ?? 0,
        points: Math.floor(s.solo?.points ?? 0),
        cause: finished ? "finished" : s.cause ?? "obstacle",
        reward: runReward(ms, s.solo?.stars, s.solo?.collected),
        saved: user ? "saving" : "guest",
        newRecord: false,
      };
      const showDefeat = !duel.code && !finished && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const updateResult = (next: Result) => {
        if (sim.current === s || playback.current?.original === s) setResult(next);
      };
      updateResult(base);
      setPhase(showDefeat ? "defeat" : "over");
      if (!finished && base.cause !== "finished") hit(base.cause);
      if (practice.current) {
        updateResult({ ...base, reward: 0, saved: "practice" });
        return;
      }
      const run = solo.current;
      if (!duel.code && run && (run.local || (!hybridEnabled && !navigator.onLine))) {
        const local = saveLocalRun(run.key, ms, base.stars, !!creatorRun?.noRank, base.collected, mode);
        updateResult(local ? { ...base, saved: "offline", coins: local.coins, newRecord: local.newRecord }
          : { ...base, saved: "failed" });
        return;
      }
      if (!user) return;
      if (mode === "yescoin" && !replay) {
        updateResult({ ...base, saved: "failed" });
        return;
      }
      void runId.current.then(async (id) => {
        if (!id || run?.local) return updateResult({ ...base, saved: "failed" });
        const pending = { id, ms, tokens: base.tokens, stars: base.stars,
          noRank: !!creatorRun?.noRank && isCreator(user), collected: base.collected,
          survivalMs: Math.max(ms, Math.floor(s.time * 1000)), ...(replay ? { replay } : {}) };
        const durable = hybridEnabled && !duel.code && queueRun(user.id, pending);
        if (!navigator.onLine) {
          return updateResult({ ...base, pendingId: id, saved: durable ? "queued" : "failed" });
        }
        const request = hybridEnabled && !duel.code
          ? sendPendingRun(user.id, pending)
          : finishRun(user.id, id, pending.ms, pending.tokens, pending.stars, pending.noRank, pending.collected, pending.survivalMs);
        const response = await request.then(data => ({ data }), (error: unknown) => ({ error }));
        if ("error" in response) {
          return updateResult({ ...base, pendingId: id, saved: durable && canRetryRun(response.error) ? "queued" : "failed" });
        }
        const { data } = response;
        updateResult({
          ...base,
          ms: data.duration_ms,
          reward: data.reward,
          coins: data.coins,
          newRecord: data.new_record,
          collected: data.yescoin_collected ?? base.collected,
          saved: "saved",
        });
        if (duel.code) void duel.settle(id).catch(() => toast.error("Não foi possível enviar a corrida para validar o bônus."));
        void queryClient.invalidateQueries({ queryKey: ["me"] });
        if (data.new_record) void queryClient.invalidateQueries({ queryKey: [mode === "yescoin" ? "leaderboard-yescoin" : "leaderboard"] });
      });
    },
    [user, queryClient, setPhase, hit, duel.publish, duel.code, duel.settle, creatorRun],
  );

  useEffect(() => {
    if (!hybridEnabled || !user?.id) return;
    const uid = user.id;
    let active = true;
    let running = false;
    const flush = () => {
      if (running || !navigator.onLine || document.hidden) return;
      running = true;
      void flushPendingRuns(uid, (id, receipt) => {
        if (!active) return;
        setResult(current => current?.pendingId === id ? {
          ...current, saved: "saved", ms: receipt.duration_ms, reward: receipt.reward,
          coins: receipt.coins, newRecord: receipt.new_record,
          collected: receipt.yescoin_collected ?? current.collected,
        } : current);
        void queryClient.invalidateQueries({ queryKey: ["me"] });
        if (receipt.new_record) void queryClient.invalidateQueries({ queryKey: [receipt.yescoin_collected !== undefined ? "leaderboard-yescoin" : "leaderboard"] });
      }, id => {
        if (active) setResult(current => current?.pendingId === id ? { ...current, saved: "failed" } : current);
      }).finally(() => { running = false; });
    };
    flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", flush);
    const interval = window.setInterval(flush, 30000);
    return () => {
      active = false;
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", flush);
      window.clearInterval(interval);
    };
  }, [user?.id, queryClient]);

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
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (phaseRef.current === "explore") {
        const action = KEYS[e.code];
        if (e.code === "Escape") setPhase("menu");
        else if (action) { e.preventDefault(); lookAround(action==="jump"?"forward":action==="slide"?"back":action); }
        return;
      }
      if (phaseRef.current === "replay") {
        if (e.code === "Escape") stopReplay();
        return;
      }
      if (hudSelection) {
        if (KEYS[e.code] && !(e.code === "Space" && target?.closest("button"))) e.preventDefault();
        return;
      }
      const code = e.code as WasdCode;
      if (wasdCodes.includes(code)) {
        if (!e.isTrusted || e.ctrlKey || e.altKey || e.metaKey) return;
        if (!duel.code && !e.repeat) setPressedKeys(previous => new Set(previous).add(code));
      }
      if (phaseRef.current === "launch" || phaseRef.current === "defeat") {
        if (!e.repeat && ["Escape", "Enter", "Space"].includes(e.code) &&
            !((e.code === "Space" || e.code === "Enter") && target?.closest("button"))) {
          e.preventDefault();
          if (phaseRef.current === "launch") finishIntro();
          else finishDefeat();
        }
        return;
      }
      if (e.code === "KeyP" || e.code === "Escape") {
        if (duel.code) return;
        if (phaseRef.current === "running") setPhase("paused");
        else if (phaseRef.current === "paused") setPhase("running");
        return;
      }
      const a = KEYS[e.code];
      if (e.code === "KeyB" && phaseRef.current === "running" && !duel.code) {
        e.preventDefault();
        if (!e.repeat) useBoard();
        return;
      }
      if (!a) return;
      if (phaseRef.current === "running") {
        e.preventDefault();
        if (!e.repeat) actions.current.push(a);
      } else if (
        (e.code === "Space" || e.code === "Enter") &&
        phaseRef.current !== "paused" &&
        phaseRef.current !== "sinking" &&
        target?.tagName !== "BUTTON" &&
        target?.tagName !== "A"
      ) {
        e.preventDefault();
        if (phaseRef.current === "menu") setChooseMode(true);
        else void start(sim.current.solo?.coinMode);
      }
    };
    const up = (event: KeyboardEvent) => {
      const code = event.code as WasdCode;
      if (!wasdCodes.includes(code)) return;
      setPressedKeys(previous => {
        if (!previous.has(code)) return previous;
        const next = new Set(previous);
        next.delete(code);
        return next;
      });
    };
    const release = () => setPressedKeys(previous => previous.size ? new Set() : previous);
    const hidden = () => {
      if (document.hidden) {
        release();
        cinematicSound("spray-stop");
      }
      if (document.hidden && phaseRef.current === "running") {
        if (duel.code) { sim.current.dead = true; sim.current.cause = "obstacle"; onDeath(sim.current); }
        else setPhase("paused");
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [setPhase, start, duel.code, onDeath, hudSelection, finishIntro, finishDefeat, cinematicSound, useBoard, lookAround, stopReplay]);

  const swipeHandlers = useSwipeActions(phaseRef, actions, undefined, settings.swipeThreshold, !!hudSelection);

  const selectMap = async (id: string) => {
    if (!user) { setGuestMapId(id); return; }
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
      className={`clean-game fixed inset-0 overflow-hidden select-none ${phase === "menu" ? "h-dvh touch-pan-y" : "touch-none"}`}
      {...swipeHandlers}
    >
      <div ref={animeAnnouncement} hidden role="status" className="pointer-events-none absolute inset-x-4 top-32 z-20 mx-auto max-w-fit rounded-lg border border-amber-300/60 bg-slate-950/85 px-3 py-2 text-center text-sm text-amber-100" />
      <GameCanvas
        key={map.id}
        settings={settings}
        fps={fps}
        eventBanner={eventBanner}
        anime={{ command: animeCommand, announcement: animeAnnouncement }}
        title={equippedTitle ?? null}
        sim={sim}
        phase={phaseRef}
        actions={actions}
        runnerStyle={runnerStyle}
        victory={!!result?.newRecord || !!(duel.code && result && duelResult(result.ms,duel.opponentState?.score ?? 0,!!duel.opponentState?.finished)==="win")}
        replayFrame={replayFrame}
        exploreCamera={exploreCamera}
        capture={capture}
        coinReplay={coinReplay}
        {...(duel.code && sim.current.course ? { rankedStep: stepDuel } : {})}
        onFrame={onFrame}
        onLaunched={finishIntro}
        onDeath={onDeath}
        onSunk={undefined}
        {...(!duel.code ? { cinematic: { sound: cinematicSound, onDefeatEnd: finishDefeat, trainColor: map.train_color } } : {})}
        skinId={skinId}
        star={gear ? gear.star??null : profile?.equipped_star??null}
        cape={cape}
        trail={trail}
        rank={me?.rank ?? null}
        map={map}
        {...(duel.opponent ? { ghost: { state: duel.remote, skin: duel.opponent.skin, title: opponentTitle ?? null } } : {})}
      />

      {(phase === "running" && !duel.code || phase === "replay") &&
        <Button type="button" variant="secondary" size="icon" aria-label="Capturar momento"
          disabled={capturing} className="absolute bottom-4 left-3 z-20 min-h-11 min-w-11"
          onClick={photograph}><Camera /></Button>}
      {phase === "running" && training === "precision" && <p className="clear-panel pointer-events-none absolute inset-x-4 top-32 mx-auto w-fit rounded-lg px-3 py-2 text-sm">
        <span ref={precisionStatus}>Prepare-se</span>
      </p>}
      {phase === "replay" && <div className="absolute inset-x-3 top-4 z-20 flex items-center justify-between gap-2">
        <span className="clear-panel rounded-md px-3 py-2 text-sm">Repetição</span>
        <Button variant="secondary" onClick={stopReplay}>Pular</Button>
      </div>}
      {phase === "explore" && <section aria-label="Exploração do mapa" className="absolute inset-0 z-20 flex flex-col justify-between p-3 touch-none"
        onPointerDown={event=>{
          if ((event.target as Element).closest("button,select")) return;
          exploreDrag.current={id:event.pointerId,x:event.clientX,y:event.clientY};
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event=>{
          const drag=exploreDrag.current;
          if (!drag || drag.id!==event.pointerId) return;
          exploreCamera.current.heading+=(drag.x-event.clientX)*.013;
          exploreCamera.current.z=Math.min(9,Math.max(-48,exploreCamera.current.z+(event.clientY-drag.y)*.045));
          drag.x=event.clientX;drag.y=event.clientY;
        }}
        onPointerUp={()=>{exploreDrag.current=null;}} onPointerCancel={()=>{exploreDrag.current=null;}}>
        <div className="clear-panel flex flex-wrap items-center justify-between gap-2 rounded-lg p-2">
          <label className="grid gap-1 text-xs">Local para explorar
            <select className="min-h-11 rounded-md bg-background px-2 text-sm" value={visit}
              onChange={event=>visitScenery(event.currentTarget.value as SetpieceKind)}>
              <option value="station">Estação</option><option value="crossing">Trilhos cruzados</option>
              <option value="lift">Plataforma elevatória</option><option value="secret">Passagem</option>
              <option value="ocean">Ponte sobre o mar</option><option value="hologram">Trem holográfico</option>
            </select>
          </label>
          <Button variant="secondary" onClick={()=>setPhase("menu")}>Voltar ao menu</Button>
        </div>
        <div className="mx-auto grid grid-cols-4 gap-1.5">
          {([["left","←","Olhar para a esquerda"],["forward","↑","Avançar"],["back","↓","Recuar"],["right","→","Olhar para a direita"]] as const).map(([direction,label,name])=>
            <Button key={direction} aria-label={name} className="min-h-11 min-w-11" variant="secondary" onClick={()=>lookAround(direction)}>{label}</Button>)}
        </div>
      </section>}

      {(phase === "launch" || phase === "defeat") && (
        <Button type="button" variant="secondary"
          className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 z-20 min-h-11"
          onClick={phase === "launch" ? finishIntro : finishDefeat}>
          {phase === "launch" ? "Pular abertura" : "Pular animação"}
        </Button>
      )}

      {settings.showFps && phase !== "menu" && !(creatorRun?.cleanHud && phase === "running") && (
        <span ref={fps} className="clear-panel pointer-events-none absolute bottom-2 left-2 z-10 px-2 py-1 font-mono text-xs text-azure" />
      )}

      {/* HUD */}
      {!(creatorRun?.cleanHud && phase === "running") && (phase === "running" || phase === "paused") && (
        <div data-size={settings.hudSize} data-side={settings.hudSide}
          style={duel.code ? undefined : { top: settings.hudOffset ?? 0 }} className={duel.code
          ? "pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-5"
          : "solo-hud pointer-events-none absolute inset-x-0 top-0 grid items-start px-3 sm:px-5"
        }>
          {duel.code && <div className="clear-panel px-4 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Tempo</div>
            <span ref={timeEl} data-testid="hud-time" className="font-display text-3xl font-bold tabular-nums sm:text-4xl">
              00:00.0
            </span>
          </div>}
          <div className={duel.code ? "flex items-start gap-2" : "contents"}>
            <div className={duel.code ? "clear-panel px-4 py-2 text-right" : "solo-stats"}>
              <div className={duel.code ? "text-[10px] font-semibold uppercase tracking-widest text-muted-foreground" : "sr-only"}>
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
              className={duel.code ? "pointer-events-auto size-12 rounded-xl"
                : "solo-pause pointer-events-auto col-start-3 row-start-1 size-11 justify-self-end rounded-xl transition-transform active:scale-95"}
              aria-label="Pausar"
              hidden={phase === "paused"}
              disabled={!!duel.code}
              onClick={() => setPhase(phase === "running" ? "paused" : "running")}
            >
              {phase === "running" ? <Pause className="size-5!" /> : <Play className="size-5!" />}
            </Button>
          </div>
        </div>
      )}

      {!duel.code && (phase === "paused" || (phase === "running" && !creatorRun?.cleanHud)) &&
        <SoloHud layout={hudLayout} onSave={setHudLayout} selection={hudSelection} onSelect={setHudSelection}
          showKeys={settings.showWasd !== false} pressed={pressedKeys} clock={timeEl} reading={reading}
          interfaceScale={INTERFACE_SCALE[settings.interfaceSize ?? "medium"]}
          offset={settings.hudOffset ?? 0} large={settings.hudSize === "large"} paused={phase === "paused"} />}

      {phase === "running" && !creatorRun?.cleanHud && (
        <div style={duel.code ? undefined : { marginTop: settings.hudOffset ?? 0 }}
          className={`absolute top-16 z-10 sm:top-20 ${settings.hudFullscreenSide === "left" ? "left-3 sm:left-5" : "right-3 sm:right-5"}`}>
          <FullscreenButton />
        </div>
      )}
      {phase === "running" && !duel.code && !creatorRun?.cleanHud && (
        <Button type="button" ref={boardControl} variant="secondary" aria-pressed={false} data-gear="ready"
          className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 z-10 data-[gear=active]:border data-[gear=active]:border-teal-300 data-[gear=active]:bg-teal-300 data-[gear=active]:font-bold data-[gear=active]:text-slate-950 data-[gear=active]:disabled:opacity-100"
          onClick={useBoard}>Ativar prancha (B)</Button>
      )}
      {phase === "running" && creatorRun?.cleanHud && !duel.code && (
        <Button variant="ghost" size="icon" className="absolute right-2 top-2 z-10 opacity-40" aria-label="Pausar" onClick={() => setPhase("paused")}><Pause /></Button>
      )}

      {!duel.code && !(creatorRun?.cleanHud && phase === "running") && (phase === "running" || phase === "paused") && (
        <div className="pointer-events-none absolute inset-x-16 top-[4.6rem] mx-auto flex flex-wrap justify-center gap-1 text-[11px] font-bold tabular-nums">
          {sim.current.solo?.coinMode === "yescoin" && <div className="flex items-center gap-1 rounded-full bg-slate-950/90 px-2 py-1 text-gold">
            <CoinIcon className="size-3" /><span ref={coinCounter} data-testid="hud-coin-count">{sim.current.solo.collected}</span> coletadas
          </div>}
          <div ref={tokenHud} className="rounded-full bg-slate-950/85 px-2 py-1 text-cyan-100" />
          <div
            ref={eventHud}
            role="status"
            className="rounded-full bg-slate-950/90 px-2 py-1 text-amber-200 empty:hidden"
          />
        </div>
      )}
      <div
        ref={eventBanner}
        style={creatorRun?.cleanHud && phase === "running" ? { display: "none" } : undefined}
        hidden
        data-testid="event-banner"
        role="status"
        aria-live="polite"
        className={`clear-panel pointer-events-none absolute inset-x-5 ${duel.code ? "top-52" : "top-32"} z-10 mx-auto max-w-xs px-3 py-2 text-center font-display text-xs font-semibold tracking-wider text-azure`}
      />

      {announcements[0] && phase !== "menu" && phase !== "over" && !(creatorRun?.cleanHud && phase === "running") &&
        <div role="status" className="pointer-events-none absolute inset-x-3 top-[max(8rem,env(safe-area-inset-top))] z-20 mx-auto max-w-lg rounded-xl border border-cyan-400/30 bg-slate-950/90 px-3 py-2 text-center text-xs text-cyan-100">
          <strong>{announcements[0].title}</strong>{announcements[0].body && <> · {announcements[0].body}</>}
        </div>}

      {/* MENU */}
      {phase === "menu" && (
        <main aria-label="Lobby do Cyber Rails" className="rail-menu touch-pan-y motion-safe:animate-in motion-safe:fade-in">
          <header className="rail-header">
            <div className="rail-brand">
              <Logo />
              <div className="credit">Criado por <strong>Levi</strong> — Criador Original</div>
              {settings.showFps && <span ref={fps} className="clear-panel mt-1 inline-block px-2 py-0.5 font-mono text-xs text-azure" />}
            </div>
            <div className={me && !stats ? "account account-profile" : "account"}>
              <div className="flex flex-wrap items-center justify-end gap-x-2">
                <span role="status" className={online ? "text-emerald-300" : "text-orange-300"}>
                  ● {online ? "Online" : "Offline"}
                </span>
              {!online ? null : user ? (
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
              </div>
              {stats ? <span>{formatTime(stats.best)} · {stats.coins} moedas locais</span> :
                me ? (
                  <div className="account-details">
                    <span className="flex min-w-0 items-center gap-1"><PlayerName name={me.profile.display_name} badges={[]} showTitle={false} />{user && <PlayerInsignia uid={user.id} />}
                      {user && hybridEnabled && online && <PlayerNickname uid={user.id} name={me.profile.display_name} />}
                    </span>
                    {rankedProfile && <div className="account-rank"><RankDisplay points={rankedProfile.points} compact /></div>}
                    <div className="account-stats">
                      <span>Recorde {formatTime(best)}</span>
                      <span className="flex items-center gap-1 text-gold" aria-label={`${me.profile.coins} moedas`}>
                        <CoinIcon className="size-3" />{me.profile.coins}
                      </span>
                      <RankTag rank={me.rank} />
                    </div>
                  </div>
                ) : <span>Visitante</span>}
            </div>
            <div className="rail-notice pointer-events-none flex w-full justify-center">
              <div className="clear-panel max-w-full rounded-lg px-2 py-1 text-center text-[10px] text-cyan-100">
                <ChristmasCountdown />
              </div>
            </div>
            {announcements[0] && (
              <div role="status" className="rail-notice pointer-events-none mx-auto w-full max-w-lg rounded-xl border border-cyan-400/30 bg-slate-950/90 px-3 py-2 text-center text-xs text-cyan-100">
                <strong>{announcements[0].title}</strong>{announcements[0].body && <> · {announcements[0].body}</>}
              </div>
            )}
            {live && <div className="rail-notice pointer-events-none mx-auto w-full max-w-lg rounded-lg border border-fuchsia-300/30 bg-slate-950/90 px-2 py-1 text-center text-xs">
              <strong>🎥 Divulgador ao vivo · {live.name}</strong> · {live.message}
            </div>}
          </header>
          <nav className="rail-side rail-left" aria-label="Menu principal">
            <Link to="/loja"><ShoppingBag />Loja</Link>
            <Link to="/ranking"><Trophy className="text-gold" />Placar</Link>
            <Link to="/codigos"><Ticket />Códigos</Link>
            <NewsDialog />
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary"><CircleHelp />{announcements.length ? "Avisos" : "Ajuda"}</Button>
              </DialogTrigger>
              <DialogContent aria-describedby={undefined} className="max-h-[85dvh] overflow-y-auto touch-pan-y" onKeyDown={e => e.stopPropagation()}>
                <DialogTitle>Como jogar</DialogTitle>
              <h3 className="text-3xl font-bold leading-tight">
                Corra. Desvie. <span className="text-brand">Escolha seu modo.</span>
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                No NoCoin, a primeira moeda comum encerra a corrida. No YesCoin, colete moedas para o placar.
                Ative a prancha no botão da corrida ou na tecla B. O foguete leva você por cima dos
                obstáculos. O Escudo Dourado bloqueia um contato.
              </p>

              <p className="mt-4 text-center text-xs text-muted-foreground">
                Celular: deslize para os lados, para cima (pular) e para baixo (deslizar). PC: setas
                ou WASD, espaço pula, P pausa.
              </p>
                <MovementTutorial threshold={settings.swipeThreshold ?? 26} />
                {user && hybridEnabled && <SuggestionBox uid={user.id} />}
                {!user && online && <Link to="/auth" className="text-cyan-300">Entre para guardar moedas e seu recorde.</Link>}
            {announcements.length > 0 && (
              <section className="rise-in clear-panel p-4">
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
              </DialogContent>
            </Dialog>
              {online && (me?.isAdmin || promoter) && (
                <Button asChild variant="gold" className="mt-2 h-11 w-full">
                  <Link to="/admin">
                    <Shield /> {me?.isAdmin ? "Admin" : "Divulgador"}
                  </Link>
                </Button>
              )}
          </nav>
          <nav className="rail-side rail-right" aria-label="Contato e preferências">
            <CreatorBar />
            {settingsButton}
            <Button variant="secondary" aria-label={muted ? "Ativar som" : "Silenciar som"} onClick={toggleSound}>
              {muted ? <VolumeX /> : <Volume2 />} {muted ? "Sem som" : "Som"}
            </Button>
            <FullscreenButton />
          </nav>
          <footer className="rail-dock">
            <div className="rail-selectors">
              {online && available.length > 1 && (
                <label className="menu-map">
                  <span className="map-caption">Cenário da corrida</span>
                  <select
                    className="block w-full rounded-lg border border-input px-2 text-sm text-foreground"
                    value={map.id} disabled={preparing}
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
              <label className="menu-map">
                <span className="map-caption">Modo treino</span>
                <select className="block w-full rounded-lg border border-input px-2 text-sm text-foreground" value={training}
                  disabled={preparing} onChange={event => setTraining(event.currentTarget.value as TrainingMode | "off")}>
                  <option value="off">Desativado</option>
                  {Object.entries(TRAINING_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            </div>

              {import.meta.env["VITE_ENABLE_CLOUD_FUNCTIONS"] === "true" && <>
              <Button variant="secondary" disabled={preparing || !online || !user} onClick={() => { setCreatorCodeOpen(v => !v); setCreatorCodeMessage(""); }}>
                Código de Criador
              </Button>
              {creatorCodeOpen && (
                <section className="clear-panel space-y-2 p-3" aria-label="Código de Criador">
                  <label className="block text-sm" htmlFor="creator-referral-code">Digite o código do influenciador</label>
                  <input id="creator-referral-code" className="w-full rounded border bg-background p-2" value={creatorCodeInput}
                    maxLength={40} autoComplete="off" disabled={creatorCodeBusy} onChange={e => setCreatorCodeInput(e.target.value.toUpperCase())} />
                  <Button variant="secondary" disabled={creatorCodeBusy || !online || !user} onClick={() => void activateReferral()}>
                    {creatorCodeBusy ? "Validando..." : "Ativar código"}
                  </Button>
                  <p role="status" className="text-sm">{creatorCodeMessage}</p>
                </section>
              )}
              </>}
              <Dialog open={chooseMode} onOpenChange={setChooseMode}>
                <DialogTrigger asChild>
                  <Button variant="hero" size="xl" className="play-feature w-full transition-transform active:scale-95"
                    disabled={preparing || (online && suspended === true)}>
                    <Play /> {preparing ? "Preparando..." : "Jogar"}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[85dvh] overflow-y-auto touch-pan-y">
                  <DialogTitle>Escolha o modo de jogo</DialogTitle>
                  <DialogDescription>As duas modalidades têm cronômetro e placares próprios.</DialogDescription>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button variant="secondary" className="h-auto min-h-20 flex-col gap-1 whitespace-normal p-3"
                      disabled={preparing} onClick={() => void start("nocoin")}>
                      <span>NoCoin</span><span className="text-center text-xs font-normal">A primeira moeda encerra a corrida. Placar por tempo.</span>
                    </Button>
                    <Button variant="hero" className="h-auto min-h-20 flex-col gap-1 whitespace-normal p-3"
                      disabled={preparing} onClick={() => void start("yescoin")}>
                      <span>YesCoin</span><span className="text-center text-xs font-normal">Colete moedas até cair. Placar por moedas coletadas.</span>
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              {hybridEnabled && online && <Button asChild variant="secondary"><Link to="/ranqueado"><Trophy /> Ranqueado</Link></Button>}
              {preparing ? null : online && suspended ? <p role="status" className="rounded-lg bg-slate-950/90 p-2 text-center text-sm">Seu acesso online está suspenso.</p> : !online ? (
                <div className="rail-social grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => toast.info(offlineMessage)}><Users /> Amigos</Button>
                  <Button variant="secondary" onClick={() => toast.info(offlineMessage)}><Swords /> Jogar Online (1v1)</Button>
                </div>
              ) : <SocialPanel {...(user ? { uid: user.id } : {})} {...(me ? { profile: me.profile } : {})} map={map} openRoom={(code) => { setResult(null); duel.setCode(code); }} />}

            {!duel.code && <div className="rail-social grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={()=>visitScenery("station")}><Compass /> Explorar</Button>
              <MomentsGallery uid={user?.id} />
            </div>}
          </footer>
        </main>
      )}

      {/* PAUSE */}
      {duel.code && phase === "menu" && <div className="absolute inset-0 z-20 grid place-items-center bg-background/65 p-4 touch-pan-y">
        <section className="clear-panel w-full max-w-sm space-y-4 p-6 text-center" aria-label="Lobby do duelo">
          <h2 className="text-2xl font-bold">Sala {duel.code}</h2>
          <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(duel.code!).then(() => toast.success("Código copiado!")).catch(() => toast.error("Não foi possível copiar."))}>Copiar código da sala</Button>
          <p className="text-sm text-muted-foreground">{duel.room?.map.name ?? "Conectando à sala..."}</p>
          {duel.room && !duel.room.startAt && user && duel.room.map.id !== DEFAULT_MAP.id && (
            <label className="grid gap-1 text-sm">
              Votar no mapa da sala
              <select className="rounded border bg-background p-2" disabled={duel.room.players[user.id]?.ready}
                value={duel.room.mapVotes?.[user.id] ?? "room"}
                onChange={event => void duel.vote(event.currentTarget.value === "central" ? "central" : "room")
                  .catch(() => toast.error("A votação ainda está indisponível nesta sala."))}>
                <option value="room">{duel.room.map.name}</option><option value="central">Estação Central</option>
              </select>
              <span className="text-xs text-muted-foreground">A Estação Central precisa dos dois votos. Em empate, vale o mapa do anfitrião.</span>
            </label>
          )}
          {duel.error && <p role="alert" className="text-sm text-destructive">{duel.error}</p>}
          {Object.entries(duel.room?.players ?? {}).map(([id, p]) => <div key={id} className="rounded-xl border border-border p-3"><p className="font-semibold">{p.name}{id === user?.id ? " (você)" : ""} <PlayerInsignia uid={id} /></p><p className="text-xs text-muted-foreground">{skinRow(availableSkin(p.skin))?.name} · {!p.connected ? "Desconectado" : p.ready ? "Pronto" : "Aguardando"}</p></div>)}
          {!duel.opponent && <p className="text-sm text-muted-foreground">Compartilhe o código e aguarde seu amigo.</p>}
          {duel.room && !duel.room.startAt && user && <label className="flex items-center gap-2 text-left text-sm">
            <input type="checkbox" checked={duel.room.spectateConsent?.[user.id] ?? false} disabled={duel.room.players[user.id]?.ready}
              onChange={event => void duel.consent(event.currentTarget.checked)
                .catch(() => toast.error("Não foi possível alterar a transmissão da sala."))} />
            Permitir espectadores com atraso. Os dois jogadores precisam aceitar.
          </label>}
          {duel.count !== null ? <p role="status" className="font-display text-5xl font-bold text-azure">{duel.count === 0 ? "JÁ!" : Math.min(3, duel.count)}</p> : <Button className="w-full" variant="hero" disabled={!duel.room || !!duel.room.players[user?.id ?? ""]?.ready || !duel.room.players[user?.id ?? ""]?.connected} onClick={() => void duel.ready().catch(() => toast.error("Não foi possível marcar pronto."))}>Pronto</Button>}
          <p className="text-xs text-muted-foreground">No duelo não há pausa. Sair da aba encerra sua corrida.</p>
          <Button variant="ghost" className="w-full" onClick={exitDuel}>Sair da sala</Button>
        </section>
      </div>}
      {duel.code && phase === "running" && <div className="clear-panel pointer-events-none absolute inset-x-4 top-32 mx-auto max-w-sm p-3 text-center text-sm" aria-live="off">Você: <span ref={duelTimeEl}>00:00.0</span> × {duel.opponent?.name ?? "Amigo"}: {formatTime(duel.opponentState?.score ?? 0)}{duel.latency !== null && <p className="text-xs text-muted-foreground">Tempo de resposta da sala · {duel.latency} ms</p>}{duel.opponent && !duel.opponent.connected && <p className="text-gold">Amigo desconectado</p>}{duel.error && <p className="text-destructive">{duel.error}</p>}</div>}
      {phase === "paused" && (
        <div className="absolute inset-0 grid touch-pan-y place-items-center overflow-y-auto bg-background/70 p-4 motion-safe:animate-in motion-safe:fade-in">
          <section
            role="dialog"
            aria-label="Corrida pausada"
            className="rise-in clear-panel w-full max-w-xs border-azure/30 p-5 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-azure">
              <Pause className="size-4" /> Corrida pausada
            </div>
            <h2 className="mt-2 font-display text-4xl font-bold tabular-nums">
              {reading.current.whole}<small className="text-[.66em]">{reading.current.decimal}</small>
            </h2>
            <div className="mt-5 grid gap-2 [&>button]:min-h-11 [&>button]:transition-transform [&>button]:active:scale-95">
              {practice.current && promoter && Object.entries(SOLO_EVENTS).map(([kind, title]) =>
                <Button key={kind} variant="outline" onClick={() => {
                  runLocalEvent(sim.current, kind as LocalEvent);
                  setPhase("running");
                }}>{title}</Button>)}
              <Button variant="hero" size="lg" onClick={() => setPhase("running")}>
                <Play /> Continuar
              </Button>
              <Button variant="secondary" size="lg" onClick={restart}>
                <RotateCcw /> Reiniciar
              </Button>
              {creatorRun && sim.current.solo?.coinMode !== "yescoin" && <Button variant="secondary" size="lg" onClick={() => { sim.current.dead = true; onDeath(sim.current, true); }}>Encerrar e salvar corrida</Button>}
              <Button variant="secondary" size="lg" onClick={() => setHudSelection("clock")}>Editar cronômetro e WASD</Button>
              {settingsButton}
              <Button variant="ghost" size="lg" onClick={() => setPhase("menu")}>
                <Home /> Menu Principal
              </Button>
            </div>
          </section>
        </div>
      )}

      {/* GAME OVER */}
      {phase === "over" && result && (
        <div className="absolute inset-0 grid touch-pan-y place-items-center overflow-y-auto bg-background/35 p-4">
          <div className="result-panel rise-in clear-panel w-full max-w-sm p-6 text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-destructive">
              Fim da corrida{result.mode ? result.mode === "yescoin" ? " · YesCoin" : " · NoCoin" : ""}
            </p>
            <h2 className="mt-1 text-2xl font-bold">{sim.current.solo?.training==="precision" && result.cause==="finished"
              ? "Treino concluído" : CAUSE_TEXT[result.cause]}</h2>
            {sim.current.solo?.training==="precision" && <p className="text-sm">Trechos limpos {sim.current.solo.precisionPassed ?? 0}/3 · {sim.current.solo.precisionMisses ?? 0} toques</p>}
            {duel.code && <div className="mt-3 rounded-xl border border-border p-3">
              <h3 className="text-xl font-bold text-azure">{duel.opponent && !duel.opponent.connected ? "Duelo interrompido" : ({ waiting: "Aguardando seu amigo terminar...", win: "Vitória!", loss: "Derrota", draw: "Empate!" }[duelResult(result.ms, duel.opponentState?.score ?? 0, !!duel.opponentState?.finished)])}</h3>
              <p className="mt-2 text-sm">Você {formatTime(result.ms)} × {formatTime(duel.opponentState?.score ?? 0)}</p>
              <p className="mt-2 text-xs text-muted-foreground">{duel.room?.result?.status === "paid" ? duel.room.result.winner === user?.id ? "Bônus de vitória: +1.000 moedas creditadas!" : "Seu amigo recebeu o bônus de vitória." : duel.room?.result?.status === "draw" ? "Empate: sem bônus extra." : "Bônus de 1.000 moedas: aguardando validação do serviço Firebase. Se ele não estiver ativado, o bônus não será pago."}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {duel.opponentState?.finished && <Button variant="hero" disabled={rematchBusy || !online || result.saved === "saving"} onClick={() => void rematchDuel()}>
                  {rematchBusy ? "Criando sala…" : "Pedir revanche"}
                </Button>}
                <Button variant="secondary" disabled={rematchBusy} onClick={exitDuel}>Voltar ao menu</Button>
              </div>
            </div>}
            {result.newRecord && (
              <p className="record-seal mx-auto mt-3 w-fit rounded-full bg-gold-gradient px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold-foreground">
                🏆 NOVO RECORDE!
              </p>
            )}
            <dl className="result-stats mt-5 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Pontuação</dt>
                <dd className="font-display text-lg font-bold tabular-nums text-azure">{result.points} pts</dd>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Tempo sobrevivido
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
                  Moedas ganhas
                </dt>
                <dd
                  data-testid="result-reward"
                  className="flex items-center justify-center gap-1 font-display text-lg font-bold text-gold"
                >
                  <CoinIcon className="size-4" /> {result.reward}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Moedas coletadas</dt>
                <dd className="font-display text-lg font-bold tabular-nums text-gold">{result.collected}</dd>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Tokens de Natal</dt>
                <dd className="font-display text-lg font-bold tabular-nums text-azure">❄ {result.tokens}</dd>
              </div>
            </dl>
            {!duel.code && (
              <p className="mt-2 text-center text-sm text-cyan-200">
                {result.points} pts
                {result.stars > 0 && ` · ★ ${result.stars} (+${result.stars * STAR_VALUE} moedas)`}
                {result.collected > 0 && ` · ${result.collected} moedas coletadas (+${result.collected * 10})`} · ❄ {result.tokens} tokens
                {result.tokens > 0 &&
                  result.saved !== "saved" &&
                  result.saved !== "saving" &&
                  " (crédito não confirmado)"}
              </p>
            )}
            <p className="mt-3 min-h-5 text-sm text-muted-foreground">
              {result.saved === "practice" && "Corrida de teste. Nenhuma recompensa ou recorde foi salvo."}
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
              {result.saved === "offline" && `Corrida offline salva neste dispositivo. Saldo offline de ${result.coins} moedas.`}
              {result.saved === "offline" && result.newRecord && <span className="block text-cyan-300">🏆 Novo recorde salvo neste aparelho!</span>}
              {result.saved === "saving" && "Salvando recompensa..."}
              {result.saved === "queued" && "Corrida aguardando conexão para confirmar a recompensa."}
              {result.saved === "saved" &&
                `Recompensa salva. Você tem ${result.coins ?? 0} moedas.`}
              {result.saved === "failed" && "Não foi possível salvar esta corrida."}
            </p>
            <div className="mt-4 grid gap-2" hidden={!!duel.code}>
              <Button variant="hero" size="lg" className="play-feature" onClick={restart}>
                <RotateCcw /> Jogar Novamente
              </Button>
              {replayBuffer.available() && <Button variant="secondary" size="lg" onClick={showReplay}><Film /> Ver repetição</Button>}
              <Button variant="secondary" size="lg" onClick={() => void shareRecord(result.ms / 1000)}>
                Compartilhar Tempo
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
