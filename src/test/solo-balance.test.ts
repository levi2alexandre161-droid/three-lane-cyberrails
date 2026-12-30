import { describe, expect, it } from "vitest";
import {
  buildSection, expandedSection, freightDetour, FREIGHT_HEIGHT, rebalanceSoloSection,
  signalAspect, SOLO_COURSE_VERSION, SPACED_SOLO_COURSE_VERSION, validSection,
} from "../../supabase/functions/_shared/runner/course";
import {
  applyAction, BALANCED_SOLO_PACE, createSoloSim, grounded, LANES, LANE_SWITCH_SPEED, placeCourseSection,
  SPAWN_Z, step, type SimState,
} from "../game/sim/sim";

const speeds = [0.7, 1, 1.6];
const laneTime = Math.abs(LANES[1] - LANES[0]) / LANE_SWITCH_SPEED;
const tick = 1 / 60;

describe("reequilíbrio Solo", () => {
  it.each(speeds)("acelera de forma progressiva e respeita o teto a %sx", multiplier => {
    const active = createSoloSim(57, multiplier, false, false, "nocoin", SOLO_COURSE_VERSION);
    const previous = createSoloSim(57, multiplier, false, false, "nocoin", SPACED_SOLO_COURSE_VERSION);
    expect(active.speed).toBe(15 * multiplier);
    expect(previous.speed).toBe(14 * multiplier);
    for (const state of [active, previous]) state.nextSpawnAt = Infinity;
    let speed = active.speed;
    for (let frame = 0; frame < 150 * 60; frame++) {
      step(active, tick);
      step(previous, tick);
      if (active.speed < speed || active.speed > 34 * multiplier) throw new Error("Velocidade fora do intervalo");
      speed = active.speed;
    }
    expect(active.speed).toBe(34 * multiplier);
    expect(previous.speed).toBe(30 * multiplier);
  });

  it("preserva rampas e avisos de perigo, encurta os tetos longos e alterna recuperação", () => {
    for (const multiplier of speeds) {
      for (const speed of [BALANCED_SOLO_PACE.initial * multiplier, BALANCED_SOLO_PACE.maximum * multiplier]) {
        for (const pattern of ["fork", "yard", "siding", "gates", "steps", "slalom", "straight"] as const) {
          const legacy = buildSection(pattern, false, speed, 1);
          const early = rebalanceSoloSection(legacy, speed, 10, false);
          const late = rebalanceSoloSection(legacy, speed, 145, false);
          const rest = rebalanceSoloSection(legacy, speed, 145, true);
          expect(late.items.some(item => item.kind === "signal" && item.role === "clear")).toBe(false);
          expect(late.recovery).toBeLessThanOrEqual(early.recovery);
          expect(late.recovery / speed).toBeGreaterThanOrEqual(0.98 - 1e-8);
          expect(rest.recovery / speed).toBeGreaterThanOrEqual(1.23 - 1e-8);
          expect(validSection(late, speed, laneTime, 0.73)).toBe(true);
          if (pattern === "fork" || pattern === "yard") {
            expect(late.items.some(item => item.kind === "signal" && item.role === "roof-end")).toBe(true);
            expect(late.items.some(item => item.kind === "train" && item.ramp > 0)).toBe(true);
          }
          if (pattern === "fork") expect(late.items.some(item => item.kind === "signal" && item.role === "upper")).toBe(true);
        }
        const hologram = rebalanceSoloSection(expandedSection("hologram", false, speed), speed, 60, false);
        expect(hologram.setpiece?.kind).toBe("hologram");
        expect(hologram.items.some(item => item.kind === "train" && item.lane !== hologram.setpiece!.lane)).toBe(true);
      }
    }
    expect(signalAspect("blocked", 40)).toBe("red");
    expect(signalAspect("roof-end", 40)).toBe("amber");
  });

  it.each(speeds)("permite reação e troca de dois trilhos contra os trens altos a %sx", multiplier => {
    for (const hz of [30, 60, 120]) for (const safe of [0, 1, 2]) {
      const state = createSoloSim(22, multiplier, false, false, "nocoin", SOLO_COURSE_VERSION);
      state.time = 130;
      state.speed = BALANCED_SOLO_PACE.maximum * multiplier;
      state.nextSpawnAt = Infinity;
      state.lane = safe === 2 ? 0 : 2;
      state.x = LANES[state.lane]!;
      const section = freightDetour(safe, safe + 1, state.speed);
      expect(validSection(section, state.speed, laneTime, 0.73)).toBe(true);
      placeCourseSection(state, section);
      const react = -SPAWN_Z - state.speed * 0.53;
      const direction = state.lane < safe ? "right" : "left";
      const end = -SPAWN_Z + section.depth + 1;
      for (let frame = 0; frame < 5000 && state.distance < end && !state.dead; frame++) {
        if (state.distance >= react && state.lane !== safe && Math.abs(state.x - LANES[state.lane]!) < 0.01) {
          applyAction(state, direction);
        }
        step(state, 1 / hz);
      }
      expect(state.dead).toBe(false);
      expect(state.distance).toBeGreaterThanOrEqual(end);
    }
  });

  it("bloqueia o trilho fixo mesmo com tentativas de pulo", () => {
    function cross(state: SimState) {
      for (let frame = 0; frame < 1800 && !state.dead && state.distance < 160; frame++) {
        const train = state.entities.find(e => e.lane === state.lane && e.kind === "train");
        if (train && grounded(state) && train.z + train.len / 2 > -state.speed * 0.32) applyAction(state, "jump");
        step(state, tick);
      }
    }
    for (const multiplier of speeds) for (const lane of [0, 1, 2]) {
      const state = createSoloSim(22, multiplier, false, false, "yescoin", SOLO_COURSE_VERSION);
      state.lane = lane;
      state.x = LANES[lane]!;
      state.nextSpawnAt = Infinity;
      const section = freightDetour((lane + 1) % LANES.length, lane, state.speed);
      expect(section.items.find(e => e.kind === "train")?.height).toBe(FREIGHT_HEIGHT);
      placeCourseSection(state, section);
      cross(state);
      expect(state.cause).toBe("train");
    }
  });

  it.each(speeds)("permite descer do teto sinalizado e atravessar o trecho seguinte a %sx", multiplier => {
    const state = createSoloSim(22, multiplier, false, false, "nocoin", SOLO_COURSE_VERSION);
    state.time = 130;
    state.speed = BALANCED_SOLO_PACE.maximum * multiplier;
    state.lane = 2;
    state.x = LANES[2];
    state.nextSpawnAt = Infinity;
    const section = rebalanceSoloSection(buildSection("fork", false, state.speed, 1), state.speed, state.time, false);
    const offset = section.depth + section.recovery;
    const detour = freightDetour(1, 1, state.speed);
    placeCourseSection(state, section);
    const count = state.entities.length;
    placeCourseSection(state, detour);
    for (const entity of state.entities.slice(count)) entity.z -= offset;
    let rodeRoof = false;
    const end = -SPAWN_Z + offset + detour.depth + 2;
    while (!state.dead && state.distance < end) {
      rodeRoof ||= state.onTrain && state.y > 2;
      if (state.distance >= -SPAWN_Z + section.depth - state.speed * 0.25 && state.lane === 2) applyAction(state, "left");
      step(state, tick);
    }
    expect(rodeRoof).toBe(true);
    expect(state.dead).toBe(false);
    expect(state.lane).toBe(1);
    expect(state.y).toBe(0);
  });

  it("intercala os desvios na pista normal, sem sinal verde de rota segura", () => {
    for (const multiplier of speeds) for (const seed of [1, 29, 85, 337]) {
      const state = createSoloSim(seed, multiplier, false, false, "yescoin", SOLO_COURSE_VERSION);
      const free = [];
      let ramps = 0;
      for (let wave = 0; wave < 40; wave++) {
        state.nextSpawnAt = state.distance;
        step(state, tick);
        expect(state.entities.some(e => e.signal === "clear")).toBe(false);
        ramps += state.entities.filter(e => e.signal === "upper").length;
        const lanes = state.entities.filter(e => e.kind === "train" && e.trainHeight === FREIGHT_HEIGHT).map(e => e.lane);
        if (lanes.length) free.push([0, 1, 2].find(lane => !lanes.includes(lane)));
        state.entities.length = 0;
      }
      expect(new Set(free).size).toBe(3);
      expect(ramps).toBeGreaterThan(0);
    }
  });

  it("fixa o tempo NoCoin no primeiro contato e permite continuar no YesCoin", () => {
    for (const mode of ["nocoin", "yescoin"] as const) {
      const state = createSoloSim(22, 1, false, false, mode, SOLO_COURSE_VERSION);
      state.time = 65;
      state.nextSpawnAt = Infinity;
      state.entities.push({ id: 1, kind: "coin", lane: 1, z: -0.56, len: 0.7, vz: 0, variant: 0 });
      step(state, tick);
      if (mode === "nocoin") {
        const record = state.time;
        expect(state.noCoinTime).toBe(record);
        expect(state.cause).toBe("coin");
        step(state, tick);
        expect(state.time).toBe(record);
      } else {
        expect(state.solo?.collected).toBe(1);
        expect(state.noCoinTime).toBeUndefined();
        expect(state.dead).toBe(false);
      }
    }
  });
});
