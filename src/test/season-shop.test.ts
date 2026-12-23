import { readFileSync } from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";
import { SKIN_CATALOG } from "@/game/catalog";
import { PREMIUM_TRAILS } from "@/game/season";
import {
  adminCreateCode,
  adminSetCodeActive,
  buySkin,
  equipBadge,
  claimGift,
  finishRun,
  purchaseExtra,
  redeemCode,
  toProfile,
} from "@/lib/api";

// Exercise the actual transaction callbacks without credentials or live writes.
const records = new Map<string, Record<string, unknown>>();
vi.mock("@/lib/firebase", () => ({ db: () => null }));
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  doc: (_: unknown, ...path: string[]) => path.join("/"),
  getDoc: async (ref: string) => ({ exists: () => records.has(ref) }),
  setDoc: async (ref: string, data: Record<string, unknown>) => records.set(ref, data),
  updateDoc: async (ref: string, data: Record<string, unknown>) =>
    records.set(ref, { ...records.get(ref), ...data }),
  runTransaction: async (_: unknown, callback: (tx: unknown) => Promise<unknown>) => {
    const draft = new Map(records);
    const result = await callback({
      get: async (ref: string) => ({
        ref,
        exists: () => draft.has(ref),
        data: () => draft.get(ref),
      }),
      set: (ref: string, data: Record<string, unknown>) => draft.set(ref, data),
      update: (ref: string, data: Record<string, unknown>) =>
        draft.set(ref, { ...draft.get(ref), ...data }),
    });
    draft.forEach((value, key) => records.set(key, value));
    return result;
  },
}));

const profile = () => toProfile(records.get("profiles/u")!);
beforeEach(() => {
  records.clear();
  records.set("profiles/u", {
    coins: 60000,
    owned_skins: ["volt", "dona19"],
    equipped_skin: "volt",
  });
  records.set("runs/r", { user_id: "u", finished_at: null, christmas_map: "natal" });
  records.set("active_christmas_runs/u", { run: "r" });
});

it("mirrors all coin prices in Firestore and keeps the code-only skins out", () => {
  const rules = readFileSync("firestore.rules", "utf8").split("function trails()")[0]!;
  for (const row of [...SKIN_CATALOG, ...PREMIUM_TRAILS]) {
    if (row.price > 0) expect(rules).toContain("'" + row.id + "': " + row.price);
    else expect(rules).not.toContain("'" + row.id + "': ");
  }
});

it("redeems a cosmetic code without replacing equipment or charging tokens", async () => {
  records.set("profiles/u", { ...records.get("profiles/u"), owned_capes: ["real"], equipped_cape: "real",
    owned_trails: ["flame"], equipped_trail: "flame", christmas_tokens: 12 });
  await adminCreateCode({ code: "VITRINE", reward_skin: "ben-10", reward_cape: "glacial", reward_trail: "dragon",
    reward_coins: 0, reward_map: null, expires_at: null, max_uses: 50 });
  expect(await redeemCode("u", "VITRINE")).toMatchObject({
    skin: "Ben 10", items: ["Capa Glacial", "Aura do Dragão"],
  });
  expect(profile()).toMatchObject({ owned_capes: ["real", "glacial"], equipped_cape: "real",
    owned_trails: ["flame", "dragon"], equipped_trail: "flame", christmas_tokens: 12 });
  expect(profile().owned_skins).toContain("ben-10");
  await expect(redeemCode("u", "VITRINE")).rejects.toThrow("Você já resgatou");
});

it("credits a gift once, reconciles a missed claim and saves only elapsed time in the ranking", async () => {
  await claimGift("u", "r", 1);
  await claimGift("u", "r", 1);
  expect(profile().christmas_tokens).toBe(1);
  await finishRun("u", "r", 40000, 2);
  expect(profile().christmas_tokens).toBe(2);
  expect(records.get("ranking/u")?.["best_time_ms"]).toBe(40000);
});

it("requires a manually created active code for each mythic and preserves redemptions", async () => {
  for (const skin of ["ryujin", "dona19vip"]) {
    const code = "TEST-" + skin.toUpperCase();
    await expect(buySkin("u", skin)).rejects.toThrow();
    await expect(redeemCode("u", code)).rejects.toThrow("Código inválido");
    await adminCreateCode({
      code,
      reward_skin: skin,
      reward_coins: 0,
      reward_map: null,
      expires_at: null,
      max_uses: null,
    });
    await adminSetCodeActive(code, false);
    await expect(redeemCode("u", code)).rejects.toThrow("Código desativado");
    expect(profile().owned_skins).not.toContain(skin);
    await adminSetCodeActive(code, true);
    await redeemCode("u", code);
    await expect(redeemCode("u", code)).rejects.toThrow("Você já resgatou");
    expect(records.get("codes/" + code)?.["uses"]).toBe(1);
    expect(profile().owned_skins).toContain(skin);
  }
  expect(profile().owned_skins).toContain("dona19");
});

it("charges exact exchange rates, prevents duplicate purchases, and preserves paid trails", async () => {
  records.set("profiles/u", { ...records.get("profiles/u"), christmas_tokens: 51 });
  for (const exchange of ["frost", "blizzard", "small", "large"] as const)
    await purchaseExtra("u", { exchange });
  expect(profile().coins).toBe(66500);
  expect(profile().christmas_tokens).toBe(0);
  expect(profile().owned_skins).toContain("frost");
  await expect(purchaseExtra("u", { trail: "blizzard" })).rejects.toThrow();
  await expect(purchaseExtra("u", { exchange: "small" })).rejects.toThrow();
  await purchaseExtra("u", { trail: "dragon" });
  expect(profile().coins).toBe(21500);
  expect(profile().owned_trails).toEqual(["blizzard", "dragon"]);
});

it("adds ten coins per star once to the run total, outside the multiplier", async () => {
  const result = await finishRun("u", "r", 25000, 0, 3);
  expect(result.reward).toBe(80);
  expect(records.get("runs/r")).toMatchObject({ stars: 3, reward: 80 });
  expect(profile().coins).toBe(60080);
  expect(records.get("ranking/u")?.["best_time_ms"]).toBe(25000);
});

it("keeps the old ranking and personal best when the creator blocks submission", async () => {
  records.set("profiles/u", { ...records.get("profiles/u"), best_time_ms: 10000 });
  records.set("ranking/u", { best_time_ms: 10000 });
  const result = await finishRun("u", "r", 25000, 0, 0, true);
  expect(result.best_time_ms).toBe(10000);
  expect(result.new_record).toBe(false);
  expect(records.get("ranking/u")?.["best_time_ms"]).toBe(10000);
  expect(profile().coins).toBe(60050);
});

it("redeems a Christmas token code once and leaves old code rewards intact", async () => {
  await adminCreateCode({ code: "NATALTOKEN", reward_coins: 0, reward_tokens: 7, reward_skin: null, reward_map: null, expires_at: null, max_uses: 1 });
  expect((await redeemCode("u", "NATALTOKEN")).tokens).toBe(7);
  expect(profile().christmas_tokens).toBe(7);
  await expect(redeemCode("u", "NATALTOKEN")).rejects.toThrow();
  expect(profile().christmas_tokens).toBe(7);
});

it("adds creator collection rewards separately from stars and the time multiplier", async () => {
  const result = await finishRun("u", "r", 25000, 0, 2, false, 3);
  expect(result.reward).toBe(100);
  expect(records.get("runs/r")).toMatchObject({ stars: 2, creator_coins: 3, reward: 100 });
  expect(profile().coins).toBe(60100);
});

 it("equipping another title replaces the previous one in profile and public display", async () => {
  await equipBadge("u", "admin");
  await equipBadge("u", "creator");
  expect(profile().equipped_badge).toBe("creator");
  expect(records.get("badge_display/u")?.["equipped"]).toBe("creator");
  await equipBadge("u", null);
  expect(profile().equipped_badge).toBeNull();
  expect(records.get("badge_display/u")?.["equipped"]).toBeNull();
});
