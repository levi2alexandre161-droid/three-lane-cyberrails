import { CAPE_DESIGNS, currentCape } from "../_shared/capes.ts";
import {
  type Tx,
  type Identity,
  store,
  text,
  flag,
  integer,
  fields,
  unpack,
  owner,
  ownerId,
  requireThat,
  Fault,
} from "./storage.ts";

export const skinPrices: Record<string, number> = {
  corredor: 0,
  kage: 10000,
  enaljack: 25000,
  yuri22: 30000,
  arlequim: 42000,
  coringa: 48000,
  dona19: 50000,
  apex07: 40000,
  frost: 40000,
  "tung-tung-sahur": 75000,
  "skibidi-toilet": 40000,
  "baiacu-reef": 32000,
};
export const trailPrices: Record<string, number> = {
  flame: 15000,
  blizzard: 20000,
  cyber: 25000,
  champion: 35000,
  dragon: 45000,
};
export const holidayPrices: Record<string, Record<string, number>> = {
  skin: { frosty: 60, elfo: 90, "noel-drip": 130 },
  cape: { rena: 35, glacial: 55, real: 75 },
  badge: { floco: 25, estrela: 45 },
};
const promotable = new Set([...Object.keys(skinPrices), ...Object.keys(holidayPrices.skin)]);
export const skins = new Set([
  ...promotable,
  "eclipse",
  "santa",
  "prime2012",
  "ryujin",
  "dona19vip",
  "cyber-noel",
  "astro-rei",
  "chainsaw-man",
  "ben-10", "espectral","nove-caudas","soberano-eclipse","glacial","infernal","celestial",
]);

export async function createCode(
  tx: Tx,
  uid: string,
  i: Record<string, unknown>,
  delegated: boolean,
) {
  const { get, put } = store(tx),
    now = new Date();
  const id = text(i.code, 40).toUpperCase();
  requireThat(id.length >= 3 && !/[/.]/.test(id));
  // Firestore retains subcollection receipts even after deleting a code.
  requireThat(
    !(await tx`select 1 from cyberrails_game.redemptions where code_id=${id} limit 1`).length,
    409,
    "Código já utilizado.",
  );
  const reward_skins: string[] = [],
    reward_capes: string[] = [],
    reward_trails: string[] = [];
  const limit = delegated
    ? integer(i.maxUses, 1)
    : i.max_uses === null
      ? null
      : integer(i.max_uses, 1);
  const reward_skin = delegated || i.reward_skin == null ? null : text(i.reward_skin);
  const reward_map = delegated || i.reward_map == null ? null : text(i.reward_map);
  const reward_coins = delegated ? 0 : integer(i.reward_coins);
  const reward_tokens = delegated ? 0 : integer(i.reward_tokens ?? 0);
  const expires_at = delegated || i.expires_at == null ? null : new Date(text(i.expires_at));
  requireThat(!expires_at || Number.isFinite(expires_at.getTime()));
  if (delegated) {
    requireThat(/^[A-Z0-9_-]{3,40}$/.test(id) && limit && limit <= 50);
    requireThat(
      Array.isArray(i.items) &&
        i.items.length >= 1 &&
        i.items.length <= 3 &&
        new Set(i.items).size === i.items.length,
    );
    for (const item of i.items) {
      const [kind, key, extra] = text(item).split(":");
      requireThat(key && extra === undefined);
      if (kind === "skin" && promotable.has(key)) reward_skins.push(key);
      else if (kind === "cape" && Object.hasOwn(holidayPrices.cape, key)) reward_capes.push(key);
      else if (kind === "trail" && Object.hasOwn(trailPrices, key)) reward_trails.push(key);
      else throw new Fault(400);
    }
    const quota = await get("promoter_code_quotas", uid);
    const day = Math.floor((now.getTime() - 10800000) / 86400000);
    const count = quota?.day === day ? integer(quota.count) + 1 : 1;
    requireThat(count <= 10, 409, "Limite diário de códigos atingido.");
    requireThat(!(await get("promoter_code_audit", id)), 409, "Código já utilizado.");
    await put("promoter_code_quotas", uid, { day, count, code: id, at: now });
    await put("promoter_code_audit", id, { uid, at: now });
  } else {
    if (i.reward_cape) {
      const v = text(i.reward_cape);
      requireThat(Object.hasOwn(holidayPrices.cape, v)||Object.hasOwn(CAPE_DESIGNS, currentCape(v)));
      reward_capes.push(v);
    }
    if (i.reward_trail) {
      const v = text(i.reward_trail);
      requireThat(Object.hasOwn(trailPrices, v));
      reward_trails.push(v);
    }
    requireThat(!reward_skin || skins.has(reward_skin));
    requireThat(
      reward_skin ||
        reward_map ||
        reward_coins ||
        reward_tokens ||
        reward_capes.length ||
        reward_trails.length,
    );
  }
  const data = {
    reward_coins,
    reward_tokens,
    reward_skin,
    reward_map,
    reward_skins,
    reward_capes,
    reward_trails,
    expires_at,
    max_uses: limit,
    active: true,
    uses: 0,
    created_by: uid,
    created_at: now,
  };
  const result =
    await tx`insert into cyberrails_game.codes ${tx({ id, ...data, original_fields: tx.json(fields(data)) })} on conflict(id) do nothing returning id`;
  requireThat(result.length, 409, "Já existe um código com esse nome.");
}

const goals: Record<number, number> = {
  5: 25000,
  10: 50000,
  25: 100000,
  50: 250000,
  75: 500000,
  100: 1000000,
};
export async function creator(tx: Tx, user: Identity, action: string, i: Record<string, unknown>) {
  const { get, put, lock, profile, balance } = store(tx);
  const uid = user.uid,
    now = new Date();
  if (action === "creator.settings") return (await get("creator_settings", "global")) ?? {};
  if (action === "creator.stats" || action === "creator.payments") {
    const target = text(i.uid);
    requireThat(target === uid || owner(user), 403);
    if (action === "creator.stats") return get("creator_stats", target);
    const stats = await get("creator_stats", target);
    return Object.entries(stats?.deliveries ?? {}).map(([id, receipt]) => ({
      id,
      ...(receipt as Record<string, unknown>),
    }));
  }
  if (action === "owner.creators") {
    const rows = await tx`select id,original_fields from cyberrails_game.creator_stats order by id`;
    return rows.map((r) => {
      const s = unpack(r.original_fields);
      return {
        uid: r.id,
        name: s.display_name ?? r.id,
        code: s.code ?? "",
        active: s.active === true,
        count: s.registered_count ?? 0,
        delivered: s.delivered_goals ?? [],
        customPending: s.custom_items_pending === true,
      };
    });
  }
  if (action === "owner.referrals") {
    const after = i.after ? text(i.after) : "",
      filter = i.filter ? text(i.filter) : "";
    return (
      await tx`select id,original_fields from cyberrails_game.creator_referrals where id>${after}
      and (${filter}='' or original_fields->'creator_uid'->>'stringValue'=${filter}) order by id limit 50`
    ).map((r) => ({ ...unpack(r.original_fields), id: r.id }));
  }
  // Serialize code rotation, registrations and milestone receipts in the same transaction.
  await lock("creator-rewards");
  if (action === "owner.creator.pay") {
    const target = text(i.uid),
      goal = integer(i.goal);
    const stats = await get("creator_stats", target);
    requireThat(
      stats &&
        Object.hasOwn(goals, goal) &&
        stats.registered_count >= goal &&
        !(await get("game_suspensions", target)),
      409,
    );
    const delivered = stats.delivered_goals ?? [];
    if (!delivered.includes(goal)) {
      const amount = integer(
        (await get("creator_settings", "global"))?.goals?.[goal] ?? goals[goal],
      );
      requireThat(amount <= 10000000);
      const receipt = { goal, amount, delivered_by: uid, delivered_at: now };
      requireThat(!stats.deliveries?.[goal], 409, "Entrega já registrada.");
      await balance(target, amount);
      await put("creator_stats", target, {
        deliveries: { ...stats.deliveries, [goal]: receipt },
        delivered_goals: [...delivered, goal],
        last_delivery_at: now,
        ...(goal === 100 ? { custom_items_pending: true } : {}),
      });
    }
    return { goal, delivered: true };
  }
  const code = text(i.code, 40).toUpperCase();
  requireThat(/^[A-Z0-9_-]{3,40}$/.test(code));
  const entry = await get("creator_codes", code);
  const target = action === "creator.activate" ? entry?.uid : text(i.uid);
  requireThat(
    target &&
      !(await get("game_suspensions", target)) &&
      (target === ownerId || (await get("promoters", target))?.isAdmin === true),
    409,
    "Criador indisponível.",
  );
  const stats = await get("creator_stats", target);
  const p = await profile(target);
  if (action === "owner.creator.manage") {
    const active = flag(i.active);
    requireThat(!entry || entry.uid === target, 409, "Código ocupado.");
    if (stats?.code && stats.code !== code) {
      requireThat(active && (await get("creator_codes", stats.code))?.uid === target, 409);
      await put("creator_codes", stats.code, { active: false });
    }
    await put("creator_codes", code, { uid: target, active, updated_at: now });
    await put("creator_stats", target, { code, active, display_name: p.display_name });
    return { code, active };
  }
  requireThat(action === "creator.activate" && user.emailVerified && uid !== target, 403);
  requireThat(
    entry?.active === true && stats?.code === code && stats.active === true,
    409,
    "Código indisponível.",
  );
  requireThat(
    !(await get("creator_referrals", uid)),
    409,
    "Você já utilizou um código de criador.",
  );
  await put("creator_referrals", uid, {
    uid,
    creator_uid: target,
    code,
    display_name: (await profile(uid)).display_name,
    status: "registered",
    created_at: now,
  });
  await put("creator_stats", target, {
    registered_count: integer(stats.registered_count ?? 0) + 1,
  });
  return { code, status: "registered" };
}
