import { describe, expect, it } from "vitest";
import { BALANCED_SOLO_COURSE_VERSION, SOLO_COURSE_VERSION, type SoloCourseVersion } from "../../supabase/functions/_shared/runner/course";
import { applyAction, createSoloSim, LANES, step, type Entity } from "../game/sim/sim";

const frame = 1 / 60;

function trackEntity(entity: Entity) {
  return !entity.broken && !entity.airborneCoin &&
    entity.kind !== "rocket" && entity.kind !== "signal" && entity.kind !== "token";
}

function sample(version: SoloCourseVersion, speedMul: number) {
  const totals = { trains: 0, ramps: 0, rows: 0, rowsWithBars: 0, nerdola: 0 };
  const firstPasses: number[] = [];
  let minimumGap = Infinity;
  for (const seed of [827, 1654, 2481, 3308]) {
    const state = createSoloSim(seed, speedMul, false, false, "yescoin", version);
    state.solo!.trackVariations = true;
    const waveById = new Map<number, number>();
    let wave = 0;
    let lastAtPlayer = 0;
    let previousWave = 0;
    let firstPass = 0;
    for (let i = 0; i < 105 * 60; i++) {
      // Observe the actual track without removing its obstacles through player contact.
      state.x = 10;
      const id = state.nextId;
      step(state, frame);
      if (state.nextId !== id) {
        wave++;
        const items = state.entities.filter(entity => entity.id >= id && trackEntity(entity));
        for (const entity of items) waveById.set(entity.id, wave);
        totals.trains += Number(items.some(entity => entity.kind === "train"));
        totals.ramps += Number(items.some(entity => entity.ramp));
        totals.rowsWithBars += Number(items.some(entity => entity.jumpableBar));
        totals.nerdola += Number(items.filter(entity => entity.platform === "white-low").length === 2);
        totals.rows += Number(items.length === 9 && items.every(entity => entity.kind === "coin" && entity.y === undefined));
      }
      let currentWave = 0;
      for (const entity of state.entities) {
        if (!trackEntity(entity) || entity.z - entity.len / 2 > 0.3 ||
          entity.z + entity.len / 2 + (entity.ramp ?? 0) < -0.3) continue;
        const group = waveById.get(entity.id)!;
        if (currentWave && group !== currentWave)
          throw new Error(`Dois grupos cruzaram juntos a pista em ${speedMul}×, semente ${seed}, t=${state.time}.`);
        currentWave = group;
      }
      if (!currentWave) continue;
      firstPass ||= state.time;
      if (previousWave && previousWave !== currentWave) minimumGap = Math.min(minimumGap, (i - lastAtPlayer) * frame);
      lastAtPlayer = i;
      previousWave = currentWave;
    }
    expect(state.dead).toBe(false);
    firstPasses.push(firstPass);
  }
  return { totals, firstPasses, minimumGap };
}

describe("cadência do Solo v8", () => {
  it.each([[0.7, 0.55], [1, 0.55], [1.6, 0.8]])("traz os grupos mais cedo e em maior número sem sobreposição a %sx", (speedMul, openingRatio) => {
    const previous = sample(BALANCED_SOLO_COURSE_VERSION, speedMul);
    const current = sample(SOLO_COURSE_VERSION, speedMul);
    for (const [index, seconds] of current.firstPasses.entries()) {
      expect(seconds).toBeGreaterThan(3.5);
      expect(seconds).toBeLessThan(previous.firstPasses[index]! * openingRatio);
    }
    for (const key of Object.keys(current.totals) as Array<keyof typeof current.totals>) {
      expect(current.totals[key], key).toBeGreaterThan(previous.totals[key]);
    }
    expect(current.minimumGap).toBeGreaterThanOrEqual(0.72);
    expect(current.minimumGap).toBeLessThan(previous.minimumGap);
  });

  it.each([0.7, 1, 1.6])("permite desviar do primeiro trem e pular as três fileiras seguintes a %sx", speedMul => {
    for (const fps of [30, 60, 120]) {
      const sim = createSoloSim(91, speedMul, false, false, "nocoin", SOLO_COURSE_VERSION);
      const dt = 1 / fps;
      while (!sim.entities.length) step(sim, dt);
      const train = sim.entities[0]!;
      expect(train.vz).toBeGreaterThan(0);
      sim.lane = train.lane;
      sim.x = LANES[sim.lane]!;
      const target = train.lane === 2 ? 1 : train.lane + 1;
      let changed = false;
      let jumped = false;
      let cleared = false;
      let row: Entity[] | undefined;
      for (let i = 0; i < fps * 14 && !sim.dead && !cleared; i++) {
        if (!changed && train.z + train.len / 2 > -(sim.speed + train.vz) * 0.48) {
          applyAction(sim, target > train.lane ? "right" : "left");
          changed = true;
        }
        if (!row && sim.solo!.mixedWave! >= 2) {
          row = sim.entities.filter(e => e.kind === "coin" && e.lane === target && e.y === undefined);
          expect(row).toHaveLength(3);
        }
        if (!jumped && row && row[0]!.z >= -sim.speed * 0.17) {
          applyAction(sim, "jump");
          jumped = true;
        }
        step(sim, dt);
        cleared = row?.every(e => e.z > 1.5) ?? false;
      }
      expect({ changed, jumped, cleared, dead: sim.dead }, `${fps} FPS`).toEqual({ changed: true, jumped: true, cleared: true, dead: false });
    }
  });
});
