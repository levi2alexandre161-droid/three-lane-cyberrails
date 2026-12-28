import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { trackAnchorZ } from "./track-space";
import { BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, Material, Object3D } from "three";

export interface SceneryPiece {
  at: number;
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
  yaw?: number;
  sway?: number;
  spin?: boolean;
}

export function SceneryInstances({ distance, pieces, geometry, material, period, animate = 0 }:{
  distance: { current: { distance: number } };
  pieces: SceneryPiece[];
  geometry: BufferGeometry;
  material: Material;
  period: number;
  animate?: number;
}) {
  const batch = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    const mesh = batch.current;
    if (!mesh) return;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const color = new Color();
    for (let i = 0; i < pieces.length; i++) {
      const part = pieces[i]!;
      dummy.position.set(...part.position);
      dummy.rotation.set(0, part.yaw ?? 0, 0);
      dummy.scale.set(...part.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(part.color));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [dummy, pieces]);
  useFrame(({ clock }) => {
    const mesh = batch.current;
    if (!mesh) return;
    const travelled = distance.current.distance;
    const matrices = mesh.instanceMatrix.array;
    const time = clock.elapsedTime;
    for (let i = 0; i < pieces.length; i++) {
      const part = pieces[i]!;
      const z = trackAnchorZ(part.at, travelled, period) + part.position[2];
      if (animate > 0 && (part.spin || part.sway)) {
        dummy.position.set(part.position[0], part.position[1], z);
        dummy.rotation.set(part.spin ? time * 1.35 : 0, part.yaw ?? 0,
          Math.sin(time * 0.8 + i) * (part.sway ?? 0) * animate);
        dummy.scale.set(...part.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      } else {
        matrices[i * 16 + 14] = z;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={batch} args={[geometry, material, pieces.length]} frustumCulled={false} />;
}
