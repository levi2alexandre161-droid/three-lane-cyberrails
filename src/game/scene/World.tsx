import { Environment, Lightformer, Stars } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, Object3D, type Group, type InstancedMesh } from "three";
import type { MapRow } from "@/lib/data";
import { LANES, type SimState } from "../sim/sim";
import { buildingTextures, trackTexture } from "./textures";

const TRACK_LEN = 280;
const TRACK_Z = -TRACK_LEN / 2 + 30;
const BUILDINGS = 44;
const GANTRIES = 7;
const GANTRY_GAP = TRACK_LEN / GANTRIES;

export function World({ sim, map }: { sim: { current: SimState }; map: MapRow }) {
  const track = useMemo(() => {
    const t = trackTexture(map.ground_color);
    t.repeat.set(1, TRACK_LEN / 4);
    return t;
  }, [map.ground_color]);
  const [bMap, bEmissive] = useMemo(() => buildingTextures(map.accent_color), [map.accent_color]);
  useEffect(() => () => track.dispose(), [track]);
  useEffect(
    () => () => {
      bMap.dispose();
      bEmissive.dispose();
    },
    [bMap, bEmissive],
  );

  const buildings = useRef<InstancedMesh>(null);
  const gantries = useRef<Group>(null);
  const layout = useMemo(() => {
    // deterministic skyline
    let seed = 42;
    const r = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: BUILDINGS }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const w = 5 + r() * 5;
      return {
        x: side * (9 + w / 2 + r() * 9),
        z: (i / BUILDINGS) * TRACK_LEN + r() * 4,
        w,
        h: 7 + r() * 26,
        d: 5 + r() * 5,
      };
    });
  }, []);
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(() => {
    const d = sim.current.distance;
    track.offset.y = -(d / 4) % 1;
    const mesh = buildings.current;
    if (mesh) {
      layout.forEach((b, i) => {
        const z = ((b.z + d) % TRACK_LEN) - TRACK_LEN + 30;
        dummy.position.set(b.x, b.h / 2 - 0.5, z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    gantries.current?.children.forEach((g, i) => {
      g.position.z = ((i * GANTRY_GAP + d) % TRACK_LEN) - TRACK_LEN + 30;
    });
  });

  const accent = useMemo(() => new Color(map.accent_color), [map.accent_color]);

  return (
    <>
      <color attach="background" args={[map.sky_color]} />
      <fog attach="fog" args={[map.fog_color, 35, 150]} />
      <hemisphereLight args={["#b8a6ff", "#1a1040", 1.1]} />
      <directionalLight position={[6, 14, 8]} intensity={1.6} color="#dcd6ff" />
      <directionalLight position={[-8, 6, -12]} intensity={0.8} color={map.accent_color} />
      <Environment>
        <Lightformer
          intensity={2.2}
          position={[0, 6, 0]}
          rotation-x={Math.PI / 2}
          scale={[12, 12, 1]}
          color="#c7b8ff"
        />
        <Lightformer
          intensity={1.5}
          color="#60a5fa"
          position={[-6, 2, -2]}
          rotation-y={Math.PI / 2}
          scale={[20, 2, 1]}
        />
        <Lightformer
          intensity={1.5}
          color={map.accent_color}
          position={[6, 2, -2]}
          rotation-y={-Math.PI / 2}
          scale={[20, 2, 1]}
        />
      </Environment>
      <Stars radius={160} depth={40} count={900} factor={5} saturation={0.6} fade speed={0.4} />

      {/* track bed */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, TRACK_Z]}>
        <planeGeometry args={[8, TRACK_LEN]} />
        <meshStandardMaterial map={track} roughness={0.95} />
      </mesh>
      {/* platforms beside the track */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * 7.5, 0.25, TRACK_Z]}>
            <boxGeometry args={[7, 0.5, TRACK_LEN]} />
            <meshStandardMaterial color="#1b1736" roughness={0.8} />
          </mesh>
          <mesh position={[side * 4.05, 0.52, TRACK_Z]}>
            <boxGeometry args={[0.12, 0.04, TRACK_LEN]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.2} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[side * 40, -0.4, TRACK_Z]}>
            <planeGeometry args={[60, TRACK_LEN]} />
            <meshStandardMaterial color="#0c0a1c" roughness={1} />
          </mesh>
        </group>
      ))}
      {/* rails */}
      {LANES.flatMap((x) =>
        [-0.55, 0.55].map((o) => (
          <mesh key={`${x}-${o}`} position={[x + o, 0.07, TRACK_Z]}>
            <boxGeometry args={[0.09, 0.14, TRACK_LEN]} />
            <meshStandardMaterial color="#aab4d4" metalness={0.95} roughness={0.25} />
          </mesh>
        )),
      )}

      <instancedMesh ref={buildings} args={[undefined, undefined, BUILDINGS]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={bMap}
          emissiveMap={bEmissive}
          emissive="#ffffff"
          emissiveIntensity={1.3}
          roughness={0.8}
        />
      </instancedMesh>

      <group ref={gantries}>
        {Array.from({ length: GANTRIES }, (_, i) => (
          <group key={i}>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 4.6, 3.6, 0]}>
                <boxGeometry args={[0.3, 6.2, 0.3]} />
                <meshStandardMaterial color="#2a2550" metalness={0.6} roughness={0.4} />
              </mesh>
            ))}
            <mesh position={[0, 6.6, 0]}>
              <boxGeometry args={[9.5, 0.35, 0.35]} />
              <meshStandardMaterial color="#2a2550" metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0, 6.38, 0]}>
              <boxGeometry args={[9, 0.08, 0.12]} />
              <meshStandardMaterial
                color={i % 2 ? "#3b82f6" : accent}
                emissive={i % 2 ? "#3b82f6" : accent}
                emissiveIntensity={3}
              />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
}
