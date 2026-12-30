
import { queryOptions, useQuery } from "@tanstack/react-query";
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { SKIN_CATALOG } from "@/game/catalog";
import { readBadges, toAnnouncement, toMap, toProfile } from "./api";
import { useOnline } from "./offline";
import { hybridEnabled, hybridRequest } from "./hybrid-backend";
import { readHybridProfile } from "./hybrid-profile";
import { readHybridPermissions } from "./hybrid-permissions";
import { useAuth } from "./auth";
import { db } from "./firebase";
import type { MapRow } from "./types";

export type { SkinRow } from "@/game/catalog";
export type { MapRow } from "./types";

export const DEFAULT_MAP: MapRow = {
  id: "00000000-0000-0000-0000-000000000001",
  name: "Estação Central",
  sky_color: "#07061a",
  fog_color: "#120a35",
  ground_color: "#15122b",
  accent_color: "#7c3aed",
  train_color: "#2563eb",
  speed_mul: 1,
  is_free: true,
  published: true,
  created_at: "",
};

// Cache temporária do ranking: cinco minutos.
const RANKING_CACHE_MS = 5 * 60 * 1000;

type RankingPlayer = {
  id: string;
  display_name: string;
  best_time_ms: number;
  position: number;
  course_version?: number | null;
};

type RankCacheEntry = {
  best: number;
  rank: number;
  expiresAt: number;
};

let rankingCache: RankingPlayer[] | null = null;
let rankingCacheExpiresAt = 0;
let sharedRankingNextUpdate = 0;
export function rankingNextUpdateAt() { return sharedRankingNextUpdate || rankingCacheExpiresAt; }

let rankingRequest: Promise<RankingPlayer[]> | null = null;

const playerRankCache = new Map<string, RankCacheEntry>();

const playerRankRequests = new Map<
  string,
  Promise<number>
>();

// The 100 best players, one owner per position.
// Reutiliza o ranking durante cinco minutos e evita
// consultas simultâneas duplicadas ao Firestore.
async function topPlayers(): Promise<RankingPlayer[]> {
  const now = Date.now();

  if (rankingCache !== null && now < rankingCacheExpiresAt) {
    return rankingCache;
  }

  if (rankingRequest !== null) {
    return rankingRequest;
  }

  rankingRequest = (async () => {
    if (hybridEnabled) {
      const result = await hybridRequest<{ players: RankingPlayer[]; next_update_ms: number }>("ranking.top");
      rankingCache = result.players;
      rankingCacheExpiresAt = Math.max(Date.now() + 1000, result.next_update_ms);
      sharedRankingNextUpdate = result.next_update_ms;
      playerRankCache.clear();
      return result.players;
    }
    // Spark uses the existing direct ranking query; enable the shared snapshot
    // only after deploying the scheduled Cloud Function.
    if (import.meta.env["VITE_ENABLE_CLOUD_FUNCTIONS"] === "true") {
    // Prefer the server-owned snapshot; preserve the existing ranking during rollout.
    try {
      const shared = await getDocFromServer(doc(db(), "ranking_cache", "global"));
      const value = shared.data();
      const next = Number(value?.["next_update_ms"]);
      if (Array.isArray(value?.["players"]) && Number.isFinite(next) && next > Date.now() - RANKING_CACHE_MS) {
        const players = value["players"].map((p: { id: unknown; display_name?: unknown; best_time_ms?: unknown }, i: number): RankingPlayer => ({
          id: String(p.id),
          display_name: String(p.display_name ?? "Jogador"),
          best_time_ms: Number(p.best_time_ms ?? 0),
          position: i + 1,
        }));
        rankingCache = players;
        sharedRankingNextUpdate = next;
        rankingCacheExpiresAt = Math.max(Date.now() + 15000, next);
        playerRankCache.clear();
        return players;
      }
    } catch {
      // Rules or scheduled function may not have been deployed yet.
    }
    }
    sharedRankingNextUpdate = 0;
    const snap = await getDocs(
      query(
        collection(db(), "ranking"),
        orderBy("best_time_ms", "desc"),
        limit(100),
      ),
    );

    const players: RankingPlayer[] = snap.docs.map((d, i) => ({
      id: d.id,
      display_name: String(d.data()["display_name"] ?? "Jogador"),
      best_time_ms: Number(d.data()["best_time_ms"] ?? 0),
      position: i + 1,
    }));

    rankingCache = players;
    rankingCacheExpiresAt = Date.now() + RANKING_CACHE_MS;

    playerRankCache.clear();

    return players;
  })();

  try {
    return await rankingRequest;
  } finally {
    rankingRequest = null;
  }
}

// Position in the ranking; null without a record.
async function rankOf(
  userId: string,
  best: number,
): Promise<number | null> {
  if (best <= 0) {
    playerRankCache.delete(userId);
    return null;
  }

  // Never fetch the entire leaderboard just to resolve a personal rank.
  const top = Date.now() < rankingCacheExpiresAt ? rankingCache : null;
  const mine = top?.find((r) => r.id === userId && r.best_time_ms === best);

  if (mine) {
    return mine.position;
  }

  const cached = playerRankCache.get(userId);

  if (
    cached &&
    cached.best === best &&
    Date.now() < cached.expiresAt
  ) {
    return cached.rank;
  }

  const requestKey = `${userId}:${best}`;

  const pending = playerRankRequests.get(requestKey);

  if (pending) {
    return pending;
  }

  const expiresAt = Date.now() + RANKING_CACHE_MS;

  const request = (async () => {
    if (hybridEnabled) {
      const result = await hybridRequest<{ position: number | null }>("ranking.mine", {}, userId);
      if (result.position === null) throw new Error("Posição indisponível.");
      playerRankCache.set(userId, { best, rank: result.position, expiresAt });
      return result.position;
    }
    const ahead = await getCountFromServer(
      query(
        collection(db(), "ranking"),
        where("best_time_ms", ">", best),
      ),
    );

    const position = ahead.data().count + 1;

    if (
      Date.now() < expiresAt
    ) {
      playerRankCache.set(userId, {
        best,
        rank: position,
        expiresAt,
      });
    }

    return position;
  })();

  playerRankRequests.set(requestKey, request);

  try {
    return await request;
  } finally {
    playerRankRequests.delete(requestKey);
  }
}

export const meQuery = (userId: string) =>
  queryOptions({
    queryKey: ["me", userId],
    queryFn: async () => {
      if (hybridEnabled) {
        const [profile, permissions] = await Promise.all([
          readHybridProfile(userId),
          readHybridPermissions(userId),
        ]);
        return {
          profile,
          badges: permissions.badges,
          ownedSkins: profile.owned_skins,
          ownedMaps: profile.owned_maps,
          isAdmin: permissions.admin,
          rank: await rankOf(userId, profile.best_time_ms).catch(() => null),
        };
      }
      const [snap, badges, role] = await Promise.all([
        getDoc(doc(db(), "profiles", userId)),
        readBadges(userId),
        getDoc(doc(db(), "user_roles", userId)),
      ]);

      const data = snap.data();

      if (!data) throw new Error("Perfil não encontrado");

      const profile = toProfile(data);

      return {
        profile,
        badges,
        ownedSkins: profile.owned_skins,
        ownedMaps: profile.owned_maps,
        isAdmin: role.data()?.["role"] === "admin",
        rank: await rankOf(userId, profile.best_time_ms).catch(
          () => null,
        ),
      };
    },
  });

export function useMe() {
  const { user, ready } = useAuth();
  const online = useOnline();

  const q = useQuery({
    ...meQuery(user?.id ?? "none"),
    enabled: online && !!user,
  });

  return {
    user,
    ready,
    me: user ? q.data : undefined,
    loading: !ready || (!!user && q.isLoading),
  };
}

export const skinsQuery = queryOptions({
  queryKey: ["skins"],
  queryFn: async () =>
    [...SKIN_CATALOG].sort((a, b) => a.sort - b.sort),
  staleTime: Infinity,
});

export const mapsQuery = queryOptions({
  queryKey: ["maps", "published"],
  staleTime: 5 * 60 * 1000,
  queryFn: async () => {
    if (hybridEnabled) return hybridRequest<MapRow[]>("maps.list");
    const snap = await getDocs(
      query(
        collection(db(), "maps"),
        where("published", "==", true),
      ),
    );

    return snap.docs
      .map((d) => toMap(d.id, d.data()))
      .sort((a, b) =>
        a.created_at.localeCompare(b.created_at),
      );
  },
});

export const announcementsQuery = queryOptions({
  queryKey: ["announcements", "active"],
  staleTime: 5 * 60 * 1000,
  queryFn: async () => {
    if (hybridEnabled) return hybridRequest<import("./types").AnnouncementRow[]>("announcements.list");
    const snap = await getDocs(
      query(
        collection(db(), "announcements"),
        where("active", "==", true),
      ),
    );

    return snap.docs
      .map((d) => toAnnouncement(d.id, d.data()))
      .sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
      )
      .slice(0, 3);
  },
});

export const leaderboardQuery = queryOptions({
  queryKey: ["leaderboard"],
  queryFn: async () => {
    return topPlayers();
  },
  staleTime: RANKING_CACHE_MS,
  refetchInterval: () => Math.max(15000, Math.min(RANKING_CACHE_MS, rankingCacheExpiresAt - Date.now() + 2000)),
  refetchIntervalInBackground: false,
});
