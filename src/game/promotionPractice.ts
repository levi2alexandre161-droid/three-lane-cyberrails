import { SOLO_EVENTS } from "./sim/soloEvents";
import type { SimState } from "./sim/sim";

export type LocalEvent = keyof typeof SOLO_EVENTS;
export type PromotionPractice = { skin: string; cape: string | null; trail: string | null; event: LocalEvent | null };
const key = "cyberrails.promotionPractice";

export function preparePromotionPractice(uid: string, gear: PromotionPractice) {
  sessionStorage.setItem(key, JSON.stringify({ uid, ...gear }));
}

export function takePromotionPractice(uid: string): PromotionPractice | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    const gear = JSON.parse(raw) as PromotionPractice & { uid: string };
    return gear.uid === uid ? gear : null;
  } catch { return null; }
}

export function runLocalEvent(sim: SimState, kind: LocalEvent) {
  const clock = sim.solo?.events;
  if (!clock || !Object.hasOwn(SOLO_EVENTS, kind)) return;
  clock.kind = kind;
  clock.end = sim.time + 10;
  clock.next = clock.end + 10;
}
