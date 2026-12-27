import { fields, requireThat, store, unpack, type Tx } from "./storage.ts";

export const achievementSkin = "sentinela-da-pista";
const minimumRunMs = 20_000;
type Progress = {
  meters: number;
  precision: number;
  seasons: Record<string, number>;
  claimed: string[];
  goal: number;
};

const defaults = (): Progress => ({ meters: 0, precision: 0, seasons: {}, claimed: [], goal: 60 });
function read(original: Record<string, unknown>): Progress {
  return { ...defaults(), ...unpack(original).progression };
}

function month(date: Date, offset = 0) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1)).toISOString().slice(0, 7);
}

// Called with the same profile lock and transaction used to settle the ranked result.
export async function creditCompetitiveProgress(tx: Tx, uid: string, original: Record<string, unknown>,
  starts: number, delta: number, metrics: { distance: number; precision: number } | undefined) {
  const progress = read(original);
  const season = month(new Date(starts));
  progress.meters += metrics?.distance ?? 0;
  progress.precision += metrics?.precision ?? 0;
  progress.seasons[season] = Math.max(0, (progress.seasons[season] ?? 0) + delta);
  await tx`update cyberrails_game.profiles
    set original_fields=original_fields || ${tx.json(fields({ progression: progress }))} where uid=${uid}`;
}

export async function progression(tx: Tx, uid: string, action: string, input: Record<string, unknown>) {
  const row = await store(tx).profile(uid);
  const progress = read(row.original_fields);
  const now = new Date();
  const current = month(now);
  const previous = month(now, -1);
  const next = month(now, 1);
  if (action === "progression.goal") {
    const seconds = input.seconds;
    requireThat(typeof seconds === "number" && Number.isInteger(seconds) && seconds >= 20 && seconds <= 600, 400,
      "Escolha entre 20 e 600 segundos.");
    progress.goal = seconds;
    await tx`update cyberrails_game.profiles
      set original_fields=original_fields || ${tx.json(fields({ progression: progress }))} where uid=${uid}`;
    return { ok: true };
  }
  requireThat(action === "progression.get" || action === "progression.claim", 404);
  const [counts] = await tx`
    select count(*) as total,
      count(*) filter(where finished_at >= ${current + "-01"} and finished_at < ${next + "-01"}) as monthly,
      count(distinct substring(finished_at,1,10)) as days,
      count(distinct original_fields->'run_map'->>'stringValue') as maps,
      coalesce(max(duration_ms),0) as best
    from cyberrails_game.runs where user_id=${uid} and finished_at is not null and duration_ms >= ${minimumRunMs}
      and original_fields ? 'hybrid_receipt'
      and coalesce(original_fields->'no_rank'->>'booleanValue','false') <> 'true'
      and (original_fields->'run_mode'->>'stringValue') is distinct from 'duel'`;
  const reward = (id: string, name: string, value: number, target: number, coins: number, unit: string, skin?: string) => ({
    id, name, value, target, coins, unit, skin: skin ?? null, claimed: progress.claimed.includes(id),
  });
  const previousPoints = progress.seasons[previous] ?? 0;
  const rewards = [
    reward("distance-2000", "Sentinela da Pista", progress.meters, 2000, 0, "m ranqueados", achievementSkin),
    reward("precision-12", "Reflexos afiados", progress.precision, 12, 300, "desvios próximos"),
    reward("days-5", "Cinco dias de pista", Number(counts.days), 5, 250, "dias de jogo"),
    reward("maps-3", "Explorador", Number(counts.maps), 3, 400, "mapas"),
    reward("level-3", "Nível 3", Number(counts.total), 20, 300, "corridas"),
    reward("level-5", "Nível 5", Number(counts.total), 40, 450, "corridas"),
    reward("chest-15", "Baú da Estação", Number(counts.total), 15, 250, "corridas"),
    reward("pass:" + current + ":5", "Passe gratuito · Marco 1", Number(counts.monthly), 5, 150, "corridas no mês"),
    reward("pass:" + current + ":20", "Passe gratuito · Marco 2", Number(counts.monthly), 20, 350, "corridas no mês"),
    reward("season:" + previous, "Recompensa da temporada anterior", previousPoints, 200, Math.min(1000, 100 + Math.floor(previousPoints / 200) * 50), "pontos"),
  ];
  if (action === "progression.claim") {
    const item = rewards.find(entry => entry.id === input.id);
    requireThat(item && item.value >= item.target, 409, "Esse objetivo ainda não foi atingido.");
    if (!item.claimed) {
      progress.claimed.push(item.id);
      const coins = Number(row.coins) + item.coins;
      requireThat(Number.isSafeInteger(coins), 409);
      const skins: string[] = [...new Set<string>([...(row.owned_skins ?? []), ...(item.skin ? [item.skin] : [])])];
      await tx`update cyberrails_game.profiles set coins=${coins}, owned_skins=${skins},
        original_fields=original_fields || ${tx.json(fields({ coins, owned_skins: skins, progression: progress }))}
        where uid=${uid}`;
    }
    return { ok: true };
  }
  return {
    season: current, previous, endsAt: next + "-01T00:00:00.000Z",
    seasonPoints: progress.seasons[current] ?? 0, previousPoints,
    level: 1 + Math.floor(Number(counts.total) / 10),
    goal: progress.goal, bestSeconds: Math.floor(Number(counts.best) / 1000), rewards,
  };
}
