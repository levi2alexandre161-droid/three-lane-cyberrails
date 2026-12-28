import { describe, expect, it } from "vitest";
import { createSoloSim, step, type Entity } from "@/game/sim/sim";
import { createYesCoinSim, replayYesCoin, YesCoinRecorder } from "../../supabase/functions/_shared/runner/yescoin";

const coin = (id: number, extras: Partial<Entity> = {}): Entity =>
  ({ id, kind: "coin", lane: 1, z: -0.18, len: 0.4, vz: 0, variant: 0, ...extras });

describe("Solo coin modes", () => {
  it("ends NoCoin on the first coin, including coins placed on a wall", () => {
    const state = createSoloSim(1, 1, false, false, "nocoin");
    state.solo!.boardUntil = 12;
    state.entities.push(coin(41, { wall: true }));
    step(state, 1 / 60);
    expect(state.dead).toBe(true);
    expect(state.cause).toBe("coin");
    expect(state.noCoinTime).toBe(state.time);
    expect(state.solo!.collected).toBe(0);
  });

  it("counts ordinary coins once, continues the YesCoin clock and keeps stars separate", () => {
    const state = createSoloSim(1, 1, false, false, "yescoin");
    state.solo!.shieldUntil = 10;
    state.entities.push(coin(41), coin(42, { wall: true }), coin(43, { star: true }));
    step(state, 1 / 60);
    expect(state.solo!.collected).toBe(2);
    expect(state.solo!.stars).toBe(1);
    expect(state.solo!.shieldUntil).toBe(0);
    const time = state.time;
    step(state, 1 / 60);
    expect(state.time).toBeGreaterThan(time);
    expect(state.noCoinTime).toBeUndefined();
    expect(state.dead).toBe(false);
    expect(state.solo!.collected).toBe(2);
  });

  it("reproduces the finish with the same movements at different render frame rates", () => {
    const seed = 1;
    const sessions = [60, 144].map(hz => {
      const state = createYesCoinSim(seed, 1, false);
      const recorder = new YesCoinRecorder();
      recorder.frame(state, 0, ["board", "jump", "slide"]);
      for (let frames = 0; frames < hz * 100 && !state.dead; frames++) recorder.frame(state, 1 / hz, []);
      expect(state.dead).toBe(true);
      return { state, replay: recorder.replay()! };
    });
    expect(sessions[0]!.replay).toEqual(sessions[1]!.replay);
    const { replay, state } = sessions[0]!;
    expect(replayYesCoin(seed, 1, false, replay)?.collected).toBe(state.solo!.collected);
    expect(replayYesCoin(seed, 1, false, { ...replay, ticks: replay.ticks - 1 })).toBeNull();
    expect(replayYesCoin(seed, 1, false, { ...replay, ticks: replay.ticks + 1 })).toBeNull();
  });
});
