import { fields, owner, requireThat, store, text, unpack, type Identity, type Tx } from "./storage.ts";
import { LONG_REPLAY_PREFIX } from "../_shared/runner/competitive.ts";

const table = "ranking_cache";
const visibilityValues = ["private", "friends", "public"] as const;
type Visibility = (typeof visibilityValues)[number];

async function canRead(tx: Tx, uid: string, target: string, visibility: Visibility) {
  if (uid === target || visibility === "public") return true;
  if (!uid || visibility !== "friends") return false;
  const rows = await tx`select 1 from cyberrails_game.friend_requests
    where id=any(${[uid + "_" + target, target + "_" + uid]}::text[])
    and original_fields->'status'->>'stringValue'='accepted'
    and original_fields->'members'->'arrayValue'->'values' @>
      ${tx.json([{ stringValue: uid }, { stringValue: target }])}::jsonb limit 1`;
  return rows.length > 0;
}

export async function playerCommunity(tx: Tx, user: Identity, action: string, input: Record<string, unknown>) {
  const uid = user.uid;
  const { get, put, profile } = store(tx);

  if (action === "suggestion.submit") {
    requireThat(uid, 403);
    const message = text(input.message, 500).normalize("NFC");
    requireThat(message.length >= 15 && !/[\p{Cc}\p{Cf}]/u.test(message.replace(/\r?\n/g, "")), 400,
      "Escreva uma sugestão de 15 a 500 caracteres.");
    await profile(uid);
    const day = new Date().toISOString().slice(0, 10);
    const prefix = "suggestion:" + day + ":" + uid + ":";
    const [row] = await tx`select count(*) as count from cyberrails_game.ranking_cache where starts_with(id, ${prefix})`;
    requireThat(Number(row.count) < 2, 409, "Você pode enviar duas sugestões por dia.");
    const id = prefix + crypto.randomUUID();
    await put(table, id, { message, uid, at: new Date().toISOString(), reviewed: false });
    return { ok: true };
  }
  if (action === "owner.suggestions" || action === "owner.suggestion.review") {
    requireThat(owner(user), 403);
    if (action === "owner.suggestion.review") {
      const id = text(input.id, 230);
      requireThat(id.startsWith("suggestion:") && await get(table, id), 404);
      await put(table, id, { reviewed: true });
      return { ok: true };
    }
    const rows = await tx`select id,original_fields from cyberrails_game.ranking_cache
      where id like 'suggestion:%' and original_fields->'reviewed'->>'booleanValue'='false'
      order by id desc limit 50`;
    return rows.map(row => ({ id: row.id, ...unpack(row.original_fields) }));
  }
  if (action === "profile.visibility.get" || action === "profile.visibility.set") {
    requireThat(uid, 403);
    const row = await profile(uid);
    const config = unpack(row.original_fields);
    if (action === "profile.visibility.get") return {
      profile: config.public_visibility ?? "private", ghost: config.ghost_visibility ?? "private",
    };
    const publicProfile = input.profile as Visibility;
    const ghost = input.ghost as Visibility;
    requireThat(visibilityValues.includes(publicProfile) && (ghost === "private" || ghost === "friends"));
    await tx`update cyberrails_game.profiles set original_fields=original_fields || ${tx.json(fields({
      public_visibility: publicProfile, ghost_visibility: ghost,
    }))} where uid=${uid}`;
    return { profile: publicProfile, ghost };
  }
  requireThat(action === "profile.public" || action === "replay.best", 404);
  let target: string;
  if (action === "replay.best" && input.code !== undefined) {
    const code = text(input.code, 8).replace(/^#/, "").toUpperCase();
    requireThat(/^CR[A-Z0-9]{4}$/.test(code));
    target = (await get("friend_codes", code))?.uid;
  } else target = input.uid === undefined ? uid : text(input.uid);
  requireThat(target && !(await get("game_suspensions", target)), 404, "Jogador indisponível.");
  const [row] = await tx`select display_name, best_time_ms, equipped_skin, original_fields from cyberrails_game.profiles where uid=${target}`;
  requireThat(row, 404, "Jogador indisponível.");
  const config = unpack(row.original_fields);
  const visibility = action === "profile.public" ? config.public_visibility : config.ghost_visibility;
  requireThat(await canRead(tx, uid, target, visibility ?? "private"), 403);
  if (action === "profile.public") return {
    uid: target, name: row.display_name, best: Number(row.best_time_ms), skin: row.equipped_skin,
    points: config.competitive?.points ?? 0,
  };
  const previous = await get(table, "replay:best:" + target);
  const current = input.courseVersion === 2 ? await get(table, "replay:best:v2:" + target) : null;
  const compatible = current && current.ticks >= (previous?.ticks ?? 0) ? current : previous;
  const extended = input.courseVersion === 2 && input.longRuns === true ? await get(table, LONG_REPLAY_PREFIX + target) : null;
  const entry = extended && extended.ticks >= (compatible?.ticks ?? 0) ? extended : compatible;
  requireThat(entry?.version === 1, 404, "Ainda não há uma repetição gravada.");
  return { seed: entry.seed, ticks: entry.ticks, moves: entry.moves, courseVersion: entry.courseVersion ?? 1,
    name: row.display_name, skin: row.equipped_skin, ...(entry.limitTicks ? { limitTicks: entry.limitTicks } : {}) };
}
