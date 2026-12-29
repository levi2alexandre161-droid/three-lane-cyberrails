import { admitDirectRanked } from "./ranked.ts";
import { flag, integer, owner, requireThat, store, text, type Identity, type Tx } from "./storage.ts";

const table = "ranking_cache";
const presencePrefix = "online:presence:";
const inbox = (uid: string) => "online:in:" + uid + ":";
const outbox = (uid: string) => "online:out:" + uid + ":";
const blocks = (uid: string) => "online:blocks:" + uid;
const leaseMs = 55_000;
const inviteMs = 80_000;
const pairCooldown = 45_000;
const activity = ["lobby", "solo", "duel", "ranked"] as const;
type Activity = (typeof activity)[number];
type Lease = { id: string; status: Activity; until: number };
type Invitation = {
  id: string;
  from: string;
  to: string;
  kind: "duel" | "ranked";
  state: "pending" | "accepted" | "refused" | "cancelled";
  at: number;
  expires: number;
  room?: string;
  match?: string;
};

function playerId(input: unknown) {
  const id = text(input);
  requireThat(/^[a-zA-Z0-9_-]+$/.test(id));
  return id;
}

async function seePlayer(tx: Tx, viewer: string, target: string) {
  const { get } = store(tx);
  const [mine, theirs] = await Promise.all([get(table, blocks(viewer)), get(table, blocks(target))]);
  if (mine?.uids?.includes(target) || theirs?.uids?.includes(viewer)) return false;
  const [row] = await tx`select original_fields->'public_visibility'->>'stringValue' as visibility
    from cyberrails_game.profiles p where p.uid=${target}
      and not exists(select 1 from cyberrails_game.game_suspensions s where s.id=p.uid)`;
  if (row?.visibility === "public") return true;
  if (row?.visibility !== "friends") return false;
  const [accepted] = await tx`select 1 from cyberrails_game.friend_requests
    where id=any(${[viewer + "_" + target, target + "_" + viewer]}::text[])
      and original_fields->'status'->>'stringValue'='accepted'
      and original_fields->'members'->'arrayValue'->'values' @>
        ${tx.json([{ stringValue: viewer }, { stringValue: target }])}::jsonb`;
  return !!accepted;
}

export async function playersOnline(tx: Tx, user: Identity, action: string, input: Record<string, unknown>) {
  requireThat(user.emailVerified, 403);
  const uid = playerId(user.uid);
  const { get, put, remove, lock } = store(tx);
  const now = Date.now();
  const incoming = inbox(uid);
  const outgoing = outbox(uid);
  const inviteKeys = (from: string, to: string) => [inbox(to) + from, outbox(from) + to] as const;
  async function available(other: string) {
    const presence = await get(table, presencePrefix + other);
    return !!presence && presence.expires > Date.now() && presence.status === "lobby";
  }

  async function writeInvite(item: Invitation) {
    for (const key of inviteKeys(item.from, item.to)) await put(table, key, item);
  }

  if (action === "online.count") {
    requireThat(owner(user), 403);
    const [count] = await tx`select count(*)::int as total from cyberrails_game.ranking_cache c
      where starts_with(c.id, ${presencePrefix})
        and (c.original_fields->'expires'->>'integerValue')::bigint > ${now}
        and not exists (select 1 from cyberrails_game.game_suspensions s
          where s.id=c.original_fields->'uid'->>'stringValue')`;
    return { total: count?.total ?? 0 };
  }

  async function summary() {
    const records = await tx`select
        c.original_fields->'id'->>'stringValue' as id, c.original_fields->'from'->>'stringValue' as "from",
        c.original_fields->'to'->>'stringValue' as "to", c.original_fields->'kind'->>'stringValue' as kind,
        c.original_fields->'state'->>'stringValue' as state, c.original_fields->'room'->>'stringValue' as room,
        c.original_fields->'match'->>'stringValue' as match,
        p.display_name as name
      from cyberrails_game.ranking_cache c join cyberrails_game.profiles p
        on p.uid = case when starts_with(c.id, ${incoming})
          then c.original_fields->'from'->>'stringValue' else c.original_fields->'to'->>'stringValue' end
      where (starts_with(c.id, ${incoming}) or starts_with(c.id, ${outgoing}))
        and (c.original_fields->'expires'->>'integerValue')::bigint > ${now}
        and c.original_fields->'state'->>'stringValue' in ('pending','accepted')
        and not exists(select 1 from cyberrails_game.game_suspensions s where s.id=p.uid)
        and not exists(select 1 from cyberrails_game.ranking_cache b where
          (b.id=${blocks(uid)} and b.original_fields->'uids'->'arrayValue'->'values'
              @> jsonb_build_array(jsonb_build_object('stringValue',p.uid))) or
          (b.id='online:blocks:' || p.uid and b.original_fields->'uids'->'arrayValue'->'values'
              @> ${tx.json([{ stringValue: uid }])}::jsonb))
      order by (c.original_fields->'at'->>'integerValue')::bigint desc limit 20`;
    return { invites: records };
  }

  async function blockedPlayers() {
    const ids: string[] = (await get(table, blocks(uid)))?.uids ?? [];
    return await tx`select uid,display_name as name from cyberrails_game.profiles where uid=any(${ids}::text[])
      order by lower(display_name),uid`;
  }

  if (action === "online.blocks") return blockedPlayers();

  if (action === "online.sync" || action === "online.leave") {
    const id = text(input.session, 36);
    requireThat(/^[0-9a-f-]{36}$/.test(id));
    const status = input.status as Activity;
    requireThat(action === "online.leave" || activity.includes(status));
    const key = presencePrefix + uid;
    await lock(key);
    const previous = await get(table, key);
    const sessions = ((previous?.sessions ?? []) as Lease[]).filter(lease => lease.id !== id && lease.until > now);
    if (action === "online.sync") {
      const [profile] = await tx`select 1 from cyberrails_game.profiles where uid=${uid}`;
      requireThat(profile, 409, "Finalize seu perfil para entrar na Central.");
      sessions.push({ id, status, until: now + leaseMs });
    }
    const latest = sessions.at(-1);
    if (latest) await put(table, key, { uid, status: latest.status, expires: latest.until, sessions: sessions.slice(-6) });
    else await remove(table, key);
    return action === "online.leave" ? { ok: true } : summary();
  }

  if (action === "online.directory") {
    requireThat(owner(user), 403);
    const needle = typeof input.search === "string" ? input.search.trim().normalize("NFC").slice(0, 32) : "";
    const offset = integer(input.offset ?? 0);
    requireThat(offset <= 2000);
    const rows = await tx`select p.uid, p.display_name as name,
        coalesce((p.original_fields->'competitive'->'mapValue'->'fields'->'points'->>'integerValue')::int,0) as points,
        c.original_fields->'status'->>'stringValue' as status
      from cyberrails_game.ranking_cache c join cyberrails_game.profiles p on p.uid=c.original_fields->'uid'->>'stringValue'
      where starts_with(c.id, ${presencePrefix})
        and (c.original_fields->'expires'->>'integerValue')::bigint > ${now}
        and position(lower(${needle}) in lower(p.display_name)) > 0
        and not exists(select 1 from cyberrails_game.game_suspensions s where s.id=p.uid)
        and (p.uid=${uid} or (
          (p.original_fields->'public_visibility'->>'stringValue'='public' or
            (p.original_fields->'public_visibility'->>'stringValue'='friends' and exists (
              select 1 from cyberrails_game.friend_requests f
              where f.id in (${uid} || '_' || p.uid, p.uid || '_' || ${uid})
                and f.original_fields->'status'->>'stringValue'='accepted'
                and f.original_fields->'members'->'arrayValue'->'values' @>
                  jsonb_build_array(jsonb_build_object('stringValue',p.uid),jsonb_build_object('stringValue',${uid}::text)))))
          and not exists(select 1 from cyberrails_game.ranking_cache b where
            (b.id=${blocks(uid)} and b.original_fields->'uids'->'arrayValue'->'values'
                @> jsonb_build_array(jsonb_build_object('stringValue',p.uid))) or
            (b.id='online:blocks:' || p.uid and b.original_fields->'uids'->'arrayValue'->'values'
                @> ${tx.json([{ stringValue: uid }])}::jsonb))))
      order by lower(p.display_name),p.uid limit 26 offset ${offset}`;
    return { players: rows.slice(0, 25), more: rows.length > 25, blocked: await blockedPlayers() };
  }

  const other = playerId(input.other);
  requireThat(other !== uid);
  // Serialize both directions, including privacy blocks and invite state transitions.
  for (const player of [uid, other].sort()) await lock("online:invite:" + player);
  if (action === "online.block") {
    const enabled = flag(input.enabled);
    const ids = new Set<string>((await get(table, blocks(uid)))?.uids ?? []);
    if (enabled) {
      requireThat(ids.has(other) || ids.size < 100, 409, "Limite de jogadores bloqueados atingido.");
      ids.add(other);
      for (const [from, to] of [[uid, other], [other, uid]] as const) {
        const item = await get(table, inviteKeys(from, to)[0]) as Invitation | null;
        if (item && item.expires > now) await writeInvite({ ...item, state: "cancelled" });
      }
    } else ids.delete(other);
    await put(table, blocks(uid), { uids: [...ids] });
    return { ok: true };
  }

  if (action === "online.invite") {
    const kind = input.kind as Invitation["kind"];
    requireThat(kind === "duel" || kind === "ranked");
    requireThat(await seePlayer(tx, uid, other) && await seePlayer(tx, other, uid)
      && await available(uid) && await available(other), 409, "Jogador indisponível para convites.");
    const mine = await get(table, inviteKeys(uid, other)[1]) as Invitation | null;
    const theirs = await get(table, inviteKeys(other, uid)[0]) as Invitation | null;
    requireThat(![mine, theirs].some(item => item && (now - item.at < pairCooldown
      || item.expires > now && (item.state === "pending" || item.state === "accepted"))),
    409, "Já existe um convite recente entre vocês.");
    const targetPrefix = inbox(other);
    const [pending] = await tx`select count(*)::int as total from cyberrails_game.ranking_cache
      where starts_with(id, ${targetPrefix})
        and original_fields->'state'->>'stringValue'='pending'
        and (original_fields->'expires'->>'integerValue')::bigint > ${now}`;
    requireThat(pending?.total < 8, 409, "Esse jogador já tem muitos convites pendentes.");
    const throttleKey = "online:throttle:" + uid;
    const previous = await get(table, throttleKey);
    const times = ((previous?.times ?? []) as number[]).filter(at => now - at < 60_000);
    requireThat(times.length < 4, 409, "Aguarde um pouco antes de enviar outro convite.");
    await put(table, throttleKey, { times: [...times, now] });
    const item: Invitation = { id: crypto.randomUUID(), from: uid, to: other, kind, state: "pending", at: now, expires: now + inviteMs };
    await writeInvite(item);
    return { ok: true };
  }

  const response = action === "online.answer";
  requireThat(response || action === "online.cancel", 404);
  const from = response ? other : uid;
  const to = response ? uid : other;
  const item = await get(table, inviteKeys(from, to)[0]) as Invitation | null;
  requireThat(item?.id === text(input.id, 36) && item.state === "pending" && item.expires > now,
    409, "O convite já foi respondido ou expirou.");
  const accept = response && flag(input.accept);
  if (accept) {
    requireThat(await seePlayer(tx, uid, other) && await seePlayer(tx, other, uid)
      && await available(uid) && await available(other), 409, "Jogador indisponível para convites.");
    item.state = "accepted";
    item.expires = now + 60_000;
    if (item.kind === "ranked") item.match = await admitDirectRanked(tx, from, to);
    else {
      const room = text(input.room, 4);
      requireThat(/^\d{4}$/.test(room));
      item.room = room;
    }
  } else item.state = response ? "refused" : "cancelled";
  await writeInvite(item);
  return { ok: true, room: item.room ?? null, match: item.match ?? null };
}
