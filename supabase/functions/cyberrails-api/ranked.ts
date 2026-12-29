import {
  botScore,
  ENDURANCE_BOT_VERSION,
  inspectRankedReplay,
  isBotMode,
  LEGACY_SKILLED_BOT_VERSION,
  LONG_REPLAY_PREFIX,
  MODES,
  RANKED_HZ,
  RANKED_LIMIT,
  rankedDelta,
  rankedLimit,
  rankedOutcome,
  selectEnduranceRival,
  SKILLED_BOT_VERSION,
  type RankedMode,
} from "../_shared/runner/competitive.ts";
import { COURSE_VERSION, courseVersion, type CourseVersion } from "../_shared/runner/course.ts";
import { fields, requireThat, store, text, unpack, type Tx } from "./storage.ts";
import { creditCompetitiveProgress } from "./progression.ts";
import { weekStart } from "./run-archive.ts";

const TABLE = "ranking_cache";
const WAIT_MS = 30_000;
const START_MS = 5_000;
const SUBMISSION_GRACE_MS = 30_000;
const MATCH_MS = 1000 * RANKED_LIMIT / RANKED_HZ + SUBMISSION_GRACE_MS;
const AI_DAILY = 8;
const PAIR_COOLDOWN = 15 * 60_000;

type Stats = { wins: number; losses: number; draws: number };
type Rating = { points: number; online: Stats; ai: Stats; day: string; attempts: number };
type Result = { outcome: "win" | "loss" | "draw"; delta: number; points: number; tournamentTicks?: number };
type Ticket = { uid: string; points: number; queuedAt: number; expires: number; courseVersion?: CourseVersion };
type Match = {
  id: string;
  mode: RankedMode;
  botVersion?: number;
  botTicks?: number;
  courseVersion?: CourseVersion;
  direct?: boolean;
  players: string[];
  seed: number;
  starts: number;
  expires: number;
  scores: Record<string, number>;
  metrics?: Record<string, { distance: number; precision: number }>;
  week?: string;
  results: Record<string, Result>;
};

const emptyStats = () => ({ wins: 0, losses: 0, draws: 0 });
const ratingOf = (original: Record<string, unknown>): Rating =>
  unpack(original).competitive ?? {
    points: 0,
    online: emptyStats(),
    ai: emptyStats(),
    day: "",
    attempts: 0,
  };
const publicRating = ({ points, online, ai }: Rating) => ({ points, online, ai });

async function createMatch(tx: Tx, players: string[], mode: RankedMode, now: number, botVersion?: number, week?: string, direct = false, track: CourseVersion = 1) {
  const { put, remove } = store(tx);
  const starts = now + (direct ? 25_000 : START_MS);
  let seed = week ? Math.floor(Date.parse(week) / 86_400_000) : crypto.getRandomValues(new Uint32Array(1))[0]! || 1;
  let botTicks: number | undefined;
  if ((botVersion === SKILLED_BOT_VERSION || botVersion === ENDURANCE_BOT_VERSION) && (mode === "hard" || mode === "impossible")) {
    const rival = selectEnduranceRival(mode, seed, botVersion);
    requireThat(rival, 503, "RIVAL_UNAVAILABLE");
    ({ seed, ticks: botTicks } = rival);
  }
  const duration = rankedLimit(mode, botVersion) * 1000 / RANKED_HZ;
  const match: Match = {
    id: crypto.randomUUID(), mode, players, starts, expires: starts + duration + SUBMISSION_GRACE_MS, scores: {}, results: {},
    seed,
    ...(botVersion ? { botVersion } : {}),
    ...(botTicks !== undefined ? { botTicks } : {}),
    courseVersion: track,
    ...(week ? { week } : {}),
    ...(direct ? { direct } : {}),
  };
  for (const player of players) {
    await remove(TABLE, "competitive:queue:" + player);
    await put(TABLE, "competitive:active:" + player, { id: match.id });
  }
  await put(TABLE, "competitive:match:" + match.id, { ...match });
  return match;
}

export async function admitDirectRanked(tx: Tx, first: string, second: string) {
  const { get, lock } = store(tx);
  await lock("competitive:v1");
  const now = Date.now();
  for (const uid of [first, second]) {
    const ticket = await get(TABLE, "competitive:queue:" + uid);
    requireThat(!ticket || ticket.expires <= now, 409, "Um jogador já está na fila ranqueada.");
    const active = await get(TABLE, "competitive:active:" + uid);
    const match = active && await get(TABLE, "competitive:match:" + active.id);
    requireThat(!match || match.expires <= now || Object.keys(match.results ?? {}).length, 409, "Um jogador já está em uma disputa.");
  }
  const match = await createMatch(tx, [first, second], "online", now, undefined, undefined, true);
  return match.id;
}

export async function ranked(tx: Tx, uid: string, action: string, input: Record<string, unknown>) {
  const { get, put, remove, lock, profile } = store(tx);
  const pointer = "competitive:active:" + uid;
  const queueId = (player: string) => "competitive:queue:" + player;
  const matchId = (id: string) => "competitive:match:" + id;
  let now = Date.now();
  const week = weekStart(new Date(now));
  const tournamentEntry = (period: string, player: string) => "tournament:" + period.slice(0, 10) + ":" + player;

  async function writeRating(player: string, rating: Rating) {
    await tx`update cyberrails_game.profiles set original_fields=original_fields ||
      ${tx.json(fields({ competitive: rating }))} where uid=${player}`;
  }

  async function settle(match: Match) {
    if (Object.keys(match.results).length) return;
    const ready = match.players.every((player) => Object.hasOwn(match.scores, player));
    if (!ready && now < match.expires) return;

    const bot = isBotMode(match.mode)
      ? match.botTicks ?? botScore(match.seed, match.mode, match.botVersion, courseVersion(match.courseVersion)) : null;
    for (const player of [...match.players].sort()) {
      const row = await profile(player);
      const rating = ratingOf(row.original_fields);
      const other = match.players.find((id) => id !== player);
      const mine = match.scores[player] ?? -1;
      if (match.mode === "tournament" && match.week) {
        const key = tournamentEntry(match.week, player);
        const entry = await get(TABLE, key);
        if (mine > (entry?.ticks ?? 0)) await put(TABLE, key, { ticks: mine });
        match.results[player] = { outcome: "draw", delta: 0, points: rating.points, tournamentTicks: Math.max(0, mine) };
        continue;
      }
      const theirs = bot ?? (other ? (match.scores[other] ?? -1) : -1);
      const outcome = rankedOutcome(mine, theirs);
      const delta = rankedDelta(match.mode, outcome, rating.points, !match.direct, match.botVersion ?? 1);
      if (match.direct) {
        match.results[player] = { outcome, delta, points: rating.points };
        continue;
      }
      rating.points += delta;
      const stats = match.mode === "online" ? rating.online : rating.ai;
      stats[outcome === "win" ? "wins" : outcome === "loss" ? "losses" : "draws"]++;
      await writeRating(player, rating);
      if (match.mode !== "easy") await creditCompetitiveProgress(tx, player, row.original_fields,
        match.starts, delta, match.metrics?.[player]);
      match.results[player] = { outcome, delta, points: rating.points };
    }
    await put(TABLE, matchId(match.id), { ...match });
  }

  const view = (match: Match) => ({
    id: match.id,
    seed: match.seed,
    mode: match.mode,
    botVersion: match.botVersion ?? 1,
    limitTicks: rankedLimit(match.mode, match.botVersion),
    courseVersion: courseVersion(match.courseVersion),
    starts: match.starts,
    expires: match.expires,
    serverTime: now,
    submitted: Object.hasOwn(match.scores, uid),
    result: match.results[uid] ?? null,
    ...(match.direct ? { direct: true } : {}),
  });

  if (action === "ranked.profile") {
    const [row] = await tx`select original_fields from cyberrails_game.profiles where uid=${uid}`;
    requireThat(row, 409, "Crie seu perfil antes de jogar.");
    return publicRating(ratingOf(row.original_fields));
  }
  if (action === "ranked.tournament") {
    const start = week;
    const end = new Date(Date.parse(start) + 7 * 86_400_000).toISOString();
    const prefix = "tournament:" + start.slice(0, 10) + ":";
    const board = await tx`select p.uid, p.display_name, (c.original_fields->'ticks'->>'integerValue')::int as ticks
      from cyberrails_game.ranking_cache c join cyberrails_game.profiles p on
        p.uid=substring(c.id, ${prefix.length + 1}::int)
      where starts_with(c.id,${prefix}) and (c.original_fields->'ticks'->>'integerValue')::int > 0
        and not exists(select 1 from cyberrails_game.game_suspensions s where s.id=p.uid)
      order by ticks desc, p.uid limit 100`;
    const own = await get(TABLE, tournamentEntry(start, uid));
    return { start, end, attempts: own?.attempts ?? 0, board };
  }

  // All queued matches, admissions and settlement writes are serialized. Other game modes use separate keys.
  await lock("competitive:v1");
  now = Date.now();
  const active = await get(TABLE, pointer);
  if (["ranked.status", "ranked.submit", "ranked.start", "ranked.queue"].includes(action)) {
    const id =
      action === "ranked.status" || action === "ranked.submit"
        ? (input.id ?? active?.id)
        : active?.id;
    if (id !== undefined && id !== null) {
      const key = text(id, 36);
      const match = (await get(TABLE, matchId(key))) as Match | null;
      requireThat(match && match.players.includes(uid), 404, "Disputa não encontrada.");
      if (action === "ranked.submit" && !Object.hasOwn(match.scores, uid) && !match.results[uid]) {
        requireThat(now >= match.starts && now < match.expires, 409, "A disputa já expirou.");
        const ticks = input.ticks;
        const moves = input.moves;
        const limit = rankedLimit(match.mode, match.botVersion);
        requireThat(
          typeof ticks === "number" && ticks <= limit && typeof moves === "string",
        );
        requireThat(
          (ticks * 1000) / RANKED_HZ <= now - match.starts + 250,
          409,
          "O tempo da corrida ainda não foi atingido.",
        );
        const replay = inspectRankedReplay(match.seed, ticks, moves, courseVersion(match.courseVersion), limit);
        requireThat(replay, 400, "Os comandos registrados não reproduzem o resultado.");
        match.scores[uid] = replay.ticks;
        (match.metrics ??= {})[uid] = { distance: replay.distance, precision: replay.precision };
        const replayKey = limit > RANKED_LIMIT ? LONG_REPLAY_PREFIX + uid
          : courseVersion(match.courseVersion) === 2 ? "replay:best:v2:" + uid : "replay:best:" + uid;
        const previousReplay = await get(TABLE, replayKey);
        if (!match.direct && replay.ticks > (previousReplay?.ticks ?? 0)) await put(TABLE, replayKey, {
          seed: match.seed, ticks: replay.ticks, moves, savedAt: now, version: 1, courseVersion: courseVersion(match.courseVersion),
          ...(limit > RANKED_LIMIT ? { limitTicks: limit } : {}),
        });
        await put(TABLE, matchId(match.id), { ...match });
      }
      await settle(match);
      if (action !== "ranked.start" || !match.results[uid])
        return { match: view(match), queued: false };
      await remove(TABLE, pointer);
    } else if (action === "ranked.submit") {
      requireThat(false, 404, "Disputa não encontrada.");
    }
    if (action === "ranked.status") {
      const ticket = await get(TABLE, queueId(uid));
      return { match: null, queued: !!ticket && ticket.expires > now };
    }
  }
  if (action === "ranked.cancel") {
    await remove(TABLE, queueId(uid));
    return { ok: true };
  }
  requireThat(action === "ranked.start" || action === "ranked.queue", 404);
  const mode = action === "ranked.queue" ? "online" : (input.mode as RankedMode);
  requireThat(MODES.includes(mode));
  const skilled = mode === "hard" || mode === "impossible";
  const requested = input.botVersion;
  const extended = skilled && (requested === ENDURANCE_BOT_VERSION || requested === SKILLED_BOT_VERSION);
  const botVersion = extended ? requested
    : mode === "impossible" || (mode === "hard" && requested === LEGACY_SKILLED_BOT_VERSION) ? LEGACY_SKILLED_BOT_VERSION
      : isBotMode(mode) && requested === 2 ? 2 : undefined;
  let track = mode === "tournament" ? 1 as const
    : mode === "impossible" || extended ? COURSE_VERSION : courseVersion(input.courseVersion);
  const rating = ratingOf((await profile(uid)).original_fields);
  const players = [uid];
  if (mode === "online") {
    const previous = (await get(TABLE, queueId(uid))) as Ticket | null;
    if (action === "ranked.queue" && (!previous || previous.expires <= now))
      return { match: null, queued: false };
    if (action === "ranked.queue") track = courseVersion(previous?.courseVersion);
    const tickets = await tx`select id,original_fields from cyberrails_game.ranking_cache
      where id like 'competitive:queue:%'
        and (original_fields->'expires'->>'integerValue')::bigint > ${now}
        and coalesce(original_fields->'courseVersion'->>'integerValue', '1') = ${String(track)}
        and id <> ${queueId(uid)}
      order by (original_fields->'queuedAt'->>'integerValue')::bigint limit 60`;
    for (const row of tickets) {
      const ticket = unpack(row.original_fields) as Ticket;
      const spread = 1500 + Math.floor((now - ticket.queuedAt) / 1000) * 100;
      if (Math.abs(rating.points - ticket.points) > spread) continue;
      if (await get("game_suspensions", ticket.uid)) continue;
      const pair = await get(TABLE, pairKey(uid, ticket.uid));
      if (pair && now - pair.at < PAIR_COOLDOWN) continue;
      players.push(ticket.uid);
      break;
    }
    if (players.length === 1) {
      await put(TABLE, queueId(uid), {
        uid,
        points: rating.points,
        queuedAt: previous && previous.expires > now ? previous.queuedAt : now,
        expires: now + WAIT_MS,
        courseVersion: track,
      });
      return { match: null, queued: true };
    }
  } else if (mode === "tournament") {
    const entry = tournamentEntry(week, uid);
    const previous = await get(TABLE, entry);
    requireThat((previous?.attempts ?? 0) < 3, 409, "Você usou as três tentativas deste torneio.");
    requireThat(now + START_MS + MATCH_MS < Date.parse(week) + 7 * 86_400_000, 409,
      "O torneio desta semana está encerrando. Volte na próxima rodada.");
    await put(TABLE, entry, { attempts: (previous?.attempts ?? 0) + 1 });
  } else if (mode !== "easy") {
    const today = new Date(now).toISOString().slice(0, 10);
    if (rating.day !== today) {
      rating.day = today;
      rating.attempts = 0;
    }
    requireThat(
      rating.attempts < AI_DAILY,
      409,
      "Limite diário de disputas competitivas contra IA atingido.",
    );
    rating.attempts++;
    await writeRating(uid, rating);
  }
  const match = await createMatch(tx, players, mode, now, botVersion,
    mode === "tournament" ? week : undefined, false, track);
  if (players[1]) await put(TABLE, pairKey(uid, players[1]), { at: now });
  return { match: view(match), queued: false };
}

function pairKey(first: string, second: string) {
  return "competitive:pair:" + JSON.stringify([first, second].sort());
}
