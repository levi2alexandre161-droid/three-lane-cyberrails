-- Read-only candidate list. Keep evidence inside the database session.
with baseline as (
  select d.document_id as uid,
    coalesce((d.payload->'best_time_ms'->>'integerValue')::numeric,
      (d.payload->'best_time_ms'->>'doubleValue')::numeric, 0) as imported_best,
    coalesce((q.payload->'best_time_ms'->>'integerValue')::numeric,
      (q.payload->'best_time_ms'->>'doubleValue')::numeric) as imported_rank,
    d.payload->'best_time_ms' as imported_field
  from cyberrails_import.documents d
  left join cyberrails_import.documents q on q.source_path='ranking/'||d.document_id
  where d.collection_path='profiles'
), evidence as (
  select r.user_id as uid,
    max(r.duration_ms) filter(where d.source_path is null) as recent_best,
    min(r.duration_ms) filter(where d.source_path is null and r.original_fields='{}'::jsonb) as v3_low,
    count(*) filter(where d.source_path is null and r.original_fields='{}'::jsonb) as v3_finished,
    bool_or(d.source_path is not null and r.duration_ms=b.imported_best
      and d.payload->'user_id'->>'stringValue'=r.user_id
      and coalesce((d.payload->'duration_ms'->>'integerValue')::numeric,
        (d.payload->'duration_ms'->>'doubleValue')::numeric)=r.duration_ms
      and coalesce(d.payload->'no_rank'->>'booleanValue','false')='false') as imported_run
  from cyberrails_game.runs r
  join baseline b on b.uid=r.user_id
  left join cyberrails_import.documents d on d.source_path='runs/'||r.id
  where r.finished_at is not null and r.reward>=0 and r.duration_ms>=0
    and r.duration_ms=trunc(r.duration_ms)
    and coalesce(r.original_fields->'no_rank'->>'booleanValue','false')='false'
  group by r.user_id
)
select b.uid,p.best_time_ms as current_best,k.best_time_ms as current_rank,
  b.imported_best,b.imported_rank,e.recent_best,e.v3_low,e.v3_finished,
  greatest(b.imported_best,e.recent_best) as proposed,
  coalesce(e.imported_run,false) as imported_run,
  p.original_fields->'best_time_ms' is not distinct from b.imported_field as original_matches,
  least(b.imported_best,e.v3_low) is not distinct from p.best_time_ms as matches_v3_min,
  s.id is not null as suspended
from baseline b
join cyberrails_game.profiles p on p.uid=b.uid
left join evidence e on e.uid=b.uid
left join cyberrails_game.ranking k on k.uid=b.uid
left join cyberrails_game.game_suspensions s on s.id=b.uid
where p.best_time_ms is distinct from greatest(b.imported_best,e.recent_best)
