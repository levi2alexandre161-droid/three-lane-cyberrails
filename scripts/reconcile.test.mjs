import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, compare } from "./reconcile.mjs";

test("Divergências simultâneas não são tratadas como saldo novo nem somadas", () => {
  const base = { coins: { integerValue: "9007199254740992" } };
  const a = { coins: { integerValue: "9007199254740993" } };
  const b = { coins: { integerValue: "1" } };
  assert.equal(classify(base, a, b), "conflict");
  assert.equal(classify(base, base, b), "targetOnly");
  assert.equal(classify(base, a, base), "sourceOnly");
  assert.equal(classify(base, a, a), "equal");
  assert.equal(classify(base, undefined, b), "conflict");
  assert.equal(classify(base, undefined, base), "missingSource");
  assert.equal(classify(base, base, undefined), "missingTarget");
});
test("Considera resgates aninhados, novas partidas e registros exclusivos do destino", () => {
  const source = new Map([
    ["codes/C/redemptions/u", {}],
    ["runs/a", {}],
  ]);
  const target = new Map([
    ["runs/b", {}],
    ["runs/a", {}],
  ]);
  const { changes } = compare(new Map(), source, target);
  assert.deepEqual(changes, { "redemptions.sourceOnly": 1, "runs.targetOnly": 1 });
});
