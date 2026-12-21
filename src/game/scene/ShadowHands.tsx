import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MathUtils, Object3D, type Group, type InstancedMesh } from "three";
import type { SimState } from "../sim/sim";

interface Props {
  player: { current: Group | null };
  sim: { current: SimState };
  start: number;
  onComplete: () => void;
}

const sides = [-1, 1];
const fingers = [-0.14, 0, 0.14];

// One low-poly mesh for both wrists, palms, thumbs and three articulated claws per hand.
export function ShadowHands({ player, sim, start, onComplete }: Props) {
  const shadow = useRef<Group>(null);
  const hands = useRef<InstancedMesh>(null);
  const part = useMemo(() => new Object3D(), []);
  let index = 0;

  function segment(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    angle: number,
  ) {
    part.position.set(x, y, z);
    part.scale.set(width, height, depth);
    part.rotation.z = angle;
    part.updateMatrix();
    hands.current!.setMatrixAt(index++, part.matrix);
  }

  useFrame(({ clock }) => {
    const runner = player.current;
    if (!runner || !hands.current || !shadow.current || !runner.visible) return;
    const t = clock.elapsedTime - start;
    const { x, y } = sim.current;
    const rise = MathUtils.smoothstep(t, 0.08, 0.52);
    const grip = MathUtils.smoothstep(t, 0.43, 0.72);
    const pull = MathUtils.smoothstep(t, 0.68, 1.44);

    shadow.current.scale.setScalar(
      MathUtils.smoothstep(t, 0, 0.32) * (1 - MathUtils.smoothstep(t, 1.22, 1.5)),
    );
    runner.position.set(x, y * (1 - MathUtils.smoothstep(t, 0, 0.38)) - 3.2 * pull, 0);

    index = 0;
    for (const side of sides) {
      const palmX = side * (0.66 - 0.32 * grip);
      const palmY = -0.65 + 1.06 * rise - 3.2 * pull;
      segment(palmX + side * 0.1, palmY - 0.39, 0.02, 0.14, 0.46, 0.16, side * 0.25);
      segment(palmX, palmY, 0.06, 0.16, 0.21, 0.24, 0);
      segment(palmX - side * 0.1, palmY, 0.25, 0.075, 0.18, 0.075, side * 1.1);
      for (const z of fingers) {
        const length = z === 0 ? 0.32 : 0.25;
        const angle = -0.32 + 0.65 * grip;
        const tipX = palmX - side * length * Math.sin(angle);
        const tipY = palmY + 0.1 + length * Math.cos(angle);
        segment(
          (palmX + tipX) / 2,
          (palmY + 0.1 + tipY) / 2,
          z + 0.07,
          0.057,
          length * 0.62,
          0.058,
          side * angle,
        );
        const curl = 0.38 + grip * 1.55;
        segment(
          tipX - side * 0.09 * Math.sin(curl),
          tipY + 0.09 * Math.cos(curl),
          z + 0.07,
          0.044,
          0.13,
          0.045,
          side * curl,
        );
      }
    }
    hands.current.instanceMatrix.needsUpdate = true;
    if (t >= 1.5) {
      runner.visible = false;
      onComplete();
    }
  });

  return (
    <group position-x={sim.current.x}>
      <group ref={shadow} scale={0} rotation-x={-Math.PI / 2} position-y={0.025}>
        <mesh>
          <circleGeometry args={[1.03, 32]} />
          <meshBasicMaterial color="#080310" />
        </mesh>
        <mesh>
          <ringGeometry args={[1.03, 1.09, 32]} />
          <meshBasicMaterial color="#8b42df" transparent opacity={0.72} depthWrite={false} />
        </mesh>
      </group>
      <instancedMesh ref={hands} args={[undefined, undefined, 18]} frustumCulled={false}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial
          color="#100822"
          emissive="#440e79"
          emissiveIntensity={0.65}
          roughness={0.55}
        />
      </instancedMesh>
    </group>
  );
}
