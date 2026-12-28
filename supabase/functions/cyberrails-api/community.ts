import {
  type Identity,
  type Tx,
  store,
  text,
  flag,
  integer,
  color,
  fields,
  unpack,
  owner,
  ownerId,
  requireThat,
  Fault,
} from "./storage.ts";
import { createCode, creator, skins } from "./rewards.ts";
import { FEATURE_MAPS } from "./maps.ts";
import { isAnimeKind } from "../_shared/anime-events.ts";
import { ranked } from "./ranked.ts";
import { playersOnline } from "./players-online.ts";
import { runArchive } from "./run-archive.ts";
import { appearancePresets } from "./appearance-presets.ts";
import { changePlayerName } from "./player-name.ts";
import { progression } from "./progression.ts";
import { playerCommunity } from "./player-community.ts";

type Input = Record<string, unknown>;
const basic = ["admin", "creator", "verified", "divulgador", "floco", "estrela", "dono"];
export const guestReads = new Set([
  "maps.list",
  "announcements.list",
  "ranking.top",
  "ranking.archive",
  "ranking.yescoin",
  "live.get",
  "badges.public",
  "profile.public",
]);

async function publicBadges(tx: Tx, ids: unknown) {
  requireThat(
    Array.isArray(ids) &&
      ids.length <= 150 &&
      ids.every((id) => typeof id === "string" && id.length <= 128),
  );
  const rows =
    await tx`select d.id,d.original_fields as display,b.original_fields as grants,t.original_fields as definition
      from cyberrails_game.badge_display d left join cyberrails_game.player_badges b on b.id=d.id
      left join cyberrails_game.badge_definitions t on t.id=d.original_fields->'equipped'->>'stringValue'
      where d.id=any(${ids}::text[])`;
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((uid) => {
    const row = byId.get(uid);
    if (!row) return uid === ownerId ? { id: "dono" } : null;
    const { equipped: id, purchased } = unpack(row.display);
    if (typeof id !== "string") return null;
    if (id === "dono") return uid === ownerId ? { id } : null;
    if (
      !(purchased === true && ["floco", "estrela"].includes(id)) &&
      !unpack(row.grants ?? {}).badges?.includes(id)
    )
      return null;
    if (basic.includes(id)) return { id };
    if (!row.definition) return null;
    const { name, icon, glow, color, symbol, model, archived } = unpack(row.definition);
    if (archived) return null;
    return { id, name, icon, glow, color, symbol, model };
  });
}

async function social(tx: Tx, uid: string, action: string, input: Input) {
  const { lock, get, put, profile, remove } = store(tx);
  if (action === "challenges.list") {
    const rows = await tx`select id,original_fields from cyberrails_game.ranking_cache
      where id like 'challenge:%' and (
        original_fields->'from'->>'stringValue'=${uid} or original_fields->'to'->>'stringValue'=${uid})
      and original_fields->'status'->>'stringValue'='pending'
      and (original_fields->'expires'->>'integerValue')::bigint > ${Date.now()}
      order by (original_fields->'expires'->>'integerValue')::bigint desc limit 30`;
    return rows.map(row => ({ id: row.id, ...unpack(row.original_fields) }));
  }
  if (action === "challenges.send") {
    const to = text(input.to);
    requireThat(to !== uid && !(await get("game_suspensions", to)), 409);
    const id = "challenge:" + uid + ":" + to;
    await lock(id);
    const prior = await get("ranking_cache", id);
    requireThat(!prior || prior.status !== "pending" || prior.expires <= Date.now(), 409, "Já há um desafio pendente para esse amigo.");
    const friendship = await get("friend_requests", [uid, to].sort().join("_")) ??
      await get("friend_requests", [uid, to].sort().reverse().join("_"));
    requireThat(friendship?.status === "accepted" && friendship.members?.includes(uid) && friendship.members?.includes(to), 403);
    await put("ranking_cache", id, { from: uid, to, status: "pending", expires: Date.now() + 7 * 86400000 });
    return { ok: true };
  }
  if (action === "challenges.accept" || action === "challenges.dismiss") {
    const id = text(input.id, 280);
    requireThat(id.startsWith("challenge:"));
    await lock(id);
    const item = await get("ranking_cache", id);
    requireThat(item?.status === "pending" && item.expires > Date.now(), 404);
    if (action === "challenges.accept") {
      requireThat(item.to === uid, 403);
      await social(tx, uid, "invites.send", { to: item.from, code: input.code });
    } else requireThat(item.to === uid || item.from === uid, 403);
    await put("ranking_cache", id, { status: action === "challenges.accept" ? "accepted" : "dismissed" });
    return { ok: true };
  }
  if (action === "social.ensure") {
    const p = await profile(uid);
    const existing = await get("social_profiles", uid);
    for (let n = 0; n < 12; n++) {
      const code =
        existing?.code ??
        "CR" +
          Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => (b % 36).toString(36))
            .join("")
            .toUpperCase();
      await lock("friend:" + code);
      const assigned = await get("friend_codes", code);
      if (assigned && assigned.uid !== uid) {
        requireThat(!existing, 409, "Código de amizade em conflito.");
        continue;
      }
      const data = {
        uid,
        code,
        name: p.display_name,
        skin: p.equipped_skin,
        best: integer(Number(p.best_time_ms)),
      };
      if (!assigned) await put("friend_codes", code, { uid });
      if (!existing || Object.entries(data).some(([k, v]) => existing[k] !== v))
        await put("social_profiles", uid, data);
      return data;
    }
    throw new Fault(409, "Código de amizade indisponível.");
  }
  if (action === "social.get") {
    const target = text(input.uid);
    if (uid !== target) {
      const related = await tx`select 1 from cyberrails_game.friend_requests where
        id=any(${[uid + "_" + target, target + "_" + uid]}::text[]) and
        original_fields->'members'->'arrayValue'->'values' @> ${tx.json([{ stringValue: uid }, { stringValue: target }])}::jsonb`;
      requireThat(related.length, 403);
    }
    const p = await get("social_profiles", target);
    return p && { uid: p.uid, code: p.code, name: p.name, skin: p.skin, best: p.best };
  }
  if (action === "friends.list") {
    const rows = await tx`select id,original_fields from cyberrails_game.friend_requests
      where original_fields->'from'->>'stringValue'=${uid} or original_fields->'to'->>'stringValue'=${uid} order by id`;
    return rows.map((r) => ({ ...unpack(r.original_fields), id: r.id }));
  }
  if (action === "invites.list") {
    const rows =
      await tx`select id,original_fields from cyberrails_game.duel_invites where original_fields->'to'->>'stringValue'=${uid} order by id`;
    return rows.map((r) => {
      const { from, code } = unpack(r.original_fields);
      return { id: r.id, from, code };
    });
  }
  if (action === "invites.dismiss" || action === "friends.answer") {
    const id = text(input.id, 257),
      invite = action === "invites.dismiss";
    await lock("request:" + id);
    const row = await get(invite ? "duel_invites" : "friend_requests", id);
    requireThat(row?.to === uid, 403);
    if (invite) await remove("duel_invites", id);
    else {
      requireThat(row?.status === "pending", 409);
      await put("friend_requests", id, { status: flag(input.accept) ? "accepted" : "declined" });
    }
    return { ok: true };
  }
  requireThat(action === "friends.send" || action === "invites.send", 404);
  const code = text(input.code, 6),
    add = action === "friends.send";
  requireThat(add ? /^CR[A-Z0-9]{4}$/.test(code) : /^\d{4}$/.test(code));
  const to = add ? (await get("friend_codes", code))?.uid : text(input.to);
  requireThat(
    to && to !== uid && !(await get("game_suspensions", to)),
    409,
    "Jogador indisponível.",
  );
  requireThat(
    (await get("social_profiles", uid)) && (await get("social_profiles", to)),
    409,
    "Perfil social indisponível.",
  );
  const members = [uid, to].sort();
  let id = members.join("_");
  await lock("request:" + id);
  let prior = await get("friend_requests", id);
  if (!prior) {
    const reverse = members[1] + "_" + members[0];
    prior = await get("friend_requests", reverse);
    if (prior) id = reverse;
  }
  if (prior) requireThat(prior.members?.includes(uid) && prior.members?.includes(to), 403);
  if (add) {
    requireThat(
      !prior || prior.status === "declined",
      409,
      "Vocês já são amigos ou têm um pedido pendente.",
    );
    await put("friend_requests", id, { from: uid, to, members, status: "pending" });
  } else {
    requireThat(prior?.status === "accepted", 403);
    await put("duel_invites", crypto.randomUUID(), {
      from: uid,
      to,
      code,
      friendship: id,
      createdAt: new Date(),
    });
  }
  return { ok: true };
}

export async function community(tx: Tx, user: Identity, action: string, i: Input) {
  const { get, put, remove, grant, profile, balance, lock } = store(tx);
  const uid = user.uid,
    isOwner = owner(user);
  const suspended = uid && (await get("game_suspensions", uid));
  if (action === "account.suspended" && i.uid === uid) return !!suspended;
  requireThat(!suspended && (uid || guestReads.has(action)), 403);
  if (action.startsWith("online.")) return playersOnline(tx, user, action, i);
  if (action.startsWith("ranked.")) return ranked(tx, uid, action, i);
  if (action.startsWith("progression.")) return progression(tx, uid, action, i);
  if (action === "profile.public" || action === "replay.best" || action.startsWith("profile.visibility.") ||
    action === "suggestion.submit" || action === "owner.suggestions" || action === "owner.suggestion.review")
    return playerCommunity(tx, user, action, i);
  if (action === "ranking.archive" || action === "ranking.yescoin" || action === "run.history") return runArchive(tx, uid, action, i);
  if (action.startsWith("appearance.")) return appearancePresets(tx, uid, action, i);
  if (action === "profile.nickname") return changePlayerName(tx, uid, i);
  if (action.startsWith("owner.") || action === "badges.grant" || action === "admin.suspend")
    requireThat(isOwner, 403);
  if (action.startsWith("admin.") || action === "account.suspended")
    requireThat(isOwner || (await get("user_roles", uid))?.role === "admin", 403);
  if (
    action.startsWith("social.") ||
    action.startsWith("friends.") ||
    action.startsWith("invites.") ||
    action.startsWith("challenges.")
  )
    return social(tx, uid, action, i);
  if (
    action.startsWith("creator.") ||
    ["owner.creators", "owner.creator.manage", "owner.creator.pay", "owner.referrals"].includes(
      action,
    )
  )
    return creator(tx, user, action, i);
  const ok = { ok: true },
    now = new Date();
  const announcements = async (all: boolean) =>
    await tx`select id,title,body,active,created_at from cyberrails_game.announcements
    where (${all} or active) order by created_at desc limit ${all ? null : 3}`;
  switch (action) {
    case "account.suspended":
      return !!(await get("game_suspensions", text(i.uid)));
    case "ranking.repair": {
      const p = await profile(uid);
      if (Number(p.best_time_ms) > 0) {
        const data = {
          display_name: p.display_name,
          best_time_ms: integer(Number(p.best_time_ms)),
          equipped_skin: p.equipped_skin,
        };
        await tx`insert into cyberrails_game.ranking as r ${tx({ uid, ...data, original_fields: tx.json(fields(data)) })}
          on conflict(uid) do update set display_name=excluded.display_name,best_time_ms=excluded.best_time_ms,
          equipped_skin=excluded.equipped_skin,original_fields=r.original_fields || excluded.original_fields
          where r.best_time_ms is null or r.best_time_ms<=excluded.best_time_ms`;
      }
      return ok;
    }
    case "maps.list":
    case "admin.maps": {
      const maps =
        await tx`select id,name,sky_color,fog_color,ground_color,accent_color,train_color,speed_mul,is_free,published,created_at
        from cyberrails_game.maps where (${action === "admin.maps"} or published) order by created_at`;
      const rows = maps.map((m) => ({ ...m, speed_mul: Number(m.speed_mul) }));
      return action === "admin.maps" ? rows : [...rows,
        ...FEATURE_MAPS.filter((m) => !maps.some((row) => row.id === m.id))];
    }
    case "announcements.list":
    case "admin.announcements":
      return announcements(action === "admin.announcements");
    case "live.get": {
      const [row] =
        await tx`select original_fields from cyberrails_game.promoter_live order by (original_fields->'at'->>'timestampValue')::timestamptz desc limit 1`;
      const live = row ? unpack(row.original_fields) : null;
      const event = await get("live_controls", "event");
      return {
        live: live && { name: live.name, message: live.message },
        anime: await get("live_controls", "anime"),
        event: event && { kind: event.kind, at: event.at },
        announcements: await announcements(false),
      };
    }
    case "badges.public":
      return publicBadges(tx, i.uids);
    case "badges.catalog":
      return (await tx`select id,original_fields from cyberrails_game.badge_definitions`).map(
        (r) => ({ ...unpack(r.original_fields), id: r.id }),
      );
    case "badges.grants":
      return (await get("player_badges", text(i.uid)))?.badges ?? [];
    case "owner.star.grant": {
      const target=text(i.uid), id=text(i.id);
      requireThat(["prisma","solar","void"].includes(id));
      const p=await profile(target);
      const owned_stars=[...new Set([...(unpack(p.original_fields).owned_stars??[]),id])];
      await tx`update cyberrails_game.profiles set original_fields=original_fields || ${tx.json(fields({owned_stars}))} where uid=${target}`;
      return ok;
    }
    case "badges.grant":
    case "owner.badge.archive":
    case "owner.badge.save":
    case "owner.badge.delete": {
      const id=text(i.id);
      await lock("definition:"+id);
      const previous=await get("badge_definitions",id);
      let target:string|null=null;
      let operation="archive";
      if(action==="badges.grant"){
        target=text(i.uid);
        const enabled=flag(i.grant);
        requireThat(!enabled||basic.includes(id)||(previous&&!previous.archived));
        await profile(target);
        await grant(target,id,enabled);
        operation=enabled?"grant":"revoke";
      } else {
        requireThat(!basic.includes(id));
        if(action==="owner.badge.save"){
          const symbol=i.symbol??null,model=i.model??null;
          requireThat((symbol===null&&model===null)||
            (typeof symbol==="string"&&["escudo","estrela","raio","coroa","fogo","diamante"].includes(symbol)&&
             typeof model==="string"&&["selo","faixa","contorno"].includes(model)));
          const name=text(i.name,symbol?32:40);
          requireThat(!/[\u0000-\u001f\u007f]/.test(name));
          await put("badge_definitions",id,{name,icon:text(i.icon,16),color:color(i.color),glow:flag(i.glow),symbol,model});
          operation=previous?"edit":"create";
        }else{
          requireThat(previous,404);
          const archived=action==="owner.badge.delete"||flag(i.archived);
          await put("badge_definitions",id,{archived});
          if(!archived)operation="restore";
        }
      }
      // Separate private documents. Only the global settings key is served to players.
      await put("creator_settings","tag-audit:"+crypto.randomUUID(),{actor:uid,target,operation,id,at:now});
      return ok;
    }
    case "promoter.mine":
      return (await get("promoters", uid))?.isAdmin === true;
    case "owner.promoter": {
      const target = text(i.uid),
        enabled = flag(i.enabled);
      await lock("promoter:" + target);
      requireThat(
        (await tx`select uid from cyberrails_game.profiles where uid=${target}`).length,
        409,
      );
      await put("promoters", target, { isAdmin: enabled });
      await grant(target, "divulgador", enabled && flag(i.badge));
      if (!enabled) await remove("promoter_live", target);
      return ok;
    }
    case "promoter.clear":
      await remove("promoter_live", uid);
      return ok;
    case "promoter.code":
    case "promoter.live": {
      await lock("promoter:" + uid);
      requireThat((await get("promoters", uid))?.isAdmin === true, 403);
      if (action === "promoter.code") await createCode(tx, uid, i, true);
      else
        await put("promoter_live", uid, {
          message: text(i.message, 100),
          name: (await profile(uid)).display_name,
          at: now,
        });
      return ok;
    }
    case "owner.audit":
      return (
        await tx`select id,original_fields from cyberrails_game.promoter_code_audit order by (original_fields->'at'->>'timestampValue')::timestamptz desc limit 50`
      ).map((r) => ({ ...unpack(r.original_fields), code: r.id }));
    case "owner.balance":
      requireThat(i.kind === "coins" || i.kind === "tokens");
      await balance(uid, i.kind === "coins" ? 1000 : 10, i.kind === "tokens");
      return ok;
    case "owner.anime":
      requireThat(isAnimeKind(i.kind));
      await put("live_controls", "anime", { kind: i.kind, at: now });
      return ok;
    case "admin.event":
      requireThat(["storm", "shield", "stars"].includes(text(i.kind)));
      await put("live_controls", "event", { kind: i.kind, at: now });
      return ok;
    case "admin.count":
      return (await tx`select count(*)::int as n from cyberrails_game.profiles`)[0].n;
    case "admin.alerts":
      return (
        await tx`select id,original_fields from cyberrails_game.security_alerts order by (original_fields->'created_at'->>'timestampValue')::timestamptz desc limit 50`
      ).map((r) => ({ ...unpack(r.original_fields), id: r.id }));
    case "admin.search": {
      requireThat(typeof i.q === "string" && i.q.length <= 256);
      const q = i.q.trim();
      const rows =
        await tx`select p.uid as id,p.display_name,coalesce(p.email,'') as email,p.coins,p.best_time_ms,p.runs_count,p.owned_skins as skins,b.original_fields
        from cyberrails_game.profiles p left join cyberrails_game.player_badges b on b.id=p.uid
        where strpos(lower(concat_ws(' ',p.uid,p.display_name,p.email)),lower(${q}::text))>0
        order by (p.uid=${q}) desc,(p.display_name=${q}) desc,p.best_time_ms desc,p.uid limit 50`;
      return rows.map(({ original_fields, ...r }) => ({
        ...r,
        coins: Number(r.coins),
        best_time_ms: Number(r.best_time_ms),
        runs_count: Number(r.runs_count),
        badges: unpack(original_fields ?? {}).badges ?? [],
      }));
    }
    case "admin.suspend":
    case "admin.reset":
    case "admin.coins":
    case "admin.skin":
    case "admin.map": {
      const target = text(i.uid);
      requireThat(target !== ownerId || (isOwner && action !== "admin.suspend"), 403);
      if (action === "admin.coins")
        return balance(target, integer(i.amount, Number.MIN_SAFE_INTEGER));
      const p = await profile(target);
      if (action === "admin.skin" || action === "admin.map") {
        const skin = action === "admin.skin",
          field = skin ? "owned_skins" : "owned_maps",
          id = text(skin ? i.skin : i.map);
        requireThat(
          skin
            ? skins.has(id)
            : (await tx`select 1 from cyberrails_game.maps where id=${id}`).length,
        );
        const values = [...new Set<string>([...p[field], id])];
        await tx`update cyberrails_game.profiles set ${tx(field)}=${values},original_fields=original_fields || ${tx.json(fields({ [field]: values }))} where uid=${target}`;
        return ok;
      }
      if (action === "admin.reset")
        await tx`update cyberrails_game.profiles set best_time_ms=0,original_fields=original_fields || ${tx.json(fields({ best_time_ms: 0 }))} where uid=${target}`;
      else if (flag(i.suspended)) await put("game_suspensions", target, { at: now });
      else {
        await remove("game_suspensions", target);
        return ok;
      }
      // Coordinate invalidation with a concurrent snapshot refresh.
      await tx`select pg_advisory_xact_lock(720261225)`;
      await tx`delete from cyberrails_game.ranking where uid=${target}`;
      await tx`delete from cyberrails_game.ranking_cache where id='hybrid_global'`;
      return ok;
    }
    case "admin.codes": {
      const rows =
        await tx`select c.id,c.original_fields,c.active,
          greatest(c.uses,(select count(*) from cyberrails_game.redemptions r where r.code_id=c.id)) as uses,
          c.max_uses,c.expires_at,c.reward_coins,c.reward_tokens,c.reward_skin,c.reward_map,c.reward_skins,c.reward_capes,c.reward_trails
          from cyberrails_game.codes c order by c.original_fields->'created_at'->>'timestampValue' desc`;
      return rows.map(({ original_fields, ...c }) => ({
        ...unpack(original_fields),
        ...c,
        code: c.id,
        uses: Number(c.uses),
        max_uses: c.max_uses == null ? null : Number(c.max_uses),
        reward_coins: Number(c.reward_coins),
        reward_tokens: Number(c.reward_tokens),
        reward_skins: c.reward_skins ?? [],
        reward_capes: c.reward_capes ?? [],
        reward_trails: c.reward_trails ?? [],
      }));
    }
    case "admin.code.create":
      await createCode(tx, uid, i, false);
      return ok;
    case "admin.map.create": {
      requireThat(typeof i.speed_mul === "number" && i.speed_mul >= 0.7 && i.speed_mul <= 1.6);
      const data = {
        name: text(i.name),
        sky_color: color(i.sky_color),
        fog_color: color(i.fog_color),
        ground_color: color(i.ground_color),
        accent_color: color(i.accent_color),
        train_color: color(i.train_color),
        speed_mul: i.speed_mul,
        is_free: flag(i.is_free),
        published: flag(i.published),
        created_at: now,
      };
      await tx`insert into cyberrails_game.maps ${tx({ id: crypto.randomUUID(), ...data, original_fields: tx.json(fields(data)) })}`;
      return ok;
    }
    case "admin.announcement.create": {
      const data = {
        title: text(i.title, 200),
        body: text(i.body, 4000),
        active: true,
        created_at: now,
      };
      await tx`insert into cyberrails_game.announcements ${tx({ id: crypto.randomUUID(), ...data, original_fields: tx.json(fields(data)) })}`;
      return ok;
    }
    case "admin.code.delete":
    case "admin.map.delete":
    case "admin.announcement.delete":
    case "admin.code.active":
    case "admin.map.published":
    case "admin.announcement.active": {
      const id = text(i.id),
        name = action.split(".")[1],
        table = tx("cyberrails_game." + name + "s");
      if (action.endsWith("delete")) {
        if (name === "code") {
          const codeRows = await tx`select active from cyberrails_game.codes where id=${id} for update`;
          const code = codeRows[0];
          const hasRedemptions = (await tx`select 1 from cyberrails_game.redemptions where code_id=${id} limit 1`).length > 0;
          if (hasRedemptions) {
            requireThat(
              !code?.active,
              409,
              "Este código tem resgates. Desative-o para impedir novos usos; ele continuará no histórico.",
            );
            throw new Fault(409, "Este código já está desativado. Como tem resgates, ele permanece no histórico e não pode ser excluído.");
          }
        }
        await tx`delete from ${table} where id=${id}`;
      } else {
        const key = name === "map" ? "published" : "active",
          value = flag(i[key]);
        await tx`update ${table} set ${tx(key)}=${value},original_fields=original_fields || ${tx.json(fields({ [key]: value }))} where id=${id}`;
      }
      return ok;
    }
    default:
      throw new Fault(404, "UNKNOWN_ACTION");
  }
}
