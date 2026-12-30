// Disposable local PostgreSQL only. Never connect to the application database.
import postgres from "npm:postgres@3.4.7";
import { strict as assert } from "node:assert";
import { handler } from "../functions/cyberrails-api/index.ts";
import { botTick, encodeMove, ENDURANCE_BOT_VERSION, LEGACY_SKILLED_BOT_VERSION, rankIndex, RANKED_HZ, RANKED_LIMIT, rankedLimit, recordedMove, selectEnduranceRival, SKILLED_BOT_VERSION, tickRanked, type BotDifficulty } from "../functions/_shared/runner/competitive.ts";
import { createSim } from "../functions/_shared/runner/sim.ts";
import { createYesCoinSim, YesCoinRecorder, yesCoinMs } from "../functions/_shared/runner/yescoin.ts";
import { BALANCED_SOLO_COURSE_VERSION, EXPANDED_SOLO_COURSE_VERSION, MIXED_SOLO_COURSE_VERSION, SOLO_COURSE_VERSION, SPACED_SOLO_COURSE_VERSION, type CourseVersion, type SoloCourseVersion } from "../functions/_shared/runner/course.ts";
import { fields, ownerId } from "../functions/cyberrails-api/storage.ts";
import { settleHybrid } from "../../firebase/functions/hybrid-settlement.js";

Deno.test(
  "Edge + PostgreSQL: identity, permissions, social, inventory, rewards and X1",
  async () => {
    const host = Deno.env.get("TEST_PG_SOCKET");
    assert(host?.startsWith("/"));
    const options = { host, port: 55432, username: Deno.env.get("USER"), max: 4, prepare: false };
    const db = "hybrid_test_" + crypto.randomUUID().replaceAll("-", "");
    const admin = postgres({ ...options, database: "postgres" });
    const sql = postgres({ ...options, database: db });
    try {
      await admin`create database ${admin(db)}`;
      await sql`create schema cyberrails_game`;
      for (const name of [
        "offline_ranking",
        "game_suspensions",
        "user_roles",
        "player_badges",
        "badge_definitions",
        "badge_display",
        "live_controls",
        "creator_codes",
        "creator_referrals",
        "creator_settings",
        "creator_stats",
        "security_alerts",
        "promoters",
        "promoter_code_quotas",
        "promoter_code_audit",
        "promoter_live",
        "friend_codes",
        "social_profiles",
        "friend_requests",
        "duel_invites",
        "ranking_cache",
        "active_christmas_runs",
      ]) {
        await sql`create table ${sql("cyberrails_game." + name)}(id text primary key,original_fields jsonb not null)`;
      }
      await sql`create table cyberrails_game.profiles(uid text primary key,display_name text,email text,coins bigint,best_time_ms numeric,runs_count bigint,
      owned_skins text[],owned_maps text[],owned_capes text[],owned_trails text[],owned_holiday_badges text[],
      equipped_skin text,equipped_map text,equipped_trail text,equipped_cape text,equipped_badge text,christmas_tokens bigint,created_at text,original_fields jsonb)`;
      await sql`create table cyberrails_game.ranking(uid text primary key,display_name text,best_time_ms numeric,equipped_skin text,original_fields jsonb)`;
      await sql`create table cyberrails_game.runs(id text primary key,user_id text,started_at text,finished_at text,duration_ms numeric,reward bigint,original_fields jsonb)`;
      await sql`create table cyberrails_game.codes(id text primary key,active boolean,uses bigint,max_uses bigint,expires_at text,created_at text,created_by text,
      reward_coins bigint,reward_tokens bigint,reward_skin text,reward_map text,reward_skins text[],reward_capes text[],reward_trails text[],original_fields jsonb)`;
      await sql`create table cyberrails_game.redemptions(code_id text,uid text,redeemed_at text,original_fields jsonb,primary key(code_id,uid))`;
      await sql`create table cyberrails_game.maps(id text primary key,name text,sky_color text,fog_color text,ground_color text,accent_color text,train_color text,
        speed_mul numeric,is_free boolean,published boolean,created_at text,original_fields jsonb)`;
      await sql`create table cyberrails_game.announcements(id text primary key,title text,body text,active boolean,created_at text,original_fields jsonb)`;

      await sql`create schema cyberrails_import`;
      await sql`create table cyberrails_import.documents(source_path text primary key,collection_path text,document_id text,payload jsonb)`;
      const invalid = await handler(sql)(
        new Request("http://localhost", {
          method: "POST",
          headers: { Authorization: "Bearer malformed" },
          body: JSON.stringify({ action: "session.check" }),
        }),
      );
      assert.equal(invalid.status, 401);
      let pauseNewRuns = false;
      const api = handler(sql, async (req) => {
        const uid = req.headers.get("authorization")?.slice(7);
        if (!uid) throw new Error();
        return {
          uid,
          displayName: uid,
          email: uid === ownerId ? "levi2alexandre161@gmail.com" : uid + "@example.test",
          emailVerified: true,
        };
      }, () => pauseNewRuns);
      async function call(uid: string, action: string, input = {}, status = 200) {
        const res = await api(
          new Request("http://localhost", {
            method: "POST",
            headers: uid ? { Authorization: "Bearer " + uid } : {},
            body: JSON.stringify({ action, input }),
          }),
        );
        const data = await res.json();
        assert.equal(res.status, status, action + " " + res.status + " " + JSON.stringify(data));
        return data;
      }
      const own = (action: string, input = {}) => call(ownerId, action, input);
      await call("", "profile.get", {}, 401);
      await call("a", "admin.count", {}, 403);
      await sql`insert into cyberrails_game.redemptions(code_id,uid,original_fields) values('HISTORIC','a','{}')`;
      await call(
        ownerId,
        "admin.code.create",
        { code: "HISTORIC", reward_coins: 1, max_uses: 1 },
        409,
      );
      await call("a", "owner.balance", { kind: "coins" }, 403);
      await call("a", "profile.ensure", { uid: "b" }, 400);
      await call("a", "unknown", {}, 404);
      for (const uid of ["a", "b", ownerId]) await call(uid, "profile.ensure");
      assert.equal(await own("admin.count"), 3);
      await call("a", "appearance.save", { slot: 1, name: "Corrida" });
      assert.deepEqual(await call("a", "appearance.list"), [{
        id: 1, name: "Corrida", gear: { skin: "corredor", cape: null, trail: null, star: null },
      }]);
      assert.deepEqual(await call("b", "appearance.list"), []);
      await call("b", "appearance.apply", { slot: 1 }, 404);
      await call("a", "inventory.equip", { kind: "trail", id: "money" });
      await call("a", "appearance.apply", { slot: 1 });
      assert.equal((await call("a", "profile.get")).equipped_trail, null);
      await call("a", "appearance.delete", { slot: 1 });
      await call("a", "profile.nickname", { name: "Admin Oficial" }, 400);
      await call("a", "profile.nickname", { name: "Corredor A" });
      await call("a", "profile.nickname", { name: "Corredor Novo" }, 409);
      await call("b", "profile.nickname", { name: "corredor a" }, 409);
      assert.equal((await call("a", "profile.get")).display_name, "Corredor A");
      // Isolate this fixture's dates from the existing competitive and reward assertions.
      const archiveMap = "00000000-0000-0000-0000-000000000001";
      const started = await call("a", "run.start", { mode: "solo" });
      const now = new Date().toISOString();
      await sql`update cyberrails_game.runs set started_at=${new Date(Date.now() - 30000).toISOString()} where id=${started.id}`;
      await call("a", "run.finish", { runId: started.id, ms: 20000 });
      await sql`insert into cyberrails_game.runs(id,user_id,finished_at,duration_ms,reward,original_fields)
        values ('archive-creator','b',${now},90000,0,${sql.json(fields({ run_map: archiveMap, no_rank: true }))}),
               ('archive-duel','b',${now},80000,0,${sql.json(fields({ run_map: archiveMap, run_mode: "duel" }))})`;
      assert.equal((await call("a", "run.history"))[0].map_id, archiveMap);
      assert.deepEqual((await call("", "ranking.archive", { period: "map", map: archiveMap })).map((row: { id: string }) => row.id), ["a"]);
      assert.deepEqual((await call("", "ranking.archive", { period: "week" })).map((row: { id: string }) => row.id), ["a"]);
      await sql`delete from cyberrails_game.runs where id in (${started.id},'archive-creator','archive-duel')`;
      await sql`delete from cyberrails_game.ranking where uid='a'`;
      await sql`delete from cyberrails_game.ranking_cache where id like 'run-archive:%'`;
      await sql`update cyberrails_game.profiles set display_name='a', coins=0, runs_count=0, best_time_ms=0,
        original_fields=original_fields - 'nickname_changed_at' - 'appearance_presets' || ${sql.json(fields({
          display_name: "a", coins: 0, runs_count: 0, best_time_ms: 0, last_run: null,
        }))} where uid='a'`;
      await call("a", "owner.anime", { kind: "dragon" }, 403);
      await own("owner.anime", { kind: "dragon" });
      assert.equal((await call("", "live.get")).anime.kind, "dragon");
      await own("owner.anime", { kind: "invalid" }).then(
        () => assert.fail("invalid event was accepted"),
        (error: Error) => assert.match(error.message, /400/),
      );

      // Only the disposable database moves the server's admission clock and seeds.
      async function readyMatch(id: string) {
        const patch = fields({ starts: Date.now() - 95000, expires: Date.now() + 45000, seed: 1 });
        await sql`update cyberrails_game.ranking_cache set original_fields=original_fields || ${sql.json(patch)}
          where id=${"competitive:match:" + id}`;
      }
      function trace(play: boolean, track: CourseVersion = 1, bot: BotDifficulty = "hard", version = 1, seed = 1) {
        const sim = createSim(seed, 1, track);
        const limit = rankedLimit(bot, version);
        let moves = "";
        let ticks = 0;
        while (!sim.dead && ticks < limit) {
          if (play) {
            const move = botTick(sim, bot, ticks, version);
            if (move) moves += encodeMove(ticks, move);
          } else tickRanked(sim);
          ticks++;
        }
        return { moves, ticks };
      }
      const idle = trace(false), skilled = trace(true);
      assert.ok(idle.ticks < skilled.ticks);
      for (const mode of ["easy", "medium", "hard"]) {
        const { match } = await call("a", "ranked.start", { mode, botVersion: 2 });
        assert.equal(match.botVersion, 2);
        await call("a", "ranked.submit", { id: match.id, ...idle }, 409);
        await readyMatch(match.id);
        await call("b", "ranked.submit", { id: match.id, ...idle }, 404);
        await call("a", "ranked.submit", { id: match.id, ticks: 1, moves: "" }, 400);
        const { match: done } = await call("a", "ranked.submit", {
          id: match.id, ...(mode === "medium" ? skilled : idle),
        });
        assert.equal(done.result.delta, mode === "medium" ? 25 : mode === "hard" ? -25 : 0);
        if (mode === "medium") assert.equal((await call("a", "ranked.profile")).points, 25);
        assert.deepEqual((await call("a", "ranked.submit", { id: match.id, ...idle })).match.result, done.result);
      }
      assert.equal((await call("a", "ranked.profile")).points, 0);
      assert.deepEqual((await call("a", "ranked.profile")).online, { wins: 0, draws: 0, losses: 0 });
      await sql`update cyberrails_game.profiles set original_fields=original_fields || ${sql.json(fields({
        competitive: { points: 900, day: "", attempts: 0,
          online: { wins: 0, losses: 0, draws: 0 }, ai: { wins: 0, losses: 0, draws: 0 } },
      }))} where uid in ('a','b')`;
      assert.equal((await call("a", "ranked.start", { mode: "online" })).queued, true);
      await call("a", "ranked.cancel");
      assert.equal((await call("a", "ranked.queue")).queued, false);
      assert.equal((await call("a", "ranked.start", { mode: "online" })).queued, true);
      const { match: onlineMatch } = await call("b", "ranked.start", { mode: "online" });
      assert.equal((await call("a", "ranked.status")).match.id, onlineMatch.id);
      await readyMatch(onlineMatch.id);
      assert.equal((await call("a", "ranked.submit", { id: onlineMatch.id, ...skilled })).match.result, null);
      const loss = (await call("b", "ranked.submit", { id: onlineMatch.id, ...idle })).match.result;
      assert.equal(loss.delta, -80);
      const win = (await call("a", "ranked.status", { id: onlineMatch.id })).match.result;
      assert.deepEqual(win, { outcome: "win", points: 1100, delta: 200 });
      assert.equal(rankIndex(win.points), 1);
      await call("a", "profile.ensure");
      assert.equal((await call("a", "ranked.profile")).points, 1100);
      assert.equal((await call("a", "ranked.start", { mode: "online" })).queued, true);
      const { match: tie } = await call(ownerId, "ranked.start", { mode: "online" });
      await readyMatch(tie.id);
      await call("a", "ranked.submit", { id: tie.id, ...idle });
      assert.equal((await call(ownerId, "ranked.submit", { id: tie.id, ...idle })).match.result.outcome, "draw");
      assert.equal((await call("a", "ranked.profile")).points, 1100);
      const stage = await call("a", "progression.get");
      assert.ok(stage.rewards.find((item: { id: string }) => item.id === "distance-2000").value > 0);
      assert.equal(stage.seasonPoints, 200);
      await call("a", "progression.claim", { id: "days-5" }, 409);
      await call("a", "progression.goal", { seconds: 75 });
      assert.equal((await call("a", "progression.get")).goal, 75);
      await call("", "profile.public", { uid: "a" }, 403);
      await call("b", "replay.best", { uid: "a" }, 403);
      assert.equal((await call("a", "replay.best")).ticks, skilled.ticks);
      await call("a", "profile.visibility.set", { profile: "public", ghost: "friends" });
      assert.equal((await call("", "profile.public", { uid: "a" })).points, 1100);
      await call("b", "replay.best", { uid: "a" }, 403);
      const sessionA = crypto.randomUUID(), tabA = crypto.randomUUID(), sessionB = crypto.randomUUID();
      const syncA = { session: sessionA, status: "lobby" }, syncB = { session: sessionB, status: "lobby" };
      await call("", "online.directory", {}, 401);
      await call("", "online.count", {}, 401);
      await call("a", "online.count", {}, 403);
      await call("a", "online.directory", {}, 403);
      assert.deepEqual(await call("a", "online.sync", syncA), { invites: [] });
      assert.deepEqual(await own("online.count"), { total: 1 });
      await call("a", "online.sync", { session: tabA, status: "solo" });
      assert.deepEqual(await own("online.count"), { total: 1 });
      await call("b", "online.sync", syncB);
      assert.deepEqual(await own("online.count"), { total: 2 });
      assert.deepEqual((await own("online.directory")).players.map((p: { uid: string }) => p.uid), ["a"]);
      assert.equal((await own("online.directory", { search: "A" })).players[0].points, 1100);
      await call("a", "online.invite", { other: "b", kind: "duel" }, 409);
      await call("b", "profile.visibility.set", { profile: "public", ghost: "private" });
      await call("b", "online.block", { other: "a", enabled: true });
      assert.equal((await call("b", "online.blocks"))[0].uid, "a");
      await call("a", "online.invite", { other: "b", kind: "duel" }, 409);
      await call("b", "online.block", { other: "a", enabled: false });
      assert.deepEqual(await call("b", "online.blocks"), []);
      await call("a", "online.sync", syncA);
      const duelInvite = { other: "b", kind: "duel" };
      const onlineIn = (other: string, me: string) => "online:in:" + me + ":" + other;
      const onlineOut = (from: string, to: string) => "online:out:" + from + ":" + to;
      const resetPair = () => sql`update cyberrails_game.ranking_cache set original_fields =
        original_fields || ${sql.json(fields({ at: Date.now() - 50_000, expires: Date.now() - 1 }))}
        where id=any(${[onlineIn("a","b"),onlineOut("a","b")]}::text[])`;
      await call("a", "online.invite", duelInvite);
      await call("a", "online.invite", duelInvite, 409);
      const first = (await call("b", "online.sync", syncB)).invites[0];
      assert.equal(first.from, "a");
      await call(ownerId, "online.answer", { other: "a", id: first.id, accept: true }, 409);
      await call("b", "online.answer", { other: "a", id: first.id, accept: false });
      assert.equal((await call("a", "online.sync", syncA)).invites.length, 0);
      await resetPair();
      await call("a", "online.invite", duelInvite);
      const second = (await call("b", "online.sync", syncB)).invites[0];
      await call("a", "online.cancel", { other: "b", id: second.id });
      await call("b", "online.answer", { other: "a", id: second.id, accept: true, room: "1342" }, 409);
      await resetPair();
      await call("a", "online.invite", duelInvite);
      const third = (await call("b", "online.sync", syncB)).invites[0];
      await call("b", "online.answer", { other: "a", id: third.id, accept: true, room: "1342" });
      assert.equal((await call("a", "online.sync", syncA)).invites[0].room, "1342");
      await resetPair();
      await call("a", "online.invite", { other: "b", kind: "ranked" });
      const directInvite = (await call("b", "online.sync", syncB)).invites[0];
      const { match: direct } = await call("b", "online.answer", { other: "a", id: directInvite.id, accept: true });
      assert.equal((await call("a", "ranked.status")).match.direct, true);
      await readyMatch(direct);
      await call("a", "ranked.submit", { id: direct, ticks: 1, moves: "" }, 400);
      await call("a", "ranked.submit", { id: direct, ...skilled });
      await call("b", "ranked.submit", { id: direct, ...idle });
      assert.deepEqual((await call("a", "ranked.submit", { id: direct, ...skilled })).match.result,
        { outcome: "win", points: 1100, delta: 0 });
      assert.equal((await call("a", "progression.get")).seasonPoints, 200);
      assert.equal((await call("a", "ranked.profile")).online.wins, 1);
      await call("a", "online.leave", { session: tabA });
      assert.deepEqual(await own("online.count"), { total: 2 });
      await call("a", "online.leave", { session: sessionA });
      assert.deepEqual(await own("online.count"), { total: 1 });
      await sql`update cyberrails_game.ranking_cache set original_fields =
        original_fields || ${sql.json(fields({ expires: Date.now() - 1 }))} where id='online:presence:b'`;
      assert.deepEqual(await own("online.count"), { total: 0 });
      assert.deepEqual((await own("online.directory")).players, []);
      await call("b", "profile.visibility.set", { profile: "private", ghost: "private" });
      await call("a", "suggestion.submit", { message: "Sugestão de teste para a pista." });
      await call("b", "owner.suggestions", {}, 403);
      const suggestions = await own("owner.suggestions");
      assert.equal(suggestions[0].message, "Sugestão de teste para a pista.");
      await own("owner.suggestion.review", { id: suggestions[0].id });
      assert.deepEqual(await own("owner.suggestions"), []);

      for (let n = 1; n <= 3; n++) {
        const { match } = await call("a", "ranked.start", { mode: "tournament" });
        await readyMatch(match.id);
        const result = await call("a", "ranked.submit", { id: match.id, ...idle });
        assert.equal(result.match.result.tournamentTicks, idle.ticks);
        assert.equal(result.match.result.points, 1100);
      }
      await call("a", "ranked.start", { mode: "tournament" }, 409);
      const tournament = await call("a", "ranked.tournament");
      assert.equal(tournament.attempts, 3);
      assert.equal(tournament.board[0].ticks, idle.ticks);

      await sql`insert into cyberrails_import.documents select 'profiles/'||uid,'profiles',uid,original_fields from cyberrails_game.profiles`;
      const report = await Deno.readTextFile(
        new URL("../../scripts/check-balances.sql", import.meta.url),
      );
      assert.equal(Number((await sql.unsafe(report))[0].runs_unexplained), 0);
      assert.equal((await own("account.permissions")).admin, true);
      await sql`insert into cyberrails_game.user_roles(id,original_fields)
        values('a','{"role":{"stringValue":"admin"}}')`;
      assert.deepEqual(await call("a", "session.check"), { uid: "a", authenticated: true, suspended: false });
      assert.equal((await call("a", "account.permissions")).admin, true);
      assert.equal((await call("a", "profile.get")).profile.uid, "a");
      const tag={id:"custom",name:"Aurora",symbol:"raio",model:"faixa",icon:"⚡",color:"#aaaaff",glow:true};
      for(const person of ["a","b"])for(const action of ["owner.badge.save","owner.badge.archive","badges.grant","owner.star.grant"])await call(person,action,tag,403);
      await call(ownerId,"owner.badge.save",{...tag,model:"bad"},400);
      await own("owner.badge.save",tag);
      await own("badges.grant",{uid:"b",id:tag.id,grant:true});
      await call("b","inventory.equip",{kind:"badge",id:tag.id});
      assert.deepEqual(await call("", "badges.public",{uids:["b"]}),[tag]);
      await own("owner.badge.archive",{id:tag.id,archived:true});
      assert.deepEqual(await call("", "badges.public",{uids:["b"]}),[null]);
      await call("b","inventory.equip",{kind:"badge",id:tag.id},409);
      await own("owner.badge.archive",{id:tag.id,archived:false});
      await own("badges.grant",{uid:"b",id:tag.id,grant:false});
      assert.deepEqual(await call("", "badges.public",{uids:["b"]}),[null]);
      assert.equal((await sql`select id from cyberrails_game.creator_settings where id like 'tag-audit:%'`).length,5);
      const star={kind:"star",id:"solar"};
      await call("b","inventory.equip",star,409);
      await own("owner.star.grant",{uid:"b",id:"solar"});
      await call("b","inventory.equip",star);
      assert.equal((await call("b","profile.get")).equipped_star,"solar");
      await call("b","inventory.equip",{kind:"star",id:null});
      assert.equal((await call("b","profile.get")).equipped_star,null);
      await sql`delete from cyberrails_game.user_roles where id='a'`;
      await own("admin.coins", { uid: "a", amount: 50000 });
      await call("a", "profile.ensure");
      assert.equal((await call("a", "profile.get")).coins, 50000);
      await call("a", "shop.purchase", { kind: "skin", id: "ben-10" }, 409);
      await call("a", "shop.purchase", { kind: "skin", id: "kage", price: 0 }, 400);
      await call("a", "shop.purchase", { kind: "skin", id: "kage" });
      await call("a", "shop.purchase", { kind: "skin", id: "kage" }, 409);
      await call("a", "inventory.equip", { kind: "trail", id: "money" });
      await call("a", "inventory.equip", { kind: "badge", id: "dono" }, 409);
      await own("badges.grant", { uid: "a", id: "verified", grant: true });
      await call("a", "inventory.equip", { kind: "badge", id: "verified" });
      assert.deepEqual(await call("", "badges.public", { uids: ["a", "b"] }), [
        { id: "verified" },
        null,
      ]);
      await own("badges.grant", { uid: "a", id: "verified", grant: false });
      assert.deepEqual(await call("", "badges.public", { uids: ["a"] }), [null]);
      const a = await call("a", "social.ensure"),
        b = await call("b", "social.ensure");
      assert.equal((await call("a", "social.ensure")).code, a.code);
      await call("a", "social.get", { uid: "b" }, 403);
      await call("a", "friends.send", { code: b.code });
      assert.equal((await call("a", "social.get", { uid: "b" })).code, b.code);
      const [{ id }] = await call("b", "friends.list");
      await call("a", "friends.answer", { id, accept: true }, 403);
      await call("a", "invites.send", { to: "b", code: "1234" }, 403);
      await call("b", "friends.answer", { id, accept: true });
      assert.equal((await call("b", "replay.best", { code: a.code })).ticks, skilled.ticks);
      await call("a", "challenges.send", { to: "b" });
      await call("a", "challenges.send", { to: "b" }, 409);
      const [challenge] = await call("b", "challenges.list");
      await call("a", "challenges.accept", { id: challenge.id, code: "4321" }, 403);
      await call("b", "challenges.accept", { id: challenge.id, code: "4321" });
      assert.equal((await call("a", "invites.list"))[0].code, "4321");
      assert.deepEqual(await call("b", "challenges.list"), []);
      await call("a", "invites.send", { to: "b", code: "1234" });
      const [invite] = await call("b", "invites.list");
      await call("a", "invites.dismiss", { id: invite.id }, 403);
      await call("b", "invites.dismiss", { id: invite.id });
      await own("owner.promoter", { uid: "a", enabled: true, badge: true });
      const pack = { code: "PACK", items: ["skin:ben-10"], maxUses: 1 };
      await call("a", "promoter.code", pack, 400);
      await call("a", "promoter.code", { ...pack, items: ["cape:real", "trail:dragon"] });
      assert.equal((await own("owner.audit"))[0].code, "PACK");
      const races = await Promise.all(
        ["b", "a"].map((uid) =>
          api(
            new Request("http://localhost", {
              method: "POST",
              headers: { Authorization: "Bearer " + uid },
              body: JSON.stringify({ action: "code.redeem", input: { code: "PACK" } }),
            }),
          ),
        ),
      );
      assert.deepEqual(races.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await own("admin.codes"))[0].uses, 1);
      await own("admin.code.create", {
        code: "TEST",
        reward_coins: 100,
        reward_tokens: 5,
        max_uses: null,
      });
      const redeemed = await call("a", "code.redeem", { codeId: " TEST " });
      assert.equal(redeemed.coins, 100);
      assert.equal(redeemed.token_balance, 5);
      await call("a", "code.redeem", { code: "TEST" }, 409);
      await own("admin.code.create", { code: "OLD", reward_coins: 100, max_uses: 1 });
      await sql`insert into cyberrails_game.redemptions(code_id,uid,original_fields) values('OLD','a','{}')`;
      const limited = (await own("admin.codes")).find((entry: { id: string }) => entry.id === "OLD");
      assert.equal(limited.uses, 1);
      const rejected = await call("b", "code.redeem", { code: "OLD" }, 409);
      assert.equal(rejected.error, "Limite de resgates do código atingido.");
      assert.equal(Number((await sql`select uses from cyberrails_game.codes where id='OLD'`)[0].uses), 0);
      assert.equal((await call("b","profile.get")).coins, 0);
      await own("admin.announcement.create", { title: "Teste", body: "Mensagem" });
      await own("admin.event", { kind: "shield" });
      await call("a", "promoter.live", { message: "Live" });
      assert.equal((await call("", "live.get")).live.message, "Live");
      await own("admin.map.create", {
        name: "Natal",
        published: true,
        is_free: true,
        speed_mul: 1,
        sky_color: "#123456",
        fog_color: "#123456",
        ground_color: "#123456",
        train_color: "#123456",
        accent_color: "#123456",
      });
      const [map] = await call("", "maps.list");
      const builtInMaps = await call("", "maps.list");
      assert.deepEqual(builtInMaps.slice(-3).map((item: {name: string}) => item.name),
        ["Metrô Subterrâneo", "Cidade Futurista", "Deserto com Tempestade"]);
      await call("a", "inventory.equip", { kind: "map", id: builtInMaps[1].id });
      await call("a", "inventory.equip", { kind: "map", id: map.id });
      for (const kind of ["trail", "cape", "badge"]) await call("a", "inventory.equip", { kind, id: null });
      const [gear] = await sql`select * from cyberrails_game.profiles where uid='a'`;
      assert.equal(gear.equipped_map, map.id);
      assert.equal(gear.original_fields.equipped_map.stringValue, map.id);
      for (const kind of ["trail", "cape", "badge"]) {
        assert.equal(gear["equipped_" + kind], null);
        assert.deepEqual(gear.original_fields["equipped_" + kind], { nullValue: null });
      }
      const winter = await call("a", "run.start", { christmasMap: map.id });
      const gift = { runId: winter.id, count: 1 };
      await call("a", "run.gift", gift, 409);
      await sql`update cyberrails_game.runs set started_at=now()-interval '41 seconds' where id=${winter.id}`;
      await call("a", "run.gift", gift);
      await call("a", "run.gift", gift);
      const finish = { runId: winter.id, ms: 40003, tokens: 2, stars: 1 };
      await call("b", "run.finish", finish, 409);
      await call("a", "run.finish", { ...finish, noRank: true }, 403);
      await call("a", "run.finish", { ...finish, collected: 1 }, 403);
      const results = await Promise.all([
        call("a", "run.finish", finish),
        call("a", "run.finish", finish),
      ]);
      assert.deepEqual(results[0], results[1]);
      assert.equal(results[0].reward, 130);
      assert.equal((await call("a", "profile.get")).christmas_tokens, 7);
      const shorter = await call("b", "run.start");
      await call("b", "run.finish", { runId: shorter.id, ms: 1000 });
      assert.deepEqual((await call("", "ranking.top")).players.map((p: { best_time_ms: number }) => p.best_time_ms), [40003, 1000]);
      assert.equal((await call("a", "ranking.mine")).position, 1);
      const top = await call("", "ranking.top", { limit: 1 });
      assert.equal(top.ranking[0].uid, "a");
      assert.equal(top.next_update_ms - top.slot * 300000, 300000);
      assert.deepEqual((await call("b", "ranking.top")).players, top.players);
      await call("a", "run.finish", { ...finish, ms: 40004 }, 409);
      const c = await own("run.start");
      assert.equal(
        (await own("run.finish", { runId: c.id, ms: 1001, noRank: true, collected: 3 })).reward,
        31,
      );
      assert.equal((await own("profile.get")).best_time_ms, 0);
      const ids = ["a", "b"],
        startAt = Date.now(),
        runs: string[] = [];
      for (const uid of ids) {
        const run = await call(uid, "run.start");
        runs.push(run.id);
        await call(uid, "run.finish", { runId: run.id, ms: uid === "a" ? 3000 : 1000 });
      }
      assert.equal((await call("a", "profile.get")).best_time_ms, 40003);
      assert.equal(Number((await sql.unsafe(report))[0].best_unexplained), 0);
      assert.equal(Number((await sql`select best_time_ms from cyberrails_game.ranking where uid='a'`)[0].best_time_ms), 40003);
      const room = {
        host: "a",
        guest: "b",
        startAt,
        players: { a: { connected: true }, b: { connected: true } },
        states: {
          a: { finished: true, mode: "dead", score: 3000 },
          b: { finished: true, mode: "dead", score: 1000 },
        },
      };
      const duel = () => settleHybrid(sql, room, "1234", ids, runs);
      assert.equal((await duel()).winner, "a");
      await duel();
      assert.equal((await call("a", "profile.get")).coins, 41233);
      await own("owner.creator.manage", { uid: "a", code: "VID", active: true });
      await call("b", "creator.activate", { code: "VID" });
      await call("b", "creator.activate", { code: "VID" }, 409);
      await call(ownerId, "owner.creator.pay", { uid: "a", goal: 5 }, 409);
      for (const uid of ["c", "d", "e", "f"]) {
        await call(uid, "profile.ensure");
        await call(uid, "creator.activate", { code: "VID" });
      }
      await Promise.all([
        own("owner.creator.pay", { uid: "a", goal: 5 }),
        own("owner.creator.pay", { uid: "a", goal: 5 }),
      ]);
      assert.equal((await call("a", "profile.get")).coins, 66233);
      assert.equal((await call("a", "creator.payments", { uid: "a" }))[0].amount, 25000);
      await call("b", "creator.payments", { uid: "a" }, 403);
      await call("a", "admin.search", { q: "b" }, 403);
      assert.equal((await own("admin.search", { q: "a" }))[0].id, "a");
      await call("a", "owner.promoter", { uid: "a", enabled: true, badge: true }, 403);
      for (let n = 2; n <= 10; n++)
        await call("a", "promoter.code", { code: "PACK" + n, items: ["skin:kage"], maxUses: 50 });
      await call("a", "promoter.code", { code: "EXTRA", items: ["skin:kage"], maxUses: 50 }, 409);
      await own("owner.promoter", { uid: "a", enabled: false, badge: false });
      await call("a", "promoter.live", { message: "Live" }, 403);
      await sql`insert into cyberrails_game.runs(id,user_id,started_at,original_fields)
        values('v3-open','b',now()::text,'{}'),('v3-finished','b',now()::text,'{}')`;
      await sql`update cyberrails_game.runs set finished_at=now()::text,duration_ms=1000,reward=1 where id='v3-finished'`;
      const previousCoins = (await call("b", "profile.get")).coins;
      await call("b", "run.finish", { runId: "v3-finished", ms: 1000 }, 409);
      assert.equal((await call("b", "profile.get")).coins, previousCoins);
      pauseNewRuns = true;
      const runsBeforePause = (await sql`select count(*) from cyberrails_game.runs`)[0].count;
      const paused = await call("b", "run.start", {}, 503);
      assert.equal(paused.error, "RUN_ADMISSION_PAUSED");
      assert.equal((await sql`select count(*) from cyberrails_game.runs`)[0].count, runsBeforePause);
      const settled = await call("b", "run.finish", { runId: "v3-open", ms: 1000 });
      assert.deepEqual(await call("b", "run.finish", { runId: "v3-open", ms: 1000 }), settled);
      assert.equal((await call("b", "profile.get")).coins, previousCoins + settled.reward);
      pauseNewRuns = false;
      const [migratedRun] = await sql`select * from cyberrails_game.runs where id='v3-open'`;
      assert.equal(migratedRun.original_fields.user_id.stringValue, "b");
      assert.equal(migratedRun.original_fields.duration_ms.integerValue, "1000");

      const beforeWinter = await call("a", "profile.get");
      const laterWinter = await call("a", "run.start", { christmasMap: map.id });
      await sql`update cyberrails_game.runs set started_at=now()-interval '62 seconds' where id=${laterWinter.id}`;
      await sql`update cyberrails_game.profiles set original_fields=original_fields-'last_gift' where uid='a'`;
      await call("a", "run.gift", { runId: laterWinter.id, count: 1 });
      const retryInput = { runId: laterWinter.id, ms: 10000, tokens: 3 };
      const legacyResult = await call("a", "run.finish", retryInput);
      assert.equal(legacyResult.new_record, false);
      assert.equal(legacyResult.reward, 15);
      assert.equal(legacyResult.coins, beforeWinter.coins + 15);
      assert.deepEqual(await call("a", "run.finish", retryInput), legacyResult);
      assert.equal((await call("a", "profile.get")).christmas_tokens, beforeWinter.christmas_tokens + 1);

      const newClientWinter = await call("a", "run.start", { christmasMap: map.id });
      await sql`update cyberrails_game.runs set started_at=now()-interval '62 seconds' where id=${newClientWinter.id}`;
      await call("a", "run.finish", { runId: newClientWinter.id, ms: 10000, survivalMs: 60001, tokens: 99 }, 200);
      assert.equal((await call("a", "profile.get")).christmas_tokens, beforeWinter.christmas_tokens + 4);

      const baseline = await call("b","profile.get");
      await own("admin.code.create",{code:"LOOK",reward_skin:"soberano-eclipse",reward_cape:"aurora",reward_coins:0,max_uses:1});
      await call("b","code.redeem",{code:"LOOK"});
      await call("b","inventory.equip",{kind:"skin",id:"soberano-eclipse"});
      await call("b","inventory.equip",{kind:"cape",id:"nebulosa-violeta"});
      await call("b","inventory.equip",{kind:"star",id:"solar"});
      await call("b","inventory.equip",{kind:"trail",id:"money"});
      await call("b","inventory.equip",{kind:"cape",id:"espada-imperial"},409);
      const reloaded = await call("b","profile.ensure");
      assert.equal(reloaded.equipped_skin,"soberano-eclipse");
      assert.equal(reloaded.equipped_cape,"nebulosa-violeta");
      assert.equal(reloaded.equipped_star,"solar");
      assert.equal(reloaded.equipped_trail,"money");
      assert.ok(reloaded.owned_capes.includes("aurora"));
      assert.deepEqual(reloaded.owned_stars,["solar"]);
      assert.equal(reloaded.coins,baseline.coins);
      assert.equal(reloaded.best_time_ms,baseline.best_time_ms);
      assert.ok(baseline.owned_skins.every((id:string)=>reloaded.owned_skins.includes(id)));
      await call("b","inventory.equip",{kind:"cape",id:null});
      await call("b","inventory.equip",{kind:"skin",id:"corredor"});
      const holidayUser = "holiday-check";
      await call(holidayUser, "profile.ensure");
      await sql`update cyberrails_game.profiles set christmas_tokens=200 where uid=${holidayUser}`;
      const end = Date.parse("2026-12-28T00:00:00-03:00");
      const clock = Date.now;
      try {
        Date.now = () => end - 1;
        for (const [kind, id] of [["holiday.skin", "frosty"], ["holiday.cape", "rena"], ["holiday.badge", "floco"]])
          await call(holidayUser, "shop.purchase", { kind, id });
        const purchased = (await call(holidayUser, "profile.get")).profile;
        assert.equal(purchased.christmas_tokens, 80);
        Date.now = () => end;
        for (const [kind, id] of [["holiday.skin", "elfo"], ["holiday.cape", "glacial"], ["holiday.badge", "estrela"], ["exchange", "small"]])
          await call(holidayUser, "shop.purchase", { kind, id }, 409);
        for (const [kind, id] of [["skin", "frosty"], ["cape", "rena"], ["badge", "floco"], ["trail", "natal"]])
          await call(holidayUser, "inventory.equip", { kind, id });
        const equipped = (await call(holidayUser, "profile.get")).profile;
        assert.deepEqual([equipped.equipped_skin, equipped.equipped_cape, equipped.equipped_badge, equipped.equipped_trail],
          ["frosty", "rena", "floco", "natal"]);
        assert.equal(equipped.christmas_tokens, purchased.christmas_tokens);
        assert.equal(equipped.coins, purchased.coins);
      } finally {
        Date.now = clock;
      }
      const pending = await call("b", "run.start");
      const before = await call("b", "profile.get");
      await own("admin.suspend", { uid: "b", suspended: true });
      assert.equal((await call("b", "session.check")).suspended, true);
      assert.equal(await call("b", "account.suspended", { uid: "b" }), true);
      for (const [action, input] of [
        ["profile.get", {}], ["profile.ensure", {}], ["account.permissions", {}],
        ["ranking.top", {}], ["run.finish", { runId: pending.id, ms: 1000 }],
        ["run.gift", { runId: pending.id, count: 1 }],
        ["inventory.equip", { kind: "trail", id: null }],
        ["code.redeem", { code: "TEST" }], ["shop.purchase", { kind: "skin", id: "kage" }],
      ] as const) await call("b", action, input, 403);
      const [blockedProfile] = await sql`select coins,christmas_tokens,runs_count from cyberrails_game.profiles where uid='b'`;
      for (const field of ["coins", "christmas_tokens", "runs_count"])
        assert.equal(Number(blockedProfile[field]), before[field]);
      await call("b", "friends.list", {}, 403);
      await call("b", "run.start", {}, 403);
      await own("admin.reset", { uid: "a" });
      assert.equal((await call("a", "profile.get")).best_time_ms, 0);
      const seedProgress = fields({ progression: { meters: 3000, precision: 20, seasons: {}, claimed: [], goal: 60 } });
      await sql`update cyberrails_game.profiles set original_fields=original_fields || ${sql.json(seedProgress)} where uid='a'`;
      const initial = await call("a", "profile.get");
      await Promise.all([
        call("a", "progression.claim", { id: "precision-12" }),
        call("a", "progression.claim", { id: "precision-12" }),
      ]);
      await call("a", "progression.claim", { id: "distance-2000" });
      const rewarded = await call("a", "profile.get");
      assert.equal(rewarded.coins, initial.coins + 300);
      assert.ok(rewarded.owned_skins.includes("sentinela-da-pista"));
      await call("a", "inventory.equip", { kind: "skin", id: "sentinela-da-pista" });

      // YesCoin awards the server's simulated result once and keeps the time ranking intact.
      const admission = { mode: "yescoin", mapId: archiveMap };
      const sourceUid = "coin-check";
      const otherUid = "coin-other";
      for (const uid of [sourceUid, otherUid]) await call(uid, "profile.ensure");
      const prepareCoinRun = async (uid: string, seed: number, track: SoloCourseVersion = 1) => {
        const run = await call(uid, "run.start", { ...admission, courseVersion: track });
        assert(Number.isSafeInteger(run.seed) && run.speedMul === 1 && !run.christmas);
        assert.equal(run.courseVersion, track);
        const config = sql.json({ yescoin_config: { seed, speedMul: 1, courseVersion: track } });
        await sql`update cyberrails_game.runs set started_at=${new Date(Date.now() - 120000).toISOString()},
          original_fields=original_fields || ${config} where id=${run.id}`;
        const state = createYesCoinSim(seed, 1, false, track);
        const recorder = new YesCoinRecorder();
        for (let i = 0; i < 7200 && !state.dead; i++) recorder.frame(state, 1 / 60, []);
        assert(state.dead);
        return { input: { runId: run.id, replay: recorder.replay()! }, score: state.solo!.collected, stars: state.solo!.stars };
      };
      const [early, later, other] = await Promise.all([
        prepareCoinRun(sourceUid, 3), prepareCoinRun(sourceUid, 1), prepareCoinRun(otherUid, 4),
      ]);
      const coinRunBaseline = await call(sourceUid, "profile.get");
      assert.deepEqual(await call("", "ranking.yescoin"), []);
      await call(otherUid, "run.finish", early.input, 409);
      await call(sourceUid, "run.finish", { runId: early.input.runId, ms: 300 }, 409);
      await call(sourceUid, "run.finish", { ...early.input, collected: 999 }, 400);
      await call(sourceUid, "run.finish", { ...early.input, replay: { ticks: early.input.replay.ticks - 1, moves: "" } }, 409);
      assert.equal((await call(sourceUid, "profile.get")).coins, coinRunBaseline.coins);
      const [paid, retried] = await Promise.all([call(sourceUid, "run.finish", early.input), call(sourceUid, "run.finish", early.input)]);
      const seconds = Math.floor(yesCoinMs(early.input.replay.ticks) / 1000);
      assert.equal(paid.reward, Math.floor(seconds * (1 + Math.floor(seconds / 10) * 0.5)) + (early.score + early.stars) * 10);
      assert.equal(paid.yescoin_collected, early.score);
      assert.deepEqual(retried, paid);
      const smaller = await call(sourceUid, "run.finish", later.input);
      assert.equal(smaller.new_record, false);
      assert.equal(smaller.coins, paid.coins + smaller.reward);
      await call(otherUid, "run.finish", other.input);
      const board = await call("", "ranking.yescoin");
      assert.deepEqual(board.map((row: { id: string; coins_collected: number }) => [row.id, row.coins_collected]),
        [[otherUid, other.score], [sourceUid, early.score]]);
      assert.equal((await call(sourceUid, "profile.get")).best_time_ms, coinRunBaseline.best_time_ms);
      assert.equal((await call(sourceUid, "ranking.mine")).ranking, null);
      assert.deepEqual(await call(sourceUid, "run.history"), []);

      const modern = await prepareCoinRun(sourceUid, 3, 2);
      await call(sourceUid, "run.finish", { ...modern.input, replay: { ...modern.input.replay, ticks: modern.input.replay.ticks - 1 } }, 409);
      assert.equal((await call(sourceUid, "run.finish", modern.input)).yescoin_collected, modern.score);
      const mixed = await prepareCoinRun(sourceUid, 3, MIXED_SOLO_COURSE_VERSION);
      await call(sourceUid, "run.start", { ...admission, courseVersion: SOLO_COURSE_VERSION + 1 }, 400);
      await call(sourceUid, "run.finish", { ...mixed.input, replay: { ...mixed.input.replay, ticks: mixed.input.replay.ticks - 1 } }, 409);
      const mixedFinish = await call(sourceUid, "run.finish", mixed.input);
      assert.equal(mixedFinish.yescoin_collected, mixed.score);
      assert.deepEqual(await call(sourceUid, "run.finish", mixed.input), mixedFinish);
      for (const version of [EXPANDED_SOLO_COURSE_VERSION, SPACED_SOLO_COURSE_VERSION, BALANCED_SOLO_COURSE_VERSION, SOLO_COURSE_VERSION] as const) {
        const run = await prepareCoinRun(sourceUid, 3, version);
        assert.equal((await call(sourceUid, "run.finish", run.input)).yescoin_collected, run.score);
        const [stored] = await sql`select original_fields->'course_version'->>'integerValue' as version from cyberrails_game.runs where id=${run.input.runId}`;
        assert.equal(stored.version, String(version));
      }

      const legacyQueue = await call(sourceUid, "ranked.start", { mode: "online" });
      const modernQueue = await call(otherUid, "ranked.start", { mode: "online", courseVersion: 2 });
      assert(legacyQueue.queued && modernQueue.queued);
      assert.equal(modernQueue.match, null);
      await call(sourceUid, "ranked.cancel");
      await call(otherUid, "ranked.cancel");
      const easyModern = (await call(sourceUid, "ranked.start", { mode: "easy", botVersion: 2, courseVersion: 2 })).match;
      assert.equal(easyModern.courseVersion, 2);
      await readyMatch(easyModern.id);
      const modernIdle = trace(false, 2);
      assert.equal((await call(sourceUid, "ranked.submit", { id: easyModern.id, ...modernIdle })).match.result.delta, 0);
      assert.equal((await call(sourceUid, "replay.best", { courseVersion: 2 })).courseVersion, 2);

      const improvedHard = (await call(sourceUid, "ranked.start", {
        mode: "hard", courseVersion: 2, botVersion: LEGACY_SKILLED_BOT_VERSION,
      })).match;
      assert.equal(improvedHard.botVersion, LEGACY_SKILLED_BOT_VERSION);
      await readyMatch(improvedHard.id);
      const hardReplay = trace(true, 2, "hard", LEGACY_SKILLED_BOT_VERSION);
      assert.equal((await call(sourceUid, "ranked.submit", { id: improvedHard.id, ...hardReplay })).match.result.outcome, "draw");

      const impossible = (await call(sourceUid, "ranked.start", { mode: "impossible" })).match;
      assert.equal(impossible.botVersion, LEGACY_SKILLED_BOT_VERSION);
      assert.equal(impossible.courseVersion, 2);
      await readyMatch(impossible.id);
      const impossibleReplay = trace(true, 2, "impossible", LEGACY_SKILLED_BOT_VERSION);
      assert(impossibleReplay.ticks > modernIdle.ticks);
      const impossibleResult = (await call(sourceUid, "ranked.submit", { id: impossible.id, ...impossibleReplay })).match.result;
      assert.deepEqual(impossibleResult, { outcome: "draw", delta: 0, points: 0 });
      assert.deepEqual((await call(sourceUid, "ranked.submit", { id: impossible.id, ...modernIdle })).match.result, impossibleResult);

      let bestGhost = { ticks: 0, limitTicks: 0 };
      for (const { mode, minimum, cap, version } of [
        { mode: "hard", minimum: 100, cap: 135, version: ENDURANCE_BOT_VERSION },
        { mode: "impossible", minimum: 120, cap: 150, version: ENDURANCE_BOT_VERSION },
        { mode: "hard", minimum: 135, cap: 210, version: SKILLED_BOT_VERSION },
        { mode: "impossible", minimum: 245, cap: 360, version: SKILLED_BOT_VERSION },
      ] as const) {
        const { match } = await call(sourceUid, "ranked.start", { mode, botVersion: version });
        assert.equal(match.courseVersion, 2);
        assert.equal(match.botVersion, version);
        assert.equal(match.limitTicks, cap * RANKED_HZ);
        assert.equal(match.expires - match.starts, (cap + 30) * 1000);
        const recording = trace(true, 2, mode, version, match.seed);
        assert(recording.ticks >= minimum * RANKED_HZ && recording.ticks < match.limitTicks);
        await call(sourceUid, "ranked.submit", { id: match.id, ...recording }, 409);
        const simulatedTime = Date.now() - (cap + 1) * 1000;
        const times = fields({ starts: simulatedTime, expires: simulatedTime + (cap + 30) * 1000 });
        await sql`update cyberrails_game.ranking_cache set original_fields=original_fields || ${sql.json(times)}
          where id=${"competitive:match:" + match.id}`;
        await call(sourceUid, "ranked.submit", { id: match.id, ...recording, ticks: recording.ticks - 1 }, 400);
        const result = (await call(sourceUid, "ranked.submit", { id: match.id, ...recording })).match.result;
        assert.deepEqual(result, { outcome: "draw", delta: 0, points: 0 });
        if (recording.ticks > bestGhost.ticks) bestGhost = { ticks: recording.ticks, limitTicks: match.limitTicks };
        const ghost = await call(sourceUid, "replay.best", { courseVersion: 2, longRuns: true });
        assert.equal(ghost.ticks, bestGhost.ticks);
        assert.equal(ghost.limitTicks, bestGhost.limitTicks);
        const legacyGhost = await call(sourceUid, "replay.best", { courseVersion: 2 });
        assert(legacyGhost.ticks <= RANKED_LIMIT);
      }

      const { match: longMatch } = await call(sourceUid, "ranked.start", { mode: "impossible", botVersion: SKILLED_BOT_VERSION });
      const rival = selectEnduranceRival("impossible", 0)!;
      const starts = Date.now() - 350_000;
      const setup = fields({ seed: rival.seed, botTicks: rival.ticks, starts, expires: starts + 390_000 });
      await sql`update cyberrails_game.ranking_cache set original_fields=original_fields || ${sql.json(setup)}
        where id=${"competitive:match:" + longMatch.id}`;
      const pattern = trace(true, 2, "impossible", SKILLED_BOT_VERSION, rival.seed);
      const runner = createSim(rival.seed, 1, 2);
      const cursor = { offset: 0 };
      let ticks = 0;
      let moves = "";
      while (!runner.dead && ticks < longMatch.limitTicks) {
        const original = recordedMove(pattern.moves, ticks, cursor);
        // This jump clears the rival's fatal obstacle. Repeated outward inputs exercise a large submission.
        const action = ticks === rival.ticks - 3 ? "jump"
          : original ?? (runner.lane === 0 ? "left" : runner.lane === 2 ? "right" : undefined);
        if (action) moves += encodeMove(ticks, action);
        tickRanked(runner, action);
        ticks++;
      }
      assert(ticks > rival.ticks);
      assert(moves.length > 16384);
      const submitted = { id: longMatch.id, ticks, moves };
      const longWin = (await call(sourceUid, "ranked.submit", submitted)).match.result;
      assert.deepEqual(longWin, { outcome: "win", delta: 300, points: 300 });
      assert.deepEqual((await call(sourceUid, "ranked.submit", submitted)).match.result, longWin);
      assert.equal((await call(sourceUid, "ranked.profile")).points, 300);

      const { match: retry } = await call(sourceUid, "ranked.start", { mode: "impossible", botVersion: SKILLED_BOT_VERSION });
      const earlyCollision = trace(false, 2, "impossible", SKILLED_BOT_VERSION, retry.seed);
      assert(earlyCollision.ticks < RANKED_LIMIT);
      const ready = fields({ starts: Date.now() - 90_000 });
      await sql`update cyberrails_game.ranking_cache set original_fields=original_fields || ${sql.json(ready)}
        where id=${"competitive:match:" + retry.id}`;
      const earlyLoss = (await call(sourceUid, "ranked.submit", { id: retry.id, ...earlyCollision })).match.result;
      assert.deepEqual(earlyLoss, { outcome: "loss", delta: -80, points: 220 });

      const generationUid = "solo-generation";
      await call(generationUid, "profile.ensure");
      await call(generationUid, "run.start", { mode: "duel", courseVersion: SOLO_COURSE_VERSION }, 400);
      const { id: oldRun } = await call(generationUid, "run.start", { mode: "solo" });
      await call(generationUid, "run.finish", { runId: oldRun, ms: 2800 });
      const { id: currentRun } = await call(generationUid, "run.start", { mode: "solo", courseVersion: SOLO_COURSE_VERSION });
      const smallerRun = await call(generationUid, "run.finish", { runId: currentRun, ms: 2100 });
      assert.equal(smallerRun.best_time_ms, 2800);
      const [oldHistory, newHistory] = await call(generationUid, "run.history");
      assert.equal(oldHistory.course_version, null);
      assert.equal(newHistory.course_version, String(SOLO_COURSE_VERSION));
      const { id: newBest } = await call(generationUid, "run.start", { mode: "solo", courseVersion: SOLO_COURSE_VERSION });
      await call(generationUid, "run.finish", { runId: newBest, ms: 3300 });
      const { id: legacyTie } = await call(generationUid, "run.start", { mode: "solo" });
      await call(generationUid, "run.finish", { runId: legacyTie, ms: 3300 });
      await sql`delete from cyberrails_game.ranking_cache where id='hybrid_global'`;
      const ranked = await call("", "ranking.top");
      const entry = ranked.players.find((player: { id: string }) => player.id === generationUid);
      assert.equal(entry?.best_time_ms, 3300);
      assert.equal(entry?.course_version, SOLO_COURSE_VERSION);

      // The owner-only reward clock credits virtual time but retains the real run receipt.
      const boosted = await own("run.start", { mode: "solo", courseVersion: SOLO_COURSE_VERSION });
      await sql`update cyberrails_game.runs set started_at=${new Date(Date.now() - 73000).toISOString()} where id=${boosted.id}`;
      const clockInput = { runId: boosted.id, ms: 72000, boostedMs: 3600000 };
      await call("a", "run.finish", clockInput, 403);
      await call(ownerId, "run.finish", { ...clockInput, boostedMs: 3600001 }, 400);
      await call(ownerId, "run.finish", { ...clockInput, survivalMs: 7200000 }, 409);
      const duelClock = await own("run.start", { mode: "duel" });
      await call(ownerId, "run.finish", { runId: duelClock.id, ms: 1000, boostedMs: 50000 }, 409);
      const beforeBoost = await own("profile.get");
      const credited = await own("run.finish", clockInput);
      assert.equal(credited.duration_ms, 3600000);
      assert.equal(credited.reward, 36000);
      assert.equal(credited.coins, beforeBoost.coins + 36000);
      assert.equal(credited.best_time_ms, Math.max(beforeBoost.best_time_ms, 3600000));
      assert.deepEqual(await own("run.finish", clockInput), credited);
      await call(ownerId, "run.finish", { ...clockInput, boostedMs: 3599999 }, 409);
      const [boostedRun] = await sql`select original_fields from cyberrails_game.runs where id=${boosted.id}`;
      assert.equal(boostedRun.original_fields.actual_duration_ms.integerValue, "72000");
      assert.equal(boostedRun.original_fields.course_version.integerValue, String(SOLO_COURSE_VERSION));
      const [boostedRank] = await sql`select best_time_ms from cyberrails_game.ranking where uid=${ownerId}`;
      assert.equal(Number(boostedRank.best_time_ms), credited.best_time_ms);
    } finally {
      await sql.end();
      await admin`drop database if exists ${admin(db)}`;
      await admin.end();
    }
  },
);
