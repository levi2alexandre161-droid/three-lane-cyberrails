import { isDeepStrictEqual as equal } from "node:util";

// Identical timestamps alone do not prove equivalent balances. The immutable first
// import is the common ancestor, not a replay queue or a last-writer-wins timestamp.
export function classify(base, source, target) {
  if (equal(source, target)) return source === undefined ? "absentBoth" : "equal";
  if (equal(source, base)) return target === undefined ? "missingTarget" : "targetOnly";
  if (equal(target, base)) return source === undefined ? "missingSource" : "sourceOnly";
  return "conflict";
}
const names = {
  social_profiles: "socialProfiles",
  friend_codes: "friendCodes",
  friend_requests: "friendRequests",
  duel_invites: "duelInvites",
  offline_ranking: "offlineRanking",
};
const tables = [
  "active_christmas_runs",
  "announcements",
  "badge_definitions",
  "badge_display",
  "codes",
  "creator_codes",
  "creator_referrals",
  "creator_settings",
  "creator_stats",
  "duel_invites",
  "friend_codes",
  "friend_requests",
  "game_suspensions",
  "live_controls",
  "maps",
  "offline_ranking",
  "player_badges",
  "profiles",
  "promoter_code_audit",
  "promoter_code_quotas",
  "promoter_live",
  "promoters",
  "ranking",
  "ranking_cache",
  "redemptions",
  "runs",
  "security_alerts",
  "social_profiles",
  "user_roles",
];
export function compare(base, source, target) {
  const counts = {},
    changes = {};
  for (const path of new Set([...base.keys(), ...source.keys(), ...target.keys()])) {
    const state = classify(base.get(path), source.get(path), target.get(path));
    counts[state] = (counts[state] ?? 0) + 1;
    if (state === "equal") continue;
    const name = path.split("/")[0];
    const type =
      path.startsWith("codes/") && path.includes("/redemptions/")
        ? "redemptions"
        : (tables.find((t) => (names[t] ?? t) === name) ?? "other");
    const key = type + "." + state;
    changes[key] = (changes[key] ?? 0) + 1;
  }
  return { counts, changes };
}

export async function audit(client, source) {
  const base = new Map(),
    target = new Map();
  const snapshot = await client.query(
    "select source_path,payload from cyberrails_import.documents",
  );
  for (const r of snapshot.rows) base.set(r.source_path, r.payload);
  if (!base.size || !source.size) throw Error("EMPTY_SNAPSHOT");
  for (const table of tables) {
    const key =
      table === "redemptions"
        ? "code_id,uid"
        : ["ranking", "profiles"].includes(table)
          ? "uid"
          : "id";
    const { rows } = await client.query(
      "select " + key + ",original_fields from cyberrails_game." + table,
    );
    for (const row of rows) {
      const path =
        table === "redemptions"
          ? "codes/" + row.code_id + "/redemptions/" + row.uid
          : (names[table] ?? table) + "/" + (row.uid ?? row.id);
      if (target.has(path) || !row.original_fields) throw Error("INVALID_PROJECTION");
      target.set(path, row.original_fields);
    }
  }
  const { counts, changes } = compare(base, source, target);
  console.log(
    "::notice::Documentos base=" +
      base.size +
      " Firestore=" +
      source.size +
      " Supabase=" +
      target.size,
  );
  console.log("::notice::Diferenças por origem " + JSON.stringify(counts));
  console.log("::notice::Revisão por tabela " + JSON.stringify(changes));
  const {
    rows: [checks],
  } = await client.query(`
    select (select count(*) from cyberrails_game.profiles where
      coins is distinct from coalesce((original_fields->'coins'->>'integerValue')::bigint,0) or
      christmas_tokens is distinct from coalesce((original_fields->'christmas_tokens'->>'integerValue')::bigint,0) or
      runs_count is distinct from coalesce((original_fields->'runs_count'->>'integerValue')::bigint,0) or
      best_time_ms is distinct from coalesce((original_fields->'best_time_ms'->>'integerValue')::numeric,
      (original_fields->'best_time_ms'->>'doubleValue')::numeric,0)) as profile_drift,
    (select count(*) from cyberrails_game.profiles where best_time_ms<>trunc(best_time_ms)) as fractional_records,
    (select count(*) from cyberrails_game.ranking r full join cyberrails_game.profiles p using(uid)
      where coalesce(r.best_time_ms,0)<>coalesce(p.best_time_ms,0) and not exists
      (select 1 from cyberrails_game.game_suspensions s where s.id=p.uid)) as rank_drift,
    (select count(*) from cyberrails_game.runs r left join cyberrails_game.profiles p on p.uid=r.user_id
      where p.uid is null) as orphan_runs,
    (select count(*) from cyberrails_game.codes c where c.uses<>(select count(*) from cyberrails_game.redemptions r where r.code_id=c.id)) as redemption_drift,
    (select count(*) from cyberrails_game.redemptions r left join cyberrails_game.codes c on c.id=r.code_id
      left join cyberrails_game.profiles p on p.uid=r.uid where c.id is null or p.uid is null) as orphan_redemptions`);
  console.log("::notice::Integridade " + JSON.stringify(checks));
  // Even a one-sided change needs review before cutover. Never replay or delete from this job.
  if (Object.keys(changes).length || Object.values(checks).some((n) => Number(n) > 0))
    throw Error("REVIEW_REQUIRED");
}
