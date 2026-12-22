import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { Character, type Motion } from "@/game/scene/Character";
import { MoneyTrail } from "@/game/scene/MoneyTrail";

function Turntable({ skinId, trail, cape }: { skinId: string; trail?: string | null; cape: string | null }) {
  const g = useRef<Group>(null);
  const origin = useRef<Group>(null);
  // Previewing a trail shows the character running, since trails only appear in motion.
  const motion = useRef<Motion>({ mode: trail ? "run" : "idle", speed: trail ? 14 : 0 });
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.y += Math.min(dt, 0.05) * 0.7;
  });
  return (
    <group ref={g} rotation-y={cape ? 0 : Math.PI * 0.85} position={[0, -1.05, 0]}>
      <Character skinId={skinId} motion={motion} capeId={cape} />
      {trail && <MoneyTrail player={origin} motion={motion} kind={trail} />}
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.9, 1, 0.08, 40]} />
        <meshStandardMaterial color="#1b1736" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

export default function SkinPreview({ skinId, trail, cape = null }: { skinId: string; trail?: string | null; cape?: string | null }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ fov: 35, position: [0, 0.35, 5.2] }}>
      <hemisphereLight args={["#c7b8ff", "#1a1040", 1.4]} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      <directionalLight position={[-4, 2, -3]} intensity={1.4} color="#7c3aed" />
      <pointLight position={[0, 1, 3]} intensity={6} color="#60a5fa" />
      <Turntable key={`${skinId}-${trail ?? ""}-${cape ?? ""}`} skinId={skinId} trail={trail ?? null} cape={cape} />
    </Canvas>
  );
}
