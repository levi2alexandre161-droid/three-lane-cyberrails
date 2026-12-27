import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  DoubleSide,
  Object3D,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
} from "three";
import { PREMIUM_TRAILS } from "../season";
import type { Motion } from "./Character";
import {
  ballTexture,
  billTexture,
  energyTexture,
  snowTexture,
  starTexture,
  trailTexture,
} from "./textures";

const BILLS = 14;
const SPARKS = 18;
const LIFE = 0.95;
const EMIT_EVERY = 0.07;

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  spin: number;
  age: number;
}

const make = (n: number): Particle[] =>
  Array.from({ length: n }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    spin: 0,
    age: LIFE,
  }));

const rand = (a: number, b: number) => a + Math.random() * (b - a);

// Money Trail: a neon strip on the ground plus a small fixed pool of bills and sparks
// thrown behind the runner. Only emits while the character is moving.
export function MoneyTrail({
  player,
  motion,
  kind = "money",
  factor = 1,
}: {
  player: { current: Group | null };
  motion: { current: Motion };
  /** "money": dollar bills; "natal": snowflakes and gold sparkles; "alvinegra": footballs and stars. */
  kind?: string;
  factor?: number;
}) {
  const xmas = kind === "natal";
  const bw = kind === "alvinegra";
  const rising = kind === "flame" || kind === "dragon";
  const gravity = rising ? -0.15 : kind === "blizzard" ? 0.7 : kind === "cyber" ? 2.8 : xmas ? 2.2 : bw ? 3.2 : 4.5;
  const premium = PREMIUM_TRAILS.find((t) => t.id === kind);
  const flat = xmas || bw || !!premium;
  const bills = useRef<InstancedMesh>(null);
  const sparks = useRef<InstancedMesh>(null);
  const strip = useRef<Mesh>(null);
  const billTex = useMemo(
    () =>
      bw
        ? ballTexture()
        : xmas || kind === "blizzard"
          ? snowTexture()
          : kind === "champion"
            ? starTexture()
            : premium
              ? energyTexture(kind)
              : billTexture(),
    [xmas, bw, premium, kind],
  );
  const starTex = useMemo(() => (bw ? starTexture() : null), [bw]);
  const stripTex = useMemo(
    () =>
      trailTexture(
        premium
          ? premium.color
              .slice(1)
              .match(/../g)!
              .map((x) => parseInt(x, 16))
              .join(",")
          : bw
            ? "255,255,255"
            : xmas
              ? "186,230,253"
              : undefined,
      ),
    [xmas, bw, premium],
  );
  useEffect(
    () => () => {
      billTex.dispose();
      starTex?.dispose();
      stripTex.dispose();
    },
    [billTex, starTex, stripTex],
  );
  const pool = useMemo(() => ({ bills: make(BILLS * factor), sparks: make(SPARKS * factor) }), [factor]);
  const dummy = useMemo(() => new Object3D(), []);
  const state = useRef({ timer: 0, bill: 0, spark: 0 });

  function update(mesh: InstancedMesh | null, list: Particle[], gravity: number, dt: number) {
    if (!mesh) return;
    let live = 0;
    for (const p of list) {
      if (p.age >= LIFE) continue;
      p.age += dt;
      if (p.age >= LIFE) continue;
      p.vy -= gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.rx += p.spin * dt;
      p.rz += p.spin * 0.6 * dt;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(Math.min(1, p.age / 0.08) * Math.min(1, (LIFE - p.age) / 0.25));
      dummy.updateMatrix();
      mesh.setMatrixAt(live++, dummy.matrix);
    }
    mesh.count = live;
    if (live) mesh.instanceMatrix.needsUpdate = true;
  }

  useFrame((_, deltaRaw) => {
    if (motion.current.paused) return;
    const dt = Math.min(deltaRaw, 0.05);
    const mode = motion.current.mode;
    const active = mode === "run" || mode === "air" || mode === "slide";
    const px = player.current?.position.x ?? 0;
    const py = player.current?.position.y ?? 0;
    const st = state.current;

    if (active) {
      st.timer += dt * factor;
      while (st.timer >= EMIT_EVERY) {
        st.timer -= EMIT_EVERY;
        const base = mode === "slide" ? 0.35 : 0.75;
        const b = pool.bills[st.bill];
        st.bill = (st.bill + 1) % pool.bills.length;
        if (b) {
          b.x = px + rand(-0.22, 0.22);
          b.y = py + base + rand(0, 0.5);
          b.z = 0.35;
          b.vx = rand(-0.9, 0.9) * (kind === "blizzard" || kind === "dragon" ? 1.7 : 1);
          b.vy = rising ? rand(1.3, 2.7) : kind === "blizzard" ? rand(-0.18, 0.56) : rand(0.4, 1.7);
          b.vz = kind === "cyber" ? rand(5.4, 7.2) : rand(3.2, 5.2);
          b.rx = rand(0, 6.28);
          b.ry = rand(0, 6.28);
          b.rz = rand(0, 6.28);
          b.spin = rand(3, 7) * (Math.random() > 0.5 ? 1 : -1);
          b.age = 0;
        }
        const s = pool.sparks[st.spark];
        st.spark = (st.spark + 1) % pool.sparks.length;
        if (s) {
          s.x = px + rand(-0.3, 0.3);
          s.y = py + base + rand(-0.3, 0.6);
          s.z = 0.3;
          s.vx = rand(-0.5, 0.5);
          s.vy = rand(0.2, 1.4);
          s.vz = rand(2.5, 4.5);
          s.spin = rand(2, 5);
          s.rx = 0;
          s.ry = 0;
          s.rz = 0;
          s.age = 0;
        }
      }
    } else {
      st.timer = 0;
    }

    update(bills.current, pool.bills, gravity, dt);
    update(sparks.current, pool.sparks, 1.5, dt);

    if (strip.current) {
      const mat = strip.current.material as MeshBasicMaterial;
      const target = active && (premium || mode !== "air") ? 0.8 * factor : 0;
      if (kind === "cyber") strip.current.scale.x = 1.2 + 0.35 * Math.sin(_.clock.elapsedTime * 15);
      else strip.current.scale.x = 1;
      strip.current.position.y = py + 0.04;
      mat.opacity += (target - mat.opacity) * (1 - Math.exp(-10 * dt));
      strip.current.visible = mat.opacity > 0.02;
      strip.current.position.x = px;
    }
  });

  return (
    <>
      <mesh ref={strip} rotation-x={-Math.PI / 2} position={[0, 0.04, 2]} visible={false}>
        <planeGeometry args={[kind === "dragon" ? 0.8 : 0.55, kind === "cyber" ? 4.7 : 3.6]} />
        <meshBasicMaterial
          map={stripTex}
          transparent
          opacity={0}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <instancedMesh ref={bills} args={[undefined, undefined, BILLS * factor]} frustumCulled={false}>
        <planeGeometry args={[flat ? 0.24 : 0.36, flat ? 0.24 : 0.17]} />
        <meshStandardMaterial
          map={billTex}
          emissiveMap={billTex}
          color={premium?.color ?? "#ffffff"}
          emissive={premium?.color ?? "#ffffff"}
          emissiveIntensity={0.55}
          roughness={0.8}
          side={DoubleSide}
          transparent={flat}
          depthWrite={kind !== "dragon"}
          alphaTest={kind === "dragon" ? 0.02 : flat ? 0.35 : 0}
        />
      </instancedMesh>
      <instancedMesh ref={sparks} args={[undefined, undefined, SPARKS * factor]} frustumCulled={false}>
        {bw ? <planeGeometry args={[0.17, 0.17]} /> : <octahedronGeometry args={[0.04]} />}
        <meshBasicMaterial
          color={premium?.fg ?? (bw ? "#ffffff" : xmas ? "#fde68a" : "#4ade80")}
          map={starTex}
          transparent={bw}
          alphaTest={bw ? 0.35 : 0}
          side={DoubleSide}
          toneMapped={false}
        />
      </instancedMesh>
    </>
  );
}
