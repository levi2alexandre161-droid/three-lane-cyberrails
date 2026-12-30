import { useSyncExternalStore } from "react";
import type { MapRow } from "./types";
import { runReward } from "../game/sim/reward";
import type { SoloCoinMode } from "../game/sim/sim";
import type { SoloCourseVersion } from "../../supabase/functions/_shared/runner/course";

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

export type Loadout = { skin: string; trail: string | null; map: MapRow; star?:string|null; cape?: string | null };
type Stats = { best: number; coins: number; bestYesCoin?: number; bestCourseVersion?: SoloCourseVersion; bestYesCoinCourseVersion?: SoloCourseVersion };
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
export function saveLocalRun(key: string, ms: number, stars = 0, noRank = false, collected = 0, mode?: SoloCoinMode, version?: SoloCourseVersion) {
  const old = readStats(key);
  const previousCoins = old.bestYesCoin ?? 0;
  const newRecord = !noRank && (mode === "yescoin" ? collected > previousCoins : ms > old.best);
  const next = { ...old, coins: old.coins + runReward(ms, stars, collected),
    ...(newRecord ? mode === "yescoin" ? { bestYesCoin: collected } : { best: ms } : {}),
    ...(newRecord && version !== undefined ? mode === "yescoin" ? { bestYesCoinCourseVersion: version } : { bestCourseVersion: version } : {}) };
  try {
    localStorage.setItem("offline_stats", JSON.stringify({ ...readAll(), [key]: next }));
    return { ...next, newRecord };
  } catch {
    return null;
  }
}
