import { useRouterState } from "@tanstack/react-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { BackendError, hybridEnabled, hybridRequest } from "@/lib/hybrid-backend";

export type OnlineActivity = "lobby" | "solo" | "duel" | "ranked";
export type InviteKind = "duel" | "ranked";
export interface OnlineInvite {
  id: string;
  name: string;
  from: string;
  to: string;
  state: "pending" | "accepted";
  kind: InviteKind;
  room: string | null;
  match: string | null;
}
interface Summary { total: number; invites: OnlineInvite[] }
const PresenceContext = createContext<{
  summary: Summary | null;
  error: string;
  update: () => void;
  activity: (value: OnlineActivity) => void;
}>({ summary: null, error: "", update() {}, activity() {} });
export const useOnlinePresence = () => useContext(PresenceContext);

export function OnlinePresence({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = hybridEnabled && user?.emailVerified ? user.id : undefined;
  const path = useRouterState({ select: state => state.location.pathname });
  const [activity, setActivity] = useState<OnlineActivity>("lobby");
  const status = path === "/ranqueado" ? "ranked" : path === "/" ? activity : "lobby";
  const activityRef = useRef<OnlineActivity>(status);
  const [state, setState] = useState<{ uid: string; value: Summary | null; error: string }>();
  const wake = useRef<() => void>(() => {});
  useEffect(() => {
    activityRef.current = status;
    wake.current();
  }, [status]);
  const update = useCallback(() => wake.current(), []);

  useEffect(() => {
    if (!uid) return;
    const id = crypto.randomUUID();
    let mounted = true, busy = false, again = false, unsupported = false, ended = false;
    let timer: number | undefined;

    async function sync() {
      if (!mounted || ended) return;
      window.clearTimeout(timer);
      if (busy) {
        again = true;
        return;
      }
      if (!navigator.onLine || document.hidden) return;
      busy = true;
      try {
        const value = await hybridRequest<Summary>("online.sync", { session: id, status: activityRef.current }, uid);
        if (mounted && !ended) setState({ uid: uid!, value, error: "" });
      } catch (error) {
        const status = error instanceof BackendError ? error.status : undefined;
        unsupported = status === 404 || status === 403;
        const message = status === 404 ? "A Central ainda não foi publicada no servidor do jogo."
          : status === 403 ? "A Central exige uma conta verificada e habilitada para jogar online."
          : "Conexão com a Central indisponível.";
        if (mounted) setState({ uid: uid!, value: null, error: message });
      } finally {
        busy = false;
        if (mounted && !unsupported && !ended) {
          timer = window.setTimeout(sync, again ? 0 : 18_000);
          again = false;
        }
      }
    }

    function leave() {
      void hybridRequest("online.leave", { session: id }, uid, true).catch(() => {});
    }
    function hidePage() {
      ended = true;
      window.clearTimeout(timer);
      leave();
    }
    function showPage() { ended = false; void sync(); }
    function disconnect() {
      setState({ uid: uid!, value: null, error: "Sem conexão." });
    }
    wake.current = () => { void sync(); };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    window.addEventListener("offline", disconnect);
    window.addEventListener("pagehide", hidePage);
    window.addEventListener("pageshow", showPage);
    void sync();
    return () => {
      mounted = false;
      wake.current = () => {};
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("pagehide", hidePage);
      window.removeEventListener("pageshow", showPage);
      if (!ended) leave();
    };
  }, [uid]);

  const summary = state?.uid === uid ? state?.value ?? null : null;
  const error = state?.uid === uid ? state?.error ?? "" : "";
  return <PresenceContext.Provider value={{ summary, error, update, activity: setActivity }}>{children}</PresenceContext.Provider>;
}
