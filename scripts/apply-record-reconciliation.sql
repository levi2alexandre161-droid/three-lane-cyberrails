-- Append to WITH candidates AS (<record-reconciliation.sql>) inside a transaction.
-- Bind the reviewed total and the reviewed historical count as $1 and $2.
-- The v3 signature and evidence are required again at execution.
, ready as (
  select count(*)=$1::int and count(*) filter(where historical)=$2::int as ok
  from (
    select *,
      current_best<imported_best and imported_rank=imported_best and imported_run as historical
    from candidates
    where proposed>current_best and proposed=trunc(proposed)
      and original_matches and matches_v3_min and v3_finished>0
      and coalesce(current_rank,0)=current_best and not suspended
      and ((current_best<imported_best and imported_rank=imported_best and imported_run)
        or (current_best=0 and imported_best=0 and recent_best>0))
  ) as verified
  having (select count(*) from candidates)=$1::int
), updated as (
  update cyberrails_game.profiles p
  set best_time_ms=c.proposed,
    original_fields=coalesce(p.original_fields,'{}'::jsonb) ||
      jsonb_build_object('best_time_ms', jsonb_build_object('integerValue', trunc(c.proposed)::text))
  from candidates c, ready
  where ready.ok and p.uid=c.uid and p.best_time_ms=c.current_best and c.proposed>p.best_time_ms
  returning p.uid,p.display_name,p.best_time_ms,p.equipped_skin
), ranked as (
  insert into cyberrails_game.ranking as r (uid,display_name,best_time_ms,equipped_skin,original_fields)
  select uid,display_name,best_time_ms,equipped_skin,jsonb_build_object(
    'display_name',jsonb_build_object('stringValue',display_name),
    'equipped_skin',jsonb_build_object('stringValue',equipped_skin),
    'best_time_ms',jsonb_build_object('integerValue',trunc(best_time_ms)::text))
  from updated
  on conflict(uid) do update
    set best_time_ms=excluded.best_time_ms,
      original_fields=coalesce(r.original_fields,'{}'::jsonb) ||
        jsonb_build_object('best_time_ms',excluded.original_fields->'best_time_ms')
    where coalesce(r.best_time_ms,0)<excluded.best_time_ms
  returning uid
), invalidated as (
  delete from cyberrails_game.ranking_cache
  where id='hybrid_global' and (select count(*) from ranked)=$1::int
)
select (select count(*)::int from candidates) as candidates,
  (select count(*)::int from updated) as profiles,
  (select count(*)::int from ranked) as ranking
