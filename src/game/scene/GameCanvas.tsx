import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { PerspectiveCamera, Quaternion, Vector3, type MeshBasicMaterial, type Group } from "three";
import type { MapRow } from "@/lib/data";
import type { Preferences } from "../Settings";
import { getSkin } from "../skins";
import {
  applyAction,
  grounded,
  SLIDE_TIME,
  shieldTime,
  step,
  LANES,
  COIN_Y,
  type Action,
  type SimState,
} from "../sim/sim";
import { Character, type Motion } from "./Character";
import { HoverboardModel, RocketHarness } from "./SoloGear";
import { Entities, starShape } from "./Entities";
import { MoneyTrail } from "./MoneyTrail";
import { World } from "./World";
import { ShadowHands } from "./ShadowHands";
import { RunnerEffects } from "./RunnerEffects";
import { createEffectPool, emitSparks } from "./effectPool";
import { GhostRunner } from "./GhostRunner";
import type { GhostState } from "../online/types";
import { createEventClock } from "../sim/dynamicEvents";
import { DynamicEvents } from "./DynamicEvents";
import { RunnerTitle } from "./RunnerTitle";
import { AnimeEvents } from "./AnimeEvents";
import type { GlobalAnimeEvent } from "../../../supabase/functions/_shared/anime-events";
import { DesertStorm } from "./DesertStorm";
import { nextFrameDeadline, planPresentation, willPresent } from "./presentation";
import type { Insignia } from "@/lib/insignias";


export type Phase = "menu" | "launch" | "running" | "paused" | "sinking" | "over";

interface Shared {
  sim: { current: SimState };
  phase: { current: Phase };
  actions: { current: Action[] };
  onFrame: (s: SimState) => void;
  onLaunched: () => void;
  onDeath: (s: SimState) => void;
  onSunk: (() => void) | undefined;
  rankedStep?: (delta: number, actions: Action[]) => void;
}

const LOOK = new Vector3();
// The single stepper: input, simulation, player pose and camera, in that order.
function Stepper({
  sim,
  phase,
  actions,
  onFrame,
  onLaunched,
  onDeath,
  onSunk,
  skinId,
  star, cape, cosmeticFactor,
  trail,
  rank,
  factor,
  title, rankedStep,
  hideCosmetics,
  cameraShake,
}: Shared & { hideCosmetics?: boolean; cameraShake: boolean; cosmeticFactor:number; factor: number; skinId: string; star?:string|null; cape: string | null; trail: string | null; rank: number | null; title: Insignia | null }) {
  const player = useRef<Group>(null);
  const shield = useRef<Group>(null);
  const rocketGear = useRef<Group>(null);
  const boardGear = useRef<Group>(null);
  const rideRig = useRef<Group>(null);
  const aura = useRef<MeshBasicMaterial>(null);
  const ring = useRef<MeshBasicMaterial>(null);
  const stars = useRef<Group>(null);
  const badges = Number(Boolean(getSkin(skinId).label)) + Number(rank !== null && rank <= 10);
  const starHeight = badges ? 2.65 + badges * 0.32 : 2.36;
  const motion = useRef<Motion>({ mode: "idle", speed: 0 });
  const camX = useRef(0);
  const shake = useRef(0);
  const lastX = useRef<{ sim: SimState | null; x: number }>({ sim: null, x: 0 });
  const camLift = useRef(0);
  const menuTime = useRef(0);
  const launch = useMemo(() => ({
    start: -1, position: new Vector3(), rotation: new Quaternion(), x: 0,
  }), []);
  const deathTime = useRef(0);
  const effects = useMemo(() => createEffectPool(factor), [factor]);
  const { camera, size } = useThree();

  useEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      camera.fov = size.width < size.height ? 74 : 60;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  useFrame(({ clock }, deltaRaw) => {
    const dt = Math.min(deltaRaw, 0.05);
    const s = sim.current;
    if (phase.current === "running") {
      if (!rankedStep) for (const a of actions.current) {
        const before = s.vy;
        applyAction(s, a);
        if (a === "jump" && s.vy > before && s.vy > 0) emitSparks(effects, s.x, (s.solo ? s.y : 0) + 0.1, 0, false);
      }
      const airborne = !grounded(s);
      const collected = s.solo?.stars;
      const bursts = s.solo?.bursts;
      const recoverAt = s.dizzyUntil;
      if (rankedStep) rankedStep(dt, actions.current);
      else step(s, dt);
      actions.current.length = 0;
      if (cameraShake && (s.dizzyUntil > recoverAt || (s.dead && s.cause !== "coin"))) shake.current = 0.18;
      if (s.solo?.stars !== collected) emitSparks(effects, s.x, s.y + COIN_Y, 0, true);
      if (s.solo?.bursts !== bursts) emitSparks(effects, s.x, s.y + 0.8, 0, false, "land");
      if (s.solo && !s.dead && grounded(s)) {
        const y = s.y + 0.06;
        if (airborne) emitSparks(effects, s.x, y, 0, false, "land");
        if (s.slideT > 0) {
          effects.slideDelay -= dt;
          if (effects.slideDelay <= 0) {
            emitSparks(effects, s.x, y, 0.12, false, "slide");
            effects.slideDelay += 0.045;
          }
        } else effects.slideDelay = 0;
      }
      if (s.dead && s.cause === "coin") {
        const coin = s.entities.find((e) => e.kind === "coin" && e.contacted);
        if (coin) emitSparks(effects, LANES[coin.lane] ?? s.x, coin.y ?? COIN_Y, coin.z, true);
      }
      onFrame(s);
      if (s.dead) {
        deathTime.current = clock.elapsedTime;
        onDeath(s);
      }
    } else {
      actions.current.length = 0;
      if (phase.current === "menu") s.distance += 9 * dt; // idle scenery scroll behind the menu
    }
    const m = motion.current;
    const previous = lastX.current;
    m.lean = previous.sim === s && dt > 0 && phase.current === "running"
      ? -Math.max(-0.2, Math.min(0.2, (s.x - previous.x) / dt * 0.018)) : 0;
    previous.sim = s;
    previous.x = s.x;
    m.paused = phase.current==="paused" || phase.current==="over";
    m.speed = s.speed;
    m.roll = Math.max(0, Math.min(1, 1 - s.slideT / SLIDE_TIME));
    m.mode =
      phase.current === "menu"
        ? "run"
        : s.dead
          ? "dead"
          : s.y > 0.02 && !grounded(s)
            ? "air"
            : s.slideT > 0
              ? "slide"
              : phase.current === "paused"
                ? "idle"
                : "run";
    if (phase.current === "sinking") m.mode = "idle";
    if (player.current && phase.current !== "sinking") {
      if (phase.current !== "over") player.current.visible = true;
      if (phase.current !== "launch") {
        player.current.position.set(s.x, phase.current === "menu" ? 0 : s.y, 0);
      }
    }

    if (shield.current) {
      shield.current.visible = !s.dead && phase.current !== "menu" && shieldTime(s) > 0;
      if (shield.current.visible) {
        const golden = s.solo?.events?.kind === "shield";
        aura.current?.color.setHex(golden ? 0xffbf19 : 0x72eeff);
        ring.current?.color.setHex(golden ? 0xffcb24 : 0xacffff);
        shield.current.rotation.y = s.time * 3 * factor;
      }
    }
    const showGear = !s.dead && (phase.current === "running" || phase.current === "paused");
    const flight = s.solo?.rocketLaunch;
    const flightTime = flight ? s.time - flight.at : 0;
    const sinceRelease = s.time - (s.solo?.rocketUntil ?? 0);
    m.rocketPose = showGear && (s.solo?.rocketUntil ?? 0) > s.time;
    m.rocketTime = flightTime;
    m.boardPose = showGear && !m.rocketPose && (s.solo?.boardUntil ?? 0) > s.time;
    if (rocketGear.current) {
      const releasing = showGear && !!flight && sinceRelease >= 0 && sinceRelease < 0.38;
      rocketGear.current.visible = m.rocketPose || releasing;
      if (m.rocketPose && flight) {
        const grab = Math.min(1, flightTime / 0.3);
        const remaining = (1 - grab) ** 3;
        rocketGear.current.position.set((flight.x - s.x) * remaining,
          (flight.y - s.y - 2.52) * remaining, (flight.z + 0.5) * remaining);
        rocketGear.current.rotation.x = -remaining * 0.44;
        rocketGear.current.scale.setScalar(1 - remaining * 0.31);
      } else if (releasing) {
        const release = sinceRelease / 0.38;
        rocketGear.current.position.set(0, release * 1.1, -release * 4.6);
        rocketGear.current.rotation.x = -release * 0.38;
        rocketGear.current.scale.setScalar(1 - release * release * 0.65);
      }
    }
    if (boardGear.current) {
      boardGear.current.visible = m.boardPose;
      boardGear.current.rotation.z = (m.lean ?? 0) * 0.8;
    }
    if (rideRig.current) {
      const target = m.rocketPose ? (m.lean ?? 0) * 2.05 + Math.sin(flightTime * 7) * 0.025 : 0;
      rideRig.current.rotation.z += (target - rideRig.current.rotation.z) * (1 - Math.exp(-16 * dt));
    }
    if (stars.current) {
      stars.current.visible = !s.dead && phase.current !== "menu" && s.time < s.dizzyUntil;
      stars.current.position.y = s.slideT > 0 && grounded(s) ? 1.45 : starHeight;
      for (let index = 0; stars.current.visible && index < stars.current.children.length; index++) {
        const spark = stars.current.children[index]!;
        const angle = s.time * 5 + (index * Math.PI * 2) / 3;
        spark.position.set(Math.cos(angle) * 0.64, Math.sin(angle) * 0.12, Math.sin(angle) * 0.48);
        spark.rotation.z = -angle;
      }
    }

    const portrait = size.width < size.height;
    if (phase.current === "menu") {
      camLift.current = 0;
      menuTime.current += dt;
      const angle = Math.sin(menuTime.current * 0.16) * 0.24;
      const compactPortrait = portrait && size.height / size.width < 2.7;
      const radius = compactPortrait ? 5.4 : 5.9;
      camera.position.set(s.x + Math.sin(angle) * radius, portrait ? 2.9 : 2.6, Math.cos(angle) * radius);
      LOOK.set(s.x, portrait ? 0.72 : 0.85, 0);
      camera.lookAt(LOOK);
      camX.current = s.x * 0.7;
      return;
    }
    const launching = phase.current === "launch";
    if (launching && launch.start < 0) {
      launch.start = clock.elapsedTime;
      launch.position.copy(camera.position);
      launch.rotation.copy(camera.quaternion);
      launch.x = player.current?.position.x ?? 0;
      camX.current = 0;
    }
    camX.current += (s.x * 0.7 - camX.current) * (1 - Math.exp(-6 * dt));
    if (s.time === 0) camLift.current = 0;
    else if (phase.current === "running") {
      const lift = Math.max(0, Math.min(7.5, s.y - 1.45));
      camLift.current += (lift - camLift.current) * (1 - Math.exp(-10 * dt));
    }
    shake.current = cameraShake ? Math.max(0, shake.current - dt) : 0;
    const bump = Math.sin(clock.elapsedTime * 92) * shake.current * 0.35;
    camera.position.set(camX.current + bump, (portrait ? 4.9 : 4.2) + camLift.current, portrait ? 7.6 : 7);
    LOOK.set(camX.current * 0.85, 1.5 + camLift.current + (m.rocketPose ? Math.min(0.65, camLift.current * 0.16) : 0), -9);
    camera.lookAt(LOOK);
    if (launching) {
      const t = Math.min(1, (clock.elapsedTime - launch.start) / 0.8);
      const ease = t * t * (3 - 2 * t);
      camera.position.lerp(launch.position, 1 - ease);
      camera.quaternion.slerp(launch.rotation, 1 - ease);
      // Visual hop only. Physics and the clock start after landing.
      const hop = Math.max(0, Math.min(1, (t - 0.14) / 0.72));
      m.mode = hop > 0 && hop < 1 ? "air" : "run";
      const style = getSkin(skinId).style;
      const lift = style === "robot" || style === "astro" ? 1.7 : style === "cosmic" || style === "ninja" ? 3.5 : 2.6;
      m.lean = style === "ninja" ? 0.32 * Math.sin(Math.PI * hop) : 0;
      player.current?.position.set(launch.x * (1 - ease), lift * hop * (1 - hop), 0);
      if (t === 1) {
        launch.start = -1;
        onLaunched();
      }
    }
  }, -1);

  return (
    <>
      <group ref={player}>
        <group ref={boardGear} visible={false}><HoverboardModel /></group>
        <group ref={rideRig}>
          <group ref={rocketGear} visible={false}><RocketHarness /></group>
          <Character skinId={skinId} motion={motion} rank={rank} capeId={hideCosmetics ? null : cape} starId={hideCosmetics ? null : star??null} effects={factor} cosmeticFactor={hideCosmetics ? 0 : cosmeticFactor} hideSkinEffects={!!hideCosmetics} />
        </group>
        {title && <RunnerTitle item={title} sim={sim} phase={phase} height={starHeight + 0.28} />}
        <group ref={shield} position-y={0.98} visible={false}>
          <mesh scale={[0.87, 1.2, 0.87]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial ref={aura} color="#72eeff" transparent opacity={0.19} depthWrite={false} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} rotation={[1.2, side * 0.45, 0]}>
              <torusGeometry args={[0.89, 0.018, 4, 28]} />
              <meshBasicMaterial ref={side < 0 ? ring : null} color={side > 0 ? "#fff9aa" : "#acffff"} toneMapped={false} />
            </mesh>
          ))}
        </group>
        <group ref={stars} visible={false}>
          {["#ffe34a", "#fff5ae", "#ffbf29"].map((color) => (
            <mesh key={color} scale={0.37} rotation-x={-0.22}>
              <shapeGeometry args={[starShape]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          ))}
        </group>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <circleGeometry args={[0.5, 20]} />
          <meshBasicMaterial color="#000" transparent opacity={0.45} />
        </mesh>
      </group>
      {onSunk && (
        <ShadowHands player={player} sim={sim} start={deathTime.current} onComplete={onSunk} />
      )}
      {trail && !hideCosmetics && <MoneyTrail player={player} motion={motion} kind={trail} factor={cosmeticFactor === 0 ? 0.25 : cosmeticFactor} />}
      {factor > 0 && <RunnerEffects pool={effects} sim={sim} phase={phase} />}
    </>
  );
}

interface Display {
  settings: Preferences;
  fps: { current: HTMLSpanElement | null };
}

// Only throttle drawing. Input, simulation and camera still run on every browser frame.
function Renderer({ settings, fps }: Display) {
  const next = useRef<number | null>(null);
  const sample = useRef({ start: 0, frames: 0 });
  useEffect(() => {
    next.current = null;
    sample.current = { start: 0, frames: 0 };
  }, [settings.limit, settings.showFps]);

  useFrame(({ camera, clock }) => {
    const frame = clock.elapsedTime;
    const deadline = nextFrameDeadline(next.current, frame * 1000, 1000 / settings.limit);
    planPresentation(camera, frame, deadline !== null);
    if (deadline !== null) next.current = deadline;
  }, -2);

  useFrame(({ gl, scene, camera, clock }) => {
    if (!willPresent(camera, clock.elapsedTime)) return;
    const now = clock.elapsedTime * 1000;
    gl.render(scene, camera);
    if (!fps.current) return;
    const stats = sample.current;
    if (!stats.start) stats.start = now;
    stats.frames++;
    const elapsed = now - stats.start;
    if (elapsed >= 500) {
      const label = Math.round((stats.frames * 1000) / elapsed) + " FPS";
      if (fps.current.textContent !== label) fps.current.textContent = label;
      stats.start = now;
      stats.frames = 0;
    }
  }, 1);
  return null;
}

function AdaptiveGraphics({ enabled, phase, onChange }: { enabled: boolean; phase: Shared["phase"]; onChange: (reduced: boolean) => void }) {
  const sample = useRef({ elapsed: 0, frames: 0, slow: 0, healthy: 0, reduced: false });
  useEffect(() => {
    sample.current = { elapsed: 0, frames: 0, slow: 0, healthy: 0, reduced: false };
    onChange(false);
  }, [enabled, onChange]);
  useFrame((_, dt) => {
    if (!enabled || phase.current !== "running" || document.hidden || dt > 0.5) return;
    const frame = sample.current;
    frame.elapsed += dt;
    frame.frames++;
    if (frame.elapsed < 2) return;
    const rate = frame.frames / frame.elapsed;
    frame.elapsed = frame.frames = 0;
    frame.slow = rate < 28 ? frame.slow + 1 : 0;
    frame.healthy = rate >= 48 ? frame.healthy + 1 : 0;
    if (!frame.reduced && frame.slow >= 2) onChange(frame.reduced = true);
    else if (frame.reduced && frame.healthy >= 5) onChange(frame.reduced = false);
  });
  return null;
}

export default function GameCanvas(
  props: Shared &
    Display & { anime?: { command: { current: GlobalAnimeEvent | null }; announcement: { current: HTMLDivElement | null } }; title: Insignia | null; eventBanner: { current: HTMLDivElement | null }; skinId: string; star?:string|null; cape: string | null; trail: string | null; rank: number | null; map: MapRow; ghost?: { state: { current: GhostState | null }; skin: string; title: Insignia | null; ai?: boolean } },
) {
  const { quality, visuals, adaptiveGraphics, batterySaver, hideCosmetics } = props.settings;
  const [reduced, setReduced] = useState(false);
  const baseFactor = visuals === "Baixo" ? 0 : visuals === "Médio" ? 0.5 : 1;
  const factor = batterySaver ? 0 : Math.min(reduced ? 0.5 : 1, baseFactor) * (props.settings.particles ?? 100) / 100;
  const low = baseFactor === 0 || quality === "Baixa" || !!batterySaver;
  const wrap = useRef<HTMLDivElement>(null);
  const eventClock = useMemo(() => createEventClock(1), []);
  return (
    <div ref={wrap} className="absolute inset-0">
      <Canvas
        shadows={false}
        dpr={low || reduced ? 1 : [0.7, quality === "Alta" ? 1.5 : 1.35]}
        camera={{ fov: 60, near: 0.1, far: 260, position: [0, 4.2, 7] }}
        gl={{ antialias: !batterySaver && typeof window !== "undefined" && window.devicePixelRatio < 2, powerPreference: batterySaver ? "low-power" : "high-performance" }}
        onCreated={() => {
          requestAnimationFrame(() => wrap.current?.setAttribute("data-scene-ready", "true"));
        }}
      >
        <AdaptiveGraphics enabled={!!adaptiveGraphics && !low} phase={props.phase} onChange={setReduced} />
        <Renderer settings={props.settings} fps={props.fps} />
        <Stepper {...props} hideCosmetics={!!hideCosmetics} cameraShake={!!props.settings.cameraShake} cosmeticFactor={low?0:quality==="Alta"?factor:Math.min(.5,factor)} factor={factor} />
        <World quality={low ? "Baixa" : quality} factor={factor} sim={props.sim} map={props.map} eventClock={eventClock} />
        {/deserto com tempestade/i.test(props.map.name) && factor > 0 && <DesertStorm sim={props.sim} factor={factor} />}
        <Entities sim={props.sim} map={props.map} low={low} detailed={quality === "Alta" && !low} factor={factor} obstacleMarkers={!!props.settings.obstacleMarkers} />
        <DynamicEvents sim={props.sim} phase={props.phase} map={props.map} clock={eventClock} banner={props.eventBanner} factor={factor} />
        {props.anime && <AnimeEvents {...props.anime} sim={props.sim} phase={props.phase} factor={low ? 0 : factor} />}
        {props.ghost && <GhostRunner state={props.ghost.state} sim={props.sim} skin={props.ghost.skin} title={props.ghost.title} phase={props.phase} ai={props.ghost.ai ?? false} />}
      </Canvas>
    </div>
  );
}
