import { Canvas, useFrame } from "@react-three/fiber";
import { Component, memo, useRef, type ReactNode } from "react";
import type { Group } from "three";
import { Character, type Motion } from "@/game/scene/Character";
import { HoverboardModel } from "@/game/scene/SoloGear";
import type { BoardId, Pose } from "@/game/runner-style";
import { MoneyTrail } from "@/game/scene/MoneyTrail";

export type PreviewGear = { skinId: string; trail?: string | null; star?:string|null; cape?: string | null; coins?: 3 | 5; board?: BoardId; pose?: Pose | "graffiti" };

export const previewCamera = { fov: 35, position: [0, 0.35, 5.2] as [number, number, number] };

export class PreviewBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onFailure?: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onFailure?.(); }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Turntable({ skinId, trail, cape, star, coins, board, pose, still, compact }: PreviewGear & { still: boolean; compact: boolean }) {
  const g = useRef<Group>(null);
  const origin = useRef<Group>(null);
  // Previewing a trail shows the character running, since trails only appear in motion.
  const running = trail && (!still || compact);
  const motion = useRef<Motion>({ paused:still,mode: running ? "run" : "idle", speed: running ? 14 : 0 });
  if (board) motion.current.boardPose = true;
  if (pose === "graffiti") motion.current.cinematic = {kind:"intro",arm:-1.45,painting:true};
  else if (pose) motion.current.pose = pose;
  const trailMotion = useRef<Motion>({ mode: "run", speed: 14 });
  const angle = trail ? 0.65 : cape ? 0.12 : Math.PI * 0.88;
  useFrame((_, dt) => {
    if (pose === "graffiti" && !still) motion.current.cinematic = {kind:"intro",arm:-1.35 + Math.sin(performance.now()*.006)*.34,painting:true};
    if (g.current && !still) g.current.rotation.y += Math.min(dt, 0.05) * 0.65;
  });
  return (
    <group ref={g} rotation-y={angle} position={[trail ? -0.4 : 0, -1.05, trail ? -0.7 : 0]} scale={trail ? 0.87 : 1}>
      <Character skinId={skinId} motion={motion} starId={star??null} capeId={cape ?? null} withCinematics={pose === "graffiti"} />
      {board && <HoverboardModel id={board} effects={!still} />}
      {trail && <MoneyTrail player={origin} motion={trailMotion} kind={trail} factor={compact ? 0.5 : 1} />}
      {coins && Array.from({ length: coins }, (_, i) => (
        <mesh key={i} position={[0.66, 0.12 + i * 0.095, 0.1]} rotation={[i === coins - 1 ? 0.2 : 0, i * 0.16, 0.08]}>
          <cylinderGeometry args={[0.24, 0.24, 0.09, 24]} />
          <meshStandardMaterial color="#fbbf24" emissive="#d28e00" emissiveIntensity={0.5} metalness={0.55} roughness={0.32} />
        </mesh>
      ))}
      {!compact && <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.9, 1, 0.08, 40]} />
        <meshStandardMaterial color="#1b1736" metalness={0.6} roughness={0.35} />
      </mesh>}
    </group>
  );
}

export function previewKey({ skinId, trail, cape, star, coins, board, pose }: PreviewGear) {
  return JSON.stringify([skinId, cape ?? "", star??"", trail ?? "", coins ?? 0, board ?? "", pose ?? ""]);
}

export function PreviewScene({ gear, still = false, compact = false }: { gear: PreviewGear; still?: boolean; compact?: boolean }) {
  return (
    <>
      <hemisphereLight args={["#c7b8ff", "#1a1040", 1.4]} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      <directionalLight position={[-4, 2, -3]} intensity={1.4} color="#7c3aed" />
      <pointLight position={[0, 1, 3]} intensity={6} color="#60a5fa" />
      <Turntable key={previewKey(gear)} {...gear} still={still} compact={compact} />
    </>
  );
}

const SkinPreview = memo(function SkinPreview(gear: PreviewGear) {
  const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fallback = <p className="grid h-full place-items-center text-sm text-muted-foreground">Prévia 3D indisponível.</p>;
  return <PreviewBoundary fallback={fallback}>
    <Canvas dpr={[1, 1.35]} camera={previewCamera} gl={{ powerPreference: "low-power" }} fallback={fallback}>
      <PreviewScene gear={gear} still={still} />
    </Canvas>
  </PreviewBoundary>;
});

export default SkinPreview;
