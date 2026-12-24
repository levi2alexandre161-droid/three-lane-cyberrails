import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { leaderboardQuery } from "@/lib/data";

const firestore = vi.hoisted(() => ({
  docs: [] as Array<{ id: string; data: () => { display_name: string; best_time_ms: number } }>,
  board: "",
  cap: 0,
}));
vi.mock("@/lib/firebase", () => ({ db: () => null }));
vi.mock("firebase/firestore", async original => ({
  ...(await original<typeof import("firebase/firestore")>()),
  collection: (_: unknown, name: string) => { firestore.board = name; return name; },
  orderBy: () => null,
  limit: (count: number) => { firestore.cap = count; return count; },
  query: (...parts: unknown[]) => parts,
  doc: (_: unknown, ...path: string[]) => path.join("/"),
  getDocFromServer: async () => ({ data: () => undefined }),
  getDocs: async () => ({ docs: firestore.docs.slice(0, firestore.cap) }),
}));

let now = Date.now();
beforeEach(() => {
  now += 600000;
  vi.spyOn(Date, "now").mockReturnValue(now);
  firestore.board = "";
  firestore.cap = 0;
});

afterEach(() => vi.restoreAllMocks());

it.each([0, 2, 100, 125])("reads up to 100 official positions when %i players exist", async count => {
  firestore.docs = Array.from({ length: count }, (_, i) => ({
    id: `player-${i}`,
    data: () => ({ display_name: `Jogador ${i}`, best_time_ms: 1000000 - i }),
  }));
  const rows = await leaderboardQuery.queryFn!({} as never);
  expect(firestore.board).toBe("ranking");
  expect(firestore.cap).toBe(100);
  expect(rows).toHaveLength(Math.min(count, 100));
  if (count) {
    expect(rows[0]).toMatchObject({ id: "player-0", position: 1 });
    expect(rows.at(-1)?.position).toBe(Math.min(count, 100));
  }
});
