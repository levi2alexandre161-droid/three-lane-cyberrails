import { validBoostedClock } from "../../supabase/functions/_shared/runner/creator-clock";
import { finishRun, type RunResult } from "./api";
import { BackendError } from "./hybrid-backend";
import { isYesCoinReplay, type YesCoinReplay } from "../../supabase/functions/_shared/runner/yescoin";

export type PendingRun = {
  id: string;
  ms: number;
  tokens: number;
  stars: number;
  noRank: boolean;
  collected: number;
  survivalMs: number;
  replay?: YesCoinReplay;
  boostedMs?: number;
};

const active = new Map<string, Promise<RunResult>>();
const prefix = (uid: string) => `cyberrails.pending-runs.v1:${encodeURIComponent(uid)}:`;
const key = (uid: string, id: string) => prefix(uid) + id;

export function queueRun(uid: string, run: PendingRun) {
  try {
    localStorage.setItem(key(uid, run.id), JSON.stringify(run));
    return true;
  } catch {
    return false;
  }
}

export function sendPendingRun(uid: string, run: PendingRun) {
  const storageKey = key(uid, run.id);
  const existing = active.get(storageKey);
  if (existing) return existing;
  const request = finishRun(uid, run.id, run.ms, run.tokens, run.stars, run.noRank, run.collected, run.survivalMs, run.replay, run.boostedMs)
    .then(value => {
      try { localStorage.removeItem(storageKey); } catch { /* Safe to retry the original receipt. */ }
      return value;
    }, (error: unknown) => {
      if (!canRetryRun(error)) {
        try { localStorage.removeItem(storageKey); } catch { /* Storage can be unavailable. */ }
      }
      throw error;
    })
    .finally(() => active.delete(storageKey));
  active.set(storageKey, request);
  return request;
}

function readPendingRuns(uid: string): PendingRun[] {
  const pending: PendingRun[] = [];
  try {
    const start = prefix(uid);
    for (let i = 0; i < localStorage.length; i++) {
      const item = localStorage.key(i);
      if (!item || !item.startsWith(start)) continue;
      try {
        const run = JSON.parse(localStorage.getItem(item) ?? "null") as PendingRun | null;
        if (run && typeof run.id === "string" && item === key(uid, run.id) &&
          [run.ms, run.tokens, run.stars, run.collected, run.survivalMs].every(value => Number.isSafeInteger(value) && value >= 0) &&
          run.survivalMs >= run.ms && typeof run.noRank === "boolean" &&
          (run.replay === undefined || isYesCoinReplay(run.replay)) &&
          (run.boostedMs === undefined || (run.replay === undefined && validBoostedClock(run.ms, run.boostedMs)))) pending.push(run);
      } catch { /* Continue reading receipts even if one entry is corrupted. */ }
    }
  } catch { /* Storage can be unavailable. */ }
  return pending;
}

export function canRetryRun(error: unknown) {
  return !(error instanceof BackendError) || ![400, 403, 409].includes(error.status);
}

export async function flushPendingRuns(
  uid: string,
  onSaved: (id: string, value: RunResult) => void,
  onRejected?: (id: string) => void,
) {
  for (const run of readPendingRuns(uid)) {
    try {
      onSaved(run.id, await sendPendingRun(uid, run));
    } catch (error) {
      if (canRetryRun(error)) break;
      onRejected?.(run.id);
    }
  }
}
