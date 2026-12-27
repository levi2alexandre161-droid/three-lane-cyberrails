import { useCallback, useEffect, useRef, useState } from "react";
import { onValue, ref, runTransaction, serverTimestamp, set, update } from "firebase/database";
import { realtime } from "@/lib/firebase";
import { DEFAULT_MAP } from "@/lib/data";
import type { SimState } from "../sim/sim";
import type { DuelRoom, GhostState } from "./types";
import { countdown, SYNC_MS } from "./rules";
import { registerDisconnect } from "./rooms";

export function useDuel(uid: string | undefined, begin: (room: DuelRoom) => void) {
  const [code, updateCode] = useState<string | null>(null);
  const [room, setRoom] = useState<DuelRoom | null>(null);
  const [error, setError] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [latency, setLatency] = useState<number | null>(null);
  const remote = useRef<GhostState | null>(null);
  const lastSent = useRef(0);
  const connected = useRef(false);
  const admission = useRef("");
  const spectatorSlot = useRef(-1);
  const sending = useRef(false);
  const lastLatency = useRef(0);
  const liveRoomCode = useRef(code);
  liveRoomCode.current = code;
  const started = useRef(false);
  const beginRef = useRef(begin);
  const latestRoom = useRef(room);
  const offset = useRef(0);
  beginRef.current = begin;
  latestRoom.current = room;
  const opponentId = room && uid ? Object.keys(room.players).find((id) => id !== uid) : undefined;
  const opponent = opponentId && room ? room.players[opponentId] : undefined;
  const opponentState = opponentId ? room?.states?.[opponentId] : undefined;
  remote.current = opponentState ?? null;
  const setCode = useCallback((next: string | null) => {
    setRoom(null);
    setCount(null);
    setLatency(null);
    remote.current = null;
    updateCode(next);
  }, []);

  useEffect(() => {
    if (!code || !uid) return;
    started.current = false;
    admission.current = "";
    spectatorSlot.current = -1;
    lastSent.current = 0;
    lastLatency.current = 0;
    setLatency(null);
    setError("");
    let disposed = false;
    let cancelDisconnect: (() => Promise<void>) | undefined;
    void registerDisconnect(code, uid).then((cancel) => {
      if (disposed) void cancel(); else cancelDisconnect = cancel;
    }).catch(() => { if (!disposed) setError("Não foi possível proteger a conexão da sala."); });
    const unsubscribe = onValue(ref(realtime(), `duels/${code}`), (snap) => {
      setRoom(snap.exists() ? snap.val() as DuelRoom : null);
      if (!snap.exists()) setError("Esta sala não está mais disponível.");
    }, () => setError("Não foi possível conectar à sala. Confira as regras do Realtime Database."));
    const stopOffset = onValue(ref(realtime(), ".info/serverTimeOffset"), (snap) => { offset.current = Number(snap.val()) || 0; });
    const stopConnection = onValue(ref(realtime(), ".info/connected"), (snap) => {
      const wasConnected = connected.current;
      connected.current = snap.val() === true;
      if (!connected.current) setLatency(null);
      if (wasConnected && !connected.current) setError("Conexão perdida. O duelo foi interrompido.");
    });
    return () => {
      disposed = true;
      unsubscribe(); stopOffset(); stopConnection();
      connected.current = false;
      void cancelDisconnect?.();
      remote.current = null;
      void update(ref(realtime(), `duels/${code}/players/${uid}`), { connected: false }).catch(() => {});
    };
  }, [code, uid]);

  useEffect(() => {
    if (!code || !uid || !room || room.host !== uid || room.startAt) return;
    const players = Object.values(room.players);
    if (players.length !== 2 || !players.every((p) => p.ready && p.connected)) return;
    if (admission.current === code) return;
    admission.current = code;
    const startAt = Date.now() + offset.current + 4000;
    const central = room.guest && room.map.id !== DEFAULT_MAP.id && room.mapVotes?.[uid] === "central" && room.mapVotes[room.guest] === "central";
    const start = central
      ? update(ref(realtime(), `duels/${code}`), { map: DEFAULT_MAP, startAt })
      : runTransaction(ref(realtime(), `duels/${code}/startAt`), (old) => old ?? startAt, { applyLocally: false });
    void start.catch(() => {
      if (liveRoomCode.current === code) setError("Não foi possível iniciar a contagem.");
    }).finally(() => { if (admission.current === code) admission.current = ""; });
  }, [code, uid, room]);

  useEffect(() => {
    if (!room?.startAt || !code) { setCount(null); return; }
    const tick = () => {
      const next = countdown(room.startAt!, Date.now() + offset.current);
      setCount(next);
      if (next === 0 && !started.current) {
        const latest = latestRoom.current;
        if (!latest || Object.values(latest.players).length !== 2 || !Object.values(latest.players).every((p) => p.connected)) {
          setError("Duelo interrompido: um jogador se desconectou.");
          return;
        }
        started.current = true;
        beginRef.current(latest);
      }
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [code, room?.startAt]);

  const publish = useCallback((s: SimState, finished = false) => {
    if (!code || !uid || !started.current) return;
    if (s.dead && !finished) return;
    if (!connected.current || (!finished && sending.current)) return;
    const now = performance.now();
    if (!finished && (document.hidden || now - lastSent.current < SYNC_MS)) return;
    lastSent.current = now;
    const state: GhostState = { lane: s.lane, y: Math.round(s.y * 100) / 100, distance: Math.round(s.distance * 100) / 100, score: Math.floor(s.time * 1000), mode: finished ? "dead" : s.y > 0.02 ? "air" : s.slideT > 0 ? "slide" : "run", finished };
    const consent = latestRoom.current;
    const slot = Math.floor((Date.now() + offset.current) / 2000);
    if (consent?.guest && consent.spectateConsent?.[consent.host] && consent.spectateConsent[consent.guest]
      && (spectatorSlot.current !== slot || finished)) {
      spectatorSlot.current = slot;
      const side = uid === consent.host ? "host" : "guest";
      void set(ref(realtime(), `duelSpectators/${code}/${slot % 32}/${side}`), {
        at: serverTimestamp(), lane: state.lane, score: state.score, mode: state.mode,
      }).catch(() => {});
    }
    sending.current = true;
    void set(ref(realtime(), `duels/${code}/states/${uid}`), state)
      .then(() => {
        const confirmed = performance.now();
        if (liveRoomCode.current === code && connected.current && confirmed - lastLatency.current >= 1000) {
          lastLatency.current = confirmed;
          setLatency(Math.round(confirmed - now));
        }
      })
      .catch(() => setError("Conexão interrompida: o placar pode estar desatualizado."))
      .finally(() => { sending.current = false; });
  }, [code, uid]);
  const ready = async () => {
    if (!code || !uid) return;
    await update(ref(realtime(), `duels/${code}/players/${uid}`), { ready: true });
  };
  const vote = async (choice: "room" | "central") => {
    if (!code || !uid || !latestRoom.current || latestRoom.current.startAt || latestRoom.current.players[uid]?.ready) return;
    await set(ref(realtime(), `duels/${code}/mapVotes/${uid}`), choice);
  };
  const consent = async (value: boolean) => {
    if (!code || !uid || !latestRoom.current || latestRoom.current.startAt || latestRoom.current.players[uid]?.ready) return;
    await set(ref(realtime(), `duels/${code}/spectateConsent/${uid}`), value);
  };
  const leave = useCallback(() => setCode(null), [setCode]);
  const settle = useCallback(async (runId: string) => {
    if (!code || !uid) return;
    await set(ref(realtime(), `duels/${code}/settlements/${uid}`), { runId });
  }, [code, uid]);
  return { code, setCode, room, opponent, opponentState, remote, count, latency, error, ready, vote, consent, leave, publish, settle };
}
