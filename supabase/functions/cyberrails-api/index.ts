import { validBoostedClock } from "../_shared/runner/creator-clock.ts";
import { ownsCape } from "../_shared/capes.ts";
import postgres from "npm:postgres@3.4.7";
import { community, guestReads } from "./community.ts";
import { Fault, owner, store, unpack, fields as encodeFields, type Identity } from "./storage.ts";
import { skinPrices, trailPrices, holidayPrices } from "./rewards.ts";
import { verifyFirebaseUser } from "../_shared/firebase-auth.ts";
import { isFeatureMap } from "./maps.ts";
import { yesCoinRankingKey } from "./run-archive.ts";
import { courseVersion, soloCourseVersion, type SoloCourseVersion } from "../_shared/runner/course.ts";
import { isYesCoinReplay, replayYesCoin, yesCoinMs, YESCOIN_MAX_MOVES_LENGTH } from "../_shared/runner/yescoin.ts";
import { RANKED_MAX_MOVES_LENGTH } from "../_shared/runner/competitive.ts";

const DEFAULT_MAP_ID = "00000000-0000-0000-0000-000000000001";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

function christmasOpen(now = Date.now()) {
  return now >= Date.parse("2026-12-22T00:00:00-03:00")
    && now < Date.parse("2026-12-28T00:00:00-03:00");
}

async function isSuspended(sql: postgres.Sql | postgres.TransactionSql, uid: string) {
  const [row] = await sql`SELECT EXISTS(
    SELECT 1 FROM cyberrails_game.game_suspensions WHERE id=${uid}
  ) AS suspended`;
  return row.suspended === true;
}

async function lockProfile(tx: postgres.TransactionSql, uid: string) {
  const [profile] = await tx`SELECT * FROM cyberrails_game.profiles WHERE uid=${uid} FOR UPDATE`;
  // Read after the lock so a concurrent suspension committed while waiting is visible.
  if (await isSuspended(tx, uid)) throw new Fault(403, "ACCOUNT_SUSPENDED");
  return profile;
}

// Inject the connection and identity verifier in local integration tests only.
export function handler(
  sql: postgres.Sql | undefined,
  verify = verifyFirebaseUser,
  pauseNewRuns = () => Deno.env.get("CYBERRAILS_PAUSE_NEW_RUNS") === "true",
) {
 return async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { error: "METHOD_NOT_ALLOWED" });

  let body;
  try {
    const raw = await request.text();
    if (raw.length > YESCOIN_MAX_MOVES_LENGTH + 1024) return reply(413, { error: "REQUEST_TOO_LARGE" });
    body = JSON.parse(raw);
    const longRankedSubmission = body?.action === "ranked.submit" && typeof body.input?.moves === "string" &&
      body.input.moves.length <= RANKED_MAX_MOVES_LENGTH && raw.length <= RANKED_MAX_MOVES_LENGTH + 1024;
    if (raw.length > 16384 && !longRankedSubmission && (body?.action !== "run.finish" || !isYesCoinReplay(body.input?.replay)))
      return reply(413, { error: "REQUEST_TOO_LARGE" });
  } catch { return reply(400, { error: "INVALID_REQUEST" }); }
  if (typeof body?.action !== "string" || (body.input !== undefined &&
    (!body.input || typeof body.input !== "object" || Array.isArray(body.input)))) return reply(400,{error:"INVALID_REQUEST"});
  let user:Identity;
  if (!request.headers.has("authorization") && guestReads.has(body.action)) {
    user={uid:"",displayName:null,email:null,emailVerified:false};
  } else {
    try { user = await verify(request); }
    catch { return reply(401, { error: "UNAUTHENTICATED" }); }
  }
  if (!sql) return reply(503, { error: "BACKEND_UNAVAILABLE" });
  try {
      const suspended = user.uid ? await isSuspended(sql, user.uid) : false;
      if (body.action === "session.check")
        return reply(200, { uid: user.uid, authenticated: true, suspended });
      if (suspended && !(body.action === "account.suspended" && body.input?.uid === user.uid))
        return reply(403, { error: "ACCOUNT_SUSPENDED" });

      const reads=["profile.get","profile.ensure","account.permissions","ranking.top","ranking.mine"];
      if (reads.includes(body.action) && Object.keys(body.input ?? {}).some(k => body.action !== "ranking.top" || k !== "limit")) return reply(400,{error:"INVALID_REQUEST"});
      if(!reads.includes(body.action) && !["shop.purchase","code.redeem","inventory.equip","run.start","run.finish","run.gift"].includes(body.action)){
        return reply(200,await sql.begin(tx=>community(tx,user,body.action,body.input??{})));
      }
      if (body.action === "shop.purchase") {
        const {kind,id}=body.input??{};
        if (typeof kind!=="string" || typeof id!=="string" || Object.keys(body.input??{}).some(k=>!["kind","id"].includes(k))) return reply(400,{error:"Compra inválida"});
        const skins=skinPrices,trails=trailPrices,holiday=holidayPrices;
        const result=await sql.begin(async tx=>{
          const p = await lockProfile(tx, user.uid);
          if(!p)return {error:"Conta indisponível"};
          let coins=Number(p.coins),tokens=Number(p.christmas_tokens);
          const owned_skins=[...p.owned_skins],owned_trails=[...p.owned_trails],owned_capes=[...(p.owned_capes??[])],owned_holiday_badges=[...(p.owned_holiday_badges??[])];
          let equipped_skin=p.equipped_skin,equipped_trail=p.equipped_trail;
          if(kind==="skin" && Object.hasOwn(skins,id)){
            if(owned_skins.includes(id))return {error:"Você já tem este personagem"};
            coins-=skins[id];owned_skins.push(id);equipped_skin=id;
          }else if(kind==="trail" && Object.hasOwn(trails,id)){
            if(owned_trails.includes(id))return {error:"Trilha indisponível"};
            coins-=trails[id];owned_trails.push(id);equipped_trail=id;
          }else if(kind==="exchange"){
            if (!christmasOpen()) return {error:"Compras do evento indisponíveis."};
            if(id==="small"){tokens-=3;coins+=1500;}
            else if(id==="large"){tokens-=8;coins+=5000;}
            else if(id==="frost"&&!owned_skins.includes(id)){tokens-=25;owned_skins.push(id);}
            else if(id==="blizzard"&&!owned_trails.includes(id)){tokens-=15;owned_trails.push(id);equipped_trail=id;}
            else return {error:"Oferta indisponível"};
          }else if(kind.startsWith("holiday.")){
            const k=kind.slice(8);
            if(!Object.hasOwn(holiday,k)||!Object.hasOwn(holiday[k],id)||!christmasOpen())return {error:"Item indisponível"};
            const owned=k==="skin"?owned_skins:k==="cape"?owned_capes:owned_holiday_badges;
            if(owned.includes(id))return {error:"Você já tem este item"};
            tokens-=holiday[k][id];owned.push(id);
          }else return {error:"Item indisponível"};
          if(!Number.isSafeInteger(coins)||coins<0)return {error:"Moedas insuficientes"};
          if(!Number.isSafeInteger(tokens)||tokens<0)return {error:"Tokens insuficientes"};
          const array=(a:string[])=>({arrayValue:{values:a.map(s=>({stringValue:s}))}});
          const fields={...p.original_fields,coins:{integerValue:String(coins)},christmas_tokens:{integerValue:String(tokens)},owned_skins:array(owned_skins),owned_trails:array(owned_trails),owned_capes:array(owned_capes),owned_holiday_badges:array(owned_holiday_badges),equipped_skin:{stringValue:equipped_skin},equipped_trail:equipped_trail===null?{nullValue:null}:{stringValue:equipped_trail}};
          await tx`UPDATE cyberrails_game.profiles SET coins=${coins},christmas_tokens=${tokens},owned_skins=${owned_skins},owned_trails=${owned_trails},owned_capes=${owned_capes},owned_holiday_badges=${owned_holiday_badges},equipped_skin=${equipped_skin},equipped_trail=${equipped_trail},original_fields=${tx.json(fields)} WHERE uid=${user.uid}`;
          if(equipped_skin!==p.equipped_skin)await tx`UPDATE cyberrails_game.ranking SET equipped_skin=${equipped_skin},original_fields=original_fields || ${tx.json({equipped_skin:{stringValue:equipped_skin}})} WHERE uid=${user.uid}`;
          return {coins};
        });
        return "error" in result?reply(409,result):reply(200,result);
      }
      if (body.action === "code.redeem") {
        const rawCode = body.input?.code ?? body.input?.codeId ?? body.input?.id;
        const code = typeof rawCode === "string" ? rawCode.trim() : rawCode;
        if(Object.keys(body.input??{}).length!==1)return reply(400,{error:"INVALID_REQUEST"});
        if (typeof code !== "string" || !code.length || code.length>40 || code.includes("/") || code.includes(".") || code!==code.trim().toUpperCase()) return reply(400,{error:"Código inválido"});
        const result = await sql.begin(async tx => {
          const p = await lockProfile(tx, user.uid);
          if (!p) return {error:"Conta indisponível"};
          const [c] = await tx`SELECT * FROM cyberrails_game.codes WHERE id=${code} FOR UPDATE`;
          if (!c) return {error:"Código não encontrado."};
          if (!c.active) return {error:"Código desativado."};
          if (c.expires_at && !(Date.parse(c.expires_at)>Date.now())) return {error:"Código expirado"};
          const existing = await tx`SELECT uid FROM cyberrails_game.redemptions WHERE code_id=${code} AND uid=${user.uid}`;
          if (existing.length) return {error:"Código já resgatado"};
          // Older imports may have more receipts than the stored counter.
          const [history] = await tx`SELECT count(*) AS total FROM cyberrails_game.redemptions WHERE code_id=${code}`;
          const used = Math.max(Number(c.uses), Number(history.total));
          if (c.max_uses !== null && used >= Number(c.max_uses))
            return {error:"Limite de resgates do código atingido."};
          const coins = Number(c.reward_coins), tokens = Number(c.reward_tokens);
          const balance = Number(p.coins) + coins, gifts = Number(p.christmas_tokens) + tokens, uses = used + 1;
          if (![coins,tokens,balance,gifts,uses].every(n=>Number.isSafeInteger(n)&&n>=0)) return {error:"Recompensa inválida"};
          const skin=c.reward_skin,map=c.reward_map,skins=c.reward_skins??[],capes=c.reward_capes??[],trails=c.reward_trails??[];
          const merge=(a:string[],b:string[])=>[...new Set([...a,...b])];
          const owned_skins=merge(p.owned_skins,[...skins,...(skin?[skin]:[])]),owned_maps=merge(p.owned_maps,map?[map]:[]),owned_capes=merge(p.owned_capes??[],capes),owned_trails=merge(p.owned_trails,trails);
          const integer=(n:number)=>({integerValue:String(n)});
          const array=(a:string[])=>({arrayValue:{values:a.map(s=>({stringValue:s}))}});
          const fields={...p.original_fields,coins:integer(balance),christmas_tokens:integer(gifts),owned_skins:array(owned_skins),owned_maps:array(owned_maps),owned_capes:array(owned_capes),owned_trails:array(owned_trails),last_code:{stringValue:code}};
          const at=new Date().toISOString();
          await tx`INSERT INTO cyberrails_game.redemptions(code_id,uid,redeemed_at,original_fields) VALUES(${code},${user.uid},${at},${tx.json({user_id:{stringValue:user.uid},redeemed_at:{timestampValue:at}})})`;
          await tx`UPDATE cyberrails_game.codes SET uses=${uses},original_fields=${tx.json({...c.original_fields,uses:integer(uses)})} WHERE id=${code}`;
          await tx`UPDATE cyberrails_game.profiles SET coins=${balance},christmas_tokens=${gifts},owned_skins=${owned_skins},owned_maps=${owned_maps},owned_capes=${owned_capes},owned_trails=${owned_trails},original_fields=${tx.json(fields)} WHERE uid=${user.uid}`;
          const maps=map?await tx`SELECT name FROM cyberrails_game.maps WHERE id=${map} AND published`:[];
          return {coins,tokens,balance,token_balance:gifts,skin,map:map?(maps[0]?.name??"exclusivo"):null,skins,capes,trails};
        });
        return "error" in result ? reply(409,result) : reply(200,result);
      }
      if (body.action === "inventory.equip") {
        const {kind,id} = body.input ?? {};
        if (!["star","skin","cape","badge","trail","map"].includes(kind) || (id !== null && (typeof id !== "string" || !id || id.length > 128)) || Object.keys(body.input ?? {}).some(k=>!["kind","id"].includes(k))) return reply(400,{error:"INVALID_ITEM"});
        const result = await sql.begin(async tx => {
          const p = await lockProfile(tx, user.uid);
          if (!p) return false;
          if(kind==="star"){
            if(id!==null&&(!["prisma","solar","void"].includes(id)||!unpack(p.original_fields).owned_stars?.includes(id)))return false;
            await tx`update cyberrails_game.profiles set original_fields=original_fields || ${tx.json(encodeFields({equipped_star:id}))} where uid=${user.uid}`;
            return true;
          }
          const fields = {skin:"equipped_skin",cape:"equipped_cape",badge:"equipped_badge",trail:"equipped_trail",map:"equipped_map"} as const;
          const field = fields[kind as keyof typeof fields];
          if (kind==="skin" && (id===null || (id!=="corredor" && !p.owned_skins.includes(id)))) return false;
          if (kind==="cape" && id!==null && !ownsCape(p.owned_capes??[], id)) return false;
          const purchased=kind==="badge" && id!==null && (p.owned_holiday_badges??[]).includes(id);
          if(kind==="badge" && id!==null){
            if((await store(tx).get("badge_definitions",id))?.archived)return false;
            const grants=await store(tx).get("player_badges",user.uid);
            if(id==="dono" ? !owner(user) : !purchased && !grants?.badges?.includes(id)) return false;
          }
          if (kind==="trail" && id!==null && !["money","natal","alvinegra"].includes(id) && !p.owned_trails.includes(id)) return false;
          if (kind==="map" && id!==null) {
            const maps = await tx`SELECT id FROM cyberrails_game.maps WHERE id=${id} AND published AND (is_free OR id=ANY(${p.owned_maps}::text[]))`;
            if (!maps.length && !isFeatureMap(id)) return false;
          }
          const original = {...p.original_fields,[field]:id===null?{nullValue:null}:{stringValue:id}};
          await tx`UPDATE cyberrails_game.profiles SET ${tx({[field]:id,original_fields:tx.json(original)})} WHERE uid=${user.uid}`;
          if (kind==="skin") await tx`UPDATE cyberrails_game.ranking SET equipped_skin=${id},original_fields=original_fields || ${tx.json({equipped_skin:{stringValue:id}})} WHERE uid=${user.uid}`;
          if (kind==="badge") await tx`INSERT INTO cyberrails_game.badge_display(id,original_fields) VALUES(${user.uid},${tx.json({equipped:id===null?{nullValue:null}:{stringValue:id},purchased:{booleanValue:purchased}})}) ON CONFLICT(id) DO UPDATE SET original_fields=EXCLUDED.original_fields`;
          return true;
        });
        return result ? reply(200,{ok:true}) : reply(409,{error:"ITEM_UNAVAILABLE"});
      }
      if (body.action === "run.gift") {
        const {runId,count} = body.input ?? {};
        if (typeof runId !== "string" || runId.length > 128 || !Number.isSafeInteger(count) || count < 1 || Object.keys(body.input ?? {}).some(k=>!["runId","count"].includes(k))) return reply(400,{error:"INVALID_GIFT"});
        const result = await sql.begin(async tx => {
          const p = await lockProfile(tx, user.uid);
          if (!p) return false;
          const runs = await tx`SELECT *,extract(epoch FROM (clock_timestamp()-started_at::timestamptz))*1000 AS elapsed FROM cyberrails_game.runs WHERE id=${runId} AND user_id=${user.uid} FOR UPDATE`;
          const run = runs[0];
          if (!run || run.finished_at || !run.original_fields.christmas_map ||
            run.original_fields.run_mode?.stringValue === "yescoin") return false;
          const active = await tx`SELECT id FROM cyberrails_game.active_christmas_runs WHERE id=${user.uid} AND original_fields->'run'->>'stringValue'=${runId}`;
          if (!active.length) return false;
          const paid = Number(run.original_fields.tokens?.integerValue ?? 0);
          if (count <= paid) return true;
          const lastGift = Date.parse(p.original_fields?.last_gift?.mapValue?.fields?.at?.timestampValue ?? "");
          if (count !== paid+1 || !Number.isFinite(Number(run.elapsed)) || Number(run.elapsed)<count*20000 ||
              (Number.isFinite(lastGift) && Date.now() - lastGift < 19000)) return false;
          const total = Number(p.christmas_tokens)+1;
          if (!Number.isSafeInteger(total)) return false;
          const fields = {...p.original_fields,christmas_tokens:{integerValue:String(total)},last_gift:{mapValue:{fields:{run:{stringValue:runId},at:{timestampValue:new Date().toISOString()}}}}};
          await tx`UPDATE cyberrails_game.runs SET original_fields=${tx.json({...run.original_fields,tokens:{integerValue:String(count)}})} WHERE id=${runId}`;
          await tx`UPDATE cyberrails_game.profiles SET christmas_tokens=${total},original_fields=${tx.json(fields)} WHERE uid=${user.uid}`;
          return true;
        });
        return result ? reply(200,{ok:true}) : reply(409,{error:"GIFT_UNAVAILABLE"});
      }
      if (body.action === "run.finish") {
        const input = body.input ?? {};
        const { runId, replay, noRank = false, boostedMs } = input;
        if (typeof runId !== "string" || !runId || runId.length > 128) return reply(400,{error:"INVALID_RUN"});
        const yesCoin = isYesCoinReplay(replay);
        if (replay !== undefined) {
          if (!yesCoin || Object.keys(input).some(k => k !== "runId" && k !== "replay")) return reply(400,{error:"INVALID_RUN"});
        } else {
          const { ms, survivalMs = ms, stars = 0, tokens = 0, collected = 0 } = input;
          if (typeof noRank !== "boolean" || !Number.isSafeInteger(collected) || collected < 0) return reply(400,{error:"INVALID_RUN"});
          if ((noRank || collected > 0 || boostedMs !== undefined) && !owner(user)) return reply(403,{error:"ACCESS_DENIED"});
          if (!Number.isSafeInteger(ms) || ms < 0 || !Number.isSafeInteger(survivalMs) || survivalMs < ms ||
            !Number.isSafeInteger(stars) || stars < 0 || !Number.isSafeInteger(tokens) || tokens < 0 ||
            Object.keys(input).some(k => !["runId","ms","survivalMs","stars","tokens","noRank","collected","boostedMs"].includes(k)) ||
             (boostedMs !== undefined && !validBoostedClock(ms, boostedMs)))
            return reply(400,{error:"INVALID_RUN"});
        }
        const result = await sql.begin(async tx => {
          const p = await lockProfile(tx, user.uid);
          if (!p) return null;
          const runs = await tx`SELECT *, extract(epoch FROM (clock_timestamp()-started_at::timestamptz))*1000 AS elapsed FROM cyberrails_game.runs WHERE id=${runId} AND user_id=${user.uid} FOR UPDATE`;
          const run = runs[0];
          if (!run || (run.original_fields?.run_mode?.stringValue === "yescoin") !== yesCoin) return null;
          const ms = yesCoin ? yesCoinMs(replay.ticks) : input.ms;
          const survivalMs = yesCoin ? ms : input.survivalMs ?? ms;
          if (boostedMs !== undefined && (!run.original_fields?.run_map?.stringValue || run.original_fields?.run_mode?.stringValue === "duel" || yesCoin)) return null;
          const effectiveMs = boostedMs ?? ms;
          let { stars = 0, tokens = 0, collected = 0 } = input;
          if (run.finished_at) {
            const receipt=run.original_fields?.hybrid_receipt;
            if (yesCoin) return receipt?.replay?.ticks === replay.ticks && receipt.replay.moves === replay.moves
              ? receipt.result : null;
            if(!receipt || receipt.ms!==ms || receipt.stars!==stars || receipt.tokens!==tokens ||
               (receipt.survivalMs ?? receipt.ms)!==survivalMs || receipt.boostedMs!==boostedMs || receipt.noRank!==noRank || receipt.collected!==collected) return null;
            return receipt.result;
          }
          const elapsed = Number(run.elapsed);
          if (!Number.isFinite(elapsed) || survivalMs > elapsed + 10000) return null;
          if (yesCoin) {
            const config = run.original_fields.yescoin_config;
            if (!Number.isSafeInteger(config?.seed) || !Number.isFinite(config?.speedMul) || config.speedMul <= 0) return null;
            const verified = replayYesCoin(config.seed, config.speedMul, !!run.original_fields.christmas_map, replay, soloCourseVersion(config.courseVersion));
            if (!verified) return null;
            ({ stars, tokens, collected } = verified);
          }
          // The ranking clock can stop while survival and pickups continue.
          const verifiedMs = Math.max(0, Math.min(survivalMs, elapsed));
          const rewardSurvivalMs = verifiedMs + effectiveMs - ms;
          const creditedStars = yesCoin ? stars : verifiedMs < 2500 ? 0 : Math.min(stars, Math.floor(verifiedMs * 6 / 1000));
          const paid = Number(run.original_fields.tokens?.integerValue ?? 0);
          let earned = paid;
          if (run.original_fields.christmas_map) {
            const active = await tx`SELECT id FROM cyberrails_game.active_christmas_runs WHERE id=${user.uid} AND original_fields->'run'->>'stringValue'=${runId}`;
            if (active.length) earned = Math.max(paid, yesCoin ? tokens : Math.min(tokens, Math.floor(rewardSurvivalMs / 20000)));
          } else if (earned !== paid) return null;
          const giftTotal = Number(p.christmas_tokens)+earned-paid;
          if (!Number.isSafeInteger(giftTotal)) return null;
          const seconds = Math.floor(effectiveMs/1000);
          const reward = Math.floor(seconds*Math.min(10,1+Math.floor(seconds/10)*0.5))+(creditedStars+collected)*10;
          const coins = Number(p.coins)+reward;
          const best = noRank || yesCoin ? Number(p.best_time_ms) : Math.max(Number(p.best_time_ms),effectiveMs);
          const previousCoinBest = yesCoin ? Number(p.original_fields?.yescoin_best?.integerValue ?? 0) : 0;
          const coinRecord = yesCoin && collected > previousCoinBest;
          const count = Number(p.runs_count)+1;
          if (![reward,coins,best,count].every(Number.isSafeInteger)) return null;
          const finished = new Date().toISOString();
          const integer = (n:number) => ({integerValue:String(n)});
          const outcome={reward,coins,best_time_ms:best,duration_ms:effectiveMs,
            new_record: yesCoin ? coinRecord : !noRank && effectiveMs > Number(p.best_time_ms),
            ...(yesCoin ? { yescoin_collected: collected } : {})};
          const generation = yesCoin ? integer(soloCourseVersion(run.original_fields.yescoin_config.courseVersion))
            : run.original_fields?.course_version ?? { nullValue: null };
          const runFields = {...run.original_fields,
            user_id:{stringValue:user.uid},started_at:{timestampValue:new Date(run.started_at).toISOString()},
            hybrid_receipt: yesCoin ? { replay, result: outcome } : {ms,survivalMs,stars,tokens,noRank,collected,...(boostedMs !== undefined ? { boostedMs } : {}),result:outcome},
            ...(yesCoin ? { yescoin_collected: integer(collected) } : collected ? {creator_coins:integer(collected)} : {}),
            ...(noRank?{no_rank:{booleanValue:true}}:{}),finished_at:{timestampValue:finished},duration_ms:integer(effectiveMs),reward:integer(reward),...(boostedMs !== undefined ? { actual_duration_ms: integer(ms), creator_boosted_ms: integer(boostedMs) } : {}),...(earned ? {tokens:integer(earned)} : {}),...(creditedStars ? {stars:integer(creditedStars)} : {})};
          const profileFields = {...p.original_fields,coins:integer(coins),runs_count:integer(count),last_run:{stringValue:runId},christmas_tokens:integer(giftTotal),
            ...(!yesCoin ? { best_time_ms: integer(best) } : {}),
            ...(coinRecord ? { yescoin_best: integer(collected), yescoin_best_course_version: generation } : {})};
          await tx`UPDATE cyberrails_game.runs SET finished_at=${finished},duration_ms=${effectiveMs},reward=${reward},original_fields=${tx.json(runFields)} WHERE id=${runId}`;
          await tx`UPDATE cyberrails_game.profiles SET ${tx({
            coins, runs_count: count, christmas_tokens: giftTotal, original_fields: tx.json(profileFields),
            ...(!yesCoin ? { best_time_ms: best } : {}),
          })} WHERE uid=${user.uid}`;
          if (coinRecord) {
            const rankingCache = store(tx);
            await rankingCache.lock(yesCoinRankingKey);
            await rankingCache.remove("ranking_cache", yesCoinRankingKey);
          }
          if (!yesCoin && !noRank && best > 0) {
            const rankingFields = {display_name:{stringValue:p.display_name},best_time_ms:integer(best),equipped_skin:{stringValue:p.equipped_skin},
              ...(outcome.new_record ? { course_version: generation } : {})};
            await tx`INSERT INTO cyberrails_game.ranking(uid,display_name,best_time_ms,equipped_skin,original_fields) VALUES(${user.uid},${p.display_name},${best},${p.equipped_skin},${tx.json(rankingFields)}) ON CONFLICT(uid) DO UPDATE SET display_name=EXCLUDED.display_name,best_time_ms=EXCLUDED.best_time_ms,equipped_skin=EXCLUDED.equipped_skin,original_fields=cyberrails_game.ranking.original_fields || EXCLUDED.original_fields WHERE cyberrails_game.ranking.best_time_ms IS NULL OR cyberrails_game.ranking.best_time_ms <= EXCLUDED.best_time_ms`;
          }
          return outcome;
        });
        return result ? reply(200,result) : reply(409,{error:"RUN_UNAVAILABLE"});
      }
      if (body.action === "run.start") {
        if (pauseNewRuns()) return reply(503, { error: "RUN_ADMISSION_PAUSED" });
        const { christmasMap: map, mode, mapId, courseVersion: requestedCourse } = body.input ?? {};
        const yesCoin = mode === "yescoin";
        const track = mode === "duel" ? courseVersion(requestedCourse) : soloCourseVersion(requestedCourse);
        if (Object.keys(body.input ?? {}).some(k => k !== "christmasMap" && k !== "mode" && k !== "mapId" && k !== "courseVersion")
          || (requestedCourse !== undefined && (mode === undefined || requestedCourse !== track))
          || (mode !== undefined && mode !== "solo" && mode !== "duel" && !yesCoin)
          || (yesCoin ? typeof mapId !== "string" || !mapId || mapId.length > 128 || (map !== undefined && map !== mapId) : mapId !== undefined)
          || (map !== undefined && (typeof map !== "string" || !map || map.length > 128))) return reply(400,{error:"INVALID_MAP"});
        const id = crypto.randomUUID();
        const started = new Date().toISOString();
        const original = {user_id:{stringValue:user.uid},started_at:{timestampValue:started},finished_at:{nullValue:null},duration_ms:{nullValue:null},reward:{nullValue:null}};
        const ticket = await sql.begin(async tx => {
          const p = await lockProfile(tx, user.uid);
          if (!p) return null;
          if (map !== undefined) {
            const maps = await tx`SELECT id FROM cyberrails_game.maps WHERE id=${map} AND lower(name)='natal' AND published AND (is_free OR id=ANY(${p.owned_maps}::text[]))`;
            if (p.equipped_map !== map || !maps.length) return null;
          }
          let config: { seed: number; speedMul: number; courseVersion: SoloCourseVersion } | undefined;
          if (yesCoin) {
            let speedMul = 1;
            if (mapId !== DEFAULT_MAP_ID && !isFeatureMap(mapId)) {
              const [selected] = await tx`SELECT speed_mul, lower(name)='natal' AS christmas FROM cyberrails_game.maps
                WHERE id=${mapId} AND published AND (is_free OR id=ANY(${p.owned_maps}::text[]))`;
              if (!selected || selected.christmas !== (map !== undefined)) return null;
              const storedSpeed = Number(selected.speed_mul);
              if (Number.isFinite(storedSpeed) && storedSpeed > 0) speedMul = storedSpeed;
            } else if (map !== undefined) return null;
            config = { seed: crypto.getRandomValues(new Uint32Array(1))[0]!, speedMul, courseVersion: track };
          }
          const fields = {...original,...(map !== undefined ? {christmas_map:{stringValue:map}} : {}),
            ...(yesCoin || requestedCourse !== undefined ? encodeFields({ course_version: track }) : {}),
            ...(mode === "solo" ? encodeFields({ run_map: p.equipped_map || DEFAULT_MAP_ID }) : {}),
            ...(config ? { ...encodeFields({ run_mode: "yescoin", run_map: mapId }), yescoin_config: config } : {}),
            ...(mode === "duel" ? encodeFields({ run_mode: "duel" }) : {})};
          await tx`INSERT INTO cyberrails_game.runs(id,user_id,started_at,original_fields) VALUES(${id},${user.uid},${started},${tx.json(fields)})`;
          if (map !== undefined) await tx`INSERT INTO cyberrails_game.active_christmas_runs(id,original_fields) VALUES(${user.uid},${tx.json({run:{stringValue:id}})}) ON CONFLICT(id) DO UPDATE SET original_fields=EXCLUDED.original_fields`;
          return config ? { id, ...config, christmas: map !== undefined } : { id };
        });
        if (!ticket) return reply(403, { error: "ACCOUNT_UNAVAILABLE" });
        return reply(200, ticket);
      }
      if (body.action === "ranking.top" || body.action === "ranking.mine") {
        if (body.action === "ranking.mine") {
          const rows = await sql`SELECT CASE WHEN p.best_time_ms > 0 THEN (SELECT count(*) + 1 FROM cyberrails_game.ranking r WHERE r.best_time_ms > p.best_time_ms OR (r.best_time_ms=p.best_time_ms AND r.uid<p.uid)) ELSE NULL END AS position FROM cyberrails_game.profiles p WHERE p.uid=${user.uid}`;
          const [ranking] = await sql`SELECT uid,display_name,best_time_ms,equipped_skin FROM cyberrails_game.ranking WHERE uid=${user.uid}`;
          return reply(200, { position: rows[0]?.position == null ? null : Number(rows[0].position), ranking: ranking ?? null });
        }
        const snapshot = await sql.begin(async tx => {
          await tx`SELECT pg_advisory_xact_lock(720261225)`;
          const slots = await tx`SELECT floor(extract(epoch FROM clock_timestamp()) / 300)::bigint AS slot`;
          const slot = Number(slots[0].slot);
          const key = "hybrid_global";
          const cached = await tx`SELECT original_fields FROM cyberrails_game.ranking_cache WHERE id=${key}`;
          const value = cached[0]?.original_fields;
          if (value?.slot === slot && value.version === 3 && Array.isArray(value.players)) return value;
          const rows = await tx`SELECT uid AS id,display_name,best_time_ms,equipped_skin, original_fields->'course_version'->>'integerValue' AS course_version FROM cyberrails_game.ranking WHERE best_time_ms > 0 ORDER BY best_time_ms DESC,uid ASC LIMIT 100`;
          const result = { version: 3, slot, next_update_ms: (slot + 1) * 300000, players: rows.map((p,i) => ({id:p.id,display_name:p.display_name,best_time_ms:Number(p.best_time_ms),equipped_skin:p.equipped_skin,position:i+1,
            course_version:p.course_version == null ? null : Number(p.course_version)})) };
          await tx`INSERT INTO cyberrails_game.ranking_cache(id,original_fields) VALUES(${key},${tx.json(result)}) ON CONFLICT(id) DO UPDATE SET original_fields=EXCLUDED.original_fields`;
          return result;
        });
        const requested = Number(body.input?.limit ?? 50);
        const limit = Number.isFinite(requested) ? Math.max(1, Math.min(100, Math.trunc(requested))) : 50;
        const ranking = snapshot.players.slice(0, limit).map(
          ({ id, display_name, best_time_ms, equipped_skin }: {
            id: string; display_name: string; best_time_ms: number; equipped_skin: string;
          }) => ({ uid: id, display_name, best_time_ms, equipped_skin }),
        );
        return reply(200, { ...snapshot, ranking });
      }
      if (body.action === "account.permissions") {
        const rows = await sql`SELECT EXISTS(SELECT 1 FROM cyberrails_game.game_suspensions WHERE id=${user.uid}) AS suspended, EXISTS(SELECT 1 FROM cyberrails_game.user_roles WHERE id=${user.uid} AND original_fields->'role'->>'stringValue'='admin') AS admin, COALESCE((SELECT original_fields->'badges'->'arrayValue'->'values' FROM cyberrails_game.player_badges WHERE id=${user.uid}), '[]'::jsonb) AS badges`;
        if (rows[0].suspended) return reply(403, { error: "ACCOUNT_SUSPENDED" });
        const admin = owner(user) || rows[0].admin === true;
        return reply(200, { uid: user.uid, role: admin ? "admin" : null, suspended: false, admin, badges: (Array.isArray(rows[0].badges) ? rows[0].badges : []).map((v: { stringValue?: unknown }) => v?.stringValue).filter((v: unknown) => v === "admin" || v === "creator" || v === "verified") });
      }
      if (body.action === "profile.ensure") {
        const name = (user.displayName || user.email?.split("@")[0] || "Jogador").trim().slice(0,24) || "Jogador";
        const created = new Date().toISOString();
        const original = {display_name:{stringValue:name},email:user.email===null?{nullValue:null}:{stringValue:user.email},coins:{integerValue:"0"},best_time_ms:{integerValue:"0"},runs_count:{integerValue:"0"},equipped_skin:{stringValue:"corredor"},equipped_map:{nullValue:null},equipped_trail:{nullValue:null},owned_skins:{arrayValue:{values:[{stringValue:"corredor"}]}},owned_maps:{arrayValue:{}},last_run:{nullValue:null},last_code:{nullValue:null},created_at:{timestampValue:created}};
        await sql`INSERT INTO cyberrails_game.profiles(uid,display_name,email,coins,best_time_ms,runs_count,equipped_skin,owned_skins,owned_maps,owned_trails,christmas_tokens,created_at,original_fields) SELECT ${user.uid},${name},${user.email},0,0,0,'corredor',ARRAY['corredor']::text[],ARRAY[]::text[],ARRAY[]::text[],0,${created},${sql.json(original)} WHERE NOT EXISTS (SELECT 1 FROM cyberrails_game.game_suspensions WHERE id=${user.uid}) ON CONFLICT(uid) DO NOTHING`;
      }
      const rows = await sql`SELECT display_name,email,coins,best_time_ms,runs_count,equipped_skin,equipped_map,equipped_trail,owned_skins,owned_maps,owned_trails,christmas_tokens,owned_capes,equipped_cape,owned_holiday_badges,equipped_badge,created_at,original_fields->'owned_stars' as owned_stars,original_fields->'equipped_star' as equipped_star FROM cyberrails_game.profiles WHERE uid = ${user.uid} AND NOT EXISTS (SELECT 1 FROM cyberrails_game.game_suspensions WHERE id = ${user.uid})`;
      if (!rows.length) return reply(404, { error: "PROFILE_UNAVAILABLE" });
      const p = rows[0];
      const values = [p.coins,p.best_time_ms,p.runs_count,p.christmas_tokens].map(Number);
      if (!values.every(Number.isSafeInteger)) return reply(500, { error: "INVALID_PROFILE_NUMERIC" });
      const profile = { uid: user.uid, ...p, owned_stars:unpack(p).owned_stars??[],equipped_star:unpack(p).equipped_star??null, coins: values[0], best_time_ms: values[1], runs_count: values[2], christmas_tokens: values[3], owned_capes: p.owned_capes ?? [], owned_holiday_badges: p.owned_holiday_badges ?? [] };
      return reply(200, { ...profile, profile, ...(body.action === "profile.ensure" ? { created_or_existing: true } : {}) });
  } catch (error) {
    if (error instanceof Fault) return reply(error.status,{error:error.message});
    return reply(503, { error: "BACKEND_UNAVAILABLE" });
  }
 };
}

if (import.meta.main || Deno.env.has("DENO_DEPLOYMENT_ID")) {
  const url=Deno.env.get("SUPABASE_DB_URL");
  Deno.serve(handler(url ? postgres(url, {max:2,connect_timeout:10,idle_timeout:5,prepare:false}) : undefined));
}
