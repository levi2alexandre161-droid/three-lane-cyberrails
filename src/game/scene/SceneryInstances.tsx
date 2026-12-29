import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { trackAnchorZ } from "./track-space";
import { Box3, BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, Material, Object3D, Vector3 } from "three";
import { uploadInstances, viewFrustum } from "./view-frustum";
import type { Setpiece } from "../../../supabase/functions/_shared/runner/course";
import { willPresent } from "./presentation";

export interface SceneryPiece {
  at: number;
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
  yaw?: number;
  sway?: number;
  spin?: boolean;
}

function prepareScenery(pieces: SceneryPiece[], geometry: BufferGeometry, animate: number) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const localBounds = geometry.boundingBox!;
  const rotatingBounds = new Box3();
  const partBounds = new Box3();
  const dummy = new Object3D();
  const groups = new Map<number, { indices: number[]; bounds: Box3 }>();
  const transforms = pieces.map((piece, index) => {
    dummy.position.set(...piece.position);
    dummy.rotation.set(0, piece.yaw ?? 0, 0);
    dummy.scale.set(...piece.scale);
    dummy.updateMatrix();
    if (animate > 0 && (piece.sway || piece.spin)) {
      // Enclose every orientation around the piece's origin, including off-center geometry.
      rotatingBounds.copy(localBounds).min.multiply(dummy.scale);
      rotatingBounds.max.multiply(dummy.scale);
      const { min, max } = rotatingBounds;
      const radius = Math.hypot(
        Math.max(Math.abs(min.x), Math.abs(max.x)),
        Math.max(Math.abs(min.y), Math.abs(max.y)),
        Math.max(Math.abs(min.z), Math.abs(max.z)),
      );
      partBounds.min.copy(dummy.position).addScalar(-radius);
      partBounds.max.copy(dummy.position).addScalar(radius);
    } else {
      partBounds.copy(localBounds).applyMatrix4(dummy.matrix);
    }
    let group = groups.get(piece.at);
    if (!group) {
      group = { indices: [], bounds: new Box3() };
      groups.set(piece.at, group);
    }
    group.indices.push(index);
    group.bounds.union(partBounds);
    return dummy.matrix.clone();
  });
  return { dummy, groups, transforms, colors: pieces.map(piece => new Color(piece.color)),
    slots: new Int32Array(pieces.length).fill(-1), box: new Box3(), shift: new Vector3() };
}

export function SceneryInstances({ distance, pieces, geometry, material, period, animate = 0, clearSetpieces = false }:{
  distance: { current: { distance: number; scenery?: (Setpiece & {at:number})[] } };
  pieces: SceneryPiece[];
  geometry: BufferGeometry;
  material: Material;
  period: number;
  animate?: number;
  clearSetpieces?:boolean;
}) {
  const batch = useRef<InstancedMesh>(null);
  const prepared = useMemo(() => prepareScenery(pieces, geometry, animate), [pieces, geometry, animate]);
  useLayoutEffect(() => {
    const mesh = batch.current;
    if (!mesh || pieces.length === 0) return;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, prepared.colors[0]!);
    mesh.instanceColor?.setUsage(DynamicDrawUsage);
  }, [pieces.length, prepared]);

  useFrame(({ clock, camera }) => {
    const mesh = batch.current;
    if (!mesh || !willPresent(camera, clock.elapsedTime)) return;
    const { dummy, groups, transforms, colors, slots, box, shift } = prepared;
    const travelled = distance.current.distance;
    const time = clock.elapsedTime;
    const visible = viewFrustum(camera, time);
    const matrices = mesh.instanceMatrix.array;
    let count = 0;
    let colorsChanged = false;
    for (const [at, group] of groups) {
      const z = trackAnchorZ(at, travelled, period);
      if(clearSetpieces && distance.current.scenery?.some(marker=>
        (marker.kind==="ocean" || marker.kind==="station") && travelled-z >= marker.at && travelled-z <= marker.at+marker.length)) continue;
      box.copy(group.bounds).translate(shift.set(0, 0, z));
      if (!visible.intersectsBox(box)) continue;
      for (const index of group.indices) {
        const part = pieces[index]!;
        const positionZ = z + part.position[2];
        const newSlot = slots[count] !== index;
        if (newSlot) {
          slots[count] = index;
          mesh.setColorAt(count, colors[index]!);
          colorsChanged = true;
        }
        if (animate > 0 && (part.spin || part.sway)) {
          dummy.position.set(part.position[0], part.position[1], positionZ);
          dummy.rotation.set(part.spin ? time * 1.35 : 0, part.yaw ?? 0,
            Math.sin(time * 0.8 + index) * (part.sway ?? 0) * animate);
          dummy.scale.set(...part.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(count, dummy.matrix);
        } else {
          if (newSlot) mesh.setMatrixAt(count, transforms[index]!);
          matrices[count * 16 + 14] = positionZ;
        }
        count++;
      }
    }
    mesh.count = count;
    uploadInstances(mesh.instanceMatrix, count);
    if (colorsChanged && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={batch} args={[geometry, material, pieces.length]} frustumCulled={false} />;
}
