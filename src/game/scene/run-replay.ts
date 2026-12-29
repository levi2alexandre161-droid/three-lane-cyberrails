import type { SimState } from "../sim/sim";

const seconds = 6;
const rate = 16;
const slots = seconds * rate + 1;

export class RunReplay {
  #frames: SimState[] = [];
  #index = 0;
  #last = -Infinity;

  reset() {
    this.#frames = [];
    this.#index = 0;
    this.#last = -Infinity;
  }

  record(state: SimState) {
    if (!state.dead && state.time - this.#last < 1 / rate) return;
    this.#last = state.time;
    this.#frames[this.#index] = {
      ...state,
      entities: state.entities.filter(entity => entity.z + entity.len / 2 > -125).slice(0, 160).map(entity => ({ ...entity })),
      ...(state.solo ? {solo: {...state.solo, events: state.solo.events ? {...state.solo.events} : null}} : {}),
      ...(state.scenery ? {scenery:state.scenery.slice()} : {}),
    };
    this.#index = (this.#index + 1) % slots;
  }

  available() {
    return this.#frames.length >= 2;
  }

  clip() {
    const frames = this.#frames.length < slots ? this.#frames.slice()
      : [...this.#frames.slice(this.#index), ...this.#frames.slice(0,this.#index)];
    const end = frames.at(-1)?.time ?? 0;
    return frames.filter(frame=>frame.time >= end-seconds);
  }
}
