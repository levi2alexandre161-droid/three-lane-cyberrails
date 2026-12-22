import { PREMIUM_TRAILS } from "../game/season";

// Pure rules shared by the app. Each one is mirrored in firestore.rules, which is what enforces it.

/** The only account that becomes administrator (mirrored in firestore.rules, isOwnerEmail). */
export const OWNER_EMAIL = "levi2alexandre161@gmail.com";

export const isOwnerEmail = (email: string | null | undefined): boolean =>
  (email ?? "").trim().toLowerCase() === OWNER_EMAIL;

export const TRAIL_IDS = [
  "money",
  "natal",
  "alvinegra",
  ...PREMIUM_TRAILS.map((t) => t.id),
] as const;

export interface CodeState {
  active: boolean;
  /** Expiry in milliseconds since epoch, or null when the code never expires. */
  expiresAt: number | null;
  maxUses: number | null;
  uses: number;
}

/** Why a code cannot be redeemed right now, or null when it can. */
export function codeProblem(code: CodeState, alreadyRedeemed: boolean, now: number): string | null {
  if (!code.active) return "Código desativado";
  if (code.expiresAt !== null && code.expiresAt <= now) return "Código expirado";
  if (alreadyRedeemed) return "Você já resgatou este código";
  if (code.maxUses !== null && code.uses >= code.maxUses) return "Código esgotado";
  return null;
}
