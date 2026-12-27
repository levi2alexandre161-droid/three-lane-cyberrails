import { useCallback, useEffect, useRef, useState } from "react";
import { trainHeight, type DeathCause, type SimState } from "./sim/sim";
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

function createAudio() {
  const context = new AudioContext();
  const music = context.createGain();
  const effects = context.createGain();
  music.gain.value = 0;
  music.connect(context.destination);
  effects.connect(context.destination);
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
  let dangerAudio = false;
  let nextScan = 0;
  let warnedId: number | null = null;
  return {
    context,
    update(running: boolean, settings: Preferences, muted: boolean) {
      running = running && !muted;
      music.gain.setTargetAtTime(running ? settings.music / 100 : 0, context.currentTime, 0.025);
      effects.gain.value = muted ? 0 : settings.effects / 100;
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
    frame(s: SimState, solo: boolean) {
      const now = context.currentTime;
      if (run !== s) {
        run = s;
        lane = s.lane;
        rising = sliding = false;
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
  const soundFrame = useCallback((s: SimState, solo: boolean) => audio.current?.frame(s, solo), []);
  const shadow = useCallback(() => audio.current?.shadow(), []);
  return { unlock, hit, soundFrame, shadow, muted, toggleSound };
}
