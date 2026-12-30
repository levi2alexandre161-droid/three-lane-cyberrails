import { requireThat, store, text, type Tx } from "./storage.ts";
import { isFeatureMap } from "./maps.ts";

const defaultMap = "00000000-0000-0000-0000-000000000001";
const cacheMs = 5 * 60 * 1000;
export const yesCoinRankingKey = "leaderboard:yescoin";

export function weekStart(now: Date) {
  const date = new Date(now);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString();
}

export async function runArchive(tx: Tx, uid: string, action: string, input: Record<string, unknown>) {
  if (action === "run.history") {
    requireThat(uid && Object.keys(input).length === 0, 403);
    return await tx`select id, duration_ms, finished_at, reward,
      original_fields->'run_map'->>'stringValue' as map_id,
      original_fields->'course_version'->>'integerValue' as course_version
      from cyberrails_game.runs where user_id=${uid} and finished_at is not null and duration_ms > 0
        and (original_fields->'run_mode'->>'stringValue') is distinct from 'yescoin'
      order by duration_ms desc, finished_at desc, id limit 20`;
  }

  if (action === "ranking.yescoin") {
    requireThat(Object.keys(input).length === 0);
    const key = yesCoinRankingKey;
    const { get, put, lock } = store(tx);
    const cached = await get("ranking_cache", key);
    if (cached && cached.expires > Date.now()) return cached.rows;
    await lock(key);
    const refreshed = await get("ranking_cache", key);
    if (refreshed && refreshed.expires > Date.now()) return refreshed.rows;
    const rows = await tx`
      select p.uid as id, p.display_name, (p.original_fields->'yescoin_best'->>'integerValue')::bigint as coins_collected,
        p.original_fields->'yescoin_best_course_version'->>'integerValue' as course_version
      from cyberrails_game.profiles p
      where p.original_fields ? 'yescoin_best'
        and not exists(select 1 from cyberrails_game.game_suspensions s where s.id = p.uid)
      order by coins_collected desc, p.uid asc limit 100`;
    const ranked = rows.map((row, index) => ({
      id: row.id, display_name: row.display_name, coins_collected: Number(row.coins_collected), position: index + 1,
      course_version: row.course_version == null ? null : Number(row.course_version),
    }));
    await put("ranking_cache", key, { expires: Date.now() + cacheMs, rows: ranked });
    return ranked;
  }

  requireThat(Object.keys(input).every(key => key === "period" || key === "map"));
  const period = input.period;
  requireThat(period === "week" || period === "map");
  const map = period === "map" ? text(input.map) : null;
  if (map && map !== defaultMap && !isFeatureMap(map)) {
    requireThat((await tx`select id from cyberrails_game.maps where id=${map} and published`).length);
  }
  const now = new Date();
  const since = period === "week" ? weekStart(now) : null;
  const key = "run-archive:" + (since ? "week" : map);
  const { get, put } = store(tx);
  const cached = await get("ranking_cache", key);
  if (cached?.since === since && cached.expires > now.getTime()) return cached.rows;
  await store(tx).lock(key);
  const refreshed = await get("ranking_cache", key);
  if (refreshed?.since === since && refreshed.expires > now.getTime()) return refreshed.rows;

  const rows = await tx`
    select r.user_id as id, p.display_name, max(r.duration_ms) as best_time_ms
    from cyberrails_game.runs r join cyberrails_game.profiles p on p.uid=r.user_id
    where r.finished_at is not null and r.duration_ms > 0
      and coalesce(r.original_fields->'no_rank'->>'booleanValue', 'false') <> 'true'
      and coalesce(r.original_fields->'run_mode'->>'stringValue', '') not in ('duel', 'yescoin')
      and (${since}::text is null or r.finished_at >= ${since})
      and (${map}::text is null or r.original_fields->'run_map'->>'stringValue' = ${map})
      and not exists(select 1 from cyberrails_game.game_suspensions s where s.id=r.user_id)
    group by r.user_id,p.display_name
    order by max(r.duration_ms) desc, r.user_id limit 100`;
  const ranked = rows.map((row, index) => ({
    id: row.id, display_name: row.display_name, best_time_ms: Number(row.best_time_ms), position: index + 1,
  }));
  await put("ranking_cache", key, { since, expires: now.getTime() + cacheMs, rows: ranked });
  return ranked;
}
