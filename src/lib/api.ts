import { hybridEnabled, BackendError, hybridRequest } from "./hybrid-backend";
import { CHRISTMAS_OFFERS, PREMIUM_TRAILS, type ChristmasOffer } from "../game/season";
// Hybrid writes are authorized by the Edge Function. The legacy branch is for explicit rollback only.
import { FirebaseError } from "firebase/app";
import { ref, set } from "firebase/database";
import type { User } from "firebase/auth";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
  type Transaction,
} from "firebase/firestore";
import { skinRow } from "@/game/catalog";
import { CHRISTMAS_BADGES, CHRISTMAS_CAPES, CHRISTMAS_SKINS, christmasOpen } from "@/game/christmas";
import { runReward } from "@/game/sim/reward";
import type { YesCoinReplay } from "../../supabase/functions/_shared/runner/yescoin";
import { COURSE_VERSION, MIXED_SOLO_COURSE_VERSION, ONCOMING_SOLO_COURSE_VERSION, EXPANDED_SOLO_COURSE_VERSION, SPACED_SOLO_COURSE_VERSION, BALANCED_SOLO_COURSE_VERSION, SOLO_COURSE_VERSION, type SoloCourseVersion } from "../../supabase/functions/_shared/runner/course";
import { auth, db, realtime } from "./firebase";
import { CREATOR_UID, CREATOR_EMAIL } from "@/game/creator";
import { codeProblem, isOwnerEmail, TRAIL_IDS } from "./rules";
import type {
  AdminPlayer,
  AnnouncementRow,
  BadgeKind,
  CodeRow,
  MapRow,
  Profile,
} from "./types";

/** A failure whose message is safe and meant to be shown to the player. */
export class GameError extends Error {}

export interface Outcome<T> {
  data: T | null;
  error: { message: string } | null;
}

/** Runs an action and turns any failure into a message for the player. */
export async function attempt<T>(fn: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { data: await fn(), error: null };
  } catch (e) {
    if (e instanceof GameError || e instanceof BackendError) return { data: null, error: { message: e.message } };
    console.error(e);
    const denied = e instanceof FirebaseError && e.code === "permission-denied";
    return {
      data: null,
      error: { message: denied ? "Acesso negado" : "Não foi possível concluir. Tente de novo." },
    };
  }
}

const iso = (v: unknown): string =>
  v instanceof Timestamp ? v.toDate().toISOString() : typeof v === "string" ? v : "";
const isoOrNull = (v: unknown): string | null => (v == null ? null : iso(v));
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const profileRef = (uid: string) => doc(db(), "profiles", uid);
const rankingRef = (uid: string) => doc(db(), "ranking", uid);
const badgesRef = (uid: string) => doc(db(), "player_badges", uid);

export function toProfile(d: DocumentData): Profile {
  return {
    display_name: str(d["display_name"], "Jogador"),
    email: typeof d["email"] === "string" ? d["email"] : null,
    coins: num(d["coins"]),
    best_time_ms: num(d["best_time_ms"]),
    runs_count: num(d["runs_count"]),
    equipped_skin: str(d["equipped_skin"], "corredor"),
    equipped_map: typeof d["equipped_map"] === "string" ? d["equipped_map"] : null,
    equipped_trail: typeof d["equipped_trail"] === "string" ? d["equipped_trail"] : null,
    owned_skins: list(d["owned_skins"]),
    owned_maps: list(d["owned_maps"]),
    owned_trails: list(d["owned_trails"]),
    christmas_tokens: num(d["christmas_tokens"]),
    owned_capes: list(d["owned_capes"]),
    equipped_cape: typeof d["equipped_cape"] === "string" ? d["equipped_cape"] : null,
    owned_holiday_badges: list(d["owned_holiday_badges"]),
    equipped_badge: typeof d["equipped_badge"] === "string" ? d["equipped_badge"] : null,
    created_at: iso(d["created_at"]),
  };
}

export function toMap(id: string, d: DocumentData): MapRow {
  return {
    id,
    name: str(d["name"]),
    sky_color: str(d["sky_color"], "#07061a"),
    fog_color: str(d["fog_color"], "#120a35"),
    ground_color: str(d["ground_color"], "#15122b"),
    accent_color: str(d["accent_color"], "#7c3aed"),
    train_color: str(d["train_color"], "#2563eb"),
    speed_mul: num(d["speed_mul"]) || 1,
    is_free: d["is_free"] !== false,
    published: d["published"] === true,
    created_at: iso(d["created_at"]),
  };
}

export function toAnnouncement(id: string, d: DocumentData): AnnouncementRow {
  return {
    id,
    title: str(d["title"]),
    body: str(d["body"]),
    active: d["active"] !== false,
    created_at: iso(d["created_at"]),
  };
}

export async function readBadges(uid: string): Promise<BadgeKind[]> {
  if (hybridEnabled) return hybridRequest<BadgeKind[]>("badges.grants", { uid });
  const snap = await getDoc(badgesRef(uid));
  return list(snap.data()?.["badges"]) as BadgeKind[];
}

async function myProfile(tx: Transaction, uid: string): Promise<Profile> {
  const snap = await tx.get(profileRef(uid));
  if (!snap.exists()) throw new GameError("Entre na sua conta");
  return toProfile(snap.data());
}

// The public ranking entry mirrors the profile; only players with a record have one.
function syncRanking(tx: Transaction, uid: string, p: Profile) {
  if (p.best_time_ms <= 0) return;
  tx.set(rankingRef(uid), {
    display_name: p.display_name,
    best_time_ms: p.best_time_ms,
    equipped_skin: p.equipped_skin,
  });
}

/* ---------------- account ---------------- */

const pending = new Map<string, Promise<void>>();

/** Creates the profile on first sign-in and gives the owner's account the admin role. */
export function ensureAccount(user: User): Promise<void> {
  if (hybridEnabled) return hybridRequest("profile.ensure", {}, user.uid).then(() => {});
  const running = pending.get(user.uid);
  if (running) return running;
  const job = (async () => {
    const ref = profileRef(user.uid);
    if (!(await getDoc(ref)).exists()) {
      const name = (user.displayName || user.email?.split("@")[0] || "Jogador").trim().slice(0, 24);
      await setDoc(ref, {
        display_name: name || "Jogador",
        email: user.email ?? null,
        coins: 0,
        best_time_ms: 0,
        runs_count: 0,
        equipped_skin: "corredor",
        equipped_map: null,
        equipped_trail: null,
        owned_skins: ["corredor"],
        owned_maps: [],
        last_run: null,
        last_code: null,
        created_at: serverTimestamp(),
      });
    }
    if (!isOwnerEmail(user.email)) return;
    const role = doc(db(), "user_roles", user.uid);
    if (!(await getDoc(role)).exists()) await setDoc(role, { role: "admin" });
  if (user.uid === CREATOR_UID && user.emailVerified && !(await readBadges(user.uid)).includes("admin")) {
      await setDoc(badgesRef(user.uid), { badges: arrayUnion("admin") }, { merge: true });
    }
  })().finally(() => pending.delete(user.uid));
  pending.set(user.uid, job);
  return job;
}

/* ---------------- runs ---------------- */
function requireHybridUser(uid: string) {
  if (auth().currentUser?.uid !== uid) throw new Error("Sessão inválida.");
}


export async function startRun(uid: string, christmasMap?: string, mode?: "solo" | "duel", version?: SoloCourseVersion): Promise<string> {
  if (hybridEnabled) {
    requireHybridUser(uid);
    const legacyInput = christmasMap ? { christmasMap } : {};
    const inputs: Record<string, unknown>[] = [legacyInput];
    if (mode) {
      inputs.unshift({ ...legacyInput, mode });
      if (version !== undefined) inputs.unshift({ ...legacyInput, mode, courseVersion: version });
    }
    for (const [index, input] of inputs.entries()) {
      try {
        const result = await hybridRequest<{ id: string }>("run.start", input, uid);
        requireHybridUser(uid);
        return result.id;
      } catch (error) {
        // Older APIs reject unknown admission fields before creating a ticket.
        if (index === inputs.length - 1 || !(error instanceof BackendError) || error.status !== 400 || error.code !== "INVALID_MAP") throw error;
      }
    }
    throw new GameError("Não foi possível registrar a corrida.");
  }
  const runs = collection(db(), "runs");
  const record = {
    user_id: uid,
    started_at: serverTimestamp(),
    finished_at: null,
    duration_ms: null,
    reward: null,
  };
  if (!christmasMap) return (await addDoc(runs, record)).id;
  const run = doc(runs);
  await runTransaction(db(), async tx => {
    tx.set(run, { ...record, christmas_map: christmasMap });
    tx.set(doc(db(), "active_christmas_runs", uid), { run: run.id });
  });
  return run.id;
}

export interface RunResult {
  reward: number;
  coins: number;
  best_time_ms: number;
  duration_ms: number;
  new_record: boolean;
  yescoin_collected?: number;
}

export async function startYesCoin(uid: string, mapId: string, christmas: boolean) {
  requireHybridUser(uid);
  type Ticket = { id: string; seed: number; speedMul: number; christmas: boolean; courseVersion?: SoloCourseVersion };
  const input = { mode: "yescoin", mapId, ...(christmas ? { christmasMap: mapId } : {}) };
  for (const version of [SOLO_COURSE_VERSION, BALANCED_SOLO_COURSE_VERSION, SPACED_SOLO_COURSE_VERSION, EXPANDED_SOLO_COURSE_VERSION, ONCOMING_SOLO_COURSE_VERSION, MIXED_SOLO_COURSE_VERSION, COURSE_VERSION, undefined]) {
    let ticket: Ticket;
    try {
      ticket = await hybridRequest<Ticket>(
        "run.start", version === undefined ? input : { ...input, courseVersion: version }, uid,
      );
    } catch (error) {
      if (error instanceof BackendError && error.code === "INVALID_MAP") continue;
      throw error;
    }
    requireHybridUser(uid);
    if (!Number.isSafeInteger(ticket.seed) || !Number.isFinite(ticket.speedMul) || ticket.speedMul <= 0 || typeof ticket.christmas !== "boolean") {
      throw new GameError("O YesCoin online ainda está indisponível neste servidor.");
    }
    return ticket;
  }
  throw new GameError("O YesCoin online ainda está indisponível neste servidor.");
}

// The run counter makes a retry idempotent, even if the response was lost.
export function claimGift(uid: string, runId: string, count: number) {
  if (hybridEnabled) {
    requireHybridUser(uid);
    return hybridRequest<{ok:boolean}>("run.gift", {runId,count}).then(() => { requireHybridUser(uid); });
  }
  return runTransaction(db(), async (tx) => {
    const ref = doc(db(), "runs", runId);
    const run = (await tx.get(ref)).data();
    if (!run || run["finished_at"] || run["user_id"] !== uid || !run["christmas_map"]) return;
    if (count !== num(run["tokens"]) + 1) return;
    const p = await myProfile(tx, uid);
    tx.update(ref, { tokens: count });
    tx.update(profileRef(uid), {
      christmas_tokens: p.christmas_tokens + 1,
      last_gift: { run: runId, at: serverTimestamp() },
    });
  });
}

export async function finishRun(uid: string, runId: string, ms: number, tokens = 0, stars = 0, noRank = false, collected = 0, survivalMs = ms, replay?: YesCoinReplay, boostedMs?: number): Promise<RunResult> {
  if (hybridEnabled) {
    requireHybridUser(uid);
    const result = await hybridRequest<RunResult>("run.finish", replay ? { runId, replay } : {runId,ms:Math.max(0,Math.floor(ms)),...(Math.floor(survivalMs) > Math.floor(ms) ? { survivalMs: Math.floor(survivalMs) } : {}),tokens,stars,...(boostedMs !== undefined ? {boostedMs} : {}),...(noRank ? {noRank} : {}),...(collected ? {collected} : {})});
    requireHybridUser(uid);
    return result;
  }
  const result = await runTransaction(db(), async (tx) => {
    const p = await myProfile(tx, uid);
    const run = doc(db(), "runs", runId);
    const receipt = tokens ? (await tx.get(run)).data() : undefined;
    const paid = num(receipt?.["tokens"]);
    let earned = tokens;
    if (receipt?.["christmas_map"]) {
      const active = (await tx.get(doc(db(), "active_christmas_runs", uid))).data()?.["run"];
      if (active !== runId) earned = paid;
    }
    const d = Math.max(0, Math.floor(ms));
    const reward = runReward(d, stars, collected);
    const next = {
      coins: p.coins + reward,
      runs_count: p.runs_count + 1,
      best_time_ms: noRank ? p.best_time_ms : Math.max(p.best_time_ms, d),
    };
    tx.update(run, {
      finished_at: serverTimestamp(),
      duration_ms: d,
      ...(earned ? { tokens: earned } : {}),
      ...(stars ? { stars } : {}),
      ...(collected ? { creator_coins: collected } : {}),
      ...(noRank ? { no_rank: true } : {}),
      reward,
    });
    tx.update(profileRef(uid), {
      ...next,
      last_run: runId,
      ...(earned > paid ? { christmas_tokens: p.christmas_tokens + earned - paid } : {}),
    });

    return { reward, ...next, duration_ms: d, new_record: !noRank && d > p.best_time_ms };
  });
  if (!noRank && result.best_time_ms > 0) {
    try {
      await repairOwnRanking(uid);
    } catch (error) {
      console.warn("Recorde salvo no perfil; sincronização do ranking pendente.", error);
    }
  }
  return result;
}

/** Repairs missing or stale public records without changing rewards or history. */
export async function repairOwnRanking(uid: string): Promise<void> {
  if (hybridEnabled) return hybridRequest<void>("ranking.repair", {}, uid);
  await runTransaction(db(), async tx => {
    const p = await myProfile(tx, uid);
    if (p.best_time_ms <= 0) return;
    const current = (await tx.get(rankingRef(uid))).data();
    if (current && num(current["best_time_ms"]) > p.best_time_ms) return;
    if (current && current["best_time_ms"] === p.best_time_ms
      && current["display_name"] === p.display_name
      && current["equipped_skin"] === p.equipped_skin) return;
    syncRanking(tx, uid, p);
  });
}

/* ---------------- shop ---------------- */
async function equipHybridItem(uid:string,kind:string,id:string|null):Promise<void> {
  requireHybridUser(uid);
  await hybridRequest<{ok:boolean}>("inventory.equip",{kind,id});
  requireHybridUser(uid);
}

export function buySkin(uid: string, skin: string): Promise<number> {
  if (hybridEnabled) return hybridRequest<{coins:number}>("shop.purchase", {kind:"skin", id:skin}, uid).then(r=>r.coins);
  return runTransaction(db(), async (tx) => {
    const p = await myProfile(tx, uid);
    const row = skinRow(skin);
    if (!row) throw new GameError("Personagem não encontrado");
    if (!row.purchasable) throw new GameError("Este personagem não está à venda");
    if (p.owned_skins.includes(skin)) throw new GameError("Você já tem este personagem");
    if (p.coins < row.price) throw new GameError("Moedas insuficientes");
    const next = {
      coins: p.coins - row.price,
      owned_skins: [...p.owned_skins, skin],
      equipped_skin: skin,
    };
    tx.update(profileRef(uid), next);
    syncRanking(tx, uid, { ...p, ...next });
    return next.coins;
  });
}

export function equipSkin(uid: string, skin: string): Promise<void> {
  if (hybridEnabled) return equipHybridItem(uid,"skin",skin);
  return runTransaction(db(), async (tx) => {
    const p = await myProfile(tx, uid);
    if (!skinRow(skin) || (skin !== "corredor" && !p.owned_skins.includes(skin))) {
      throw new GameError("Você ainda não tem este personagem");
    }
    tx.update(profileRef(uid), { equipped_skin: skin });
    syncRanking(tx, uid, { ...p, equipped_skin: skin });
  });
}

export function purchaseExtra(uid: string, item: { trail: string } | { exchange: ChristmasOffer }) {
  if (hybridEnabled) return hybridRequest("shop.purchase", "trail" in item ? {kind:"trail", id:item.trail} : {kind:"exchange", id:item.exchange}, uid).then(()=>{});
  return runTransaction(db(), async (tx) => {
    const p = await myProfile(tx, uid);
    const next: Partial<Profile> = {};
    if ("exchange" in item) {
      const offer = CHRISTMAS_OFFERS[item.exchange];
      if (p.christmas_tokens < offer.tokens) throw new GameError("Tokens insuficientes");
      next.christmas_tokens = p.christmas_tokens - offer.tokens;
      if (offer.coins) next.coins = p.coins + offer.coins;
      else if (item.exchange === "frost") {
        if (p.owned_skins.includes("frost")) throw new GameError("Você já tem Frost");
        next.owned_skins = [...p.owned_skins, "frost"];
      }
    }
    const id = "trail" in item ? item.trail : item.exchange === "blizzard" ? "blizzard" : null;
    if (id !== null) {
      const trail = PREMIUM_TRAILS.find((t) => t.id === id);
      if (!trail || p.owned_trails.includes(id)) throw new GameError("Trilha indisponível");
      if ("trail" in item) {
        if (p.coins < trail.price) throw new GameError("Moedas insuficientes");
        next.coins = p.coins - trail.price;
      }
      next.owned_trails = [...p.owned_trails, id];
      next.equipped_trail = id;
    }
    tx.update(profileRef(uid), next);
  });
}

const holidayItems = {
  skin: { items: CHRISTMAS_SKINS, field: "owned_skins" },
  cape: { items: CHRISTMAS_CAPES, field: "owned_capes" },
  badge: { items: CHRISTMAS_BADGES, field: "owned_holiday_badges" },
} as const;

export function buyHolidayItem(uid: string, kind: keyof typeof holidayItems, id: string) {
  if (hybridEnabled) return hybridRequest("shop.purchase", {kind:"holiday."+kind, id}, uid).then(()=>{});
  return runTransaction(db(), async (tx) => {
    if (!christmasOpen(Date.now())) throw new GameError("Compras do evento indisponíveis.");
    const { items, field } = holidayItems[kind];
    const offer = items.find(item => item.id === id);
    if (!offer?.tokens) throw new GameError("Item indisponível.");
    const p = await myProfile(tx, uid);
    const owned = p[field] ?? [];
    if (owned.includes(id)) throw new GameError("Você já tem este item.");
    if (p.christmas_tokens < offer.tokens) throw new GameError("Tokens insuficientes.");
    tx.update(profileRef(uid), {
      [field]: [...owned, id],
      christmas_tokens: p.christmas_tokens - offer.tokens,
    });
  });
}

export function equipCape(uid: string, id: string | null) {
  if (hybridEnabled) return equipHybridItem(uid,"cape",id);
  return updateDoc(profileRef(uid), { equipped_cape: id });
}

export async function equipBadge(uid: string, id: string | null) {
  if (hybridEnabled) return equipHybridItem(uid,"badge",id);
  await runTransaction(db(), async tx => {
    const p = await myProfile(tx, uid);
    tx.update(profileRef(uid), { equipped_badge: id });
    tx.set(doc(db(), "badge_display", uid), {
      equipped: id, purchased: id !== null && (p.owned_holiday_badges ?? []).includes(id),
    });
  });
}

export async function gameSuspended(uid: string) {
  if (hybridEnabled) return hybridRequest<boolean>("account.suspended", { uid });
  return (await getDoc(doc(db(), "game_suspensions", uid))).exists();
}

export async function setGameSuspension(uid: string, suspended: boolean) {
  if (uid === CREATOR_UID) throw new GameError("A conta do criador está protegida.");
  const roomLock = ref(realtime(), `game_suspensions/${uid}`);
  if (hybridEnabled) {
    const change = () => hybridRequest("admin.suspend", { uid, suspended });
    if (suspended) await change();
    await set(roomLock, suspended ? true : null);
    if (!suspended) await change();
    return;
  }
  const suspension = doc(db(), "game_suspensions", uid);
  if (suspended) {
    await runTransaction(db(), async tx => {
      tx.set(suspension, { at: serverTimestamp() });
      tx.delete(rankingRef(uid));
      tx.delete(doc(db(), "offlineRanking", uid));
    });
  }
  try {
    await set(roomLock, suspended ? true : null);
  } catch {
    throw new GameError("O bloqueio do X1 não foi atualizado. Confira as regras do Realtime Database e tente novamente.");
  }
  if (!suspended) await deleteDoc(suspension);
}

export async function equipTrail(uid: string, trail: string | null): Promise<void> {
  if (hybridEnabled) return equipHybridItem(uid,"trail",trail?.trim() || null);
  const t = trail?.trim() || null;
  if (t !== null && !(TRAIL_IDS as readonly string[]).includes(t)) {
    throw new GameError("Trilha não encontrada");
  }
  await updateDoc(profileRef(uid), { equipped_trail: t });
}

export async function equipMap(uid: string, map: string): Promise<void> {
  if (hybridEnabled) return equipHybridItem(uid,"map",map || null);
  try {
    await updateDoc(profileRef(uid), { equipped_map: map });
  } catch {
    throw new GameError("Mapa não disponível");
  }
}

/* ---------------- codes ---------------- */

const normalizeCode = (raw: string) => raw.trim().toUpperCase();
const validCodeId = (c: string) => c.length >= 1 && c.length <= 40 && !/[/.]/.test(c);

export async function redeemCode(
  uid: string,
  raw: string,
): Promise<{ coins: number; tokens: number; skin: string | null; map: string | null; items: string[] }> {
  const code = normalizeCode(raw);
  if (!validCodeId(code)) throw new GameError("Código inválido");
  if (hybridEnabled) {
    if (auth().currentUser?.uid !== uid) throw new GameError("Conta inválida");
    const won = await hybridRequest<{coins:number;tokens:number;skin:string|null;map:string|null;skins:string[];capes:string[];trails:string[]}>("code.redeem",{code});
    return {coins:won.coins,tokens:won.tokens,skin:won.skin?(skinRow(won.skin)?.name??won.skin):null,map:won.map,items:[...won.skins.map(id=>skinRow(id)?.name??id),...won.capes.map(id=>CHRISTMAS_CAPES.find(item=>item.id===id)?.name??id),...won.trails.map(id=>PREMIUM_TRAILS.find(item=>item.id===id)?.name??id)]};
  }
  const codeRef = doc(db(), "codes", code);
  const redemptionRef = doc(db(), "codes", code, "redemptions", uid);
  const won = await runTransaction(db(), async (tx) => {
    const p = await myProfile(tx, uid);
    const snap = await tx.get(codeRef);
    const c = snap.data();
    if (!snap.exists() || !c) throw new GameError("Código inválido");
    const redeemed = (await tx.get(redemptionRef)).exists();
    const expires = c["expires_at"];
    const problem = codeProblem(
      {
        active: c["active"] === true,
        expiresAt: expires instanceof Timestamp ? expires.toMillis() : null,
        maxUses: typeof c["max_uses"] === "number" ? c["max_uses"] : null,
        uses: num(c["uses"]),
      },
      redeemed,
      Date.now(),
    );
    if (problem) throw new GameError(problem);
    const coins = num(c["reward_coins"]);
    const tokens = num(c["reward_tokens"]);
    const skin = typeof c["reward_skin"] === "string" ? c["reward_skin"] : null;
    const map = typeof c["reward_map"] === "string" ? c["reward_map"] : null;
    const skins = list(c["reward_skins"]);
    const capes = list(c["reward_capes"]);
    const trails = list(c["reward_trails"]);
    tx.set(redemptionRef, { user_id: uid, redeemed_at: serverTimestamp() });
    tx.update(codeRef, { uses: num(c["uses"]) + 1 });
    tx.update(profileRef(uid), {
      coins: p.coins + coins,
      ...(tokens ? { christmas_tokens: p.christmas_tokens + tokens } : {}),
      owned_skins: [...new Set([...p.owned_skins, ...skins, ...(skin ? [skin] : [])])],
      owned_maps: map && !p.owned_maps.includes(map) ? [...p.owned_maps, map] : p.owned_maps,
      ...(capes.length ? { owned_capes: [...new Set([...(p.owned_capes ?? []), ...capes])] } : {}),
      ...(trails.length ? { owned_trails: [...new Set([...p.owned_trails, ...trails])] } : {}),
      last_code: code,
    });
    const items = [
      ...skins.map(id => skinRow(id)?.name ?? id),
      ...capes.map(id => CHRISTMAS_CAPES.find(item => item.id === id)?.name ?? id),
      ...trails.map(id => PREMIUM_TRAILS.find(item => item.id === id)?.name ?? id),
    ];
    return { coins, tokens, skin, map, items };
  });
  let mapName: string | null = null;
  if (won.map) {
    // A map that is not published yet cannot be read by players; the reward is still theirs.
    mapName = await getDoc(doc(db(), "maps", won.map))
      .then((m) => str(m.data()?.["name"], "exclusivo"))
      .catch(() => "exclusivo");
  }
  return {
    coins: won.coins,
    tokens: won.tokens,
    skin: won.skin ? (skinRow(won.skin)?.name ?? won.skin) : null,
    map: mapName,
    items: won.items,
  };
}

/* ---------------- admin ---------------- */

export async function adminSearchPlayers(q: string): Promise<AdminPlayer[]> {
  if (hybridEnabled) return hybridRequest<AdminPlayer[]>("admin.search", { q: q.trim() });
  const needle = q.trim().toLowerCase();
  const direct = q.trim() && !q.includes("/") ? await getDoc(profileRef(q.trim())) : null;
  const profiles = collection(db(), "profiles");
  const exact = !direct?.exists() && needle
    ? await getDocs(query(profiles, where("display_name", "==", q.trim()), limit(50))) : null;
  const docs = direct?.exists() ? [direct] : exact?.size ? exact.docs
    : (await getDocs(query(profiles, orderBy("best_time_ms", "desc"), limit(500)))).docs;
  const found = docs
    .map((d) => ({ id: d.id, p: toProfile(d.data()) }))
    .filter(
      ({ id, p }) =>
        needle === "" ||
        id.toLowerCase().includes(needle) ||
        p.display_name.toLowerCase().includes(needle) ||
        (p.email ?? "").toLowerCase().includes(needle),
    )
    .slice(0, 50);
  return Promise.all(
    found.map(async ({ id, p }) => ({
      id,
      display_name: p.display_name,
      email: p.email ?? "",
      coins: p.coins,
      best_time_ms: p.best_time_ms,
      runs_count: p.runs_count,
      badges: await readBadges(id),
      skins: p.owned_skins,
    })),
  );
}

export async function adminSetBadge(uid: string, badge: BadgeKind, on: boolean): Promise<void> {
  if (hybridEnabled) return hybridRequest<void>("badges.grant", { uid, id: badge, grant: on });
  await setDoc(
    badgesRef(uid),
    { badges: on ? arrayUnion(badge) : arrayRemove(badge) },
    { merge: true },
  );
}

export function adminGrantCoins(uid: string, amount: number): Promise<number> {
  if (hybridEnabled) return hybridRequest<number>("admin.coins", { uid, amount });
  return runTransaction(db(), async (tx) => {
    const snap = await tx.get(profileRef(uid));
    if (!snap.exists()) throw new GameError("Jogador não encontrado");
    const coins = Math.max(0, toProfile(snap.data()).coins + Math.trunc(amount));
    tx.update(profileRef(uid), { coins });
    return coins;
  });
}

export async function creatorGrantTestBalance(kind: "coins" | "tokens"): Promise<void> {
  const user = auth().currentUser;
  if (!user || user.uid !== CREATOR_UID || user.email?.toLowerCase() !== CREATOR_EMAIL || !user.emailVerified)
    throw new GameError("Conta do criador não confirmada.");
  if (hybridEnabled) return hybridRequest<void>("owner.balance", { kind }, CREATOR_UID);
  await runTransaction(db(), async (tx) => {
    const ref = profileRef(CREATOR_UID);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new GameError("Perfil não encontrado.");
    const profile = toProfile(snap.data());
    tx.update(ref, kind === "coins" ? { coins: profile.coins + 1000 } : { christmas_tokens: profile.christmas_tokens + 10 });
  });
}

export async function adminResetRecord(uid: string): Promise<void> {
  if (hybridEnabled) return hybridRequest<void>("admin.reset", { uid });
  await runTransaction(db(), async (tx) => {
    const profile = profileRef(uid);
    const snap = await tx.get(profile);
    if (!snap.exists()) throw new GameError("Jogador não encontrado");
    tx.update(profile, { best_time_ms: 0 });
    tx.delete(doc(db(), "ranking", uid));
  });
}

export const adminGrantSkin = (uid: string, skin: string) =>
  hybridEnabled ? hybridRequest<void>("admin.skin", { uid, skin }) :
  updateDoc(profileRef(uid), { owned_skins: arrayUnion(skin) });
export const adminGrantMap = (uid: string, map: string) =>
  hybridEnabled ? hybridRequest<void>("admin.map", { uid, map }) :
  updateDoc(profileRef(uid), { owned_maps: arrayUnion(map) });

export async function adminListCodes(): Promise<CodeRow[]> {
  if (hybridEnabled) return hybridRequest<CodeRow[]>("admin.codes");
  const snap = await getDocs(query(collection(db(), "codes"), orderBy("created_at", "desc")));
  return snap.docs.map((d) => {
    const c = d.data();
    return {
      id: d.id,
      code: d.id,
      reward_coins: num(c["reward_coins"]),
      reward_tokens: num(c["reward_tokens"]),
      reward_skin: typeof c["reward_skin"] === "string" ? c["reward_skin"] : null,
      reward_skins: list(c["reward_skins"]),
      reward_capes: list(c["reward_capes"]),
      reward_trails: list(c["reward_trails"]),
      created_by: typeof c["created_by"] === "string" ? c["created_by"] : null,
      reward_map: typeof c["reward_map"] === "string" ? c["reward_map"] : null,
      expires_at: isoOrNull(c["expires_at"]),
      max_uses: typeof c["max_uses"] === "number" ? c["max_uses"] : null,
      uses: num(c["uses"]),
      active: c["active"] === true,
      created_at: iso(c["created_at"]),
    };
  });
}

export async function adminCreateCode(input: {
  code: string;
  reward_coins: number;
  reward_tokens?: number;
  reward_skin: string | null;
  reward_map: string | null;
  reward_cape?: string;
  reward_trail?: string;
  expires_at: Date | null;
  max_uses: number | null;
}): Promise<void> {
  const code = normalizeCode(input.code);
  if (code.length < 3 || !validCodeId(code)) {
    throw new GameError("Use de 3 a 40 caracteres, sem barra nem ponto.");
  }
  if (input.reward_tokens !== undefined && (!Number.isSafeInteger(input.reward_tokens) || input.reward_tokens < 0)) {
    throw new GameError("Quantidade de Tokens de Natal inválida.");
  }
  if (hybridEnabled) return hybridRequest<void>("admin.code.create", { ...input, code });
  const ref = doc(db(), "codes", code);
  if (input.reward_cape && !CHRISTMAS_CAPES.some(item => item.id === input.reward_cape)) throw new GameError("Capa inválida.");
  if (input.reward_trail && !PREMIUM_TRAILS.some(item => item.id === input.reward_trail)) throw new GameError("Trilha inválida.");
  if ((await getDoc(ref)).exists()) throw new GameError("Já existe um código com esse nome.");
  await setDoc(ref, {
    reward_coins: input.reward_coins,
    ...(input.reward_tokens ? { reward_tokens: input.reward_tokens } : {}),
    reward_skin: input.reward_skin,
    reward_map: input.reward_map,
    ...(input.reward_cape ? { reward_capes: [input.reward_cape] } : {}),
    ...(input.reward_trail ? { reward_trails: [input.reward_trail] } : {}),
    expires_at: input.expires_at ? Timestamp.fromDate(input.expires_at) : null,
    max_uses: input.max_uses,
    uses: 0,
    active: true,
    created_at: serverTimestamp(),
  });
}

export const adminSetCodeActive = (id: string, active: boolean) =>
  hybridEnabled ? hybridRequest<void>("admin.code.active", { id, active }) :
  updateDoc(doc(db(), "codes", id), { active });
export const adminDeleteCode = (id: string) =>
  hybridEnabled ? hybridRequest<void>("admin.code.delete", { id }) :
  deleteDoc(doc(db(), "codes", id));

export async function adminListMaps(): Promise<MapRow[]> {
  if (hybridEnabled) return hybridRequest<MapRow[]>("admin.maps");
  const snap = await getDocs(query(collection(db(), "maps"), orderBy("created_at")));
  return snap.docs.map((d) => toMap(d.id, d.data()));
}

export async function adminCreateMap(input: Omit<MapRow, "id" | "created_at">): Promise<void> {
  if (hybridEnabled) return hybridRequest<void>("admin.map.create", { ...input });
  await addDoc(collection(db(), "maps"), { ...input, created_at: serverTimestamp() });
}
export const adminSetMapPublished = (id: string, published: boolean) =>
  hybridEnabled ? hybridRequest<void>("admin.map.published", { id, published }) :
  updateDoc(doc(db(), "maps", id), { published });
export const adminDeleteMap = (id: string) =>
  hybridEnabled ? hybridRequest<void>("admin.map.delete", { id }) :
  deleteDoc(doc(db(), "maps", id));

export async function adminListAnnouncements(): Promise<AnnouncementRow[]> {
  if (hybridEnabled) return hybridRequest<AnnouncementRow[]>("admin.announcements");
  const snap = await getDocs(
    query(collection(db(), "announcements"), orderBy("created_at", "desc")),
  );
  return snap.docs.map((d) => toAnnouncement(d.id, d.data()));
}

export async function adminCreateAnnouncement(title: string, body: string): Promise<void> {
  if (hybridEnabled) return hybridRequest<void>("admin.announcement.create", { title, body });
  await addDoc(collection(db(), "announcements"), {
    title,
    body,
    active: true,
    created_at: serverTimestamp(),
  });
}
export const adminSetAnnouncementActive = (id: string, active: boolean) =>
  hybridEnabled ? hybridRequest<void>("admin.announcement.active", { id, active }) :
  updateDoc(doc(db(), "announcements", id), { active });
export const adminDeleteAnnouncement = (id: string) =>
  hybridEnabled ? hybridRequest<void>("admin.announcement.delete", { id }) :
  deleteDoc(doc(db(), "announcements", id));
