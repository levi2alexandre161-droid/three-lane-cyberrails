import { dailyProgress, dayKey, type Progress } from "./sim/missions";
import type { SimState } from "./sim/sim";

export function dailyTracker(uid?: string) {
  const key = `cyberrails.daily.v1.${uid ?? "guest"}`;
  let progress = dailyProgress(dayKey(new Date()));
  let run: SimState | undefined;
  let elapsed = 0;
  const listeners = new Set<() => void>();

  function save(next: Progress) {
    progress = dailyProgress(next.day, next);
    try {
      localStorage.setItem(key, JSON.stringify(progress));
    } catch {
      // Keep progress in memory if storage is blocked.
    }
    listeners.forEach((notify) => notify());
  }

  function read() {
    const day = dayKey(new Date());
    try {
      const raw = localStorage.getItem(key);
      if (raw) progress = dailyProgress(day, JSON.parse(raw));
    } catch {
      // Ignore unreadable storage.
    }
    if (progress.day !== day) progress = dailyProgress(day);
    return progress;
  }

  function frame(s: SimState, flush = false) {
    if (uid) return;
    if (run !== s) {
      run = s;
      elapsed = 0;
    }
    const ms = Math.round(s.time * 1000);
    const delta = ms - elapsed;
    if (delta <= 0 || (!flush && !s.dead && delta < 1000)) return;
    elapsed = ms;
    const current = read();
    if (current.time < 120) save({ ...current, time: current.time + delta / 1000 });
  }

  function finish(day: string, coins: number, id?: string, ms = 0) {
    const current = read();
    if (current.day !== day) return;
    if (id && current.runs.some((r) => r.id === id)) return;
    const runs = id
      ? [...current.runs, { id, ms }].sort((a, b) => b.ms - a.ms).slice(0, 200)
      : current.runs;
    const time = id ? runs.reduce((sum, r) => sum + r.ms, 0) / 1000 : current.time;
    save({ ...current, runs, time, gold: current.gold + coins });
  }

  return { read, frame, finish, save, listeners };
}
