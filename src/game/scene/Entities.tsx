import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry, MeshStandardMaterial, SphereGeometry, PlaneGeometry, MeshBasicMaterial,
  Object3D,
  type Group,
  type InstancedMesh,
  type Mesh,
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
import { holidayTextures, rampTexture, hazardTexture, trainFrontTextures, trainSideTextures } from "./textures";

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
  const blueRamps = useRef<InstancedMesh>(null);
  const gift = useRef<Group>(null);
  const coins = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);

  const natal = map.name.trim().toLowerCase() === "natal";
  const tex = useMemo(() => {
    const [side, sideE] = trainSideTextures(natal);
    const [front, frontE] = trainFrontTextures(natal);
    return {
      side,
      sideE,
      front,
      frontE,
      hazard: hazardTexture(),
      ramp: rampTexture(natal),
      blue: rampTexture(false, true),
    };
  }, [natal]);
  useEffect(() => () => Object.values(tex).forEach((t) => t.dispose()), [tex]);

  const holiday = useMemo(() => {
    if (!natal) return null;
    const maps = holidayTextures();
    const poleMap = maps.candy.clone();
    poleMap.repeat.set(0.5, 5);
    return {
      ...maps, poleMap,
      pole: new MeshBasicMaterial({ map: poleMap }),
      ribbon: new MeshBasicMaterial({ map: maps.bow, alphaTest: 0.4 }),
      present: new MeshStandardMaterial({ map: maps.gift, emissiveMap: maps.gift, emissive: "#fff", emissiveIntensity: 0.35 }),
      stripes: new MeshStandardMaterial({ map: maps.candy, emissiveMap: maps.candy, emissive: "#fff", emissiveIntensity: 0.4 }),
      gold: new MeshStandardMaterial({ color: "#ffc438", emissive: "#ffab17", emissiveIntensity: 1.2 }),
    };
  }, [natal]);
  useEffect(() => () => {
    if (holiday) Object.values(holiday).forEach(resource => resource.dispose());
  }, [holiday]);

  // One set of faces per paint, shared by every train of that variant.
  const parts = useMemo(() => {
    const paint = natal ? ["#ff1435", "#00884b", "#d50e2a"] : [map.train_color, map.accent_color, "#d4a017"];
    const faces = paint.map((color) => {
      const side = new MeshStandardMaterial({ color, map: tex.side, emissiveMap: tex.sideE,
        emissive: "#fff", emissiveIntensity: 1.2, metalness: 0.5, roughness: 0.35 });
      const end = new MeshStandardMaterial({ color, map: tex.front, emissiveMap: tex.frontE,
        emissive: "#fff", emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.35 });
      const roof = new MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.4 });
      const top = natal ? new MeshStandardMaterial({ color: "#f6fbff", roughness: 1, emissive: "#788ea6" }) : roof;
      return [side, side, top, roof, end, end];
    });
    return {
      ice: new MeshStandardMaterial({ color: "#f4fcff", emissive: "#96b6dc", roughness: 0.45 }),
      faces, box: new BoxGeometry(), lamp: new SphereGeometry(0.2, 12, 10),
      sign: new PlaneGeometry(0.9, 0.5),
      light: new MeshBasicMaterial({ color: "#fff7d6" }),
      under: new MeshStandardMaterial({ color: "#0d0b1c", roughness: 0.9 }),
      post: new MeshStandardMaterial({ color: "#3a3560", metalness: 0.5, roughness: 0.5 }),
      hazard: new MeshStandardMaterial({ map: tex.hazard, emissiveMap: tex.hazard,
        emissive: "#fff", emissiveIntensity: 0.5, roughness: 0.5 }),
      stripe: new MeshStandardMaterial({ map: tex.hazard, roughness: 0.5 }),
      bar: new MeshStandardMaterial({ color: "#1d2a6b", metalness: 0.4, roughness: 0.5 }),
      neon: new MeshStandardMaterial({ color: "#60a5fa", emissive: "#60a5fa", emissiveIntensity: 3 }),
      arrow: new MeshBasicMaterial({ color: "#93c5fd" }),
    };
  }, [tex, natal, map.train_color, map.accent_color]);
  useEffect(() => () => {
    const { faces, ...shared } = parts;
    Object.values(shared).forEach((resource) => resource.dispose());
    new Set(faces.flat()).forEach((material) => material.dispose());
  }, [parts]);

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
    if (gift.current) gift.current.visible = false;
    let blue = 0;
    let ri = 0;
    let ti = 0;
    let bi = 0;
    let oi = 0;
    let ci = 0;
    const spin = state.clock.elapsedTime * 4;
    const coinMesh = coins.current;
    for (const e of s.entities) {
      if (e.broken) continue;
      const x = LANES[e.lane] ?? 0;
      if (e.kind === "train") {
        const g = trains.current?.children[ti++];
        if (!g) continue;
        g.visible = true;
        g.position.set(x, e.y ?? 0, e.z);
        if (e.ramp && ramps.current) {
          const height = TRAIN_H;
          dummy.position.set(x, height / 2, e.z + (e.len + e.ramp) / 2);
          dummy.rotation.set(-Math.atan2(e.ramp, height), 0, 0);
          dummy.scale.set(1.95, Math.hypot(e.ramp, height), 1);
          dummy.updateMatrix();
          if (e.platform === "blue" && blueRamps.current)
            blueRamps.current.setMatrixAt(blue++, dummy.matrix);
          else ramps.current.setMatrixAt(ri++, dummy.matrix);
        }
        const body = g.children[0] as Mesh | undefined;
        if (body) body.scale.z = e.len;
        const under = g.children[1];
        if (under) under.scale.z = 0.96 * e.len;
        const lights = g.children[2];
        if (lights) {
          lights.visible = e.vz > 0;
          lights.position.z = e.len / 2 + 0.02;
        }
        const faces = parts.faces[e.variant % parts.faces.length];
        if (body && faces) body.material = e.platform === "white" ? parts.ice : faces;
      } else if (e.kind === "barrier") {
        const g = barriers.current?.children[bi++];
        if (!g) continue;
        g.visible = true;
        g.position.set(x, e.y ?? 0, e.z);
      } else if (e.kind === "bar") {
        const g = bars.current?.children[oi++];
        if (!g) continue;
        g.visible = true;
        g.position.set(x, e.y ?? 0, e.z);
      } else if (e.kind === "token") {
        const token = gift.current;
        if (token) {
          token.visible = true;
          token.position.set(x, (e.y ?? COIN_Y) + Math.sin(spin) * 0.08, e.z);
          token.rotation.y = spin * 0.7;
        }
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
    if (blueRamps.current) {
      blueRamps.current.count = blue;
      if (blue) blueRamps.current.instanceMatrix.needsUpdate = true;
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
      <instancedMesh ref={blueRamps} args={[undefined, undefined, TRAINS]} frustumCulled={false}>
        <planeGeometry />
        <meshBasicMaterial map={tex.blue} toneMapped={false} />
      </instancedMesh>
      {/* The simulation permits exactly one live gift at a time. */}
      <group ref={gift} visible={false}>
        <mesh geometry={parts.box} scale={0.6}>
          <meshStandardMaterial color="#f51939" emissive="#a90820" />
        </mesh>
        <mesh geometry={parts.box} scale={[0.13, 0.62, 0.62]}>
          <meshBasicMaterial color="#ffe479" />
        </mesh>
        <mesh geometry={parts.box} scale={[0.62, 0.62, 0.13]}>
          <meshBasicMaterial color="#ffbf32" />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * 0.11, 0.36, 0]}
            scale={[1, 0.65, 1]}
            rotation-z={side * 0.48}
          >
            <torusGeometry args={[0.105, 0.034, 5, 10]} />
            <meshBasicMaterial color="#ffed72" />
          </mesh>
        ))}
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.52, 0.018, 4, 24]} />
          <meshBasicMaterial color="#ffed72" />
        </mesh>
      </group>
      <group ref={trains}>
        {Array.from({ length: TRAINS }, (_, i) => (
          <group key={i} visible={false}>
            <mesh
              position={[0, TRAIN_H / 2 + 0.15, 0]}
              geometry={parts.box}
              material={parts.faces[0]!}
              scale={[1.95, TRAIN_H - 0.3, 1]}
            />
            <mesh position={[0, 0.3, 0]} geometry={parts.box} material={parts.under} scale={[1.6, 0.4, 0.96]} />
            {/* headlight glow, only on trains that are moving */}
            <group>
              {([-0.62, 0.62] as const).map((x) => (
                <mesh key={x} position={[x, 0.95, 0]} geometry={parts.lamp} material={parts.light} />
              ))}
            </group>
          </group>
        ))}
      </group>

      <group ref={barriers}>
        {Array.from({ length: BARRIERS }, (_, i) => (
          <group key={i} visible={false}>
            {holiday ? <>
              <mesh geometry={parts.box} material={holiday.present} position={[0, BARRIER_H * 0.39, 0]} scale={[1.9, BARRIER_H * 0.78, 0.42]} />
              <mesh geometry={parts.sign} material={holiday.ribbon} position={[0, BARRIER_H * 0.88, 0.04]} scale={[0.88, BARRIER_H * 0.48, 1]} />
            </> : <>
            {([-0.85, 0.85] as const).map((x) => (
              <mesh key={x} position={[x, BARRIER_H / 2, 0]} geometry={parts.box} material={parts.post} scale={[0.14, BARRIER_H, 0.14]} />
            ))}
            <mesh position={[0, BARRIER_H - 0.2, 0]} geometry={parts.box} material={parts.hazard} scale={[1.9, 0.4, 0.12]} />
            <mesh position={[0, 0.3, 0]} geometry={parts.box} material={parts.stripe} scale={[1.9, 0.14, 0.1]} />
            </>}
          </group>
        ))}
      </group>

      <group ref={bars}>
        {Array.from({ length: BARS }, (_, i) => (
          <group key={i} visible={false}>
            {([-1, 1] as const).map((x) => (
              <mesh key={x} position={[x, 1.2, 0]} geometry={parts.box} material={holiday?.pole ?? parts.post} scale={[0.14, 2.4, 0.14]} />
            ))}
            <mesh position={[0, BAR_BOTTOM + 0.5, 0]} geometry={parts.box} material={holiday?.stripes ?? parts.bar} scale={[2.14, 1, 0.16]} />
            <mesh position={[0, BAR_BOTTOM + 0.04, 0]} geometry={parts.box} material={holiday?.gold ?? parts.neon} scale={[2.14, 0.08, 0.2]} />
            {holiday ? [-0.7, 0, 0.7].map(x => (
              <mesh key={x} geometry={parts.lamp} material={holiday.gold} position={[x, BAR_BOTTOM + 0.84, 0.11]} scale={0.72} />
            )) : <mesh position={[0, BAR_BOTTOM + 0.55, 0.09]} geometry={parts.sign} material={parts.arrow} />}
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
