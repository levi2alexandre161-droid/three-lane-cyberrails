import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, MeshBasicMaterial } from "three";
import type { SimState } from "../sim/sim";

const interval = 640;
export function TrackTransitions({ sim, factor }: { sim: { current: SimState }; factor: number }) {
  const gate = useRef<Group>(null);
  const bridge = useRef<Group>(null);
  const lights = useRef<MeshBasicMaterial>(null);
  const apron = useRef<Group>(null);
  useFrame(() => {
    if (!gate.current || !bridge.current || !apron.current || !lights.current) return;
    const run = sim.current;
    const offset = run.distance % interval;
    const gateZ = offset - interval + 20;
    const bridgeZ = offset - interval + 20 - 52;
    gate.current.visible = !!run.solo && gateZ > -150 && gateZ < 16;
    bridge.current.visible = !!run.solo && bridgeZ > -150 && bridgeZ < 40;
    gate.current.position.z = gateZ;
    bridge.current.position.z = bridgeZ;
    lights.current.opacity = 0.4 + factor * (0.25 + 0.16 * Math.sin(run.time * 6));
    if (bridge.current.visible) {
      for (let i = 0; i < apron.current.children.length; i++) {
        const segment = apron.current.children[i]!;
        segment.rotation.z = factor * Math.sin(run.time * 2.1 + i * 0.5) * 0.16 * (i % 2 === 0 ? 1 : -1);
      }
    }
  });
  return <>
    <group ref={gate} visible={false}>
      <mesh position={[0, 9.6, 0]} scale={[16, 0.6, 1.2]}>
        <boxGeometry /><meshLambertMaterial color="#22233e" />
      </mesh>
      {[-1, 1].map(side => <mesh key={side} position={[side * 8, 4.8, 0]} scale={[0.72, 9.6, 1.2]}>
        <boxGeometry /><meshLambertMaterial color="#22233e" />
      </mesh>)}
      <mesh position={[0, 9.29, 0.65]} scale={[14, 0.18, 0.05]}>
        <boxGeometry /><meshBasicMaterial ref={lights} color="#ac8aff" transparent />
      </mesh>
    </group>
    <group ref={bridge} visible={false}>
      {[-1, 1].map(side => <mesh key={side} position={[side * 5.7, 0.46, 0]} scale={[0.12, 0.2, 45]}>
        <boxGeometry /><meshBasicMaterial color="#7cf2ff" />
      </mesh>)}
      <group ref={apron}>{Array.from({ length: 12 }, (_, i) =>
        <mesh key={i} position={[(i % 2 === 0 ? -1 : 1) * 7, 0.08, -18 + Math.floor(i / 2) * 7.2]} scale={[2.2, 0.24, 6.9]}>
          <boxGeometry /><meshLambertMaterial color={i % 4 < 2 ? "#253456" : "#435677"} />
        </mesh>,
      )}</group>
    </group>
  </>;
}
