import { afterEach, beforeEach, expect, it, vi } from "vitest";
const session = vi.hoisted(() => ({
  currentUser: { uid: "u", getIdToken: async () => "test-token" },
}));
const firestore = vi.hoisted(() =>
  vi.fn(() => {
    throw Error("Legacy read or write");
  }),
);
vi.mock("@/lib/firebase", () => ({ auth: () => session, db: firestore }));
const fetcher = vi.fn();
beforeEach(() => {
  vi.resetModules();
  for (const name of ["ACCOUNT", "RUNS", "INVENTORY"])
    vi.stubEnv("VITE_ENABLE_HYBRID_" + name, "true");
  session.currentUser.uid = "u";
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("routes all account ledgers together, rejects split settings", async () => {
  const { selectBackend, hybridEnabled } = await import("@/lib/hybrid-backend");
  expect(hybridEnabled).toBe(true);
  expect(selectBackend(["false", "false", "false"])).toBe(false);
  expect(() => selectBackend(["true", "false", "true"])).toThrow();
});
it("never falls back to Firestore on a failed write or account switch", async () => {
  const { finishRun } = await import("@/lib/api");
  fetcher.mockResolvedValueOnce(new Response("{}", { status: 503 }));
  await expect(finishRun("u", "r", 14000)).rejects.toThrow();
  fetcher.mockImplementationOnce(async () => {
    session.currentUser = { ...session.currentUser, uid: "v" };
    return new Response("{}");
  });
  await expect(finishRun("u", "r", 14000)).rejects.toThrow("Sessão alterada");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(firestore).not.toHaveBeenCalled();
});
it("uses Firebase ID tokens and the selected project for all hybrid services", async () => {
  const api = await import("@/lib/api");
  const { sendFriend, dismissInvite } = await import("@/game/online/friends");
  const { insigniaGrants } = await import("@/lib/insignias");
  const { createPromoterCode } = await import("@/lib/promoters");
  const { mapsQuery, announcementsQuery } = await import("@/lib/data");
  const actions: string[] = [];
  fetcher.mockImplementation(async (url, options) => {
    expect(url).toBe("https://almobnenbknzdioyhkpm.supabase.co/functions/v1/cyberrails-api");
    expect(options.headers.Authorization).toBe("Bearer test-token");
    const { action, input } = JSON.parse(options.body);
    actions.push(action);
    if (action === "run.finish")
      expect(input).toEqual({ runId: "r", ms: 12345, stars: 2, tokens: 0 });
    return new Response(JSON.stringify(action === "run.start" ? { id: "r" } : []));
  });
  await api.finishRun("u", await api.startRun("u"), 12345, 0, 2);
  await api.equipBadge("u", "admin");
  await api.adminSearchPlayers("user");
  await mapsQuery.queryFn!({} as never);
  await announcementsQuery.queryFn!({} as never);
  await sendFriend("u", "#cr0000");
  await dismissInvite("u", "id");
  await insigniaGrants("u");
  await createPromoterCode("u", "PACK", ["cape:real"], 1);
  expect(actions).toEqual([
    "run.start",
    "run.finish",
    "inventory.equip",
    "admin.search",
    "maps.list",
    "announcements.list",
    "friends.send",
    "invites.dismiss",
    "badges.grants",
    "promoter.code",
  ]);
  expect(firestore).not.toHaveBeenCalled();
});
