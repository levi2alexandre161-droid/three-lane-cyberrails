import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { PerspectiveCamera, Shape, Vector3, type Group } from "three";
import type { MapRow } from "@/lib/data";
import type { Preferences } from "../Settings";
import { getSkin } from "../skins";
import { applyAction, step, type Action, type SimState } from "../sim/sim";
import { Character, type Motion } from "./Character";
import { Entities } from "./Entities";
import { MoneyTrail } from "./MoneyTrail";
import { World } from "./World";

export type Phase = "menu" | "running" | "paused" | "over";

interface Shared {
  sim: { current: SimState };
  phase: { current: Phase };
  actions: { current: Action[] };
  onFrame: (s: SimState) => void;
  onDeath: (s: SimState) => void;
}

const LOOK = new Vector3();
const star = new Shape();
for (let i = 0; i < 10; i++) {
  const angle = (i * Math.PI) / 5;
  const radius = i % 2 === 0 ? 0.16 : 0.07;
  const x = Math.sin(angle) * radius;
  const y = Math.cos(angle) * radius;
  if (i === 0) star.moveTo(x, y);
  else star.lineTo(x, y);
}
star.closePath();

// The single stepper: input, simulation, player pose and camera, in that order.
function Stepper({
  sim,
  phase,
  actions,
  onFrame,
  onDeath,
  skinId,
  trail,
  rank,
}: Shared & { skinId: string; trail: string | null; rank: number | null }) {
  const player = useRef<Group>(null);
  const stars = useRef<Group>(null);
  const badges = Number(Boolean(getSkin(skinId).label)) + Number(rank !== null && rank <= 10);
  const starHeight = badges ? 2.65 + badges * 0.32 : 2.36;
  const motion = useRef<Motion>({ mode: "idle", speed: 0 });
  const camX = useRef(0);
  const { camera, size } = useThree();

  useEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      camera.fov = size.width < size.height ? 74 : 60;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  useFrame((_, deltaRaw) => {
    const dt = Math.min(deltaRaw, 0.05);
    const s = sim.current;
    if (phase.current === "running") {
      for (const a of actions.current) applyAction(s, a);
      actions.current.length = 0;
      step(s, dt);
      onFrame(s);
      if (s.dead) onDeath(s);
    } else {
      actions.current.length = 0;
      if (phase.current === "menu") s.distance += 9 * dt; // idle scenery scroll behind the menu
    }
    const m = motion.current;
    m.speed = s.speed;
    m.mode = s.dead
      ? "dead"
      : phase.current === "menu"
        ? "run"
        : s.y > 0.02
          ? "air"
          : s.slideT > 0
            ? "slide"
            : phase.current === "paused"
              ? "idle"
              : "run";
    if (player.current) player.current.position.set(s.x, s.y, 0);

    if (stars.current) {
      stars.current.visible = !s.dead && phase.current !== "menu" && s.time < s.dizzyUntil;
      stars.current.position.y = s.slideT > 0 && s.y === 0 ? 1.45 : starHeight;
      stars.current.children.forEach((spark, index) => {
        const angle = s.time * 5 + (index * Math.PI * 2) / 3;
        spark.position.set(Math.cos(angle) * 0.64, Math.sin(angle) * 0.12, Math.sin(angle) * 0.48);
        spark.rotation.z = -angle;
      });
    }

    const portrait = size.width < size.height;
    camX.current += (s.x * 0.7 - camX.current) * (1 - Math.exp(-6 * dt));
    camera.position.set(camX.current, portrait ? 4.9 : 4.2, portrait ? 7.6 : 7);
    LOOK.set(camX.current * 0.85, 1.5, -9);
    camera.lookAt(LOOK);
  });

  return (
    <>
      <group ref={player}>
        <Character skinId={skinId} motion={motion} rank={rank} />
        <group ref={stars} visible={false}>
          {["#ffe34a", "#fff5ae", "#ffbf29"].map((color) => (
            <mesh key={color} rotation-x={-0.22}>
              <shapeGeometry args={[star]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          ))}
        </group>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <circleGeometry args={[0.5, 20]} />
          <meshBasicMaterial color="#000" transparent opacity={0.45} />
        </mesh>
      </group>
      {trail && <MoneyTrail player={player} motion={motion} kind={trail} />}
    </>
  );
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
      fps.current.textContent = Math.round(stats.frames * 1000 / elapsed) + " FPS";
      sample.current = { start: now, frames: 0 };
    }
  }, 1);
  return null;
}

export default function GameCanvas(
  props: Shared & Display & { skinId: string; trail: string | null; rank: number | null; map: MapRow },
) {
  const quality = props.settings.quality;
  const wrap = useRef<HTMLDivElement>(null);
  return (
    <div ref={wrap} className="absolute inset-0">
      <Canvas
        dpr={quality === "Alta" ? [1, 1.75] : quality === "Média" ? [0.85, 1.25] : 0.7}
        camera={{ fov: 60, near: 0.1, far: 260, position: [0, 4.2, 7] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={() => {
          requestAnimationFrame(() => wrap.current?.setAttribute("data-scene-ready", "true"));
        }}
      >
        <Renderer settings={props.settings} fps={props.fps} />
        <World quality={quality} sim={props.sim} map={props.map} />
        <Entities sim={props.sim} map={props.map} />
        <Stepper {...props} />
      </Canvas>
    </div>
  );
}
