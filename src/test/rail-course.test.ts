import { describe, expect, it } from "vitest";
import { botScore, botTick, inspectRankedReplay, RANKED_LIMIT, tickRanked } from "../../supabase/functions/_shared/runner/competitive";
import { buildSection, gateLift, nextCourseSection, signalAspect, sidingOffset, validSection, type Course, type CourseSection } from "../../supabase/functions/_shared/runner/course";
import { applyAction, createSim, createSoloSim, entityX, LANES, LOW_PLATFORM_H, placeCourseSection, SPAWN_Z, step, TRAIN_H, type SimState } from "@/game/sim/sim";
import { duelCourseVersion } from "@/game/online/rules";

const speeds = [9.8, 14, 21, 30, 48];
const switchTime = 2.3 / 15;
const jumpTime = 0.73;
const variants = ["straight", "siding", "fork", "steps", "gates", "slalom", "yard"] as const;

function scene(section: CourseSection, lane = section.safeLane, speed = 30, solo = true) {
  const state = solo ? createSoloSim(9, speed / 30, false, false, "nocoin", 2) : createSim(9, speed / 30, 2);
  state.time = 150;
  state.speed = speed;
  state.lane = lane;
  state.x = LANES[lane]!;
  state.nextSpawnAt = Infinity;
  placeCourseSection(state, section);
  return state;
}

function cross(state: SimState, section: CourseSection, drive?: (state: SimState) => void) {
  const end = -SPAWN_Z + section.depth + 8;
  for (let tick = 0; tick < 1600 && state.distance < end && !state.dead; tick++) {
    drive?.(state);
    step(state, 1 / 60);
  }
  expect(state.dead).toBe(false);
  expect(state.dizzyUntil).toBe(0);
  expect(state.distance).toBeGreaterThanOrEqual(end);
}

describe("geração de trechos por versão", () => {
  it("confere 19.200 trechos, variedade, faixa livre e recuperação nas velocidades extremas", () => {
    const used = new Set<string>();
    for (let seed = 1; seed <= 240; seed++) {
      for (const speed of [9.8, 14, 30, 48]) {
        const course: Course = { seed, recent: [], section: 0, lastIntensity: 0 };
        let intensity = 0;
        for (let index = 0; index < 20; index++) {
          const recent = course.recent;
          const section = nextCourseSection(course, index * 13, speed, switchTime, jumpTime);
          if (!validSection(section, speed, switchTime, jumpTime) || recent.includes(section.pattern)
            || (intensity === 2 && section.intensity !== 0)) {
            throw new Error(JSON.stringify({ seed, speed, index, recent, section }));
          }
          used.add(section.pattern);
          intensity = section.intensity;
        }
      }
    }
    expect([...used].sort()).toEqual([...variants].sort());
  });

  it("atravessa todas as faixas livres no Solo e nas regras competitivas", () => {
    for (const speed of speeds) for (const pattern of variants) for (const mirror of [false, true]) {
      const section = buildSection(pattern, mirror, speed, 2);
      cross(scene(section, section.safeLane, speed), section);
      cross(scene(section, section.safeLane, speed, false), section);
    }
  });

  it("dá tempo de reação e duas trocas de trilho entre trechos espelhados", () => {
    for (const speed of speeds) {
      const first = buildSection("gates", false, speed, 1);
      const second = buildSection("gates", true, speed, 2);
      const state = scene(first, first.safeLane, speed);
      const previous = state.entities.length;
      const spacing = first.depth + first.recovery;
      placeCourseSection(state, second);
      for (const item of state.entities.slice(previous)) item.z -= spacing;
      let changed = false;
      cross(state, { ...second, depth: second.depth + spacing }, s => {
        if (!changed && s.distance >= -SPAWN_Z + first.depth + speed * 0.5) {
          applyAction(s, "right");
          applyAction(s, "right");
          changed = true;
        }
      });
      expect(state.lane).toBe(second.safeLane);
    }
  });

  it("mantém a subida contínua da rampa à plataforma e ao teto nos dois extremos", () => {
    for (const speed of [9.8, 48]) for (const solo of [true, false]) {
      const section = buildSection("fork", false, speed, 1);
      const state = scene(section, 2, speed, solo);
      let low = false;
      let roof = false;
      let previous = 0;
      cross(state, section, s => {
        if (s.distance < -SPAWN_Z + 15 + Math.max(9, speed * 0.34)) {
          expect(s.y).toBeGreaterThanOrEqual(previous - 1e-4);
          expect(s.y - previous).toBeLessThan(0.22);
        }
        low ||= Math.abs(s.y - LOW_PLATFORM_H) < 1e-6;
        roof ||= Math.abs(s.y - TRAIN_H) < 1e-6;
        previous = s.y;
      });
      expect(low && roof).toBe(true);
      expect(state.y).toBeLessThan(TRAIN_H);
    }
  });

  it("permite atravessar as três plataformas por saltos consecutivos", () => {
    for (const speed of speeds) {
      const section = buildSection("steps", false, speed, 2);
      const decks = section.items.filter(item => item.kind === "train");
      const times = decks.slice(0, -1).map(deck => -SPAWN_Z + deck.at + deck.length - speed * 0.12);
      const landings = decks.map(() => false);
      const state = scene(section, 2, speed);
      cross(state, section, s => {
        if (times[0] !== undefined && s.distance >= times[0]) {
          times.shift();
          applyAction(s, "jump");
        }
        decks.forEach((deck, index) => {
          const start = -SPAWN_Z + deck.at;
          if (s.distance > start && s.distance < start + deck.length - 0.2 && s.onTrain && Math.abs(s.y - LOW_PLATFORM_H) < 1e-6)
            landings[index] = true;
        });
      });
      expect(landings).toEqual([true, true, true]);
    }
  });

  it("sincroniza os portões e diferencia passar em pé ou deslizando", () => {
    const section = buildSection("gates", false, 30, 1);
    const closed = scene(section, 1);
    for (let i = 0; i < 285 && !closed.dead; i++) step(closed, 1 / 60);
    expect(closed.dizzyUntil).toBeGreaterThan(0);
    let slid = false;
    const under = scene(section, 1);
    cross(under, section, s => {
      if (!slid && s.distance > -SPAWN_Z + 6 - s.speed * 0.16) {
        applyAction(s, "slide");
        slid = true;
      }
      if (slid && s.distance > -SPAWN_Z + 12 && s.lane === 1) applyAction(s, "left");
    });
    const open = scene(section, 2);
    cross(open, section, s => { if (s.distance > -SPAWN_Z + 18 && s.lane === 2) {
      applyAction(s, "left");
      applyAction(s, "left");
    } });
    expect(gateLift(40)).toBeGreaterThan(0);
    expect(gateLift(0)).toBe(0);
    expect(gateLift(0, "opening")).toBeCloseTo(2.4);
    const opening = section.items.find(item => item.kind === "bar" && item.moving === "opening")!;
    const signal = section.items.find(item => item.kind === "signal" && item.role === "gate")!;
    expect(opening.at - signal.at).toBe(9);
  });

  it("alinha o trem lateral cedo e pinta o aviso nas fases da chegada", () => {
    const section = buildSection("siding", false, 30, 1);
    const state = scene(section);
    const train = state.entities.find(entity => entity.kind === "train")!;
    expect(entityX(train)).toBeGreaterThan(LANES[2]);
    expect(sidingOffset(-80, 3.35)).toBeGreaterThan(0);
    expect(sidingOffset(-46, 3.35)).toBe(0);
    expect(signalAspect("siding", 70)).toBe("amber");
    expect(signalAspect("siding", 20)).toBe("red");
    expect(signalAspect("clear", 70)).toBe("green");
    cross(state, section);
  });

  it("registra um desvio próximo sem conceder moedas ou estrelas", () => {
    const state = createSoloSim(9, 1, false, false, "yescoin", 2);
    state.nextSpawnAt = Infinity;
    state.lane = 2;
    state.x = 1.4;
    state.entities.push({ id: 900, kind: "train", lane: 1, z: -5 + 0.17, len: 10, vz: 0, variant: 0 });
    step(state, 1 / 60);
    expect(state.nearMissAt).toBe(state.time);
    expect(state.solo!.collected).toBe(0);
    expect(state.solo!.stars).toBe(0);
    expect(state.dizzyUntil).toBe(0);
  });

  it("reproduz os percursos antigos e novos e verifica as três dificuldades de IA", () => {
    for (const version of [1, 2] as const) {
      const state = createSim(96, 1, version);
      const sameTrack = createSim(96, 1, version);
      let ticks = 0;
      while (!state.dead && ticks < RANKED_LIMIT) {
        tickRanked(state);
        tickRanked(sameTrack);
        ticks++;
      }
      expect(sameTrack.entities).toEqual(state.entities);
      expect(inspectRankedReplay(96, ticks, "", version)?.ticks).toBe(ticks);
      for (const difficulty of ["easy", "medium", "hard"] as const) {
        const bot = createSim(96, 1, version);
        let time = 0;
        while (!bot.dead && time < RANKED_LIMIT) botTick(bot, difficulty, time++, 2);
        expect(botScore(96, difficulty, 2, version)).toBe(time);
      }
    }
  });

  it("fixa a mesma versão para os dois participantes e mantém a rota antiga em salas mistas", () => {
    const legacy = { name: "Corredor", skin: "corredor", ready: true, connected: true };
    const current = { ...legacy, courseVersion: 2 as const };
    expect(duelCourseVersion({ host: current, guest: legacy })).toBe(1);
    expect(duelCourseVersion({ guest: legacy, host: current })).toBe(1);
    expect(duelCourseVersion({ host: current, guest: current })).toBe(2);
    expect(duelCourseVersion({ host: current })).toBe(1);
  });
});
