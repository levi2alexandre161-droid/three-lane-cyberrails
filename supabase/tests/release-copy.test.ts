import { strict as assert } from "node:assert";
import postgres from "npm:postgres@3.4.7";
import { handler } from "../functions/cyberrails-api/index.ts";
import { ownerId } from "../functions/cyberrails-api/storage.ts";

Deno.test("account and rewards on a disposable restoration", async () => {
  const db = postgres({ host: "/tmp", port: 55433, database: "cyberrestore", max: 2, prepare: false });
  const uid = "release-test-" + crypto.randomUUID();
  const code = "TEST-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  try {
    const api = handler(db, async (request) => {
      const auth = request.headers.get("authorization");
      assert(auth === "Bearer player" || auth === "Bearer owner");
      const owner = auth === "Bearer owner";
      return {
        uid: owner ? ownerId : uid,
        displayName: "Teste de publicação",
        email: owner ? "levi2alexandre161@gmail.com" : null,
        emailVerified: owner,
      };
    });
    async function call(action: string, input = {}, identity = "player", status = 200) {
      const response = await api(new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ action, input }),
        headers: identity ? { authorization: "Bearer " + identity } : {},
      }));
      assert.equal(response.status, status, action);
      return response.json();
    }
    assert.equal((await call("session.check")).uid, uid);
    await call("session.check", {}, "", 401);
    assert.equal((await call("profile.ensure")).profile.coins, 0);
    await call("admin.code.create", { code, reward_coins: 50000, max_uses: 1 }, "owner");
    assert.equal((await call("code.redeem", { code })).coins, 50000);
    await call("code.redeem", { code }, "player", 409);
    await call("shop.purchase", { kind: "skin", id: "kage" });
    await call("inventory.equip", { kind: "skin", id: "corredor" });
    await call("inventory.equip", { kind: "skin", id: "kage" });
    await call("badges.grant", { uid, id: "verified", grant: true }, "owner");
    await call("inventory.equip", { kind: "badge", id: "verified" });
    const profile = (await call("profile.get")).profile;
    assert.equal(profile.equipped_skin, "kage");
    assert.equal(profile.equipped_badge, "verified");
    for (const action of ["maps.list", "live.get", "announcements.list", "ranking.top"])
      await call(action, {}, "");
  } finally {
    await db.end();
  }
});
