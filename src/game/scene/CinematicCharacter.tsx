import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group, InstancedMesh } from "three";
import { Object3D } from "three";
import type { SkinDef } from "../skins";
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

// Position of the lower eyelid on the existing eyes, glasses or visor.
function eyeOrigin(skin: SkinDef): [number, number, number] {
  switch (skin.id) {
    case "tung-tung-sahur": return [0.084, 1.724, -0.287];
    case "baiacu-reef": return [0.093, 1.702, -0.284];
    case "ben-10": return [0.08, 1.716, -0.228];
    case "chainsaw-man": return [0.12, 1.725, -0.2];
    case "cyber-noel": return [0.08, 1.668, -0.263];
    case "glacial": return [0.085, 1.661, -0.232];
    case "espectral":
    case "infernal": return [0.089, 1.685, -0.267];
  }
  switch (skin.style) {
    case "runner": return [0.082, 1.697, -0.228];
    case "robot": return [0.082, 1.672, -0.217];
    case "ninja": return [0.083, 1.685, -0.233];
    case "mage": return [0.085, 1.716, -0.234];
    case "astro": return [0.091, 1.68, -0.326];
    case "king": return [0.08, 1.685, -0.22];
    case "street": return [0.1, 1.699, -0.225];
    case "streamer": return [0.074, 1.688, -0.213];
    default: return [0.074, 1.657, -0.211];
  }
}

export function FaceTears({ motion, effects, skin }: {
  motion: { current: Motion }; effects: number; skin: SkinDef;
}) {
  const tears = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const drops = effects > 0.5 ? 6 : 4;
  const [eyeX, eyeY, eyeZ] = eyeOrigin(skin);
  useFrame(({ camera, clock }) => {
    if (!tears.current || !willPresent(camera, clock.elapsedTime)) return;
    const scene = motion.current.cinematic;
    const active = scene?.kind === "defeat";
    tears.current.visible = active;
    if (!active) return;
    const elapsed = scene.elapsed - 0.43;
    let count = 0;
    for (let index = 0; elapsed > 0 && index < drops; index++) {
      const delay = Math.floor(index / 2) * 0.28 + (index % 2) * 0.065;
      if (elapsed < delay) continue;
      const age = (elapsed - delay) % 0.88;
      const side = index % 2 === 0 ? -1 : 1;
      const fall = age * (0.21 + age * 1.35);
      const scale = 1 - progress(age, 0.66, 0.88);
      dummy.position.set(side * (eyeX + age * 0.066), eyeY - fall, eyeZ - age * 0.46);
      dummy.scale.set(0.025 * scale, (0.026 + age * 0.045) * scale, 0.022 * scale);
      dummy.updateMatrix();
      tears.current.setMatrixAt(count++, dummy.matrix);
    }
    tears.current.count = count;
    if (count) tears.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh name="skin-tears" ref={tears} args={[undefined, undefined, drops]} count={0} frustumCulled={false} visible={false}>
    <sphereGeometry args={[1, 6, 5]} />
    <meshBasicMaterial color="#a4ebff" transparent opacity={0.88} depthWrite={false} />
  </instancedMesh>;
}

export function ClosedFist({ motion, color, blocky }: {
  motion: { current: Motion }; color: string; blocky: boolean;
}) {
  // A curled thumb at the side of each existing hand gives the closed fist its silhouette.
  const thumb = useRef<Group>(null);
  useFrame(() => {
    if (thumb.current) thumb.current.visible = motion.current.cinematic?.kind === "defeat";
  });
  return <group ref={thumb} name="closed-fist" position={[0, -0.507, blocky ? -0.112 : -0.077]} visible={false}>
    <mesh rotation-z={0.28}>
      <capsuleGeometry args={[0.033, 0.061, 3, 7]} />
      <meshLambertMaterial color={color} />
    </mesh>
  </group>;
}
