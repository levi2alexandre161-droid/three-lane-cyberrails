import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group, InstancedMesh } from "three";
import { Object3D } from "three";
import type { Motion } from "./Character";
import { progress } from "./cinematic-timing";
import { willPresent } from "./presentation";

export function SprayCan({ motion }: { motion: { current: Motion } }) {
  const prop = useRef<Group>(null);
  useFrame(() => {
    if (!prop.current) return;
    const scene = motion.current.cinematic;
    prop.current.visible = scene?.kind === "intro";
    if (scene?.kind === "intro") prop.current.rotation.x = -scene.arm;
  });
  return <group ref={prop} position={[0, -0.52, -0.02]} visible={false}>
    <mesh><cylinderGeometry args={[0.064, 0.066, 0.19, 8]} /><meshLambertMaterial color="#e3d8b7" /></mesh>
    <mesh position-y={-0.008}><cylinderGeometry args={[0.067, 0.067, 0.085, 8]} /><meshLambertMaterial color="#1baea9" /></mesh>
    <mesh position-y={0.104}><cylinderGeometry args={[0.044, 0.055, 0.036, 8]} /><meshLambertMaterial color="#364655" /></mesh>
    <mesh position={[0, 0.132, -0.012]}><boxGeometry args={[0.04, 0.025, 0.049]} /><meshLambertMaterial color="#db853c" /></mesh>
  </group>;
}

export function TearfulFace({ motion, effects, panelDepth }: {
  motion: { current: Motion }; effects: number; panelDepth: number;
}) {
  const face = useRef<Group>(null);
  const tears = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const drops = effects > 0.5 ? 8 : 4;
  useFrame(({ camera, clock }) => {
    if (!face.current || !tears.current || !willPresent(camera, clock.elapsedTime)) return;
    const scene = motion.current.cinematic;
    const active = scene?.kind === "defeat";
    face.current.visible = active;
    if (!active) return;
    const elapsed = scene.elapsed - 0.32;
    let count = 0;
    for (let index = 0; elapsed > 0 && index < drops; index++) {
      const delay = index * 0.115;
      if (elapsed < delay) continue;
      const age = (elapsed - delay) % 0.88;
      const side = index % 2 === 0 ? -1 : 1;
      const fall = age * (0.27 + age * 1.08);
      const scale = (1 - progress(age, 0.63, 0.88)) * 0.96;
      dummy.position.set(side * (0.082 + age * 0.077), 1.72 - fall, -panelDepth - age * 0.23);
      dummy.scale.set(0.022 * scale, (0.032 + age * 0.037) * scale, 0.026 * scale);
      dummy.updateMatrix();
      tears.current.setMatrixAt(count++, dummy.matrix);
    }
    tears.current.count = count;
    if (count) tears.current.instanceMatrix.needsUpdate = true;
  });
  return <group ref={face} visible={false}>
    <group position={[0, 1.71, -panelDepth]}>
      <mesh rotation-y={Math.PI}><planeGeometry args={[0.265, 0.207]} /><meshLambertMaterial color="#384658" /></mesh>
      {[-1, 1].map(side => <group key={side} position={[side * 0.067, 0.018, -0.004]}>
        <mesh rotation-z={side * 0.3}><boxGeometry args={[0.061, 0.016, 0.008]} /><meshBasicMaterial color="#dcf6ee" /></mesh>
        <mesh position={[0, 0.027, -0.004]} rotation-z={-side * 0.39}>
          <boxGeometry args={[0.055, 0.009, 0.008]} /><meshBasicMaterial color="#dcf6ee" />
        </mesh>
      </group>)}
      {[-1, 0, 1].map(side => <mesh key={side} position={[side * 0.026, -0.047 - Math.abs(side) * 0.01, -0.007]} rotation-z={-side * 0.47}>
        <boxGeometry args={[0.031, 0.009, 0.007]} /><meshBasicMaterial color="#f3b7a1" />
      </mesh>)}
    </group>
    <instancedMesh ref={tears} args={[undefined, undefined, drops]} count={0} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 5]} /><meshBasicMaterial color="#91e5ff" transparent opacity={0.83} depthWrite={false} />
    </instancedMesh>
  </group>;
}
