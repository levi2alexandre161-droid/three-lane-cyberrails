import { useSyncExternalStore } from "react";
import type { MapRow } from "./types";
import { runReward } from "../game/sim/reward";

export const offlineMessage = "Modo Offline: conecte-se à internet para acessar este recurso.";

function subscribe(sync: () => void) {
  window.addEventListener("online", sync);
  window.addEventListener("offline", sync);
  return () => {
    window.removeEventListener("online", sync);
    window.removeEventListener("offline", sync);
  };
}
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

export type Loadout = { skin: string; trail: string | null; map: MapRow; cape?: string | null };
type Stats = { best: number; coins: number };
const profileKey = "cyberrails.offlineProfile";

export function rememberProfile(uid: string, gear: Loadout) {
  try {
    localStorage.setItem(profileKey, JSON.stringify({ uid, ...gear }));
  } catch {
    /* Private mode */
  }
}
export function forgetProfile() {
  try {
    localStorage.removeItem(profileKey);
  } catch {
    /* Private mode */
  }
}
export function readProfile() {
  try {
    const data = JSON.parse(localStorage.getItem(profileKey) ?? "null");
    if (
      typeof data?.uid === "string" &&
      typeof data.skin === "string" &&
      (data.trail === null || typeof data.trail === "string") &&
      typeof data.map?.id === "string" &&
      typeof data.map.name === "string" &&
      Number.isFinite(data.map.speed_mul) &&
      data.map.speed_mul > 0 &&
      ["sky_color", "fog_color", "accent_color", "train_color", "ground_color"].every(
        (k) => typeof data.map[k] === "string",
      )
    )
      return data as Loadout & { uid: string };
  } catch {
    /* Missing or invalid cache */
  }
  return null;
}

// Never merge local scores with Firestore, even when a run spans a reconnection.
function readAll(): Record<string, Stats> {
  try {
    const data = JSON.parse(localStorage.getItem("offline_stats") ?? "{}");
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {
    /* Private mode or damaged storage */
  }
  return {};
}
export function readStats(key: string): Stats {
  const stats = readAll()[key];
  return stats && Number.isSafeInteger(stats.best) && Number.isSafeInteger(stats.coins)
    ? stats
    : { best: 0, coins: 0 };
}
export function saveLocalRun(key: string, ms: number, stars = 0, noRank = false, collected = 0) {
  const old = readStats(key);
  const next = { best: noRank ? old.best : Math.max(ms, old.best), coins: old.coins + runReward(ms, stars, collected) };
  try {
    localStorage.setItem("offline_stats", JSON.stringify({ ...readAll(), [key]: next }));
    if (!noRank && ms > old.best && key.startsWith("uid:")) window.dispatchEvent(new Event("offline-best"));
    return { ...next, newRecord: !noRank && ms > old.best };
  } catch {
    return null;
  }
}

// The local best remains pending until Firestore confirms it for this same account.
export function pendingBest(uid: string) {
  const best = readStats("uid:" + uid).best;
  try {
    return best > Number(localStorage.getItem("offline_published:" + uid) || 0) ? best : 0;
  } catch { return 0; }
}
export function markPublished(uid: string, ms: number) {
  localStorage.setItem("offline_published:" + uid, String(ms));
}
