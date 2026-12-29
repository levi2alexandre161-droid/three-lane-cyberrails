import { useCallback, useEffect, useRef, useState } from "react";
import type { RunnerStyle, SoundStyle } from "./runner-style";
import { grounded, trainHeight, type DeathCause, type SimState } from "./sim/sim";
import type { SceneSound } from "./scene/cinematic-timing";
import type { Preferences } from "./Settings";

// Soft electric piano over a descending bass, eight bars at 80 BPM.
const chords = [
  [146.83, 293.66, 369.99, 440, 554.37],
  [110, 277.18, 329.63, 440, 493.88],
  [123.47, 293.66, 369.99, 440, 493.88],
  [98, 246.94, 293.66, 369.99, 440],
] as const;
const melody = [2, 3, 4, 3, 1, 3, 2, 4, 3, 2, 1, 2, 4, 2, 3, 1] as const;

function tone(
  bus: GainNode,
  time: number,
  hz: number,
  length: number,
  volume: number,
  attack: number,
  endHz = hz,
  type: OscillatorType = "sine",
) {
  const ctx = bus.context;
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(hz, time);
  oscillator.frequency.exponentialRampToValueAtTime(endHz, time + length);
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(volume, time + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + length);
  oscillator.connect(envelope).connect(bus);
  oscillator.start(time);
  oscillator.stop(time + length);
}

function cosmeticSound(bus: GainNode, kind: "coin" | "landing", style: SoundStyle) {
  if (!bus.gain.value) return;
  const now = bus.context.currentTime;
  if (kind === "coin") {
    const first = style === "crystal" ? 1350 : style === "engine" ? 480 : 880;
    tone(bus, now, first, .12, .115, .005, first*1.35, style==="engine"?"triangle":"sine");
    tone(bus, now+.055, first*1.52, .13, .07, .01);
  } else {
    const first = style === "crystal" ? 360 : style === "engine" ? 122 : 190;
    tone(bus, now, first, .11, .10, .009, first*.55, "triangle");
  }
}

let previewAudio: AudioContext | undefined;
let previewTimer: number | undefined;
export async function previewCosmeticSound(kind:"coin"|"landing",style:SoundStyle,effects:number) {
  if (effects<=0) return;
  const context = previewAudio ??= new AudioContext();
  await context.resume();
  const bus=context.createGain();
  bus.gain.value=effects/100;
  bus.connect(context.destination);
  cosmeticSound(bus,kind,style);
  window.setTimeout(()=>bus.disconnect(),250);
  window.clearTimeout(previewTimer);
  previewTimer=window.setTimeout(()=>{
    previewAudio=undefined;
    void context.close();
  },500);
}

function createAudio() {
  const context = new AudioContext();
  const music = context.createGain();
  const effects = context.createGain();
  const animation = context.createGain();
  animation.connect(effects);
  music.gain.value = 0;
  music.connect(context.destination);
  effects.connect(context.destination);
  let sprayBuffer: AudioBuffer | undefined;
  let runningSpray: AudioBufferSourceNode | undefined;
  let sprayGain: GainNode | undefined;
  function stopSpray() {
    if (!runningSpray || !sprayGain) return;
    const now = context.currentTime;
    sprayGain.gain.setTargetAtTime(0, now, 0.012);
    runningSpray.stop(now + 0.055);
    runningSpray = undefined;
    sprayGain = undefined;
  }
  function spray() {
    if (runningSpray || effects.gain.value === 0 || animation.gain.value === 0 || context.state !== "running") return;
    if (!sprayBuffer) {
      sprayBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.7), context.sampleRate);
      const samples = sprayBuffer.getChannelData(0);
      let seed = 931;
      let previous = 0;
      for (let i = 0; i < samples.length; i++) {
        seed = seed * 16807 % 2147483647;
        previous = previous * 0.18 + (seed / 1073741823.5 - 1) * 0.82;
        samples[i] = previous;
      }
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = sprayBuffer;
    source.loop = true;
    filter.type = "bandpass";
    filter.frequency.value = 2850;
    filter.Q.value = 0.58;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.24, context.currentTime, 0.045);
    source.connect(filter).connect(gain).connect(animation);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start();
    runningSpray = source;
    sprayGain = gain;
  }
  let beat = 0;
  let next = 0;
  let timer: number | undefined;
  function schedule() {
    const now = context.currentTime;
    if (next < now) next = now;
    while (next < now + 0.15) {
      const chord = chords[Math.floor(beat / 4) % chords.length] ?? chords[0];
      if (beat % 4 === 0) {
        tone(music, next, chord[0], 3.6, 0.22, 0.1);
        for (const note of chord.slice(1)) tone(music, next, note, 4, 0.075, 0.33);
      }
      if (beat % 2 === 0) tone(music, next, 105, 0.28, 0.12, 0.012, 48);
      if (beat % 4 !== 3)
        tone(music, next + 0.08, chord[melody[beat % melody.length] ?? 1] * 2, 1.8, 0.07, 0.025);
      beat = (beat + 1) % 32;
      next += 0.75;
    }
  }
  let run: SimState | undefined;
  let lane = 1;
  let rising = false;
  let sliding = false;
  let inAir = false;
  let coins = 0;
  let dangerAudio = false;
  let nextScan = 0;
  let warnedId: number | null = null;
  return {
    context,
    update(running: boolean, settings: Preferences, muted: boolean) {
      running = running && !muted;
      music.gain.setTargetAtTime(running ? settings.music / 100 : 0, context.currentTime, 0.025);
      effects.gain.value = muted ? 0 : settings.effects / 100;
      animation.gain.value = (settings.cinematicVolume ?? 65) / 100;
      if (muted) stopSpray();
      dangerAudio = !!settings.dangerAudio;
      if (running && settings.music && timer === undefined) {
        next = context.currentTime;
        schedule();
        timer = window.setInterval(schedule, 100);
      } else if (!running || !settings.music) {
        window.clearInterval(timer);
        timer = undefined;
      }
    },
    frame(s: SimState, solo: boolean, style?: RunnerStyle) {
      const now = context.currentTime;
      if (run !== s) {
        run = s;
        lane = s.lane;
        rising = sliding = inAir = false;
        coins = (s.solo?.collected ?? 0) + (s.solo?.stars ?? 0);
        nextScan = 0;
        warnedId = null;
        tone(effects, now, 392, 0.17, 0.15, 0.01);
        tone(effects, now + 0.09, 587, 0.28, 0.14, 0.01);
      }
      if (solo && s.lane !== lane && !s.dead && effects.gain.value > 0) {
        tone(effects, now, 375, 0.105, 0.085, 0.008, s.lane > lane ? 590 : 235, "triangle");
      }
      lane = s.lane;
      if (s.vy > 0 && !rising) tone(effects, now, 290, 0.19, 0.14, 0.01, 760);
      if (s.slideT > 0 && !sliding)
        tone(effects, now, 230, 0.22, 0.12, 0.015, 62, "triangle");
      const collected = (s.solo?.collected ?? 0) + (s.solo?.stars ?? 0);
      const airborne = !grounded(s);
      if (style && !s.dead) {
        if (collected > coins) cosmeticSound(effects,"coin",style.coin);
        if (inAir && !airborne) cosmeticSound(effects,"landing",style.landing);
      }
      coins = collected;
      inAir = airborne;
      rising = s.vy > 0;
      sliding = s.slideT > 0;
      if (dangerAudio && effects.gain.value > 0 && !s.dead && s.time >= nextScan) {
        nextScan = s.time + 0.15;
        let distance = Math.max(8, Math.min(22, s.speed * 0.65));
        let warning: number | null = null;
        for (const entity of s.entities) {
          if (entity.lane !== s.lane || entity.broken || entity.ramp || entity.platform === "white-low") continue;
          if (entity.kind !== "barrier" && entity.kind !== "bar" && entity.kind !== "train") continue;
          if (entity.kind === "train" && s.y >= (entity.y ?? 0) + trainHeight(entity) - 0.05) continue;
          const gap = entity.kind === "train" ? -(entity.z + entity.len / 2) : -entity.z;
          if (gap < 1 || gap >= distance) continue;
          distance = gap;
          warning = entity.id;
        }
        if (warning !== null && warning !== warnedId) {
          tone(effects, now, 680, 0.09, 0.15, 0.006, 460, "triangle");
          tone(effects, now + 0.12, 680, 0.09, 0.12, 0.006, 460, "triangle");
          warnedId = warning;
        }
      }
    },
    scene(cue: SceneSound) {
      if (cue === "spray-stop") { stopSpray(); return; }
      if (cue === "spray-start") { spray(); return; }
      if (effects.gain.value === 0 || animation.gain.value === 0 || context.state !== "running") return;
      const now = context.currentTime;
      if (cue === "step") tone(animation, now, 147, 0.085, 0.09, 0.007, 65, "triangle");
      else {
        tone(animation, now, 232, 0.15, 0.12, 0.012, 113, "triangle");
        tone(animation, now + 0.15, 265, 0.12, 0.064, 0.016, 125, "triangle");
      }
    },
    shadow() {
      const now = context.currentTime;
      tone(effects, now, 110, 0.78, 0.17, 0.28, 196);
      tone(effects, now + 0.48, 155, 0.98, 0.23, 0.19, 42, "triangle");
    },
    hit(cause: DeathCause) {
      const now = context.currentTime;
      if (cause === "coin") {
        tone(effects, now, 988, 0.2, 0.23, 0.005);
        tone(effects, now + 0.085, 1480, 0.45, 0.19, 0.005);
      } else {
        tone(effects, now, 165, 0.32, 0.42, 0.004, 42, "triangle");
        if (cause === "train") {
          for (const hz of [220, 277, 593])
            tone(effects, now, hz, 0.72, 0.12, 0.008, hz * 0.72, "triangle");
        } else tone(effects, now, 460, 0.09, 0.15, 0.003, 95, "triangle");
      }
    },
    dispose() {
      window.clearInterval(timer);
      stopSpray();
      void context.close();
    },
  };
}

export function useGameAudio(running: boolean, settings: Preferences) {
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem("cyberrails.muted") === "1";
    } catch {
      return false;
    }
  });
  function toggleSound() {
    setMuted(!muted);
    try {
      localStorage.setItem("cyberrails.muted", muted ? "0" : "1");
    } catch {
      // Keep the session preference.
    }
  }
  const audio = useRef<ReturnType<typeof createAudio> | null>(null);
  const unlock = useCallback(() => {
    try {
      if (!audio.current) {
        audio.current = createAudio();
        audio.current.update(false, settings, muted);
      }
      void audio.current.context.resume().catch(() => {});
    } catch {
      /* Allow play on devices without audio support. */
    }
  }, [settings, muted]);
  useEffect(() => {
    audio.current?.update(running, settings, muted);
  }, [running, settings, muted]);
  useEffect(
    () => () => {
      audio.current?.dispose();
      audio.current = null;
    },
    [],
  );
  const hit = useCallback((cause: DeathCause) => audio.current?.hit(cause), []);
  const soundFrame = useCallback((s: SimState, solo: boolean, style?:RunnerStyle) => audio.current?.frame(s, solo, style), []);
  const shadow = useCallback(() => audio.current?.shadow(), []);
  const scene = useCallback((cue: SceneSound) => audio.current?.scene(cue), []);
  return { unlock, hit, soundFrame, shadow, scene, muted, toggleSound };
}
