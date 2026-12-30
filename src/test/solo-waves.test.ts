import { describe, expect, it } from "vitest";
import {
  applyAction,
  createSim,
  createSoloSim,
  LANES,
  BAR_BOTTOM,
  COIN_R,
  PLAYER_HALF_D,
  SLIDE_H,
  TRAIN_H,
  step,
  type SimState,
} from "../game/sim/sim";
import { EXPANDED_SOLO_COURSE_VERSION, MIXED_SOLO_COURSE_VERSION, SOLO_COURSE_VERSION, SPACED_SOLO_COURSE_VERSION } from "../../supabase/functions/_shared/runner/course";

function course() {
  const s = createSoloSim(1);
  s.nextSpawnAt = Infinity;
  return s;
}

function train(s: SimState, lane: number, front: number, vz = 0) {
  s.entities.push({ id: s.nextId++, kind: "train", lane, z: front - 10, len: 20, vz, variant: 0 });
}

function ticks(s: SimState, n: number) {
  for (let i = 0; i < n; i++) step(s, 1 / 60);
}

describe("pista mista nas partidas Solo", () => {
  it.each([0.7, 1, 1.6])("mistura as burlas e os trechos novos com espaço de reação a %sx", speedMul => {
    for (let seed = 1; seed <= 24; seed++) {
      const s = createSoloSim(seed, speedMul, false, false, "nocoin", MIXED_SOLO_COURSE_VERSION);
      s.solo!.trackVariations = true;
      const kinds = new Set<string>();
      const groups = new Map<number, number>();
      let nextId = s.nextId;
      let previousGroup = 0;
      let lastContact = 0;
      let group = 0;
      for (let tick = 0; tick < 145 * 60; tick++) {
        step(s, 1 / 60);
        if (s.nextId !== nextId) {
          const items = s.entities.filter(e => e.id >= nextId);
          group++;
          for (const e of items) groups.set(e.id, group);
          nextId = s.nextId;
          if (items.filter(e => e.kind === "coin" && e.y === undefined).length === 9 && !items.some(e => e.kind === "train"))
            kinds.add(items.some(e => e.jumpableBar) ? "rows-bar" : "rows");
          if (items.filter(e => e.platform === "white-low" && !e.ramp).length === 2) kinds.add("nerdola");
          if (items.some(e => e.fromSiding)) kinds.add("siding");
          if (items.some(e => e.rampBase === 0.6)) kinds.add("fork");
          if (items.some(e => e.movesVertically)) kinds.add("gates");
          if (items.some(e => e.signal === "jump")) kinds.add("steps");
        }
        for (const e of s.entities) {
          if (e.kind === "signal" || e.kind === "token" || e.kind === "rocket" || e.airborneCoin) continue;
          if (e.z + e.len / 2 + (e.ramp ?? 0) < -PLAYER_HALF_D || e.z - e.len / 2 > PLAYER_HALF_D) continue;
          const currentGroup = groups.get(e.id)!;
          if (previousGroup && currentGroup !== previousGroup) {
            expect(currentGroup).toBeGreaterThan(previousGroup);
            expect(s.time - lastContact).toBeGreaterThanOrEqual(0.95);
          }
          previousGroup = currentGroup;
          lastContact = s.time;
        }
        // Scan the whole generated track independently of collisions with the idle runner.
        s.dead = false;
        s.cause = null;
        s.dizzyUntil = s.boostUntil = 0;
      }
      expect([...kinds].sort(), `seed ${seed}`).toEqual(["fork", "gates", "nerdola", "rows", "rows-bar", "siding", "steps"]);
    }
  });

  it.each([0.7, 1, 1.6])("faz o trem de frente atravessar a pista a %sx sem parar nem sair dos trilhos", speedMul => {
    for (const mode of ["nocoin", "yescoin"] as const) {
      const s = createSoloSim(19, speedMul, false, false, mode, SOLO_COURSE_VERSION);
      while (!s.entities.length) ticks(s, 1);
      expect(s.entities).toHaveLength(1);
      const approaching = s.entities[0]!;
      const { id, lane, vz } = approaching;
      expect(approaching.kind).toBe("train");
      expect(approaching.z + approaching.len / 2).toBeLessThan(-110);
      expect(vz).toBeGreaterThanOrEqual(12);
      s.lane = (lane + 1) % LANES.length;
      s.x = LANES[s.lane]!;
      for (let frame = 0; frame < 1000 && approaching.z - approaching.len / 2 < PLAYER_HALF_D; frame++) {
        const before = approaching.z;
        ticks(s, 1);
        expect(approaching.id).toBe(id);
        expect(approaching.z - before).toBeCloseTo((s.speed + vz) / 60);
        expect(approaching.vz).toBe(vz);
        expect(approaching.lane).toBe(lane);
        expect(approaching.railOffset ?? 0).toBe(0);
      }
      expect(approaching.z - approaching.len / 2).toBeGreaterThanOrEqual(PLAYER_HALF_D);
      expect(s.dead).toBe(false);
    }
  });

  it("gera a mesma geometria para a mesma semente no YesCoin e no NoCoin", () => {
    function generate(mode: "nocoin" | "yescoin") {
      const s = createSoloSim(42, 1, false, false, mode, SOLO_COURSE_VERSION);
      s.solo!.trackVariations = true;
      const waves = [];
      for (let i = 0; i < 16; i++) {
        // Visit each spawn point with an empty approach so neither coin rule can affect generation.
        while (s.distance < s.nextSpawnAt) {
          step(s, 1 / 60);
          if (s.entities.length) break;
        }
        waves.push(s.entities.map(e => ({
          kind: e.kind, lane: e.lane, z: e.z, y: e.y, platform: e.platform, ramp: e.ramp,
          fromSiding: e.fromSiding, movesVertically: e.movesVertically,
        })));
        s.entities.length = 0;
      }
      return waves;
    }
    const nocoin = generate("nocoin");
    expect(nocoin.every(wave => wave.length > 0)).toBe(true);
    expect(generate("yescoin")).toEqual(nocoin);
  });
});

describe("novos treinos de três fileiras", () => {
  it.each([0.7, 1, 1.6])("afasta as barreiras apenas nas versões novas e no treino a %sx", speedMul => {
    const position = (version: typeof SPACED_SOLO_COURSE_VERSION | typeof EXPANDED_SOLO_COURSE_VERSION,
      mode: "nocoin" | "yescoin", training = false) => {
      const s = createSoloSim(22, speedMul, false, false, mode, version);
      s.solo!.mixedWave = 5;
      if (training) s.solo!.training = "rows-bar";
      s.nextSpawnAt = 0;
      ticks(s, 1);
      const gate = s.entities.find(e => e.lane === 1 && e.kind === "bar")!;
      const ground = s.entities.filter(e => e.lane === 1 && e.kind === "coin" && e.y === undefined);
      const arc = s.entities.filter(e => e.lane === 1 && e.kind === "coin" && e.y !== undefined);
      return { gap: ground[2]!.z - gate.z, coins: ground.map(e => e.z), arc: arc.map(e => e.z - gate.z) };
    };
    const previous = position(EXPANDED_SOLO_COURSE_VERSION, "yescoin");
    const current = position(SPACED_SOLO_COURSE_VERSION, "yescoin");
    expect(current.gap).toBeGreaterThan(previous.gap);
    expect(current.coins).toEqual(previous.coins);
    expect(current.arc).toEqual(previous.arc);
    expect(position(SPACED_SOLO_COURSE_VERSION, "nocoin")).toEqual(current);
    expect(position(EXPANDED_SOLO_COURSE_VERSION, "nocoin", true)).toEqual(current);
  });

  it.each([0.7, 1, 1.6])("permite a Nerdola com um pulo só a %sx, inclusive a 30 FPS", speedMul => {
    for (const time of [0, 120]) for (const fps of [30, 60, 144]) {
      const dt = 1 / fps;
      function cross(jumpLead: number) {
        const s = createSoloSim(22, speedMul, false, false, "nocoin");
        s.time = time;
        s.solo!.training = "nerdola";
        s.nextSpawnAt = 0;
        step(s, dt);
        s.nextSpawnAt = Infinity;
        const coins = s.entities.filter(e => e.kind === "coin" && e.lane === 1);
        let jumped = false;
        for (let frame = 0; frame < fps * 16 && coins.at(-1)!.z < 2 && !s.dead; frame++) {
          if (!jumped && coins[0]!.z >= -s.speed * jumpLead) {
            jumped = true;
            applyAction(s, "jump");
          }
          step(s, dt);
        }
        return { dead: s.dead, cause: s.cause, cleared: coins.at(-1)!.z >= 2 };
      }
      for (const lead of [0.17, 0.19, 0.2]) {
        expect(cross(lead), JSON.stringify({ speedMul, time, fps, lead }))
          .toEqual({ dead: false, cause: null, cleared: true });
      }
      expect(cross(0).cause).toBe("coin");
    }
  });

  it("alterna fileiras simples, fileiras com barreira e Nerdola no treino Mista", () => {
    const s = createSoloSim(8, 1, false);
    s.solo!.training = "mixed";
    for (let wave = 0; wave < 4; wave++) {
      s.entities.length = 0;
      s.nextSpawnAt = s.distance;
      ticks(s, 1);
      if (wave === 2) {
        expect(s.entities.filter(e => e.platform === "white-low")).toHaveLength(2);
        continue;
      }
      for (let lane = 0; lane < LANES.length; lane++) {
        const items = s.entities.filter(e => e.lane === lane);
        const ground = items.filter(e => e.kind === "coin" && e.y === undefined);
        expect(ground).toHaveLength(3);
        const high = items.filter(e => e.kind === "coin" && e.y !== undefined);
        if (wave !== 1) {
          expect(items).toHaveLength(3);
          continue;
        }
        const gate = items.find(e => e.kind === "bar")!;
        expect(gate.jumpableBar).toBe(true);
        expect(gate.z).toBeLessThan(ground[2]!.z);
        expect(high).toHaveLength(3);
        expect(high[1]!.z).toBe(gate.z);
        expect((ground[2]!.z - gate.z) / s.speed).toBeLessThan(0.53);
        expect(high[1]!.y! - COIN_R).toBeGreaterThan(BAR_BOTTOM + 1);
        expect(high[0]!.y).toBe(high[2]!.y);
        expect(high[0]!.y).toBeLessThan(high[1]!.y!);
        expect(high.every(coin => coin.y! - COIN_R > SLIDE_H)).toBe(true);
      }
    }
  });

  it.each([0.7, 1, 1.6])("exige pulo e deslize rápidos sob a barreira a %sx", speedMul => {
    for (const time of [0, 120]) {
      function attempt(delay: number) {
        const s = createSoloSim(22, speedMul, false, false, "nocoin");
        s.time = time;
        s.solo!.training = "rows-bar";
        s.nextSpawnAt = 0;
        ticks(s, 1);
        s.nextSpawnAt = Infinity;
        const ground = s.entities.filter(e => e.lane === 1 && e.kind === "coin" && e.y === undefined);
        const gate = s.entities.find(e => e.lane === 1 && e.kind === "bar")!;
        let jumped = false;
        let slid = false;
        for (let i = 0; i < 1100 && gate.z < 2.3 && !s.dead; i++) {
          if (!jumped && ground[0]!.z >= -s.speed * 0.16) {
            applyAction(s, "jump");
            jumped = true;
          }
          if (!slid && ground[2]!.z >= s.speed * delay) {
            applyAction(s, "slide");
            slid = true;
          }
          ticks(s, 1);
        }
        const clear = gate.z >= 2.3 && !s.dead && s.noCoinTime === undefined && !gate.contacted;
        return { clear, jumped, slid };
      }
      expect(attempt(0), `tempo inicial ${time}`).toEqual({ clear: true, jumped: true, slid: true });
      expect(attempt(0.50).clear, `tempo inicial ${time}, após hesitar`).toBe(false);
      expect(attempt(Infinity).clear, `tempo inicial ${time}, só pulando`).toBe(false);
    }
  });
});

describe("solo train roofs", () => {
  it("keeps a whole line attached to its moving train as the train stops", () => {
    const s = course();
    s.lane = 0;
    s.x = LANES[0];
    train(s, 1, -36, 10);
    const carrier = s.entities[0]!;
    s.entities.push({ id: s.nextId++, kind: "barrier", lane: 1, z: -33.8, len: 0.4, vz: 0, variant: 0 });
    const coins = Array.from({ length: 4 }, (_, i) => ({
      id: s.nextId++, kind: "coin" as const, lane: 1, z: carrier.z - i * 1.6, len: 0.7,
      vz: carrier.vz, variant: 0, y: TRAIN_H + 0.8, wall: true, carrier, carrierId: carrier.id,
    }));
    const offsets = coins.map(coin => coin.z - carrier.z);
    s.entities.push(...coins);
    ticks(s, 2);
    expect(carrier.vz).toBe(10);
    ticks(s, 24);
    expect(carrier.vz).toBe(0);
    for (let i = 0; i < coins.length; i++) {
      expect(coins[i]!.z - carrier.z).toBeCloseTo(offsets[i]!);
      expect(coins[i]!.y).toBeGreaterThan(TRAIN_H);
    }
  });
  it.each([0, 10])("lands on a train with a normal jump at vz=%s", (vz) => {
    const s = course();
    train(s, 1, -(s.speed + vz) * 0.37, vz);
    applyAction(s, "jump");
    ticks(s, 32);
    expect(s.solo?.roof).toBe(true);
    expect(s.y).toBe(TRAIN_H);
    expect(s.dead).toBe(false);
  });

  it("accepts a boosted side jump, then a second jump onto an adjacent train", () => {
    const s = course();
    s.y = 0.95;
    s.boostUntil = 0.2;
    s.x = LANES[0];
    s.lane = 0;
    train(s, 1, 0);
    train(s, 2, -6);
    applyAction(s, "right");
    applyAction(s, "jump");
    ticks(s, 52);
    expect(s.solo?.roof).toBe(true);
    expect(s.y).toBe(TRAIN_H);
    applyAction(s, "jump");
    applyAction(s, "right");
    ticks(s, 12);
    expect(s.y).toBeGreaterThan(TRAIN_H);
    ticks(s, 35);
    expect(s.x).toBe(LANES[2]);
    expect(s.solo?.roof).toBe(true);
    expect(s.dizzyUntil).toBe(0);
    expect(s.dead).toBe(false);
  });

  it("uses the existing low-barrier rebound to land on a roof", () => {
    const s = course();
    s.entities.push({
      id: s.nextId++,
      kind: "barrier",
      lane: 1,
      z: -0.3,
      len: 0.4,
      vz: 0,
      variant: 0,
    });
    train(s, 1, -9);
    s.y = 1.1;
    applyAction(s, "slide");
    ticks(s, 1);
    expect(s.boostUntil).toBeGreaterThan(s.time);
    applyAction(s, "jump");
    ticks(s, 55);
    expect(s.solo?.roof).toBe(true);
    ticks(s, 95);
    expect(s.y).toBe(0);
    expect(s.dead).toBe(false);
  });

  it("keeps a head-on collision fatal", () => {
    const s = course();
    train(s, 1, -1);
    ticks(s, 10);
    expect(s.cause).toBe("train");
  });
});

function firstWave(seed: number, speed = 1) {
  const s = createSoloSim(seed, speed, false);
  s.nextSpawnAt = 0;
  step(s, 1 / 60);
  return s;
}

describe("solo formations", () => {
  it.each([
    [22, "M1", "c t c", ""],
    [24, "M2", "- bc -", ""],
    [26, "T1", "- t -", ""],
    [6, "T2", "t c t", ""],
    [18, "T3", "- t t", ""],
    [20, "T4", "- t -", "20"],
    [14, "C1", "b t t", ""],
    [23, "C2", "b bc bc", ""],
    [67, "C3", "b - -", "0"],
    [63, "original", "c c c", ""],
    [66, "três fileiras com barreiras", "bc bc bc", ""],
  ] as const)("seed %i produces %s", (seed, _, pattern, follow) => {
    const s = firstWave(seed);
    const lanes = LANES.map((_, i) => {
      const kinds = s.entities.filter((e) => e.lane === i && !e.carrier).map((e) => e.kind[0]);
      return [...new Set(kinds)].sort().join("") || "-";
    });
    expect(lanes.join(" ")).toBe(pattern);
    expect(s.solo?.follow.join("")).toBe(follow);
  });

  it.each([0.7, 1.6])("offers a safe route through every pattern at %sx", (mul) => {
    // M1/T2 jump the coin line, C1/C2 jump the clear barrier, M2/T1/T3/T4/C3 use an open lane.
    for (const [seed, lane, jump] of [
      [22, 0, true],
      [24, 0, false],
      [26, 0, false],
      [6, 1, true],
      [18, 0, false],
      [20, 0, false],
      [14, 0, true],
      [23, 0, true],
      [67, 2, false],
    ] as const) {
      const s = firstWave(seed, mul);
      s.nextSpawnAt = Infinity;
      s.lane = lane;
      s.x = LANES[lane];
      const row = s.entities.filter((e) => e.lane === lane);
      const target = row[1] ?? row[0];
      const nextCoin = target?.kind === "coin" ? row[2] : undefined;
      let jumped = false;
      while (!s.dead && s.entities.length) {
        if (
          jump &&
          target &&
          !jumped &&
          (nextCoin ? (target.z + nextCoin.z) / 2 : target.z + target.len / 2) >= -0.36 * (s.speed + target.vz)
        ) {
          applyAction(s, "jump");
          jumped = true;
        }
        step(s, 1 / 60);
      }
      expect(s.dead, `seed ${seed}, cause ${s.cause}`).toBe(false);
      expect(s.dizzyUntil).toBe(0);
    }
  });

  it.each([0.7, 1, 1.6])("collects four wall coins in a single pass at %sx", (mul) => {
    for (const [seed, lane] of [[24, 1], [23, 1], [23, 2]] as const) {
      const s = firstWave(seed, mul);
      s.lane = lane;
      s.x = LANES[lane];
      s.nextSpawnAt = Infinity;
      const coins = s.entities.filter(e => e.lane === lane && e.kind === "coin");
      const barrier = s.entities.find(e => e.lane === lane && e.kind === "barrier")!;
      expect(coins).toHaveLength(4);
      expect(coins.every(e => e.wall)).toBe(true);
      expect(coins[0]!.y).toBe(coins[3]!.y);
      expect(coins[1]!.y).toBe(coins[2]!.y);
      if (seed === 24) expect(coins[1]!.y).toBeGreaterThan(coins[0]!.y!);
      while (!s.dead && barrier.z < -0.36 * s.speed) step(s, 1 / 30);
      applyAction(s, "jump");
      ticks(s, 90);
      expect(s.dead).toBe(false);
      expect(s.dizzyUntil).toBe(0);
      expect(s.solo!.points - s.time).toBeCloseTo(4);
      expect(s.solo!.collected).toBe(0);
      expect(s.solo!.stars).toBe(0);
    }
  });

  it("recycles wall slots without carrying protection into ordinary coin lines", () => {
    const s = firstWave(24);
    const slots = [...s.entities];
    for (const e of s.entities) e.broken = true;
    s.solo!.classicLeft = 0;
    s.seed = 63;
    s.nextSpawnAt = 0;
    s.windows.length = 0;
    step(s, 1 / 60);
    expect(s.entities).toHaveLength(12);
    expect(s.entities.every(e => !e.wall && !e.broken && e.y === undefined)).toBe(true);
    expect(slots.every(e => s.entities.includes(e))).toBe(true);
    s.nextSpawnAt = Infinity;
    ticks(s, 600);
    expect(s.dead).toBe(false);
    expect(s.noCoinTime).toBeDefined();
  });

  it("generates four coins per line and 36 metre solo trains across classic rolls", () => {
    let coinRows = 0;
    let trains = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const solo = createSoloSim(seed, 1, false);
      solo.solo!.classicLeft = 1;
      solo.nextSpawnAt = 0;
      step(solo, 1 / 60);
      const coins = solo.entities.filter((entity) => entity.kind === "coin" && !entity.carrier);
      if (coins.length) {
        coinRows++;
        expect(coins.length % 4).toBe(0);
      }
      for (const train of solo.entities.filter((entity) => entity.kind === "train")) {
        trains++;
        expect(train.len).toBe(36);
      }
    }
    expect(coinRows).toBeGreaterThan(trains);
  });

  it("varies classic rooftop line lengths with approximately 82.5% coverage", () => {
    let trains = 0;
    let covered = 0;
    const counts = new Set<number>();
    for (let seed = 1; seed <= 10000; seed++) {
      const s = createSoloSim(seed, 1, false);
      s.solo!.classicLeft = 1;
      s.nextSpawnAt = 0;
      step(s, 1 / 60);
      for (const train of s.entities.filter(e => e.kind === "train")) {
        trains++;
        const coins = s.entities.filter(e => e.carrier === train && e.carrierId === train.id);
        if (coins.length) covered++;
        counts.add(coins.length);
        for (const [i, coin] of coins.entries()) {
          expect(coin.y).toBeCloseTo(TRAIN_H + 0.8);
          expect(Math.abs(coin.z - train.z) + coin.len / 2).toBeLessThanOrEqual(train.len / 2);
          if (i) expect(coins[i - 1]!.z - coin.z).toBeCloseTo(1.6);
        }
      }
    }
    expect(covered / trains).toBeGreaterThanOrEqual(0.8);
    expect(covered / trains).toBeLessThanOrEqual(0.85);
    expect([...counts].sort((a, b) => a - b)).toEqual([0, 1, 2, 5, 6, 22]);
  });

  it.each([0.7, 1, 1.6])("generates a compact NO COIN wave with a safe middle jump at %sx", (mul) => {
    const s = firstWave(149, mul);
    s.nextSpawnAt = Infinity;
    const trains = s.entities.filter(e => e.kind === "train");
    expect(trains.map(e => e.lane)).toEqual([0, 2]);
    expect(trains[0]!.z).toBe(trains[1]!.z);
    for (const train of trains) {
      expect(train.platform).toBeUndefined();
      expect(s.entities.filter(e => e.carrier === train && e.carrierId === train.id)).toHaveLength(22);
    }
    const middle = s.entities.filter(e => e.lane === 1);
    expect(middle).toHaveLength(4);
    expect(middle.every(e => e.kind === "coin" && !e.carrier)).toBe(true);
    expect(middle[0]!.z).toBeGreaterThan(trains[0]!.z + trains[0]!.len / 2);
    expect(middle[3]!.z).toBeGreaterThan(trains[0]!.z - trains[0]!.len / 2);
    let jumped = false;
    while (!s.dead && s.entities.length) {
      if (!jumped && (middle[1]!.z + middle[2]!.z) / 2 >= -0.36 * s.speed) {
        applyAction(s, "jump");
        jumped = true;
      }
      step(s, 1 / 60);
    }
    expect(jumped).toBe(true);
    expect(s.dead).toBe(false);
  });

  it("finishes a formation chain before running two original cycles", () => {
    const s = firstWave(20);
    const next = () => {
      const id = s.nextId;
      const at = s.nextSpawnAt;
      for (let i = 0; s.nextSpawnAt === at && i < 400; i++) {
        step(s, 1 / 30);
        s.dead = false;
        s.cause = null;
      }
      expect(s.nextId).toBeGreaterThan(id);
    };
    expect(s.solo?.follow).toEqual([2, 0]);
    next();
    next();
    expect(s.solo?.follow).toEqual([]);
    expect(s.solo?.classicLeft).toBe(2);
    next();
    expect(s.solo?.classicLeft).toBe(1);
    next();
    expect(s.solo?.classicLeft).toBe(0);
  });

  it.each([0.7, 1, 1.6])("keeps line sizes and a clear reaction interval at %sx", (mul) => {
    const s = firstWave(22, mul);
    const groups = new Map<number, number>();
    const occupied = new Map<number, number>();
    let maxGap = 0;
    let group = 0,
      next = 1,
      previous = 0,
      last = -Infinity;
    // Sample every physics tick: a shield can break and recycle a train within one 30 Hz frame.
    for (let i = 0; i < 7200; i++) {
      if (next !== s.nextId) {
        const row = s.entities.filter((e) => e.id >= next && !e.airborneCoin);
        next = s.nextId;
        if (row.length) group++;
        if (row.length) occupied.set(group, new Set(row.filter((e) => e.kind !== "token" && e.kind !== "rocket").map((e) => e.lane)).size);
        for (const e of row) groups.set(e.id, group);
        for (let lane = 0; lane < 3; lane++) {
          const coins = row.filter((e) => e.lane === lane && e.kind === "coin" && !e.carrier);
          if (!coins.length) continue;
          if (row.some(e => e.jumpableBar)) {
            expect(coins.filter(e => e.y === undefined)).toHaveLength(3);
            expect(coins.filter(e => e.y !== undefined)).toHaveLength(3);
            continue;
          }
          const lowPlatforms = row.filter(e => e.kind === "train" && e.platform === "white-low");
          if (lowPlatforms.length && lane === 1) {
            expect(lowPlatforms).toHaveLength(2);
            const length = lowPlatforms[0]!.len;
            expect(coins).toHaveLength(Math.floor((length - 0.6 + 1.6) / 1.6) + 1);
          } else {
            expect(coins).toHaveLength(4);
          }
          for (let j = 1; j < coins.length; j++) expect(coins[j - 1]!.z - coins[j]!.z).toBeCloseTo(1.6);
        }
      }
      for (const e of s.entities) {
        if (e.kind === "rocket" || e.airborneCoin) continue;
        if (e.z + e.len / 2 + (e.ramp ?? 0) < -0.3 || e.z - e.len / 2 > 0.3) continue;
        const current = groups.get(e.id)!;
        if (previous && previous !== current) {
          const lanes = occupied.get(previous);
          const gap = s.time - last;
          expect(gap).toBeGreaterThan(lanes === 3 ? 0.8 : lanes === 2 ? 0.35 : 0.25);
          maxGap = Math.max(maxGap, gap);
        }
        previous = current;
        last = s.time;
      }
      step(s, 1 / 60);
      s.dead = false;
      s.cause = null;
    }
    expect(maxGap).toBeLessThan(2.3);
    expect(group).toBeGreaterThan(65 * mul);
  });
});

describe("solo neon ramps", () => {
  it.each([0.7, 1, 1.6])("climbs and jumps between parked trains at %sx", (mul) => {
    // 25 has adjacent trains. 180 has two successive roofs in the center lane.
    for (const seed of [25, 180]) {
      for (const time of [0, 110]) {
        const s = createSoloSim(seed, mul, false);
        s.time = time;
        // Isolate the original ramp formation from the timed Nerdola wave.
        s.solo!.nextNerdolaAt = Infinity;
        s.nextSpawnAt = 0;
        step(s, 1 / 30);
        s.nextSpawnAt = Infinity;
        const [first, second] = s.entities;
        expect(first!.ramp).toBeGreaterThan(0);
        expect(first!.vz).toBe(0);
        let climbed = false;
        for (let i = 0; i < 600 && !s.solo?.roof && !s.dead; i++) {
          const old = s.y;
          step(s, 1 / 30);
          if (s.solo?.slope) {
            climbed = true;
            expect(s.y).toBeGreaterThan(old);
            expect(s.y - old).toBeLessThan(0.35);
          }
        }
        expect(climbed).toBe(true);
        expect(s.y).toBe(TRAIN_H);
        if (seed === 180) {
          while (!s.dead && first!.len / 2 - first!.z > s.speed * 0.14) step(s, 1 / 30);
        } else applyAction(s, "right");
        applyAction(s, "jump");
        ticks(s, 15);
        expect(s.y).toBeGreaterThan(TRAIN_H);
        ticks(s, 31);
        expect(s.dead).toBe(false);
        expect(s.x).toBe(LANES[second!.lane]);
        if (Math.abs(second!.z) <= second!.len / 2 + 0.3) {
          expect(s.solo?.roof).toBe(true);
        }
      }
    }
  });
});


describe("No Coin clock", () => {
  function coin(s: SimState) {
    s.entities.push({ id: s.nextId++, kind: "coin", lane: 1, z: -0.2, len: 0.7, vz: 0, variant: 0 });
  }
  it("freezes on the first ordinary solo coin and continues running", () => {
    const s = createSoloSim(1, 1, false);
    s.nextSpawnAt = Infinity;
    ticks(s, 60);
    coin(s);
    ticks(s, 1);
    const frozen = s.noCoinTime;
    expect(frozen).toBe(s.time);
    expect(s.dead).toBe(false);
    ticks(s, 60);
    coin(s);
    ticks(s, 1);
    expect(s.noCoinTime).toBe(frozen);
    expect(s.time).toBeGreaterThan(frozen!);
    train(s, 1, -1);
    ticks(s, 10);
    expect(s.dead).toBe(true);
    expect(s.noCoinTime).toBe(frozen);
  });
  it("keeps ordinary coins fatal in classic duel simulation", () => {
    const s = createSim(1);
    s.nextSpawnAt = Infinity;
    coin(s);
    ticks(s, 1);
    expect(s.dead).toBe(true);
    expect(s.cause).toBe("coin");
    expect(s.noCoinTime).toBeUndefined();
  });
});
