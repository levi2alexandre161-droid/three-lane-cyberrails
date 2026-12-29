import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry, Color, CylinderGeometry, MeshStandardMaterial, SphereGeometry, PlaneGeometry, MeshBasicMaterial,
  Object3D, AdditiveBlending, Shape, MeshLambertMaterial, type MeshStandardMaterialParameters,
  type Group,
  InstancedMesh, DynamicDrawUsage, Matrix4, type BufferGeometry, type Material,
  type Mesh, Box3,
} from "three";
import type { MapRow } from "@/lib/data";
import { RocketModel } from "./SoloGear";
import {
  BAR_BOTTOM,
  BARRIER_H,
  BARRIER_POOL,
  COIN_R,
  COIN_Y,
  LANES,
  LANE_W,
  TRAIN_H,
  entityX,
  trainHeight,
  LOW_PLATFORM_H,
  type SimState,
} from "../sim/sim";
import { starGlowTexture, holidayTextures, rampTexture, hazardTexture, trainContactTexture, trainEndTextures, trainRoofTexture, trainSideTextures } from "./textures";

import { uploadInstances, viewFrustum } from "./view-frustum";
import { willPresent } from "./presentation";

const TRAINS = 12;
const BARRIERS = BARRIER_POOL;
const BARS = BARRIER_POOL;
const COINS = 512;

function trainShell(variant: number, low: boolean) {
  const geometry = new BoxGeometry(1, 1, 1, low ? 3 : 8, low ? 6 : 10, 1);
  const shoulderTaper = [-0.025, 0.06, 0.025][variant]!;
  const frontTaper = [0.005, 0.045, 0.018][variant]!;
  const vertices = geometry.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i);
    const bevel = Math.max(0, Math.abs(y) - 0.34) / 0.16;
    const x = vertices.getX(i);
    const z = vertices.getZ(i);
    // Taper the upper body and ends while retaining the flat roof's footprint.
    const shoulder = y > 0 ? Math.sin(Math.PI * bevel) : 0;
    vertices.setX(i, x * (Math.min(1, 1 - bevel * (low ? 0 : 0.10) - shoulder * shoulderTaper)));
    vertices.setZ(i, z * (1 - bevel * (low ? 0 : 0.015) - shoulder * frontTaper * (z > 0 ? 1 : 0.4)));
  }
  geometry.computeVertexNormals();
  // The two side faces share the same material and are adjacent in BoxGeometry's index buffer.
  geometry.groups[0]!.count += geometry.groups[1]!.count;
  geometry.groups.splice(1, 1);
  return geometry;
}

// Static pieces need only scale and translation. One GPU batch per material.
function place(mesh: InstancedMesh, matrix: Matrix4, x: number, y: number, z: number, w = 1, h = 1, d = 1) {
  matrix.makeScale(w, h, d).setPosition(x, y, z);
  mesh.setMatrixAt(mesh.count++, matrix);
}

export const starShape = new Shape();
for (let i = 0; i < 10; i++) {
  const a = i * Math.PI / 5;
  const r = i % 2 ? 0.19 : 0.43;
  if (!i) starShape.moveTo(0, r);
  else starShape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
}
starShape.closePath();
const bevel = { depth: 0.1, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 };

// Draws sim entities from fixed pools: nothing is created or destroyed while playing.
export function Entities({ sim, map, low, detailed, factor, obstacleMarkers }: { sim: { current: SimState }; map: MapRow; low: boolean; detailed: boolean; factor: number; obstacleMarkers?: boolean }) {
  const warnings = useRef<Group>(null);
  const dangerMarks = useRef<InstancedMesh>(null);
  const ramps = useRef<InstancedMesh>(null);
  const blueRamps = useRef<InstancedMesh>(null);
  const gift = useRef<Group>(null);
  const rocket = useRef<Group>(null);
  const stars = useRef<InstancedMesh>(null);
  const halos = useRef<InstancedMesh>(null);
  const coins = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);

  const natal = map.name.trim().toLowerCase() === "natal";
  const tex = useMemo(() => {
    const train = [0, 1, 2].map(variant => ({
      side: trainSideTextures(natal, variant),
      front: trainEndTextures(natal, variant),
      rear: trainEndTextures(natal, variant, true),
    }));
    return {
      glow: starGlowTexture(),
      train,
      contact: trainContactTexture(),
      roof: trainRoofTexture(natal),
      hazard: hazardTexture(),
      ramp: rampTexture(natal),
      blue: rampTexture(false, true),
    };
  }, [natal]);
  useEffect(() => () => {
    const { train, ...shared } = tex;
    Object.values(shared).forEach(texture => texture.dispose());
    for (const livery of train) Object.values(livery).flat().forEach(texture => texture.dispose());
  }, [tex]);

  const surface = useMemo(() => (options: MeshStandardMaterialParameters) => {
    if (!low) return new MeshStandardMaterial(options);
    delete options.metalness;
    delete options.roughness;
    return new MeshLambertMaterial(options);
  }, [low]);

  const holiday = useMemo(() => {
    if (!natal) return null;
    const maps = holidayTextures();
    const poleMap = maps.candy.clone();
    poleMap.repeat.set(0.5, 5);
    return {
      ...maps, poleMap,
      pole: new MeshBasicMaterial({ map: poleMap }),
      ribbon: new MeshBasicMaterial({ map: maps.bow, alphaTest: 0.4 }),
      present: surface({ map: maps.gift, emissiveMap: maps.gift, emissive: "#fff", emissiveIntensity: 0.35 }),
      stripes: surface({ map: maps.candy, emissiveMap: maps.candy, emissive: "#fff", emissiveIntensity: 0.4 }),
      gold: surface({ color: "#ffc438", emissive: "#ffab17", emissiveIntensity: 1.2 }),
    };
  }, [natal, surface]);
  useEffect(() => () => {
    if (holiday) Object.values(holiday).forEach(resource => resource.dispose());
  }, [holiday]);

  // One set of faces per paint, shared by every train of that variant.
  const parts = useMemo(() => {
    const paint = natal ? ["#e94957", "#409e78", "#ecaa54"] : [
      new Color(map.train_color).lerp(new Color("#58b4e2"), 0.33),
      new Color(map.accent_color).lerp(new Color("#8addc5"), 0.54),
      "#edb950",
    ];
    const faces = paint.map((color, variant) => {
      const textures = tex.train[variant]!;
      const face = ([map, emissiveMap]: typeof textures.side, emissiveIntensity: number) =>
        surface({ color, map, emissiveMap, emissive: "#fff", emissiveIntensity, metalness: 0.22, roughness: 0.48 });
      const side = face(textures.side, 0.83);
      const under = surface({ color: "#465568", metalness: 0.36, roughness: 0.55 });
      const top = surface({ map: tex.roof, roughness: 0.68, metalness: 0.18 });
      return [side, side, top, under, face(textures.front, 1.05), face(textures.rear, 0.95)];
    });
    return {
      faces, shells: faces.map((_, variant) => trainShell(variant, low)), box: new BoxGeometry(), lamp: new SphereGeometry(0.2, 12, 10),
      sign: new PlaneGeometry(0.9, 0.5),
      light: new MeshBasicMaterial({ color: "#fff1c8" }),
      skirt: surface({ color: "#718296", metalness: 0.25, roughness: 0.48 }),
      whitePlatform: surface({ color: "#f5f6fa", metalness: 0.12, roughness: 0.42 }),
      under: surface({ color: "#2e3a46", roughness: 0.9 }),
      contactPlane: new PlaneGeometry().rotateX(-Math.PI / 2),
      contactShadow: new MeshBasicMaterial({
        map: tex.contact, color: "#161b26", transparent: true, depthWrite: false, opacity: 0.44,
      }),
      wheel: new CylinderGeometry(0.5, 0.5, 1, low ? 6 : 10).rotateZ(Math.PI / 2),
      post: surface({ color: "#3a3560", metalness: 0.5, roughness: 0.5 }),
      hazard: surface({ map: tex.hazard, emissiveMap: tex.hazard,
        emissive: "#fff", emissiveIntensity: 0.5, roughness: 0.5 }),
      stripe: surface({ map: tex.hazard, roughness: 0.5 }),
      bar: surface({ color: "#1d2a6b", metalness: 0.4, roughness: 0.5 }),
      neon: surface({ color: "#60a5fa", emissive: "#60a5fa", emissiveIntensity: 3 }),
      arrow: new MeshBasicMaterial({ color: "#93c5fd" }),
    };
  }, [tex, natal, low, map.train_color, map.accent_color, surface]);
  useEffect(() => () => {
    const { faces, shells, ...shared } = parts;
    shells.forEach(geometry => geometry.dispose());
    Object.values(shared).forEach((resource) => resource.dispose());
    new Set(faces.flat()).forEach((material) => material.dispose());
  }, [parts]);

  const pool = useMemo(() => {
    const all: InstancedMesh[] = [];
    function batch(material: Material | Material[], capacity: number, geometry: BufferGeometry = parts.box) {
      const mesh = new InstancedMesh(geometry, material, capacity);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      all.push(mesh);
      return mesh;
    }
    return {
      all, matrix: new Matrix4(), bounds: new Box3(),
      bodies: parts.faces.map((faces, variant) => batch(faces, TRAINS, parts.shells[variant]!)),
      contact: batch(parts.contactShadow, TRAINS, parts.contactPlane),
      whitePlatform: batch(parts.whitePlatform, TRAINS),
      under: batch(parts.under, TRAINS),
      tires: batch(parts.under, TRAINS * 8, parts.wheel),
      hubs: batch(parts.skirt, TRAINS * 8, parts.wheel),
      fascia: batch(holiday?.gold ?? parts.skirt, TRAINS * 6),
      headlights: batch(parts.light, TRAINS * 2),
      posts: batch(holiday?.pole ?? parts.post, (BARS + BARRIERS) * 2),
      hurdle: batch(holiday?.present ?? parts.hazard, BARRIERS),
      trim: batch(holiday?.ribbon ?? parts.stripe, BARRIERS, holiday ? parts.sign : parts.box),
      arch: batch(holiday?.stripes ?? parts.bar, BARS),
      edge: batch(holiday?.gold ?? parts.neon, BARS),
      ornament: batch(holiday?.gold ?? parts.arrow, BARS * 3, holiday ? parts.lamp : parts.sign),
      warningLights: batch(holiday?.gold ?? parts.arrow, BARRIERS + BARS, parts.lamp),
    };
  }, [parts, holiday, low]);
  useEffect(() => () => {
    for (const mesh of pool.all) mesh.dispose();
  }, [pool]);

  useFrame((state) => {
    if (!willPresent(state.camera, state.clock.elapsedTime)) return;
    const s = sim.current;
    const m = pool.matrix;
    const view = viewFrustum(state.camera, state.clock.elapsedTime);
    const bounds = pool.bounds;
    for (const mesh of pool.all) mesh.count = 0;
    let approaching = 0;
    let merging = 0;
    if (gift.current) gift.current.visible = false;
    if (rocket.current) rocket.current.visible = false;
    let blue = 0;
    let ri = 0;
    let ti = 0;
    let bi = 0;
    let oi = 0;
    let ci = 0;
    let si = 0;
    let hi = 0;
    const spin = state.clock.elapsedTime * 4;
    const coinMesh = coins.current;
    const marks = dangerMarks.current;
    if (marks) marks.count = 0;
    for (const e of s.entities) {
      if (e.broken) continue;
      const x = entityX(e);
      if (e.kind === "signal") continue;
      if (e.kind === "train") {
        if (ti++ >= TRAINS) continue;
        const y = e.y ?? 0;
        const end = e.z + e.len / 2;
        if (e.platform !== "white-low" && end < 0) {
          if (e.fromSiding) merging |= 1 << e.lane;
          else if (e.vz > 0) approaching |= 1 << e.lane;
        }
        // Include the ramp, warning marker, roof and the edges of the contact shadow.
        bounds.min.set(x - 1.2, Math.min(0, y), e.z - e.len / 2 - 0.4);
        bounds.max.set(x + 1.2, y + TRAIN_H + 0.3, end + (e.ramp ?? 0) + 0.4);
        if (!view.intersectsBox(bounds)) continue;
        const roof = trainHeight(e);
        if (e.ramp && ramps.current) {
          const base = e.rampBase ?? 0;
          const height = (e.rampBase === undefined ? TRAIN_H : roof) - base;
          dummy.position.set(x, base + height / 2, e.z + (e.len + e.ramp) / 2);
          dummy.rotation.set(-Math.atan2(e.ramp, height), 0, 0);
          dummy.scale.set(1.95, Math.hypot(e.ramp, height), 1);
          dummy.updateMatrix();
          if (e.platform === "blue" && blueRamps.current) blueRamps.current.setMatrixAt(blue++, dummy.matrix);
          else ramps.current.setMatrixAt(ri++, dummy.matrix);
        }
        if (e.platform === "white-low") {
          place(pool.whitePlatform, m, x, LOW_PLATFORM_H / 2, e.z, 1.9, LOW_PLATFORM_H, e.len);
          continue;
        }
        const body = pool.bodies[e.variant % pool.bodies.length]!;
        place(body, m, x, y + roof / 2 + 0.15, e.z, 1.95, roof - 0.3, e.len);
        place(pool.under, m, x, y + 0.3, e.z, 1.6, 0.4, 0.96 * e.len);
        if (e.z + e.len / 2 > -65) {
          place(pool.contact, m, x, 0.016, e.z, 2.32, 1, e.len + 0.75);
        }
        if (e.z + e.len / 2 > -64 && e.z - e.len / 2 < 16) {
          for (const end of [-1, 1]) for (const side of [-1, 1]) {
            for (let axle = 0; axle < (low ? 1 : 2); axle++) {
              const z = e.z + end * (e.len / 2 - 1.5 - axle * 0.62);
              place(pool.tires, m, x + side * 0.825, y + 0.27, z, 0.23, 0.46, 0.46);
              if (detailed) place(pool.hubs, m, x + side * 0.952, y + 0.27, z, 0.025, 0.26, 0.26);
            }
          }
        }
        if (!low && e.z + e.len / 2 > -68) {
          for (const end of [-1, 1]) {
            const endZ = e.z + end * (e.len / 2 - 0.1);
            place(pool.fascia, m, x, y + 0.4, endZ, 1.62, 0.13, 0.19);
            if (detailed) place(pool.fascia, m, x, y + roof - 0.16, endZ, 1.76, 0.08, 0.19);
          }
          if (detailed) for (const side of [-1, 1])
            place(pool.fascia, m, x + side * 0.91, y + 0.49, e.z, 0.11, 0.075, e.len * 0.96);
        }
        if (marks && e.z + e.len / 2 > -52 && e.z + e.len / 2 < 1) {
          place(marks, m, x, y + 1.52, e.z + e.len / 2 + 0.04, 0.64, 0.11, 0.05);
          place(marks, m, x, y + 1.52, e.z + e.len / 2 + 0.04, 0.11, 0.64, 0.05);
        }
        if (e.vz > 0 || e.fromSiding) {
          const front = e.z + e.len / 2;
          if (front > -68) for (const side of [-1, 1])
            place(pool.headlights, m, x + side * 0.64, y + 0.3 + (roof - 0.3) * 0.33, front + 0.004, 0.2, 0.115, 0.008);
        }
      } else if (e.kind === "barrier") {
        if (bi++ >= BARRIERS) continue;
        const y = e.y ?? 0;
        if (e.signalGate && e.z > -65 && e.z < -14)
          place(pool.warningLights, m, x, y + BARRIER_H + 0.27, e.z + 0.2, 1, 1 + factor * Math.sin(spin * 2), 1);
        if (marks && e.z > -52 && e.z < 1) {
          place(marks, m, x, y + BARRIER_H + 0.13, e.z + 0.27, 0.55, 0.12, 0.05);
        }
        if (holiday) {
          place(pool.hurdle, m, x, y + BARRIER_H * 0.39, e.z, 1.9, BARRIER_H * 0.78, 0.42);
          place(pool.trim, m, x, y + BARRIER_H * 0.88, e.z + 0.04, 0.88, BARRIER_H * 0.48);
        } else {
          for (let side = -1; side <= 1; side += 2)
            place(pool.posts, m, x + side * 0.85, y + BARRIER_H / 2, e.z, 0.14, BARRIER_H, 0.14);
          place(pool.hurdle, m, x, y + BARRIER_H - 0.2, e.z, 1.9, 0.4, 0.12);
          place(pool.trim, m, x, y + 0.3, e.z, 1.9, 0.14, 0.1);
        }
      } else if (e.kind === "bar") {
        if (oi++ >= BARS) continue;
        const y = e.y ?? 0;
        if (e.signalGate && e.z > -65 && e.z < -14)
          place(pool.warningLights, m, x, y + 2.2, e.z + 0.2, 1, 1 + factor * Math.sin(spin * 2), 1);
        if (marks && e.z > -52 && e.z < 1) {
          place(marks, m, x, y + BAR_BOTTOM + 0.43, e.z + 0.13, 0.55, 0.1, 0.05);
          place(marks, m, x, y + BAR_BOTTOM + 0.68, e.z + 0.13, 0.55, 0.1, 0.05);
        }
        for (let side = -1; side <= 1; side += 2)
          place(pool.posts, m, x + side, e.movesVertically ? 2.35 : y + 1.2, e.z, 0.14, e.movesVertically ? 4.7 : 2.4, 0.14);
        place(pool.arch, m, x, y + BAR_BOTTOM + 0.5, e.z, 2.14, 1, 0.16);
        place(pool.edge, m, x, y + BAR_BOTTOM + 0.04, e.z, 2.14, 0.08, 0.2);
        if (holiday) {
          for (let i = -1; i <= 1; i++)
            place(pool.ornament, m, x + i * 0.7, y + BAR_BOTTOM + 0.84, e.z + 0.11, 0.72, 0.72, 0.72);
        } else place(pool.ornament, m, x, y + BAR_BOTTOM + 0.55, e.z + 0.09);
      } else if (e.kind === "token") {
        const token = gift.current;
        if (token) {
          token.visible = true;
          token.position.set(x, (e.y ?? COIN_Y) + Math.sin(spin) * 0.08, e.z);
          token.rotation.y = spin * 0.7;
        }
      } else if (e.kind === "rocket") {
        if (rocket.current) {
          rocket.current.visible = true;
          rocket.current.position.set(x, 0.88 + Math.sin(spin) * 0.09 * factor, e.z);
          rocket.current.rotation.y = spin * 0.5 * factor;
        }
      } else if (e.star) {
        if (!stars.current || si >= COINS) continue;
        dummy.position.set(x, e.y ?? COIN_Y, e.z);
        dummy.rotation.set(0, 0.5 * Math.sin(spin + e.id) * factor, 0.12 * Math.sin(spin) * factor);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        stars.current.setMatrixAt(si++, dummy.matrix);
        if (halos.current && (factor === 1 || si % 2)) {
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1.65 + 0.18 * Math.sin(spin + e.id));
          dummy.updateMatrix();
          halos.current.setMatrixAt(hi++, dummy.matrix);
        }
      } else if (coinMesh && ci < COINS) {
        dummy.position.set(x, e.y ?? COIN_Y + Math.sin(spin * 0.5 + e.id) * 0.06, e.z);
        const angle = e.airborneCoin ? 0.72 * Math.sin(spin * 0.8 + e.id * 0.24) : spin + e.id;
        dummy.rotation.set(Math.PI / 2, 0, angle);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        coinMesh.setMatrixAt(ci++, dummy.matrix);
      }
    }
    for (const mesh of pool.all) {
      mesh.visible = mesh.count > 0;
      uploadInstances(mesh.instanceMatrix, mesh.count);
    }
    if (marks) uploadInstances(marks.instanceMatrix, marks.count);
    const strips = warnings.current?.children;
    if (strips) for (let lane = 0; lane < strips.length; lane++) {
      const strip = strips[lane] as Mesh<PlaneGeometry, MeshBasicMaterial>;
      const oncoming = (approaching & (1 << lane)) !== 0;
      strip.visible = !s.dead && !!((approaching | merging) & (1 << lane));
      if (strip.visible) {
        strip.material.color.setHex(oncoming ? 0xff1010 : 0xffb62e);
        strip.material.opacity = oncoming ? 0.38 + 0.28 * Math.cos(s.time * Math.PI * 4)
          : 0.19 + 0.09 * Math.cos(s.time * Math.PI * 3);
      }
    }
    if (blueRamps.current) {
      blueRamps.current.count = blue;
      uploadInstances(blueRamps.current.instanceMatrix, blue);
    }
    if (ramps.current) {
      ramps.current.count = ri;
      uploadInstances(ramps.current.instanceMatrix, ri);
    }
    if (stars.current) {
      stars.current.count = si;
      uploadInstances(stars.current.instanceMatrix, si);
    }
    if (halos.current) {
      halos.current.count = hi;
      uploadInstances(halos.current.instanceMatrix, hi);
    }
    if (coinMesh) {
      coinMesh.count = ci;
      uploadInstances(coinMesh.instanceMatrix, ci);
    }
  });

  return (
    <>
      <group ref={rocket} visible={false}><RocketModel /></group>
      {obstacleMarkers && <instancedMesh ref={dangerMarks} args={[undefined, undefined, TRAINS * 2 + BARRIERS + BARS * 2]}
        frustumCulled={false} count={0}>
        <boxGeometry />
        <meshBasicMaterial color="#fff4dc" toneMapped={false} />
      </instancedMesh>}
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
      {pool.all.map(mesh => <primitive key={mesh.uuid} object={mesh} />)}
      <instancedMesh name="fever-stars" ref={stars} args={[undefined, undefined, COINS]} frustumCulled={false}>
        <extrudeGeometry args={[starShape, bevel]} />
        <meshBasicMaterial attach="material-0" color="#ffe334" toneMapped={false} />
        <meshBasicMaterial attach="material-1" color="#ffac09" toneMapped={false} />
      </instancedMesh>
      {factor > 0 && <instancedMesh ref={halos} args={[undefined, undefined, COINS]} frustumCulled={false}>
        <planeGeometry />
        <meshBasicMaterial map={tex.glow} blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
      </instancedMesh>}
      <instancedMesh ref={coins} args={[undefined, undefined, COINS]} frustumCulled={false}>
        <cylinderGeometry args={[COIN_R, COIN_R, 0.09, 20]} />
        {low ? <meshBasicMaterial color="#ffb21c" /> : <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={0.9}
          metalness={1}
          roughness={0.25}
        />}
      </instancedMesh>
    </>
  );
}
