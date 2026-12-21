import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pendingBest, saveLocalRun } from "../lib/offline";
import { useOfflineRanking } from "../lib/offlineRanking";

const f = vi.hoisted(() => ({
  set: vi.fn(),
  run: vi.fn(),
  client: { invalidateQueries: vi.fn() },
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => f.client }));
vi.mock("../lib/firebase", () => ({ auth: () => ({ currentUser: { uid: "a" } }), db: () => ({}) }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, collection: string, id: string) => ({ collection, id }),
  runTransaction: f.run,
}));

function transaction(best: number) {
  return (db: unknown, submit: (tx: unknown) => Promise<boolean>) =>
    submit({
      set: f.set,
      get: async ({ collection }: { collection: string }) =>
        collection === "offlineRanking"
          ? { data: () => ({ best_time_ms: best }) }
          : { exists: () => true, get: () => "Levi" },
    });
}
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  f.run.mockImplementation(transaction(0));
});
afterEach(() => vi.restoreAllMocks());

it("publica só o melhor tempo da mesma conta na reconexão", async () => {
  const network = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const hook = renderHook(() => useOfflineRanking("a"));
  saveLocalRun("guest", 600000);
  saveLocalRun("uid:b", 400000);
  saveLocalRun("uid:a", 350000);
  saveLocalRun("uid:a", 10000);
  expect(f.run).not.toHaveBeenCalled();
  network.mockReturnValue(true);
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  await waitFor(() => expect(pendingBest("a")).toBe(0));
  expect(f.set).toHaveBeenCalledTimes(1);
  expect(f.set).toHaveBeenCalledWith(
    { collection: "offlineRanking", id: "a" },
    { display_name: "Levi", best_time_ms: 350000 },
  );
  expect(pendingBest("b")).toBe(400000);
  hook.unmount();
});

it("mantém a pendência após falha e não reduz o recorde de outro dispositivo", async () => {
  saveLocalRun("uid:a", 12000);
  f.run.mockRejectedValueOnce(new Error("offline")).mockImplementation(transaction(14000));
  const hook = renderHook(() => useOfflineRanking("a"));
  await act(async () => {});
  expect(pendingBest("a")).toBe(12000);
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(pendingBest("a")).toBe(0));
  expect(f.set).not.toHaveBeenCalled();
  hook.unmount();
});
