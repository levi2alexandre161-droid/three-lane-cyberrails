import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  Color,
  DynamicDrawUsage,
  Object3D,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
} from "three";
import { grounded, type SimState } from "../sim/sim";
import type { Phase } from "./GameCanvas";
import { EFFECT_CAPACITY, type EffectPool } from "./effectPool";

export function RunnerEffects({
  pool,
  sim,
  phase,
}: {
  pool: EffectPool;
  sim: { current: SimState };
  phase: { current: Phase };
}) {
  const sparks = useRef<InstancedMesh>(null);
  const slide = useRef<Mesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const gold = useMemo(() => new Color("#f5c96a"), []);
  const glow = useMemo(() => new Color("#a5ddff"), []);
  const initialized = useRef(false);
  const warmFrames = useRef(0);
  useFrame((_, delta) => {
    const mesh = sparks.current;
    if (!mesh) return;
    if (!initialized.current) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      for (let i = 0; i < EFFECT_CAPACITY; i++) mesh.setColorAt(i, glow);
      initialized.current = true;
    }
    const dt = phase.current === "paused" ? 0 : Math.min(delta, 0.05);
    let live = 0;
    for (const p of pool.sparks) {
      if (phase.current === "menu") p.age = p.life;
      if (p.age >= p.life) continue;
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= dt * 2;
      dummy.position.set(p.x, Math.max(0.05, p.y), p.z);
      dummy.scale.setScalar(Math.max(0, 1 - p.age / p.life) * (p.gold ? 0.075 : 0.055));
      dummy.updateMatrix();
      mesh.setMatrixAt(live, dummy.matrix);
      mesh.setColorAt(live++, p.gold ? gold : glow);
    }
    mesh.count = live;
    // Draw the actual pooled material on the first two frames, before any jump.
    // Hidden meshes do not warm their shaders.
    if (warmFrames.current < 2) {
      dummy.position.set(0, 0.15, 0);
      dummy.scale.setScalar(0.015);
      dummy.updateMatrix();
      mesh.setMatrixAt(0, dummy.matrix);
      mesh.setColorAt(0, glow);
      mesh.count = Math.max(live, 1);
    }
    if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    const ground = slide.current;
    if (ground) {
      const s = sim.current;
      const active = phase.current === "running" && !s.dead && s.slideT > 0 && (s.solo ? grounded(s) : s.y < 0.01);
      const material = ground.material as MeshBasicMaterial;
      if (phase.current !== "paused")
        material.opacity += ((active ? 0.18 : 0) - material.opacity) * (1 - Math.exp(-14 * dt));
      ground.visible = material.opacity > 0.005;
      ground.position.x = s.x;
      if (active) {
        const slope = s.solo?.slope ?? 0;
        ground.position.y = (s.solo ? s.y : 0) + (s.solo?.roof ? 0.145 : 0.045) - slope * 0.65;
        ground.rotation.x = -Math.PI / 2 + Math.atan(slope);
      }
      if (warmFrames.current < 2) {
        material.opacity = 0.001;
        ground.visible = true;
      }
    }
    warmFrames.current++;
  });
  return (
    <>
      <instancedMesh
        name="runner-sparks"
        ref={sparks}
        args={[undefined, undefined, EFFECT_CAPACITY]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 6, 4]} />
        <meshBasicMaterial transparent opacity={0.65} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <mesh
        name="runner-slide"
        ref={slide}
        rotation-x={-Math.PI / 2}
        scale={[0.24, 0.85, 1]}
        position={[0, 0.045, 0.65]}
        visible={false}
      >
        <circleGeometry args={[1, 16]} />
        <meshBasicMaterial
          color="#a5ddff"
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
