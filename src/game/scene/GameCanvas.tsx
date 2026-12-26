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
import { DesertStorm } from "./DesertStorm";
import type { Insignia } from "@/lib/insignias";

import { KuramaEncounter } from "../events/kurama/KuramaEncounter";
import { createAttackSequence, impactTime, sampleAttack } from "../events/kurama/attackSequence";
import { sampleCinematic, cameraShakeOffset } from "../events/kurama/cinematic";
import { Underworld, chooseUnderworldDuration } from "../events/kurama/Underworld";

export type Phase = "menu" | "launch" | "running" | "paused" | "sinking" | "over";

interface Shared {
  sim: { current: SimState };
  phase: { current: Phase };
  actions: { current: Action[] };
  onFrame: (s: SimState) => void;
  onLaunched: () => void;
  onDeath: (s: SimState) => void;
  onSunk: (() => void) | undefined;
  kurama?: { current: { paused: boolean; fall: number } };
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
  title, kurama,
}: Shared & { cosmeticFactor:number; factor: number; skinId: string; star?:string|null; cape: string | null; trail: string | null; rank: number | null; title: Insignia | null }) {
  const player = useRef<Group>(null);
  const shield = useRef<Group>(null);
  const aura = useRef<MeshBasicMaterial>(null);
  const ring = useRef<MeshBasicMaterial>(null);
  const stars = useRef<Group>(null);
  const badges = Number(Boolean(getSkin(skinId).label)) + Number(rank !== null && rank <= 10);
  const starHeight = badges ? 2.65 + badges * 0.32 : 2.36;
  const motion = useRef<Motion>({ mode: "idle", speed: 0 });
  const camX = useRef(0);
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
    if (phase.current === "running" && !kurama?.current.paused) {
      for (const a of actions.current) {
        const before = s.vy;
        applyAction(s, a);
        if (a === "jump" && s.vy > before && s.vy > 0) emitSparks(effects, s.x, (s.solo ? s.y : 0) + 0.1, 0, false);
      }
      actions.current.length = 0;
      const airborne = !grounded(s);
      const collected = s.solo?.stars;
      const bursts = s.solo?.bursts;
      step(s, dt);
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
        player.current.position.set(s.x, phase.current === "menu" ? 0 : s.y - (kurama?.current.fall ?? 0) * 8, 0);
      }
    }

    if (shield.current) {
      shield.current.visible = !s.dead && phase.current !== "menu" && (shieldTime(s) > 0 || !!s.kuramaShield);
      if (shield.current.visible) {
        const golden = s.solo?.events?.kind === "shield";
        aura.current?.color.setHex(golden ? 0xffbf19 : 0x72eeff);
        ring.current?.color.setHex(golden ? 0xffcb24 : 0xacffff);
        shield.current.rotation.y = s.time * 3 * factor;
      }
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
    camera.position.set(camX.current, (portrait ? 4.9 : 4.2) + camLift.current, portrait ? 7.6 : 7);
    LOOK.set(camX.current * 0.85, 1.5 + camLift.current, -9);
    camera.lookAt(LOOK);
    if (launching) {
      const t = Math.min(1, (clock.elapsedTime - launch.start) / 0.8);
      const ease = t * t * (3 - 2 * t);
      camera.position.lerp(launch.position, 1 - ease);
      camera.quaternion.slerp(launch.rotation, 1 - ease);
      // Visual hop only. Physics and the clock start after landing.
      const hop = Math.max(0, Math.min(1, (t - 0.14) / 0.72));
      m.mode = hop > 0 && hop < 1 ? "air" : "run";
      player.current?.position.set(launch.x * (1 - ease), 2.6 * hop * (1 - hop), 0);
      if (t === 1) {
        launch.start = -1;
        onLaunched();
      }
    }
  });

  return (
    <>
      <group ref={player}>
        <Character skinId={skinId} motion={motion} rank={rank} capeId={cape} starId={star??null} effects={factor} cosmeticFactor={cosmeticFactor} />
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
      {factor > 0 && trail && <MoneyTrail player={player} motion={motion} kind={trail} factor={factor} />}
      {factor > 0 && <RunnerEffects pool={effects} sim={sim} phase={phase} />}
    </>
  );
}

// Local event bridge. An authenticated command source must supply a unique ID.
function KuramaBridge({sim,phase,eventId,control,overlay,onUnderground,onCrater,quality}:{sim:Shared["sim"];phase:Shared["phase"];eventId:string;control:NonNullable<Shared["kurama"]>;overlay:{current:HTMLDivElement|null};onUnderground:(value:boolean)=>void;onCrater:(value:boolean)=>void;quality:"low"|"medium"|"high"}){
 const sequence=useMemo(()=>createAttackSequence(),[eventId]);
 const duration=useMemo(()=>chooseUnderworldDuration(),[eventId]);
 const elapsed=useRef(0);
 const [visualTime,setVisualTime]=useState(0);
 const underground=useRef(false);
 const finished=useRef(false);
 const final=impactTime(sequence[sequence.length-1]!);
 useEffect(()=>{
  return ()=>{sim.current.kuramaShield=false;sim.current.kuramaUnderground=false;onCrater(false);control.current={paused:false,fall:0};if(overlay.current)overlay.current.style.opacity="0";onUnderground(false);};
 },[sim,control,overlay,onUnderground,onCrater]);
 useFrame(({camera},dt)=>{
  const state=sim.current;
  if(finished.current||!state.solo||state.dead||phase.current==="over"||phase.current==="menu"){
   onCrater(false);state.kuramaShield=false;state.kuramaUnderground=false;control.current={paused:false,fall:0};if(overlay.current)overlay.current.style.opacity="0";
   if(underground.current){underground.current=false;onUnderground(false);}
   if(state.dead||phase.current==="over")finished.current=true;
   return;
  }
  if(phase.current!=="running")return;
  elapsed.current+=Math.min(dt,.05);
  const t=elapsed.current;
  const cinema=t>=final?sampleCinematic(t-final):null;
  const below=!!cinema?.undergroundRequested;
  if(t>=final+6.8+duration){
   finished.current=true;onCrater(false);state.kuramaShield=false;state.kuramaUnderground=false;control.current={paused:false,fall:0};
   state.entities.length=0;state.windows.length=0;state.nextSpawnAt=state.distance+18;
   onUnderground(false);setVisualTime(Infinity);return;
  }
  onCrater(!!cinema && cinema.craterProgress>0 && !below);

  state.kuramaShield=!below;
  state.kuramaUnderground=below;
  control.current={paused:!below,fall:cinema?.phase==="falling"?cinema.fallProgress:0};
  if(overlay.current)overlay.current.style.opacity=String(cinema?.opacity??0);
  if(below!==underground.current){
   underground.current=below;
   // The surface obstacles must not hit an invisible player in the tunnel.
   state.entities.length=0;
   state.windows.length=0;
   state.nextSpawnAt=state.distance+18;
   onUnderground(below);
   if(below)setVisualTime(Infinity);
  }
  if(!below){
   const shake=cinema?.shake??sampleAttack(sequence,t,{mouth:[0,6,-22],trackCenter:[0,0,0],laneSpacing:2.3,trackHalfWidth:3.45,projectileRadius:1.5}).cameraShake;
   const offset=cameraShakeOffset(t,shake,typeof window!=="undefined"&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
   camera.position.x+=offset[0];camera.position.y+=offset[1];camera.position.z+=offset[2];
   setVisualTime(t);
  }
 });
 return visualTime<final+6.8&&!finished.current?<KuramaEncounter sequence={sequence} elapsed={visualTime} quality={quality}/>:null;
}
function UndergroundScene({sim,quality}:{sim:Shared["sim"];quality:"low"|"medium"|"high"}){
 return <Underworld distance={sim} laneSpacing={2.3} quality={quality}/>;
}

interface Display {
  settings: Preferences;
  fps: { current: HTMLSpanElement | null };
}

// Only throttle drawing. Input, simulation and camera still run on every browser frame.
function Renderer({ settings, fps }: Display) {
  const next = useRef(0);
  const sample = useRef({ start: 0, frames: 0 });
  useEffect(() => {
    next.current = 0;
    sample.current = { start: performance.now(), frames: 0 };
  }, [settings.limit, settings.showFps]);

  useFrame(({ gl, scene, camera }) => {
    const now = performance.now();
    if (now + 0.5 < next.current) return;
    const interval = 1000 / settings.limit;
    next.current = Math.max(next.current + interval, now + interval * 0.5);
    gl.render(scene, camera);
    if (!fps.current) return;
    const stats = sample.current;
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

export default function GameCanvas(
  props: Shared &
    Display & { kuramaEventId?: string; title: Insignia | null; eventBanner: { current: HTMLDivElement | null }; skinId: string; star?:string|null; cape: string | null; trail: string | null; rank: number | null; map: MapRow; ghost?: { state: { current: GhostState | null }; skin: string; title: Insignia | null } },
) {
  const { quality, visuals } = props.settings;
  const factor = visuals === "Baixo" ? 0 : visuals === "Médio" ? 0.5 : 1;
  const low = !factor || quality === "Baixa";
  const wrap = useRef<HTMLDivElement>(null);
  const control = useRef({ paused: false, fall: 0 });
  const overlay = useRef<HTMLDivElement>(null);
  const [underground, setUnderground] = useState(false);
  const [craterOpen, setCraterOpen] = useState(false);
  const eventQuality = low ? "low" : quality === "Alta" ? "high" : "medium";
  const eventClock = useMemo(() => createEventClock(1), []);
  return (
    <div ref={wrap} className="absolute inset-0">
      <Canvas
        shadows={false}
        dpr={low ? 1 : [0.7, quality === "Alta" ? 1.5 : 1.35]}
        camera={{ fov: 60, near: 0.1, far: 260, position: [0, 4.2, 7] }}
        gl={{ antialias: typeof window !== "undefined" && window.devicePixelRatio < 2, powerPreference: "high-performance" }}
        onCreated={() => {
          requestAnimationFrame(() => wrap.current?.setAttribute("data-scene-ready", "true"));
        }}
      >
        <Renderer settings={props.settings} fps={props.fps} />
        <Stepper {...props} cosmeticFactor={low?0:quality==="Alta"?factor:Math.min(.5,factor)} factor={factor} kurama={control} />
        {underground ? <UndergroundScene sim={props.sim} quality={eventQuality}/> : craterOpen ? null : /metrô subterrâneo/i.test(props.map.name) ? <Underworld distance={props.sim} laneSpacing={2.3} quality={eventQuality} theme="metro" /> : <World quality={low ? "Baixa" : quality} factor={factor} sim={props.sim} map={props.map} eventClock={eventClock} />}
        {!underground && !craterOpen && /deserto com tempestade/i.test(props.map.name) && factor > 0 && <DesertStorm sim={props.sim} factor={factor} />}
        {props.kuramaEventId && !props.ghost && <KuramaBridge key={props.kuramaEventId} eventId={props.kuramaEventId} sim={props.sim} phase={props.phase} control={control} overlay={overlay} onUnderground={setUnderground} onCrater={setCraterOpen} quality={eventQuality}/>}
        {!craterOpen && <Entities sim={props.sim} map={props.map} low={low} factor={factor} />}
        {!underground && !craterOpen && <DynamicEvents sim={props.sim} phase={props.phase} map={props.map} clock={eventClock} banner={props.eventBanner} factor={factor} />}
        {props.ghost && <GhostRunner state={props.ghost.state} sim={props.sim} skin={props.ghost.skin} title={props.ghost.title} phase={props.phase} />}
      </Canvas>
      <div ref={overlay} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black" style={{opacity:0}}/>
    </div>
  );
}
