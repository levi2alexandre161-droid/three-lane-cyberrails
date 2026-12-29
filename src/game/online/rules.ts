import { COURSE_VERSION, type CourseVersion } from "../../../supabase/functions/_shared/runner/course";
import type { DuelPlayer } from "./types";

export const DUEL_BONUS = 1000;
export const SYNC_MS = 80;
export function normalizeFriendCode(raw: string) {
  return raw.trim().replace(/^#/, "").toUpperCase();
}
export function validFriendCode(raw: string) {
  return /^CR[A-Z0-9]{4}$/.test(normalizeFriendCode(raw));
}
export function validRoomCode(raw: string) {
  return /^[0-9]{4}$/.test(raw);
}
export function pairId(a: string, b: string) {
  return [a, b].sort().join("_");
}
export function countdown(startAt: number, now: number) {
  return Math.max(0, Math.ceil((startAt - now) / 1000));
}
export function duelResult(mine: number, theirs: number, bothFinished: boolean) {
  if (!bothFinished) return "waiting";
  return mine === theirs ? "draw" : mine > theirs ? "win" : "loss";
}
export function duelCourseVersion(players: Record<string, DuelPlayer>): CourseVersion {
  const participants = Object.values(players);
  return participants.length === 2 && participants.every(player => player.courseVersion === COURSE_VERSION) ? COURSE_VERSION : 1;
}
