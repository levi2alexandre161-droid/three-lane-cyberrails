import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { DynamicDrawUsage, Object3D, type InstancedMesh } from "three";
import type { SimState } from "../sim/sim";

// Fixed particles are reused every frame; the storm has no gameplay collision.
export function DesertStorm({ sim, factor }: { sim: { current: SimState }; factor: number }) {
  const count = Math.round(72 * factor);
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => { mesh.current?.instanceMatrix.setUsage(DynamicDrawUsage); }, []);
  useFrame(() => {
    if (!mesh.current) return;
    const t = sim.current.time;
    for (let i = 0; i < count; i++) {
      const x = ((i * 7.19 + t * 4.5) % 19) - 9.5;
      const y = 0.3 + (i * 3.37 % 6);
      const z = 4 - ((i * 5.83 + t * (5 + i % 4)) % 85);
      dummy.position.set(x, y, z);
      dummy.scale.set(0.08 + i % 3 * 0.03, 0.035, 0.13);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
    <boxGeometry />
    <meshBasicMaterial color="#ffe0a3" transparent opacity={0.56} depthWrite={false} />
  </instancedMesh>;
}
