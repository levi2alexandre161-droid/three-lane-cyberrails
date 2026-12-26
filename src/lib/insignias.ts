import { hybridEnabled, hybridRequest } from "@/lib/hybrid-backend";
import { arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { CREATOR_UID } from "@/game/creator";
import { CHRISTMAS_BADGES } from "@/game/christmas";
import { db } from "./firebase";

export interface Insignia extends Partial<import("@/components/TagDesigner").TagDraft> {
  archived?:boolean;
  id: string;
  name: string;
  icon: string;
  color: string;
  glow: boolean;
}

export const ownerInsignia = { id: "dono", name: "CRIADOR / DONO", icon: "👑", color: "#ffda76", glow: true };

export const legacyInsignias: Insignia[] = [
  { id: "verified", name: "Verificado", icon: "✓", color: "#75d9ff", glow: false },
  { id: "creator", name: "Criador", icon: "◆", color: "#ffd36a", glow: true },
  { id: "admin", name: "Admin", icon: "✦", color: "#ff6b8e", glow: false },
  { id: "divulgador", name: "DIVULGADOR", icon: "🎥", color: "#9dd9ff", glow: true },
];

const grants = (uid: string) => doc(db(), "player_badges", uid);
const definitions = () => collection(db(), "badge_definitions");

const CACHE_DURATION = 5 * 60 * 1000;

type CacheEntry<T> = {
  expiresAt: number;
  promise: Promise<T>;
};

const catalogCache = new Map<string, CacheEntry<Insignia[]>>();
const grantsCache = new Map<string, CacheEntry<string[]>>();
const publicCache = new Map<string, CacheEntry<Insignia | undefined>>();
const customCache = new Map<string, CacheEntry<Insignia | undefined>>();

function cached<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const existing = cache.get(key);

  if (existing && existing.expiresAt > now) {
    return existing.promise;
  }

  for (const [entryKey, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(entryKey);
    }
  }

  const promise = Promise.resolve().then(load);

  const entry: CacheEntry<T> = {
    expiresAt: Infinity,
    promise,
  };

  cache.set(key, entry);

  void promise.then(
    () => {
      entry.expiresAt = Date.now() + CACHE_DURATION;
    },
    () => {
      if (cache.get(key) === entry) {
        cache.delete(key);
      }
    },
  );

  return promise;
}

export function clearInsigniaCache(uid?: string) {
  if (uid) {
    grantsCache.delete(uid);
    publicCache.delete(uid);
    return;
  }

  catalogCache.clear();
  grantsCache.clear();
  publicCache.clear();
  customCache.clear();
}

export async function insigniaCatalog(): Promise<Insignia[]> {
  return cached(catalogCache, "catalog", async () => {
    if (hybridEnabled) return [...CHRISTMAS_BADGES, ...legacyInsignias, ...await hybridRequest<Insignia[]>("badges.catalog")];
    const snap = await getDocs(definitions());

    return [
      ...CHRISTMAS_BADGES,
      ...legacyInsignias,
      ...snap.docs.map(d => ({
        ...d.data(),
        id: d.id,
      }) as Insignia),
    ];
  });
}

export async function insigniaGrants(uid: string): Promise<string[]> {
  return cached(grantsCache, uid, async () => {
    if (hybridEnabled) return hybridRequest<string[]>("badges.grants", { uid });
    const value = (await getDoc(grants(uid))).data()?.["badges"];

    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  });
}

// Coalesce the leaderboard's 100 titles into a single request.
const pendingBadges = new Map<string, (item: Promise<Insignia | undefined>) => void>();
function batchBadge(uid: string) {
  return new Promise<Insignia | undefined>(resolve => {
    if (!pendingBadges.size) queueMicrotask(() => {
      const batch = [...pendingBadges];
      pendingBadges.clear();
      const result = hybridRequest<(Insignia | null)[]>("badges.public", { uids: batch.map(([id]) => id) });
      batch.forEach(([,done], i) => done(result.then(items => items[i] ?? undefined)));
    });
    const previous = pendingBadges.get(uid);
    pendingBadges.set(uid, item => { previous?.(item); resolve(item); });
  });
}

export async function publicInsignia(uid: string): Promise<Insignia | undefined> {
  return cached(publicCache, uid, async () => {
    if (hybridEnabled) {
      const item = await batchBadge(uid);
      if (!item) return undefined;
      return [ownerInsignia, ...CHRISTMAS_BADGES, ...legacyInsignias].find(b => b.id === item.id) ?? item;
    }
    const display = (await getDoc(doc(db(), "badge_display", uid))).data();
    const id = display?.["equipped"];

    if (uid === CREATOR_UID && !display) {
      return ownerInsignia;
    }

    if (uid === CREATOR_UID && id === "dono") {
      return ownerInsignia;
    }

    if (typeof id !== "string") {
      return undefined;
    }

    const holiday = CHRISTMAS_BADGES.find(item => item.id === id);

    if (holiday && display?.["purchased"] === true) {
      return holiday;
    }

    if (!(await insigniaGrants(uid)).includes(id)) {
      return undefined;
    }

    if (holiday) {
      return holiday;
    }

    const legacy = legacyInsignias.find(item => item.id === id);

    if (legacy) {
      return legacy;
    }

    return cached(customCache, id, async () => {
      const custom = (await getDoc(doc(definitions(), id))).data();

      return custom
        ? { ...custom, id } as Insignia
        : undefined;
    });
  });
}

export async function saveInsignia({ id, name, icon, color, glow, symbol, model }: Insignia) {
  if (hybridEnabled) await hybridRequest("owner.badge.save", { id, name, icon, color, glow, symbol, model });
  else await setDoc(doc(definitions(), id), {
    name: name.trim(),
    icon: icon.trim(),
    color,
    glow,
  });

  catalogCache.clear();
  customCache.delete(id);
  publicCache.clear();
}

export async function archiveInsignia(id:string,archived:boolean){
 await hybridRequest("owner.badge.archive",{id,archived});
 clearInsigniaCache();
}
export async function deleteInsignia(id: string) {
  if (hybridEnabled) await hybridRequest("owner.badge.delete", { id });
  else await deleteDoc(doc(definitions(), id));

  catalogCache.clear();
  customCache.delete(id);
  publicCache.clear();
}

export async function grantInsignia(uid: string, id: string, grant: boolean) {
  if (hybridEnabled) await hybridRequest("badges.grant", { uid, id, grant });
  else await setDoc(
    grants(uid),
    {
      badges: grant ? arrayUnion(id) : arrayRemove(id),
    },
    { merge: true },
  );

  clearInsigniaCache(uid);
}
