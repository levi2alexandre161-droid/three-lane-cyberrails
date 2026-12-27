import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Motion } from "./Character";

import { IMPERIAL_DRAGON_CAPE, PROFILES, type CosmeticId, type Quality, type StarId, type CapeId } from "../cosmetics";
import { Suspense, createContext, useContext } from "react";
const Clock = createContext({ time: 0, step: 0, low: false });
function useTick(fn: (state: { clock: { elapsedTime: number } }, dt: number) => void) {
  const clock = useContext(Clock);
  const state = useMemo(() => ({ clock: { elapsedTime: 0 } }), []);
  useFrame(() => {
    if (clock.step) {
      state.clock.elapsedTime = clock.time;
      fn(state, clock.step);
    }
  });
}
function Gem({
  p,
  scale = 1,
  color,
  glow = 0.35,
}: {
  p: [number, number, number];
  scale?: number;
  color: string;
  glow?: number;
}) {
  return (
    <mesh position={p} scale={[scale * 0.65, scale, scale * 0.55]}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={useContext(Clock).low ? 0.08 : glow}
        metalness={0.4}
        roughness={0.25}
      />
    </mesh>
  );
}
function Ring({ color, radius, y }: { color: string; radius: number; y: number }) {
  return (
    <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[radius, 0.012, 5, 36]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.2}
        metalness={0.65}
      />
    </mesh>
  );
}

// A tapered curved tail with independently swaying segments.
function Tail({ index, count, color }: { index: number; count: number; color: string }) {
  const tip = useRef<THREE.Group>(null);
  const joints = useRef<THREE.Group>(null);
  const angle = count === 1 ? 0 : (index / (count - 1) - 0.5) * 2.7;
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.13, 0.26),
      new THREE.Vector3(0, 0.43, 0.44),
      new THREE.Vector3(0, 0.68, 0.31),
    ]);
    const frames = curve.computeFrenetFrames(16, false);
    const positions: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16,
        point = curve.getPointAt(t);
      const radius = 0.105 * Math.sin(Math.PI * (0.14 + t * 0.86)) + 0.001;
      for (let j = 0; j < 7; j++) {
        const a = (j / 7) * Math.PI * 2;
        const v = point
          .clone()
          .addScaledVector(frames.normals[i]!, Math.cos(a) * radius)
          .addScaledVector(frames.binormals[i]!, Math.sin(a) * radius);
        positions.push(v.x, v.y, v.z);
        if (i < 16) {
          const n = i * 7 + j,
            m = i * 7 + ((j + 1) % 7);
          indices.push(n, m, n + 7, m, m + 7, n + 7);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useTick(({ clock }) => {
    if (tip.current) tip.current.rotation.z = Math.sin(clock.elapsedTime * 4 + index) * 0.32;
    if (joints.current) {
      joints.current.rotation.y = Math.sin(clock.elapsedTime * 3 + index * 0.8) * 0.13;
      joints.current.rotation.x = Math.cos(clock.elapsedTime * 2 + index) * 0.12;
    }
  });
  return (
    <group
      position={[0, 0.99, 0.17]}
      rotation={[0, angle * 0.35, angle * 1.26]}
      scale={[1, 1.26, 1]}
    >
      <group ref={joints}>
        <group ref={tip} position={[0, 0.62, 0.35]} rotation-x={-0.6}>
          <Gem color="#ff6042" scale={0.11} p={[0, 0.05, 0]} />
        </group>
        <mesh geometry={geometry}>
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} />
        </mesh>
      </group>
    </group>
  );
}

const imperialFlameVertex = /* glsl */ `
  varying vec2 clothUv;
  void main() {
    clothUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const imperialFlameFragment = /* glsl */ `
  uniform float time;
  uniform float strength;
  varying vec2 clothUv;
  void main() {
    float side = step(0.5, clothUv.x);
    float edge = min(clothUv.x, 1.0 - clothUv.x);
    float flow = clothUv.y * 35.0 - time * 5.0 + side * 3.0;
    float flicker = sin(flow + sin(flow * 0.47) * 1.15);
    float reach = 0.018 + (0.025 + 0.035 * strength) * pow(max(flicker, 0.0), 2.0);
    float glow = 1.0 - smoothstep(0.003, reach, edge);
    vec3 ember = mix(vec3(1.0, 0.07, 0.015), vec3(1.0, 0.57, 0.06), side);
    gl_FragColor = vec4(ember, glow * (0.3 + 0.42 * strength) * (0.7 + 0.3 * flicker));
  }
`;

const imperialEmberVertex = /* glsl */ `
  uniform float time;
  uniform float lift;
  uniform float pointScale;
  varying float side;
  varying float brightness;
  void main() {
    side = step(0.5, position.x);
    float life = fract(position.y + time * (0.62 + position.z * 0.48));
    float drift = sin(life * 6.0 + position.z * 30.0);
    vec3 p = vec3(
      (side * 2.0 - 1.0) * (0.33 + position.z * 0.067 + life * 0.11 + drift * 0.025),
      -0.53 + position.z * 0.46 + life * 0.62,
      0.14 + lift * (1.0 - position.z * 0.5) + life * 0.19
    );
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    brightness = sin(life * 3.14159) * (0.65 + 0.35 * sin(time * 13.0 + position.z * 41.0));
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(pointScale * (0.65 + position.z * 0.6) / max(1.0, -view.z), 1.0, 12.0);
  }
`;

const imperialEmberFragment = /* glsl */ `
  varying float side;
  varying float brightness;
  void main() {
    vec2 p = abs(gl_PointCoord - 0.5);
    float halo = 1.0 - smoothstep(0.08, 0.5, length(p));
    float spark = (1.0 - smoothstep(0.02, 0.12, min(p.x, p.y))) * halo;
    vec3 ember = mix(vec3(1.0, 0.11, 0.04), vec3(1.0, 0.66, 0.19), side);
    gl_FragColor = vec4(mix(ember, vec3(1.0, 0.92, 0.72), spark), brightness * halo);
  }
`;

function ImperialCapeEffects({ geometry, inertia, quality }: {
  geometry: THREE.PlaneGeometry;
  inertia: { current: number };
  quality: Quality;
}) {
  const flameMaterial = useRef<THREE.ShaderMaterial>(null);
  const emberMaterial = useRef<THREE.ShaderMaterial>(null);
  const flame = useMemo(() => ({
    time: { value: 0 },
    strength: { value: quality === "high" ? 1 : quality === "medium" ? 0.55 : 0.14 },
  }), [quality]);
  const embers = useMemo(() => ({
    time: { value: 0 },
    lift: { value: 0 },
    pointScale: { value: 18 },
  }), []);
  const seeds = useMemo(() => {
    const count = quality === "high" ? 32 : quality === "medium" ? 16 : 0;
    const values = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      values.set([i % 2, (i * 0.618034) % 1, (i * 0.414214 + 0.2) % 1], i * 3);
    }
    return values;
  }, [quality]);
  useTick(({ clock }) => {
    if (flameMaterial.current) flameMaterial.current.uniforms["time"]!.value = clock.elapsedTime;
    if (emberMaterial.current) {
      emberMaterial.current.uniforms["time"]!.value = clock.elapsedTime;
      emberMaterial.current.uniforms["lift"]!.value = inertia.current;
    }
  });
  return <>
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial ref={flameMaterial} uniforms={flame} vertexShader={imperialFlameVertex} fragmentShader={imperialFlameFragment}
        transparent blending={THREE.AdditiveBlending} depthWrite={false} polygonOffset polygonOffsetFactor={-1}
        polygonOffsetUnits={-1} />
    </mesh>
    {seeds.length > 0 && <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[seeds, 3]} />
      </bufferGeometry>
      <shaderMaterial ref={emberMaterial} uniforms={embers} vertexShader={imperialEmberVertex} fragmentShader={imperialEmberFragment}
        transparent blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>}
  </>;
}

function shapeCape(geometry: THREE.PlaneGeometry, rest: Float32Array, id: CapeId, lift: number, time: number) {
  const vertices = geometry.attributes["position"]!;
  const imperial = id === IMPERIAL_DRAGON_CAPE;
  for (let i = 0; i < vertices.count; i++) {
    const x = rest[i * 3]!;
    const y = rest[i * 3 + 1]!;
    const fall = (0.53 - y) / 1.06;
    const wave = Math.sin(time * 7 - fall * 7 + x * 8);
    // Keep the printed center steady; the outer edges and hem carry the stronger folds.
    const foldFactor = imperial ? 0.2 + 0.8 * Math.pow(Math.abs(x) / 0.37, 2) : 1;
    const fold = Math.cos(x * 26) * 0.018;
    const back = fall * (0.14 + lift + (fold + wave * lift * 0.16) * foldFactor);
    const hem = Math.pow(fall, 7) * (0.02 + Math.abs(x) * 0.14);
    const split = id === "estrela-imperial" ? Math.pow(fall, 10) * Math.max(0, 0.18 - Math.abs(x) * 0.98) : 0;
    vertices.setXYZ(i, x * (0.8 + fall * 0.36), y + fall * fall * lift * 0.35 + hem + split, Math.max(0, back));
  }
  vertices.needsUpdate = true;
  geometry.computeVertexNormals();
}

function Cape({ id, motion, quality }: { id: CapeId; motion: { current: Motion }; quality: Quality }) {
  const imperial = id === IMPERIAL_DRAGON_CAPE;
  const { geometry, rest } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(0.74, 1.06, quality === "low" ? 5 : 12, quality === "low" ? 8 : 17);
    const rest = Float32Array.from(geometry.attributes["position"]!.array);
    if (id === IMPERIAL_DRAGON_CAPE) shapeCape(geometry, rest, id, 0.08, 0);
    return { geometry, rest };
  }, [id, quality]);
  const cloth = useTexture(`/cape-textures/${id}.webp`);
  useEffect(() => {
    cloth.colorSpace = THREE.SRGBColorSpace;
    cloth.anisotropy = 4;
    cloth.needsUpdate = true;
  }, [cloth]);
  const inertia = useRef(imperial ? 0.08 : 0);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useTick(({ clock }, dt) => {
    const { mode, speed } = motion.current;
    const lift = mode === "slide" ? 0.52 : mode === "air" ? 0.48 : mode === "run" ? Math.min(0.40, speed * 0.021) : 0.08;
    inertia.current += (lift - inertia.current) * (1 - Math.exp(-9 * dt));
    shapeCape(geometry, rest, id, inertia.current, clock.elapsedTime);
  });
  return <group position={[0, 0.88, imperial ? 0.46 : 0.32]}>
    <mesh geometry={geometry} frustumCulled={false}>
      <meshStandardMaterial map={cloth} side={THREE.DoubleSide} roughness={0.77} />
    </mesh>
    {imperial && <ImperialCapeEffects geometry={geometry} inertia={inertia} quality={quality} />}
    {!imperial && [-1, 1].map(side => <mesh key={side} position={[side * 0.285, 0.52, 0.01]} rotation-z={side * 0.2}>
      <boxGeometry args={[0.075, 0.075, 0.044]} />
      <meshStandardMaterial color="#eac16c" metalness={0.7} roughness={0.27} />
    </mesh>)}
  </group>;
}

function StarSprite({ color }: { color: string }) {
  const star = useRef<THREE.Group>(null);
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    const tips = color === "#8eeeff" ? 6 : color === "#c477ff" ? 4 : 5;
    for (let i = 0; i < tips * 2; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / tips;
      const r = i % 2 === 0 ? 0.07 : 0.029;
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 1 });
  }, [color]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useTick(({ clock }) => {
    if (!star.current) return;
    const t = clock.elapsedTime * 3;
    star.current.scale.setScalar(0.85 + Math.sin(t) * 0.15);
    star.current.rotation.y = Math.sin(t * 0.45) * 0.7;
  });
  return (
    <group ref={star}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.7}
          metalness={0.3}
        />
      </mesh>
    </group>
  );
}

function Orbit({ color, count, kind }: { color: string; count: number; kind: string }) {
  const group = useRef<THREE.Group>(null);
  useTick(({ clock }) => {
    if (group.current)
      group.current.rotation.y = clock.elapsedTime * (color === "#ffce55" ? 0.38 : 0.65);
  });
  return (
    <group ref={group} position={[0, 1.32, 0]}>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        const p: [number, number, number] = [
          Math.cos(a) * 0.64,
          Math.sin(a * 2) * 0.25,
          Math.sin(a) * 0.64,
        ];
        return kind === "stars" ? (
          <group key={i} position={p}>
            <StarSprite color={color} />
          </group>
        ) : (
          <Gem key={i} p={p} color={color} scale={0.055} />
        );
      })}
    </group>
  );
}

function SpectralArm({ index, color }: { index: number; color: string }) {
  const arm = useRef<THREE.Group>(null);
  const side = index < 3 ? -1 : 1,
    level = index % 3;
  useTick(({ clock }) => {
    if (!arm.current) return;
    arm.current.rotation.z =
      side * (1.95 - level * 0.51) + Math.sin(clock.elapsedTime * 2.8 + index) * 0.18;
    arm.current.rotation.x = Math.cos(clock.elapsedTime * 2 + index) * 0.16;
  });
  return (
    <group ref={arm} position={[side * (0.22 + level * 0.04), 1.42 - level * 0.17, 0.2]}>
      <Gem p={[0, 0, 0]} color={color} scale={0.13} />
      <Gem p={[0, -0.15, 0]} color={color} scale={0.085} />
      <mesh position={[0, -0.32, 0]}>
        <boxGeometry args={[0.117, 0.17, 0.1]} />
        <meshStandardMaterial color="#25102f" />
      </mesh>
      {[-1, 0, 1].map((k) => (
        <Gem key={k} p={[k * 0.05, -0.44, 0]} scale={0.077} color={color} />
      ))}
      <Gem p={[0, -0.25, 0]} color={color} scale={0.06} />
    </group>
  );
}

function Outfit({
  skin,
  motion,
  quality = "medium",
  hideEffects = false,
}: {
  skin: CosmeticId;
  motion: { current: Motion };
  quality?: Quality;
  cape?: CapeId | null;
  star?: StarId | null;
  hideEffects?: boolean;
}) {
  const profile = PROFILES[skin],
    c = profile.color;
  const wings = useRef<THREE.Group>(null);
  const energy = useRef<THREE.Group>(null);
  useTick(({ clock }) => {
    if (energy.current) {
      energy.current.rotation.y = clock.elapsedTime * (skin === "soberano-eclipse" ? 0.38 : -0.54);
      energy.current.position.y = Math.sin(clock.elapsedTime * 2.2) * 0.07;
    }
    if (wings.current) {
      const amount = motion.current.mode === "run" ? 0.13 : 0.055;
      wings.current.rotation.x = Math.sin(clock.elapsedTime * 3) * amount;
    }
  });
  return (
    <group>
      {/* Torso details sit on the front (-Z) of the existing block body. */}
      <mesh position={[0, 1.19, -0.168]}>
        <boxGeometry args={[0.52, 0.48, 0.016]} />
        <meshStandardMaterial color={profile.base} metalness={0.35} roughness={0.4} />
      </mesh>
      <Gem p={[0, 1.24, -0.195]} color={c} scale={0.11} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Gem p={[s * 0.27, 1.43, 0]} color={c} scale={0.11} />
        </group>
      ))}
      {!hideEffects && <>
      {(skin === "celestial" || skin === "infernal" || skin === "soberano-eclipse") && (
        <group ref={wings} position={[0, 1.36, 0.19]}>
          {[-1, 1].map((s) => (
            <group key={s}>
              {Array.from({ length: quality === "low" ? 3 : 6 }, (_, i) => (
                <group
                  key={i}
                  position={[s * (0.22 + i * 0.075), 0.04 + i * 0.055, i * 0.018]}
                  rotation={[0, 0, -s * (0.4 + i * 0.13)]}
                >
                  <Gem
                    p={[0, 0.12, 0]}
                    color={
                      skin === "celestial" && i % 2
                        ? "white"
                        : skin === "soberano-eclipse"
                          ? "#110d19"
                          : c
                    }
                    scale={0.19 - i * 0.012}
                  />
                </group>
              ))}
            </group>
          ))}
        </group>
      )}
      {skin === "celestial" && (
        <>
          <Ring color={c} radius={0.27} y={1.99} />
          <Ring color={c} radius={0.32} y={1.94} />
        </>
      )}
      {skin === "infernal" &&
        [-1, 1].map((s) => (
          <group key={s} position={[s * 0.16, 1.92, 0]} rotation={[0, 0, -s * 0.35]}>
            <Gem p={[0, 0.09, 0]} color={c} scale={0.14} />
          </group>
        ))}
      {skin === "nove-caudas" &&
        Array.from({ length: 9 }, (_, i) => <Tail key={i} index={i} count={9} color={c} />)}
      {skin === "espectral" &&
        Array.from({ length: 6 }, (_, i) => <SpectralArm key={i} index={i} color={c} />)}
      {skin === "glacial" &&
        [-1, 1].map((s) => (
          <group key={s} position={[s * 0.2, 1.48, 0.12]}>
            {[0, 1, 2].map((i) => (
              <group
                key={i}
                position={[s * i * 0.08, i * 0.045, 0]}
                rotation={[0, 0, -s * (0.2 + i * 0.22)]}
              >
                <Gem p={[0, 0.12, 0]} color={c} scale={0.2 - i * 0.025} />
              </group>
            ))}
          </group>
        ))}
      {
        <Orbit
          color={skin === "soberano-eclipse" ? "#100d19" : c}
          count={quality === "low" ? 3 : quality === "medium" ? 6 : 10}
          kind="crystals"
        />
      }
      {quality !== "low" && <group ref={energy}>
        {skin === "celestial" && <Ring color="#fff4ba" radius={0.53} y={0.78} />}
        {skin === "soberano-eclipse" && <Ring color="#e4b259" radius={0.73} y={0.48} />}
        {skin === "infernal" && <Ring color="#ee232f" radius={0.48} y={0.36} />}
        {skin === "nove-caudas" && <Ring color="#ff4c42" radius={0.60} y={0.36} />}
        {skin === "espectral" && <Ring color="#a74eff" radius={0.57} y={1.44} />}
        {skin === "glacial" && <Ring color="#82eaff" radius={0.48} y={0.78} />}
      </group>}
      </>}
      <Headgear skin={skin} c={c} />
    </group>
  );
}
function Extras({ motion, quality, cape, star }: Props) {
  return (
    <>
      {cape && <Suspense fallback={null}><Cape id={cape} motion={motion} quality={quality} /></Suspense>}
      {star && ["prisma", "solar", "void"].includes(star) && (
        <Orbit
          color={{ prisma: "#8eeeff", solar: "#ffce55", void: "#c477ff" }[star as StarId]}
          count={quality === "low" ? 3 : 5}
          kind="stars"
        />
      )}
    </>
  );
}

// Mount inside the existing animated arm or leg group, at its local origin.
// Dimensions correspond to the blocky limbs in Character.tsx. Check other styles separately.
export function CosmeticLimbPaint({ skin, part }: { skin: CosmeticId; part: "arm" | "leg" }) {
  const p = PROFILES[skin];
  const y = part === "arm" ? -0.22 : -0.24;
  const width = part === "arm" ? 0.25 : 0.24;
  return (
    <group>
      <mesh position={[0, y, -0.146]}>
        <boxGeometry args={[width * 0.74, 0.22, 0.012]} />
        <meshStandardMaterial color={p.base} metalness={0.35} roughness={0.45} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          position={[0, y - 0.08 + i * 0.075, -0.15]}
          rotation={[0, 0, skin === "glacial" ? 0.25 : -0.18]}
        >
          <boxGeometry args={[width * 0.65, 0.012, 0.008]} />
          <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={0.2} />
        </mesh>
      ))}
    </group>
  );
}

type Props = {
  motion: { current: Motion };
  quality: Quality;
  cape?: CapeId | null;
  star?: string | null;
};
export function CyberRailsCosmetics({ skin, hideSkinEffects, ...props }: Props & { skin: CosmeticId | null; hideSkinEffects?: boolean }) {
  const clock = useMemo(
    () => ({ time: 0, step: 0, low: props.quality === "low", pending: 0 }),
    [props.quality],
  );
  useFrame((_, dt) => {
    clock.step = 0;
    if (props.motion.current.paused || document.hidden) return;
    clock.pending += Math.min(dt, 0.05);
    if (clock.low && clock.pending < 0.049) return;
    clock.step = clock.pending;
    clock.pending = 0;
    clock.time += clock.step;
  }, -0.1);
  return (
    <Clock.Provider value={clock}>
      {skin && <Outfit skin={skin} motion={props.motion} quality={props.quality} hideEffects={!!hideSkinEffects} />}
      <Extras {...props} />
    </Clock.Provider>
  );
}

function Headgear({ skin, c }: { skin: CosmeticId; c: string }) {
  const ice = skin === "glacial",
    hell = skin === "infernal",
    dark = skin === "espectral",
    gold = "#ffcc60";
  const pulse = useRef<THREE.MeshStandardMaterial>(null);
  useTick(({ clock }) => {
    if (pulse.current)
      pulse.current.emissiveIntensity = 0.33 + 0.23 * Math.sin(clock.elapsedTime * 4);
  });
  return (
    <>
      {skin === "celestial" && (
        <group rotation-x={0.24}>
          <Ring color="#fff6be" radius={0.78} y={1.44} />
          <Ring color={gold} radius={0.78} y={1.49} />
        </group>
      )}
      {dark && (
        <mesh position={[0, 1.92, 0]} rotation-z={-0.38}>
          <coneGeometry args={[0.216, 0.37, 8]} />
          <meshStandardMaterial color="#16092a" />
        </mesh>
      )}
      {(skin === "nove-caudas" || skin === "celestial" || skin === "soberano-eclipse") &&
        [-2, -1, 0, 1, 2].map((i) => (
          <mesh key={i} position={[i * 0.084, 1.88, -0.04]} rotation-z={i * 0.23} rotation-x={0.4}>
            <coneGeometry args={[0.09, 0.2, 5]} />
            <meshStandardMaterial color={skin === "celestial" ? "#f2f8ff" : "#191520"} />
          </mesh>
        ))}
      <mesh position={[0, 1.16, 0.17]} rotation-z={Math.PI / 4}>
        <boxGeometry args={[0.22, 0.22, 0.018]} />
        <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.22} />
      </mesh>
      <mesh position={[0, 1.16, 0.19]} rotation-z={Math.PI / 4}>
        <boxGeometry args={[0.16, 0.16, 0.019]} />
        <meshStandardMaterial color={PROFILES[skin].base} />
      </mesh>
      {hell && (
        <mesh position={[0, 1.78, 0]}>
          <cylinderGeometry args={[0.224, 0.27, 0.3, 8]} />
          <meshStandardMaterial color="#1a1118" metalness={0.65} />
        </mesh>
      )}
      {(hell || dark) && (
        <mesh position={[0, 1.71, -0.242]}>
          <boxGeometry args={[0.32, 0.044, 0.046]} />
          <meshStandardMaterial ref={pulse} color={c} emissive={c} />
        </mesh>
      )}
      {ice && (
        <mesh position={[0, 1.97, 0]}>
          <coneGeometry args={[0.31, 0.32, 4]} />
          <meshStandardMaterial color="#daeaf7" />
        </mesh>
      )}
      {[-1, 1].map((side) => (
        <group key={side}>
          {ice && (
            <>
              <mesh position={[side * 0.1, 1.72, -0.216]}>
                <torusGeometry args={[0.092, 0.016, 6, 16]} />
                <meshStandardMaterial color="#091425" />
              </mesh>
              {[0, 1, 2, 3].map((i) => (
                <mesh key={i} position={[side * 0.425, 1.4 - i * 0.083, 0]}>
                  <boxGeometry args={[0.265, 0.044, 0.313]} />
                  <meshStandardMaterial color="white" />
                </mesh>
              ))}
            </>
          )}
          {hell && (
            <group position={[side * 0.32, 1.17, 0.255]} rotation-z={-side * 0.38}>
              <mesh>
                <boxGeometry args={[0.062, 1.38, 0.072]} />
                <meshStandardMaterial color="#170e12" />
              </mesh>
              <mesh position={[0, 0.43, 0]}>
                <boxGeometry args={[0.25, 0.035, 0.1]} />
                <meshStandardMaterial color={c} />
              </mesh>
            </group>
          )}
          {(hell || dark) &&
            [0, 1, 2].map((i) => (
              <mesh
                key={i}
                position={[side * 0.207, 1.08 + i * 0.144, -0.18]}
                rotation-z={side * 0.23}
              >
                <boxGeometry args={[0.21, 0.125, 0.05]} />
                <meshStandardMaterial color="#130e19" />
              </mesh>
            ))}
          {(skin === "celestial" || skin === "soberano-eclipse") && (
            <>
              <Ring color={gold} y={1.89 + side * 0.024} radius={0.226} />
              {[0, 1, 2].map((i) => (
                <Gem
                  key={i}
                  p={[side * (0.04 + i * 0.067), 1.95, -0.19 + i * 0.045]}
                  scale={0.096 - i * 0.012}
                  color={gold}
                />
              ))}
            </>
          )}
          {skin === "nove-caudas" && (
            <mesh position={[side * 0.105, 1.27, -0.19]} rotation-z={side * -0.69}>
              <boxGeometry args={[0.077, 0.38, 0.022]} />
              <meshStandardMaterial color="#b4a39c" />
            </mesh>
          )}
        </group>
      ))}
    </>
  );
}
