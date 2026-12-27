import type postgres from "npm:postgres@3.4.7";
import type { verifyFirebaseUser } from "../_shared/firebase-auth.ts";

export type Tx = postgres.TransactionSql;
export type Identity = Awaited<ReturnType<typeof verifyFirebaseUser>>;
export const ownerId = "ZA1beawdjWWozW9QTCtb8raS5YI2";
export function owner(user: Identity) {
  return (
    user.uid === ownerId &&
    user.emailVerified &&
    user.email?.toLowerCase() === "levi2alexandre161@gmail.com"
  );
}
export class Fault extends Error {
  constructor(
    public status: number,
    message = "INVALID_REQUEST",
  ) {
    super(message);
  }
}
export function requireThat(ok: unknown, status = 400, reason?: string): asserts ok {
  if (!ok) throw new Fault(status, reason);
}
export function text(v: unknown, max = 128) {
  requireThat(typeof v === "string" && v.trim() && v.length <= max);
  return v.trim();
}
export function flag(v: unknown) {
  requireThat(typeof v === "boolean");
  return v;
}
export function integer(v: unknown, min = 0) {
  requireThat(typeof v === "number" && Number.isSafeInteger(v) && v >= min);
  return v;
}
export function color(v: unknown) {
  requireThat(typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v));
  return v;
}

// Preserve the REST representation of imported fields. Patch only changed keys.
function encode(v: unknown): postgres.JSONValue {
  if (v === null) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "number")
    return Number.isInteger(v)
      ? { integerValue: String(integer(v, Number.MIN_SAFE_INTEGER)) }
      : { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  if (typeof v === "object") return { mapValue: { fields: fields(v as Record<string, unknown>) } };
  throw new Fault(400);
}
export function fields(record: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, encode(v)]));
}
function decode(v: any): any {
  if (v?.arrayValue) return (v.arrayValue.values ?? []).map(decode);
  if (v?.mapValue) return unpack(v.mapValue.fields ?? {});
  if (v?.integerValue !== undefined)
    return integer(Number(v.integerValue), Number.MIN_SAFE_INTEGER);
  return v?.stringValue ?? v?.booleanValue ?? v?.timestampValue ?? v?.doubleValue ?? null;
}
export function unpack(original: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(original).map(([k, v]) => [k, decode(v)]));
}
type Table =
  | "ranking_cache"
  | "game_suspensions"
  | "user_roles"
  | "badge_definitions"
  | "player_badges"
  | "badge_display"
  | "friend_codes"
  | "social_profiles"
  | "friend_requests"
  | "duel_invites"
  | "promoters"
  | "promoter_code_quotas"
  | "promoter_code_audit"
  | "promoter_live"
  | "live_controls"
  | "creator_codes"
  | "creator_referrals"
  | "creator_stats"
  | "creator_settings"
  | "security_alerts";

export function store(tx: Tx) {
  const table = (name: Table) => tx("cyberrails_game." + name);
  async function get(name: Table, id: string) {
    const [row] = await tx`select original_fields from ${table(name)} where id=${id}`;
    return row ? unpack(row.original_fields) : null;
  }
  async function put(name: Table, id: string, patch: Record<string, unknown>) {
    await tx`insert into ${table(name)} as d (id,original_fields) values (${id},${tx.json(fields(patch))})
      on conflict (id) do update set original_fields=d.original_fields || excluded.original_fields`;
  }
  async function remove(name: Table, id: string) {
    await tx`delete from ${table(name)} where id=${id}`;
  }
  async function lock(key: string) {
    await tx`select pg_advisory_xact_lock(hashtextextended(${key},0))`;
  }
  async function profile(uid: string) {
    const [p] = await tx`select * from cyberrails_game.profiles where uid=${uid} for update`;
    requireThat(p, 409, "Jogador não encontrado.");
    return p;
  }
  async function balance(uid: string, amount: number, tokens = false) {
    const p = await profile(uid);
    const key = tokens ? "christmas_tokens" : "coins";
    const total = integer(Math.max(0, Number(p[key]) + integer(amount, Number.MIN_SAFE_INTEGER)));
    await tx`update cyberrails_game.profiles set ${tx(key)}=${total}, original_fields=original_fields || ${tx.json(fields({ [key]: total }))} where uid=${uid}`;
    return total;
  }
  async function grant(uid: string, id: string, enabled: boolean) {
    requireThat(id !== "dono");
    await lock("badge:" + uid);
    const ids = new Set<string>((await get("player_badges", uid))?.badges ?? []);
    if (enabled) ids.add(id);
    else ids.delete(id);
    await put("player_badges", uid, { badges: [...ids] });
    if (!enabled) {
      const changed = await tx`update cyberrails_game.profiles set equipped_badge=null,
        original_fields=original_fields || ${tx.json(fields({ equipped_badge: null }))}
        where uid=${uid} and equipped_badge=${id} and not (${id}=any(coalesce(owned_holiday_badges,'{}'::text[]))) returning uid`;
      if (changed.length) await put("badge_display", uid, { equipped: null, purchased: false });
    }
  }
  return { get, put, remove, lock, profile, balance, grant };
}
