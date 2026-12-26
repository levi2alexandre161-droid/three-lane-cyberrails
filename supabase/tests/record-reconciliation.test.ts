import postgres from "npm:postgres@3.4.7";
import { strict as assert } from "node:assert";

Deno.test("recover the reviewed v3 records without changing rewards or inventory", async () => {
  const host = Deno.env.get("TEST_PG_SOCKET");
  assert(host?.startsWith("/"));
  const options = { host, port: 55432, username: Deno.env.get("USER"), prepare: false };
  const database = "records_test_" + crypto.randomUUID().replaceAll("-", "");
  const admin = postgres({ ...options, database: "postgres" });
  const sql = postgres({ ...options, database });
  try {
    await admin`create database ${admin(database)}`;
    await sql.unsafe(`
      create schema cyberrails_game;
      create schema cyberrails_import;
      create table cyberrails_import.documents(
        source_path text primary key, document_id text, collection_path text, payload jsonb
      );
      create table cyberrails_game.profiles(
        uid text primary key, best_time_ms numeric, display_name text, equipped_skin text,
        coins bigint, christmas_tokens bigint, owned_skins text[], owned_maps text[],
        original_fields jsonb
      );
      create table cyberrails_game.ranking(
        uid text primary key, best_time_ms numeric, display_name text, equipped_skin text, original_fields jsonb
      );
      create table cyberrails_game.runs(
        id text primary key, user_id text, duration_ms numeric, finished_at text, reward bigint, original_fields jsonb
      );
      create table cyberrails_game.game_suspensions(id text primary key);
      create table cyberrails_game.ranking_cache(id text primary key,original_fields jsonb);
      insert into cyberrails_game.ranking_cache values ('hybrid_global','{}');
      insert into cyberrails_game.profiles
        select n::text,case when n>6 then 0 else 2000 end,'name','corredor',
          5000+n, 3, array['corredor'], array['map'],
          jsonb_build_object('best_time_ms',jsonb_build_object('integerValue',case when n>6 then '0' else '6000' end),'metadata',42)
        from generate_series(1,8) n;
      insert into cyberrails_game.ranking
        select uid,best_time_ms,display_name,equipped_skin,original_fields from cyberrails_game.profiles where uid::int<=6;
      insert into cyberrails_import.documents
        select 'profiles/'||uid,uid,'profiles',original_fields from cyberrails_game.profiles
        union all select 'ranking/'||uid,uid,'ranking',original_fields from cyberrails_game.ranking;
      insert into cyberrails_import.documents
        select 'runs/history'||uid,'history'||uid,'runs',
          jsonb_build_object('user_id',jsonb_build_object('stringValue',uid),
            'duration_ms',jsonb_build_object('integerValue','6000'))
        from cyberrails_game.profiles where uid::int<=6;
      insert into cyberrails_game.runs
        select 'history'||uid,uid,6000,now()::text,6,'{}'::jsonb
          from cyberrails_game.profiles where uid::int<=6
        union all select 'v3'||uid,uid,2000,now()::text,2,'{}'::jsonb from cyberrails_game.profiles;
      insert into cyberrails_game.runs values
        ('owner-training','7',100000,now()::text,100,'{"no_rank":{"booleanValue":true}}');
    `);
    const [detect, apply] = await Promise.all([
      Deno.readTextFile(new URL("../../scripts/record-reconciliation.sql", import.meta.url)),
      Deno.readTextFile(new URL("../../scripts/apply-record-reconciliation.sql", import.meta.url)),
    ]);
    const repair = "with candidates as (" + detect + ")" + apply;
    const untouched = () => sql`select to_jsonb(p)-'best_time_ms'-'original_fields' ||
      jsonb_build_object('metadata',p.original_fields-'best_time_ms') as preserved
      from cyberrails_game.profiles p order by uid`;
    const before = await untouched();
    assert.deepEqual((await sql.unsafe(repair, [4, 3]))[0], { candidates: 8, profiles: 0, ranking: 0 });
    const history = await sql`select * from cyberrails_game.runs order by id`;
    await sql`insert into cyberrails_game.game_suspensions values ('2')`;
    assert.deepEqual((await sql.unsafe(repair, [8, 6]))[0], { candidates: 8, profiles: 0, ranking: 0 });
    await sql`delete from cyberrails_game.game_suspensions where id='2'`;
    await sql.begin(async tx => {
      assert.deepEqual((await tx.unsafe(repair, [8, 6]))[0], { candidates: 8, profiles: 8, ranking: 8 });
      assert.equal((await tx.unsafe(detect)).length, 0);
      const rows = await tx`select p.best_time_ms as best,p.original_fields->'best_time_ms'->>'integerValue' as mirrored,
        r.best_time_ms as rank,r.original_fields->'best_time_ms'->>'integerValue' as ranking_mirrored
        from cyberrails_game.profiles p join cyberrails_game.ranking r using(uid) order by uid`;
      assert.deepEqual(rows.map(row => row.best), ["6000","6000","6000","6000","6000","6000","2000","2000"]);
      for (const row of rows) assert.equal(new Set(Object.values(row)).size, 1);
    });
    assert.deepEqual(await untouched(), before);
    assert.deepEqual(await sql`select * from cyberrails_game.runs order by id`, history);
    assert.equal((await sql`select * from cyberrails_game.ranking_cache`).length, 0);
    assert.deepEqual((await sql.unsafe(repair, [8, 6]))[0], { candidates: 0, profiles: 0, ranking: 0 });
  } finally {
    await sql.end();
    await admin`drop database if exists ${admin(database)}`;
    await admin.end();
  }
});
