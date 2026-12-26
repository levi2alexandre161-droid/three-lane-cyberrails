import { test } from "node:test";
import assert from "node:assert/strict";
import { transferPromoCode } from "./transfer-promo-code.mjs";

function fixture({ receipts = [], rejectInsert = false } = {}) {
  const calls = [];
  const path = "codes/CAMPAIGN";
  const payload = {
    active: {booleanValue: true},
    created_at: {timestampValue: "2026-12-26T17:00:00Z"},
    reward_coins: {integerValue: "150"},
    uses: {integerValue: "0"},
  };
  const client = { async query(query, values) {
    query = query.trim();
    if (query.startsWith("select id")) return { rows: [] };
    if (query.startsWith("select 1")) return { rowCount: 0 };
    if (query.startsWith("insert")) {
      calls.push(["insert", values[0], values[1]]);
      if (rejectInsert) throw Error("INSERT_FAILED");
      return { rowCount: 1 };
    }
    calls.push([query]);
  }};
  return { calls, args: {
    client, source: new Map([[path,payload], ...receipts]),
    updateTimes: new Map([[path,"before"]]), apply: true,
    async patchActive(key, active, version) {
      calls.push([key, active, version]);
      return {updateTime: "after", fields: {active: {booleanValue: active}}};
    },
  }};
}

test("transfer blocks the legacy code before inserting and commits only the new code", async () => {
  const { calls, args } = fixture();
  assert.equal(await transferPromoCode(args), true);
  assert.deepEqual(calls, [["codes/CAMPAIGN", false, "before"], ["insert", "CAMPAIGN", 150], ["COMMIT"]]);
});

test("a legacy receipt blocks the transfer and a failed insert reopens the old code", async () => {
  const redeemed = fixture({receipts: [["codes/CAMPAIGN/redemptions/user", {}]]});
  await assert.rejects(transferPromoCode(redeemed.args), /LEGACY_CODE_ALREADY_USED/);
  assert.deepEqual(redeemed.calls, []);
  const failed = fixture({rejectInsert: true});
  await assert.rejects(transferPromoCode(failed.args), /INSERT_FAILED/);
  assert.deepEqual(failed.calls, [
    ["codes/CAMPAIGN", false, "before"], ["insert", "CAMPAIGN", 150], ["ROLLBACK"], ["codes/CAMPAIGN", true, "after"],
  ]);
});
