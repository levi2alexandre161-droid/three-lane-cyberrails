import { beforeEach, expect, it, vi } from "vitest";
import { BackendError } from "@/lib/hybrid-backend";
import { finishRun } from "@/lib/api";
import { flushPendingRuns, queueRun, sendPendingRun } from "@/lib/run-outbox";

vi.mock("@/lib/api", () => ({ finishRun: vi.fn() }));
const run = { id: "receipt", ms: 20000, tokens: 0, stars: 1, noRank: false, collected: 0, survivalMs: 21000 };
const result = { duration_ms: 20000, reward: 33, coins: 90, best_time_ms: 20000, new_record: true };

beforeEach(() => {
  localStorage.clear();
  vi.mocked(finishRun).mockReset();
});

it("retries an admitted race after reconnection without crediting a different account", async () => {
  expect(queueRun("a", run)).toBe(true);
  vi.mocked(finishRun).mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(result);
  await expect(sendPendingRun("a", run)).rejects.toThrow("offline");
  const onSaved = vi.fn();
  await flushPendingRuns("b", onSaved);
  expect(onSaved).not.toHaveBeenCalled();
  await flushPendingRuns("a", onSaved);
  await flushPendingRuns("a", onSaved);
  expect(onSaved).toHaveBeenCalledExactlyOnceWith("receipt", result);
  expect(finishRun).toHaveBeenCalledTimes(2);
});

it("shares a pending request and drops a permanently rejected receipt", async () => {
  queueRun("a", run);
  vi.mocked(finishRun).mockRejectedValueOnce(new BackendError(409, "Corrida indisponível."));
  const first = sendPendingRun("a", run);
  expect(sendPendingRun("a", run)).toBe(first);
  await expect(first).rejects.toMatchObject({ status: 409 });
  await flushPendingRuns("a", vi.fn());
  expect(finishRun).toHaveBeenCalledTimes(1);
});

it("preserves the actual and credited clock times when a receipt is retried", async () => {
  const boosted = { ...run, boostedMs: 1000000 };
  expect(queueRun("a", boosted)).toBe(true);
  vi.mocked(finishRun).mockResolvedValueOnce(result);
  await flushPendingRuns("a", vi.fn());
  expect(finishRun).toHaveBeenCalledWith("a", run.id, run.ms, run.tokens, run.stars, run.noRank, run.collected, run.survivalMs, undefined, boosted.boostedMs);
});
