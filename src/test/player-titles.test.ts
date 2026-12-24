import { beforeEach, expect, it, vi } from "vitest";
import { CREATOR_UID } from "@/game/creator";
import { publicInsignia, clearInsigniaCache } from "@/lib/insignias";

const records = new Map<string, Record<string, unknown>>();
vi.mock("@/lib/firebase", () => ({ db: () => null }));
vi.mock("firebase/firestore", async original => ({
  ...(await original<typeof import("firebase/firestore")>()),
  doc: (_: unknown, ...path: string[]) => path.join("/"),
  getDoc: async (path: string) => ({ data: () => records.get(path) }),
}));
beforeEach(() => { records.clear(); clearInsigniaCache(); });

it("shows only the equipped title, not every title the player owns", async () => {
  records.set("player_badges/u", { badges: ["admin", "creator", "divulgador"] });
  records.set("badge_display/u", { equipped: "divulgador" });
  clearInsigniaCache();
  expect((await publicInsignia("u"))?.id).toBe("divulgador");
  records.set("badge_display/u", { equipped: "admin" });
  clearInsigniaCache();
  expect((await publicInsignia("u"))?.id).toBe("admin");
});
it("does not display a title that was not granted", async () => {
  records.set("player_badges/u", { badges: ["verified"] });
  records.set("badge_display/u", { equipped: "admin" });
  clearInsigniaCache();
  expect(await publicInsignia("u")).toBeUndefined();
});
it("removes the public title when unequipped", async () => {
  records.set("player_badges/u", { badges: ["admin"] });
  records.set("badge_display/u", { equipped: null });
  clearInsigniaCache();
  expect(await publicInsignia("u")).toBeUndefined();
});
it("keeps the owner's default but respects a single explicit selection or removal", async () => {
  expect((await publicInsignia(CREATOR_UID))?.id).toBe("dono");
  records.set(`player_badges/${CREATOR_UID}`, { badges: ["admin"] });
  records.set(`badge_display/${CREATOR_UID}`, { equipped: "admin" });
  clearInsigniaCache();
  expect((await publicInsignia(CREATOR_UID))?.id).toBe("admin");
  records.set(`badge_display/${CREATOR_UID}`, { equipped: null });
  clearInsigniaCache();
  expect(await publicInsignia(CREATOR_UID)).toBeUndefined();
  records.set(`badge_display/${CREATOR_UID}`, { equipped: "dono" });
  clearInsigniaCache();
  expect((await publicInsignia(CREATOR_UID))?.id).toBe("dono");
});
