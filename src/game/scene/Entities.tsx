import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  Object3D,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  type PlaneGeometry,
} from "three";
import type { MapRow } from "@/lib/data";
import {
  BAR_BOTTOM,
  BARRIER_H,
  BARRIER_POOL,
  COIN_R,
  COIN_Y,
  LANES,
  LANE_W,
  TRAIN_H,
  type SimState,
} from "../sim/sim";
import { rampTexture, hazardTexture, trainFrontTextures, trainSideTextures } from "./textures";

const TRAINS = 12;
const BARRIERS = BARRIER_POOL;
const BARS = BARRIER_POOL;
const COINS = 90;

// Draws sim entities from fixed pools: nothing is created or destroyed while playing.
export function Entities({ sim, map }: { sim: { current: SimState }; map: MapRow }) {
  const warnings = useRef<Group>(null);
  const trains = useRef<Group>(null);
  const barriers = useRef<Group>(null);
  const bars = useRef<Group>(null);
  const ramps = useRef<InstancedMesh>(null);
  const coins = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);

  const tex = useMemo(() => {
    const [side, sideE] = trainSideTextures();
    const [front, frontE] = trainFrontTextures();
    return { side, sideE, front, frontE, hazard: hazardTexture(), ramp: rampTexture() };
  }, []);
  useEffect(() => () => Object.values(tex).forEach((t) => t.dispose()), [tex]);

  const trainColors = useMemo(
    () => [new Color(map.train_color), new Color(map.accent_color), new Color("#d4a017")],
    [map.train_color, map.accent_color],
  );

  useFrame((state) => {
    const s = sim.current;
    warnings.current?.children.forEach((child, lane) => {
      const strip = child as Mesh<PlaneGeometry, MeshBasicMaterial>;
      strip.visible =
        !s.dead &&
        s.entities.some(
          (e) => e.kind === "train" && e.lane === lane && e.vz > 0 && e.z + e.len / 2 < 0,
        );
      if (strip.visible) strip.material.opacity = 0.38 + 0.28 * Math.cos(s.time * Math.PI * 4);
    });
    let ri = 0;
    let ti = 0;
    let bi = 0;
    let oi = 0;
    let ci = 0;
    const spin = state.clock.elapsedTime * 4;
    const coinMesh = coins.current;
    for (const e of s.entities) {
      const x = LANES[e.lane] ?? 0;
      if (e.kind === "train") {
        const g = trains.current?.children[ti++];
        if (!g) continue;
        g.visible = true;
        g.position.set(x, 0, e.z);
        if (e.ramp && ramps.current) {
          const height = TRAIN_H + 0.1; // top of the existing body mesh
          dummy.position.set(x, height / 2, e.z + (e.len + e.ramp) / 2);
          dummy.rotation.set(-Math.atan2(e.ramp, height), 0, 0);
          dummy.scale.set(1.95, Math.hypot(e.ramp, height), 1);
          dummy.updateMatrix();
          ramps.current.setMatrixAt(ri++, dummy.matrix);
        }
        const body = g.children[0] as Mesh | undefined;
        if (body) body.scale.z = e.len;
        const under = g.children[1];
        if (under) under.scale.z = e.len;
        const lights = g.children[2];
        if (lights) {
          lights.visible = e.vz > 0;
          lights.position.z = e.len / 2 + 0.02;
        }
        if (body && Array.isArray(body.material)) {
          const c = trainColors[e.variant % trainColors.length];
          for (const m of body.material)
            if (c && "color" in m) (m as { color: Color }).color.copy(c);
        }
      } else if (e.kind === "barrier") {
        const g = barriers.current?.children[bi++];
        if (!g) continue;
        g.visible = true;
        g.position.set(x, 0, e.z);
      } else if (e.kind === "bar") {
        const g = bars.current?.children[oi++];
        if (!g) continue;
        g.visible = true;
        g.position.set(x, 0, e.z);
      } else if (coinMesh && ci < COINS) {
        dummy.position.set(x, e.y ?? COIN_Y + Math.sin(spin * 0.5 + e.id) * 0.06, e.z);
        dummy.rotation.set(Math.PI / 2, 0, spin + e.id);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        coinMesh.setMatrixAt(ci++, dummy.matrix);
      }
    }
    for (; ti < TRAINS; ti++) {
      const g = trains.current?.children[ti];
      if (g) g.visible = false;
    }
    for (; bi < BARRIERS; bi++) {
      const g = barriers.current?.children[bi];
      if (g) g.visible = false;
    }
    for (; oi < BARS; oi++) {
      const g = bars.current?.children[oi];
      if (g) g.visible = false;
    }
    if (ramps.current) {
      ramps.current.count = ri;
      if (ri) ramps.current.instanceMatrix.needsUpdate = true;
    }
    if (coinMesh) {
      coinMesh.count = ci;
      coinMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <group ref={warnings}>
        {LANES.map((x) => (
          <mesh key={x} visible={false} rotation-x={-Math.PI / 2} position={[x, 0.01, -53]}>
            <planeGeometry args={[LANE_W - 0.12, 114]} />
            <meshBasicMaterial color="#ff1010" transparent depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <instancedMesh ref={ramps} args={[undefined, undefined, TRAINS]} frustumCulled={false}>
        <planeGeometry />
        <meshBasicMaterial map={tex.ramp} toneMapped={false} />
      </instancedMesh>
      <group ref={trains}>
        {Array.from({ length: TRAINS }, (_, i) => (
          <group key={i} visible={false}>
            <mesh position={[0, TRAIN_H / 2 + 0.25, 0]}>
              <boxGeometry args={[1.95, TRAIN_H - 0.3, 1]} />
              <meshStandardMaterial
                attach="material-0"
                map={tex.side}
                emissiveMap={tex.sideE}
                emissive="#fff"
                emissiveIntensity={1.2}
                metalness={0.5}
                roughness={0.35}
              />
              <meshStandardMaterial
                attach="material-1"
                map={tex.side}
                emissiveMap={tex.sideE}
                emissive="#fff"
                emissiveIntensity={1.2}
                metalness={0.5}
                roughness={0.35}
              />
              <meshStandardMaterial attach="material-2" metalness={0.6} roughness={0.4} />
              <meshStandardMaterial attach="material-3" metalness={0.6} roughness={0.4} />
              <meshStandardMaterial
                attach="material-4"
                map={tex.front}
                emissiveMap={tex.frontE}
                emissive="#fff"
                emissiveIntensity={1.6}
                metalness={0.4}
                roughness={0.35}
              />
              <meshStandardMaterial
                attach="material-5"
                map={tex.front}
                emissiveMap={tex.frontE}
                emissive="#fff"
                emissiveIntensity={1.6}
                metalness={0.4}
                roughness={0.35}
              />
            </mesh>
            <mesh position={[0, 0.3, 0]}>
              <boxGeometry args={[1.6, 0.4, 0.96]} />
              <meshStandardMaterial color="#0d0b1c" roughness={0.9} />
            </mesh>
            {/* headlight glow, only on trains that are moving */}
            <group>
              {([-0.62, 0.62] as const).map((x) => (
                <mesh key={x} position={[x, 0.95, 0]}>
                  <sphereGeometry args={[0.2, 12, 10]} />
                  <meshBasicMaterial color="#fff7d6" />
                </mesh>
              ))}
            </group>
          </group>
        ))}
      </group>

      <group ref={barriers}>
        {Array.from({ length: BARRIERS }, (_, i) => (
          <group key={i} visible={false}>
            {([-0.85, 0.85] as const).map((x) => (
              <mesh key={x} position={[x, BARRIER_H / 2, 0]}>
                <boxGeometry args={[0.14, BARRIER_H, 0.14]} />
                <meshStandardMaterial color="#3a3560" metalness={0.5} roughness={0.5} />
              </mesh>
            ))}
            <mesh position={[0, BARRIER_H - 0.2, 0]}>
              <boxGeometry args={[1.9, 0.4, 0.12]} />
              <meshStandardMaterial
                map={tex.hazard}
                emissiveMap={tex.hazard}
                emissive="#fff"
                emissiveIntensity={0.5}
                roughness={0.5}
              />
            </mesh>
            <mesh position={[0, 0.3, 0]}>
              <boxGeometry args={[1.9, 0.14, 0.1]} />
              <meshStandardMaterial map={tex.hazard} roughness={0.5} />
            </mesh>
          </group>
        ))}
      </group>

      <group ref={bars}>
        {Array.from({ length: BARS }, (_, i) => (
          <group key={i} visible={false}>
            {([-1, 1] as const).map((x) => (
              <mesh key={x} position={[x, 1.2, 0]}>
                <boxGeometry args={[0.14, 2.4, 0.14]} />
                <meshStandardMaterial color="#3a3560" metalness={0.5} roughness={0.5} />
              </mesh>
            ))}
            <mesh position={[0, BAR_BOTTOM + 0.5, 0]}>
              <boxGeometry args={[2.14, 1, 0.16]} />
              <meshStandardMaterial color="#1d2a6b" metalness={0.4} roughness={0.5} />
            </mesh>
            <mesh position={[0, BAR_BOTTOM + 0.04, 0]}>
              <boxGeometry args={[2.14, 0.08, 0.2]} />
              <meshStandardMaterial color="#60a5fa" emissive="#60a5fa" emissiveIntensity={3} />
            </mesh>
            <mesh position={[0, BAR_BOTTOM + 0.55, 0.09]}>
              <planeGeometry args={[0.9, 0.5]} />
              <meshBasicMaterial color="#93c5fd" />
            </mesh>
          </group>
        ))}
      </group>

      <instancedMesh ref={coins} args={[undefined, undefined, COINS]} frustumCulled={false}>
        <cylinderGeometry args={[COIN_R, COIN_R, 0.09, 20]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={0.9}
          metalness={1}
          roughness={0.25}
        />
      </instancedMesh>
    </>
  );
}
