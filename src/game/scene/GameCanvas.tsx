import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { PerspectiveCamera, Vector3, type Group } from "three";
import type { MapRow } from "@/lib/data";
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
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <circleGeometry args={[0.5, 20]} />
          <meshBasicMaterial color="#000" transparent opacity={0.45} />
        </mesh>
      </group>
      {trail && <MoneyTrail player={player} motion={motion} kind={trail} />}
    </>
  );
}

export default function GameCanvas(
  props: Shared & { skinId: string; trail: string | null; rank: number | null; map: MapRow },
) {
  const wrap = useRef<HTMLDivElement>(null);
  return (
    <div ref={wrap} className="absolute inset-0">
      <Canvas
        dpr={[1, 1.75]}
        camera={{ fov: 60, near: 0.1, far: 260, position: [0, 4.2, 7] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={() => {
          requestAnimationFrame(() => wrap.current?.setAttribute("data-scene-ready", "true"));
        }}
      >
        <World sim={props.sim} map={props.map} />
        <Entities sim={props.sim} map={props.map} />
        <Stepper {...props} />
      </Canvas>
    </div>
  );
}
