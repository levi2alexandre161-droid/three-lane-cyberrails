import {
  botScore,
  replayRanked,
  MODES,
  RANKED_HZ,
  RANKED_LIMIT,
  rankedDelta,
  rankedOutcome,
  type RankedMode,
} from "../_shared/runner/competitive.ts";
import { fields, requireThat, store, text, unpack, type Tx } from "./storage.ts";

const TABLE = "ranking_cache";
const WAIT_MS = 30_000;
const START_MS = 5_000;
const MATCH_MS = 120_000;
const AI_DAILY = 8;
const PAIR_COOLDOWN = 15 * 60_000;

type Stats = { wins: number; losses: number; draws: number };
type Rating = { points: number; online: Stats; ai: Stats; day: string; attempts: number };
type Result = { outcome: "win" | "loss" | "draw"; delta: number; points: number };
type Ticket = { uid: string; points: number; queuedAt: number; expires: number };
type Match = {
  id: string;
  mode: RankedMode;
  botVersion?: number;
  players: string[];
  seed: number;
  starts: number;
  expires: number;
  scores: Record<string, number>;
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

export async function ranked(tx: Tx, uid: string, action: string, input: Record<string, unknown>) {
  const { get, put, remove, lock, profile } = store(tx);
  const pointer = "competitive:active:" + uid;
  const queueId = (player: string) => "competitive:queue:" + player;
  const matchId = (id: string) => "competitive:match:" + id;
  let now = Date.now();

  async function writeRating(player: string, rating: Rating) {
    await tx`update cyberrails_game.profiles set original_fields=original_fields ||
      ${tx.json(fields({ competitive: rating }))} where uid=${player}`;
  }

  async function settle(match: Match) {
    if (Object.keys(match.results).length) return;
    const ready = match.players.every((player) => Object.hasOwn(match.scores, player));
    if (!ready && now < match.expires) return;

    const bot = match.mode === "online" ? null : botScore(match.seed, match.mode, match.botVersion);
    for (const player of [...match.players].sort()) {
      const rating = ratingOf((await profile(player)).original_fields);
      const other = match.players.find((id) => id !== player);
      const mine = match.scores[player] ?? -1;
      const theirs = bot ?? (other ? (match.scores[other] ?? -1) : -1);
      const outcome = rankedOutcome(mine, theirs);
      const delta = rankedDelta(match.mode, outcome, rating.points);
      rating.points += delta;
      const stats = match.mode === "online" ? rating.online : rating.ai;
      stats[outcome === "win" ? "wins" : outcome === "loss" ? "losses" : "draws"]++;
      await writeRating(player, rating);
      match.results[player] = { outcome, delta, points: rating.points };
    }
    await put(TABLE, matchId(match.id), { ...match });
  }

  const view = (match: Match) => ({
    id: match.id,
    seed: match.seed,
    mode: match.mode,
    botVersion: match.botVersion ?? 1,
    starts: match.starts,
    expires: match.expires,
    serverTime: now,
    submitted: Object.hasOwn(match.scores, uid),
    result: match.results[uid] ?? null,
  });

  if (action === "ranked.profile") {
    const [row] = await tx`select original_fields from cyberrails_game.profiles where uid=${uid}`;
    requireThat(row, 409, "Crie seu perfil antes de jogar.");
    return publicRating(ratingOf(row.original_fields));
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
        requireThat(
          typeof ticks === "number" && ticks <= RANKED_LIMIT && typeof moves === "string",
        );
        requireThat(
          (ticks * 1000) / RANKED_HZ <= now - match.starts + 250,
          409,
          "O tempo da corrida ainda não foi atingido.",
        );
        const score = replayRanked(match.seed, ticks, moves);
        requireThat(score !== null, 400, "Os comandos registrados não reproduzem o resultado.");
        match.scores[uid] = score;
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
  const rating = ratingOf((await profile(uid)).original_fields);
  const players = [uid];
  if (mode === "online") {
    const previous = (await get(TABLE, queueId(uid))) as Ticket | null;
    if (action === "ranked.queue" && (!previous || previous.expires <= now))
      return { match: null, queued: false };
    const tickets = await tx`select id,original_fields from cyberrails_game.ranking_cache
      where id like 'competitive:queue:%'
        and (original_fields->'expires'->>'integerValue')::bigint > ${now}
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
      });
      return { match: null, queued: true };
    }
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
  const id = crypto.randomUUID();
  const starts = now + START_MS;
  const match: Match = {
    id,
    mode,
    players,
    ...(mode !== "online" && input.botVersion === 2 ? { botVersion: 2 } : {}),
    seed: crypto.getRandomValues(new Uint32Array(1))[0]! || 1,
    starts,
    expires: starts + MATCH_MS,
    scores: {},
    results: {},
  };
  for (const player of players) {
    await remove(TABLE, queueId(player));
    await put(TABLE, "competitive:active:" + player, { id });
  }
  if (players[1]) await put(TABLE, pairKey(uid, players[1]), { at: now });
  await put(TABLE, matchId(id), { ...match });
  return { match: view(match), queued: false };
}

function pairKey(first: string, second: string) {
  return "competitive:pair:" + JSON.stringify([first, second].sort());
}
