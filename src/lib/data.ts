import { queryOptions, useQuery } from "@tanstack/react-query";
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { SKIN_CATALOG } from "@/game/catalog";
import { readBadges, toAnnouncement, toMap, toProfile } from "./api";
import { useOnline } from "./offline";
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

// The ten best players, one owner per position.
async function topTen(board: "ranking" | "offlineRanking" = "ranking") {
  const snap = await getDocs(
    query(collection(db(), board), orderBy("best_time_ms", "desc"), limit(10)),
  );
  return snap.docs.map((d, i) => ({
    id: d.id,
    display_name: String(d.data()["display_name"] ?? "Jogador"),
    best_time_ms: Number(d.data()["best_time_ms"] ?? 0),
    position: i + 1,
  }));
}

// Position in the ranking; null without a record.
async function rankOf(userId: string, best: number): Promise<number | null> {
  if (best <= 0) return null;
  const top = await topTen();
  const mine = top.find((r) => r.id === userId);
  if (mine) return mine.position;
  const ahead = await getCountFromServer(
    query(collection(db(), "ranking"), where("best_time_ms", ">", best)),
  );
  return Math.max(top.length, ahead.data().count) + 1;
}

export const meQuery = (userId: string) =>
  queryOptions({
    queryKey: ["me", userId],
    queryFn: async () => {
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
        rank: await rankOf(userId, profile.best_time_ms).catch(() => null),
      };
    },
  });

export function useMe() {
  const { user, ready } = useAuth();
  const online = useOnline();
  const q = useQuery({ ...meQuery(user?.id ?? "none"), enabled: online && !!user });
  return { user, ready, me: user ? q.data : undefined, loading: !ready || (!!user && q.isLoading) };
}

export const skinsQuery = queryOptions({
  queryKey: ["skins"],
  queryFn: async () => [...SKIN_CATALOG].sort((a, b) => a.sort - b.sort),
  staleTime: Infinity,
});

export const mapsQuery = queryOptions({
  queryKey: ["maps", "published"],
  queryFn: async () => {
    const snap = await getDocs(query(collection(db(), "maps"), where("published", "==", true)));
    return snap.docs
      .map((d) => toMap(d.id, d.data()))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  },
});

export const announcementsQuery = queryOptions({
  queryKey: ["announcements", "active"],
  queryFn: async () => {
    const snap = await getDocs(
      query(collection(db(), "announcements"), where("active", "==", true)),
    );
    return snap.docs
      .map((d) => toAnnouncement(d.id, d.data()))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 3);
  },
});

export const leaderboardQuery = queryOptions({
  queryKey: ["leaderboard"],
  queryFn: async () => {
    const rows = await topTen();
    return Promise.all(rows.map(async (r) => ({ ...r, badges: await readBadges(r.id) })));
  },
});

export const offlineLeaderboardQuery = queryOptions({
  queryKey: ["offlineRanking"],
  queryFn: async () => (await topTen("offlineRanking")).map(row => ({ ...row, badges: [] })),
});
