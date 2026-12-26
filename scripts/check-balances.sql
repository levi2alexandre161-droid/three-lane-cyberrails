-- Only aggregate counts. No identities, balances, codes or reward amounts leave PostgreSQL.
with original as (
  select document_id as uid, payload,
    coalesce((payload->'coins'->>'integerValue')::numeric,(payload->'coins'->>'doubleValue')::numeric,0) as coins,
    coalesce((payload->'runs_count'->>'integerValue')::numeric,0) as runs,
    coalesce((payload->'christmas_tokens'->>'integerValue')::numeric,0) as tokens,
    coalesce((payload->'best_time_ms'->>'integerValue')::numeric,(payload->'best_time_ms'->>'doubleValue')::numeric,0) as best
  from cyberrails_import.documents where collection_path='profiles'
), recent as (
  select r.* from cyberrails_game.runs r where not exists
      (select 1 from cyberrails_import.documents d where d.source_path='runs/'||r.id)
), earned as (
  select user_id, count(finished_at) as finished, sum(reward) filter(where finished_at is not null) as rewards,
    sum((original_fields->'tokens'->>'integerValue')::numeric) as tokens,
    (array_agg(duration_ms order by finished_at::timestamptz desc,id)
      filter(where finished_at is not null))[1] as last_duration,
    max(duration_ms) filter(where finished_at is not null and coalesce(original_fields->'no_rank'->>'booleanValue','false')='false') as best
  from recent group by user_id
), receipts as (
  select r.*,c.id is null as no_code,p.uid is null as no_profile,
    exists(select 1 from cyberrails_import.documents d where d.source_path='codes/'||r.code_id) as had_code
  from cyberrails_game.redemptions r left join cyberrails_game.codes c on r.code_id=c.id
  left join cyberrails_game.profiles p on p.uid=r.uid
), codes as (
  select c.id,c.uses,c.active,(select count(*) from receipts r where r.code_id=c.id) as receipts,
    coalesce((d.payload->'uses'->>'integerValue')::bigint,0) as previous_uses
  from cyberrails_game.codes c left join cyberrails_import.documents d on d.source_path='codes/'||c.id
)
select
  (select count(*) from recent) as new_runs,
  (select count(*) from recent where finished_at is not null) as finished,
  (select count(*) from recent where finished_at is not null and (duration_ms is null or reward is null)) as incomplete_results,
  count(*) filter(where p.coins is distinct from o.coins) as coins_changed,
  count(*) filter(where p.runs_count is distinct from o.runs) as runs_changed,
  count(*) filter(where p.christmas_tokens is distinct from o.tokens) as tokens_changed,
  count(*) filter(where p.best_time_ms is distinct from o.best) as records_changed,
  count(*) filter(where p.best_time_ms<o.best) as records_lower,
  count(*) filter(where p.coins is distinct from o.coins+coalesce(e.rewards,0)) as coins_unexplained_by_runs,
  count(*) filter(where p.christmas_tokens is distinct from o.tokens+coalesce(e.tokens,0)) as tokens_unexplained_by_runs,
  count(*) filter(where p.runs_count is distinct from o.runs+coalesce(e.finished,0)) as runs_unexplained,
  count(*) filter(where p.best_time_ms is distinct from greatest(o.best,e.best)) as best_unexplained,
  count(*) filter(where p.best_time_ms<>greatest(o.best,e.best) and p.best_time_ms=e.last_duration) as matches_last_instead,
  count(*) filter(where p.best_time_ms<>greatest(o.best,e.best) and p.best_time_ms=e.best) as matches_recent_max_instead,
  count(*) filter(where p.best_time_ms<>greatest(o.best,e.best) and p.best_time_ms=0) as unexpected_zero,
  count(*) filter(where p.best_time_ms<>greatest(o.best,e.best) and p.best_time_ms>0 and
    (p.best_time_ms=floor(greatest(o.best,e.best)/1000) or p.best_time_ms=greatest(o.best,e.best)*1000)) as possible_unit_change,
  count(*) filter(where p.best_time_ms<>greatest(o.best,e.best) and p.best_time_ms>greatest(o.best,e.best)) as unexpected_higher,
  count(*) filter(where p.best_time_ms<o.best and exists(select 1 from cyberrails_game.runs h
    where h.user_id=p.uid and h.duration_ms=o.best and h.finished_at is not null)) as lower_with_historical_run,
  count(*) filter(where p.owned_skins is null or p.owned_maps is null or p.owned_trails is null) as null_inventory,
  count(*) filter(where exists(
    select 1 from unnest(array['owned_skins','owned_maps','owned_trails','owned_capes','owned_holiday_badges']) as k
    cross join lateral jsonb_array_elements(o.payload->k->'arrayValue'->'values') as v
    where not coalesce((to_jsonb(p)->k) ? (v->>'stringValue'),false))) as missing_items,
  (select count(*) from receipts where no_profile) as missing_profiles,
  (select count(*) from receipts where no_code) as missing_codes,
  (select count(*) from receipts where no_code and not had_code) as missing_codes_in_baseline,
  (select count(*) from codes where uses<>previous_uses) as usage_changed,
  (select count(*) from codes where uses<>receipts and active) as active_mismatch,
  (select count(*) from codes where uses<receipts) as fewer_uses_than_receipts,
  (select count(*) from cyberrails_game.profiles) - count(*) as profiles_not_in_baseline
from original o join cyberrails_game.profiles p using(uid)
left join earned e on e.user_id=p.uid;
