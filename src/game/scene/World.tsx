import { Environment, Lightformer, Stars } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, DynamicDrawUsage, MeshLambertMaterial, type HemisphereLight, MeshStandardMaterial, Color, Object3D, type Group, type InstancedMesh } from "three";
import type { EventClock } from "../sim/dynamicEvents";
import type { MapRow } from "@/lib/data";
import type { Preferences } from "../Settings";
import { LANES, type SimState } from "../sim/sim";
import { MetroArchitecture } from "./MetroArchitecture";
import { TrackTransitions } from "./TrackTransitions";
import { buildingTextures, trackTexture } from "./textures";

const TRACK_LEN = 280;
const TRACK_Z = -TRACK_LEN / 2 + 30;
const BUILDINGS = 44;
const GANTRIES = 7;
const GANTRY_GAP = TRACK_LEN / GANTRIES;
const SIDE_PROPS = 22;

export function World({ sim, map, quality, factor, eventClock }: { factor: number; sim: { current: SimState }; map: MapRow; quality: Preferences["quality"]; eventClock: EventClock }) {
  const isNatal = /natal|xmas|christmas|noel/i.test(map.name);
  const isDesert = !isNatal && /deserto|egito|piramide|pirâmide|areia/i.test(map.name);
  const isMetro = /metrô subterrâneo/i.test(map.name);
  const isFuture = /cidade futurista/i.test(map.name);

  const track = useMemo(() => {
    const color = isNatal ? "#dbeafe" : isDesert ? "#d97706" : map.ground_color;
    const t = trackTexture(color);
    t.repeat.set(1, TRACK_LEN / 4);
    return t;
  }, [map.ground_color, isNatal, isDesert]);

  const [bMap, bEmissive] = useMemo(
    () => buildingTextures(isNatal ? "#f59e0b" : isDesert ? "#fbbf24" : isFuture ? "#00d5ff" : map.accent_color),
    [map.accent_color, isNatal, isDesert, isFuture],
  );
  useEffect(() => () => track.dispose(), [track]);
  useEffect(
    () => () => {
      bMap.dispose();
      bEmissive.dispose();
    },
    [bMap, bEmissive],
  );

  const buildings = useRef<InstancedMesh>(null);
  const roofs = useRef<InstancedMesh>(null);
  const gantries = useRef<Group>(null);
  const propsGroup = useRef<Group>(null);
  const sleighRef = useRef<Group>(null);
  const futureSigns = useRef<Group>(null);

  const layout = useMemo(() => {
    let seed = 42;
    const r = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: BUILDINGS }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const w = isDesert ? 10 + r() * 9 : isNatal ? 5.5 + r() * 3.5 : 5 + r() * 5;
      const h = isDesert ? 9 + r() * 11 : isNatal ? 5.5 + r() * 5 : (isFuture ? 17 : 7) + r() * (isFuture ? 28 : 26);
      return {
        x: side * (isDesert ? 13 + w / 2 + r() * 8 : 9.5 + w / 2 + r() * 7),
        z: (i / BUILDINGS) * TRACK_LEN + r() * 4,
        w,
        h,
        d: isDesert ? w : isNatal ? 5.5 + r() * 3.5 : 5 + r() * 5,
      };
    });
  }, [isNatal, isDesert, isFuture]);

  const propsLayout = useMemo(() => {
    let seed = 99;
    const r = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: SIDE_PROPS }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      return {
        x: side * (5.2 + r() * 1.5),
        z: (i / SIDE_PROPS) * TRACK_LEN,
        kind: i % 3,
        scale: 0.9 + r() * 0.35,
      };
    });
  }, []);

  // Size, orientation and lateral position are constant for a given map.
  useLayoutEffect(() => {
    const mesh = buildings.current;
    if (!mesh) return;
    const roof = roofs.current;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    roof?.instanceMatrix.setUsage(DynamicDrawUsage);
    const part = new Object3D();
    for (let i = 0; i < layout.length; i++) {
      const b = layout[i]!;
      part.position.set(b.x, b.h / 2 - 0.5, 0);
      part.rotation.y = isDesert ? Math.PI / 4 : 0;
      part.scale.set(b.w, b.h, b.d);
      part.updateMatrix();
      mesh.setMatrixAt(i, part.matrix);
      if (roof) {
        part.position.y = b.h + 0.55;
        part.rotation.y = Math.PI / 4;
        part.scale.set(b.w * 0.85, 2.2, b.d * 0.85);
        part.updateMatrix();
        roof.setMatrixAt(i, part.matrix);
      }
    }
  }, [layout, isDesert, quality]);

  const light = useRef<HemisphereLight>(null);
  const sky = useMemo(() => ({
    normal: new Color(map.sky_color), fog: new Color(map.fog_color),
    ambient: new Color(isNatal ? "#e0f2fe" : isDesert ? "#fef3c7" : "#b8a6ff"),
    storm: new Color("#7996bd"), haze: new Color("#d9f3ff"),
  }), [isNatal, isDesert, map.sky_color, map.fog_color]);
  const blend = useRef(0);
  useFrame(({ scene }, delta) => {
    const snow = !sim.current.dead && sim.current.solo?.events?.kind === "storm";
    const t = blend.current = Math.max(0, Math.min(1, blend.current + (snow ? 1 : -1) * delta * 2));
    if (scene.background instanceof Color) scene.background.lerpColors(sky.normal, sky.storm, t);
    scene.fog?.color.lerpColors(sky.fog, sky.haze, t);
    if (light.current) {
      light.current.color.lerpColors(sky.ambient, sky.haze, t);
      light.current.intensity = 1.2 + 0.75 * t;
    }
    const d = sim.current.distance;
    track.offset.y = -(d / 4) % 1;
    const mesh = buildings.current;
    const rMesh = roofs.current;
    if (mesh) {
      (mesh.material as MeshStandardMaterial).emissiveIntensity = (isDesert ? 0.35 : 1.3) *
        (1 + (factor && !snow && eventClock.kind === "weather" ? eventClock.intensity * (0.3 + 0.25 * Math.sin(sim.current.time * 2)) : 0));
      for (let i = 0; i < layout.length; i++) {
        const b = layout[i]!;
        const z = ((b.z + d) % TRACK_LEN) - TRACK_LEN + 30;
        // Column-major Matrix4 translation Z.
        const index = i * 16 + 14;
        mesh.instanceMatrix.array[index] = z;
        if (rMesh) rMesh.instanceMatrix.array[index] = z;
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (rMesh && isNatal) rMesh.instanceMatrix.needsUpdate = true;
    }

    const gates = gantries.current?.children;
    if (gates) for (let i = 0; i < gates.length; i++) {
      gates[i]!.position.z = ((i * GANTRY_GAP + d) % TRACK_LEN) - TRACK_LEN + 30;
    }

    if (isNatal || isDesert) {
      const props = propsGroup.current?.children;
      if (props) for (let i = 0; i < props.length; i++) {
        const p = propsLayout[i];
        if (p) props[i]!.position.z = ((p.z + d) % TRACK_LEN) - TRACK_LEN + 30;
      }
      if (isNatal && sleighRef.current) {
        sleighRef.current.position.z = ((d * 1.15) % TRACK_LEN) - TRACK_LEN + 30;
      }
    }
    if (isFuture && futureSigns.current) {
      futureSigns.current.children.forEach((sign, i) => {
        sign.position.z = ((i % 4 * 46 + d) % 184) - 184 + 18;
      });
    }
  });

  const accent = useMemo(() => new Color(map.accent_color), [map.accent_color]);
  const low = quality === "Baixa";
  const Surface = low ? "meshLambertMaterial" : "meshStandardMaterial";
  const portals = useMemo(() => {
    const metal = (color: string) => low ? new MeshLambertMaterial({ color }) : new MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.4 });
    const neon = (color: string | Color) => new (low ? MeshLambertMaterial : MeshStandardMaterial)({ color, emissive: color, emissiveIntensity: 3 });
    return {
      box: new BoxGeometry(),
      pillar: metal(isNatal ? "#14532d" : isDesert ? "#92400e" : "#2a2550"),
      beam: metal(isNatal ? "#7f1d1d" : isDesert ? "#b45309" : "#2a2550"),
      odd: neon(isNatal ? "#ef4444" : isDesert ? "#f59e0b" : "#3b82f6"),
      even: neon(isNatal ? "#22c55e" : isDesert ? "#f59e0b" : accent),
    };
  }, [isNatal, isDesert, accent, low]);
  useEffect(() => () => Object.values(portals).forEach((part) => part.dispose()), [portals]);
  return (
    <>
      <color attach="background" args={[map.sky_color]} />
      <fog attach="fog" args={[map.fog_color, 35, quality === "Alta" ? 150 : quality === "Média" ? 125 : 100]} />
      <hemisphereLight ref={light} args={[isNatal ? "#e0f2fe" : isDesert ? "#fef3c7" : "#b8a6ff", "#1a1040", 1.2]} />
      <directionalLight position={[6, 14, 8]} intensity={1.6} color={isDesert ? "#fde68a" : "#ffffff"} />
      <directionalLight position={[-8, 6, -12]} intensity={0.8} color={map.accent_color} />
      {quality !== "Baixa" && <Environment>
        <Lightformer intensity={2.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#e0f2fe" />
        <Lightformer intensity={1.5} color={isNatal ? "#ef4444" : isDesert ? "#f59e0b" : "#60a5fa"} position={[-6, 2, -2]} rotation-y={Math.PI / 2} scale={[20, 2, 1]} />
        <Lightformer intensity={1.5} color={isNatal ? "#22c55e" : map.accent_color} position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
      </Environment>}
      {!isMetro && !isDesert && quality !== "Baixa" && <Stars radius={160} depth={40} count={(quality === "Alta" ? 900 : 320) * factor} factor={5} saturation={0.6} fade speed={0.4} />}

      <mesh rotation-x={-Math.PI / 2} position={[0, 0, TRACK_Z]}>
        <planeGeometry args={[8, TRACK_LEN]} />
        <Surface map={track} roughness={0.95} />
      </mesh>

      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * 7.5, 0.25, TRACK_Z]}>
            <boxGeometry args={[7, 0.5, TRACK_LEN]} />
            <Surface color={isNatal ? "#e2e8f0" : isDesert ? "#eab308" : "#1b1736"} roughness={0.85} />
          </mesh>
          <mesh position={[side * 4.05, 0.52, TRACK_Z]}>
            <boxGeometry args={[0.12, 0.04, TRACK_LEN]} />
            <Surface
              color={isNatal ? (side === -1 ? "#ef4444" : "#22c55e") : isDesert ? "#f97316" : accent}
              emissive={isNatal ? (side === -1 ? "#ef4444" : "#22c55e") : isDesert ? "#f97316" : accent}
              emissiveIntensity={2.2}
            />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[side * 40, -0.4, TRACK_Z]}>
            <planeGeometry args={[60, TRACK_LEN]} />
            <Surface color={isNatal ? "#cbd5e1" : isDesert ? "#ca8a04" : "#0c0a1c"} roughness={1} />
          </mesh>
        </group>
      ))}

      {LANES.flatMap((x) =>
        [-0.55, 0.55].map((o) => (
          <mesh key={`${x}-${o}`} position={[x + o, 0.07, TRACK_Z]}>
            <boxGeometry args={[0.09, 0.14, TRACK_LEN]} />
            <Surface color={isDesert ? "#d97706" : "#aab4d4"} metalness={0.9} roughness={0.3} />
          </mesh>
        )),
      )}

      {/* Casas de Natal, Pirâmides do Deserto ou Prédios da Cidade */}
      {!isMetro && <instancedMesh ref={buildings} args={[undefined, undefined, BUILDINGS]} frustumCulled={false}>
        {isDesert ? <coneGeometry args={[0.75, 1, 4]} /> : <boxGeometry args={[1, 1, 1]} />}
        <Surface
          color={isNatal ? "#7c2d12" : isDesert ? "#f59e0b" : "#ffffff"}
          map={isDesert ? null : bMap}
          emissiveMap={isDesert ? null : bEmissive}
          emissive={isNatal ? "#fde047" : isDesert ? "#78350f" : "#ffffff"}
          emissiveIntensity={isDesert ? 0.35 : 1.3}
          roughness={0.8}
        />
      </instancedMesh>}
      {isMetro && <MetroArchitecture sim={sim} factor={quality === "Baixa" ? 0 : factor} />}
      {!isMetro && !isNatal && <TrackTransitions sim={sim} factor={quality === "Baixa" ? 0 : factor} />}

      {/* Telhados triangulares nevados nas casas de Natal */}
      {isNatal && (
        <instancedMesh ref={roofs} args={[undefined, undefined, BUILDINGS]} frustumCulled={false}>
          <coneGeometry args={[0.8, 1, 4]} />
          <Surface color="#f8fafc" roughness={0.6} />
        </instancedMesh>
      )}

      {/* Painéis holográficos dão identidade própria à Cidade Futurista. */}
      {isFuture && <group ref={futureSigns}>
        {[-1, 1].map((side) => [0, 1, 2, 3].map((i) => (
          <group key={`${side}-${i}`} position={[side * 8.4, 5.1, -18 - i * 46]} rotation-y={side * Math.PI / 2}>
            <mesh><boxGeometry args={[3.6, 2.2, 0.08]} /><meshBasicMaterial color="#173457" transparent opacity={0.72} /></mesh>
            <mesh position={[0, 0, 0.06]}><boxGeometry args={[3.25, 0.12, 0.02]} /><meshBasicMaterial color="#32c7ff" /></mesh>
            <mesh position={[0, -0.55, 0.06]}><boxGeometry args={[2.4, 0.12, 0.02]} /><meshBasicMaterial color="#e25bff" /></mesh>
          </group>
        )))}
      </group>}

      {/* Objetos temáticos na borda da pista */}
      {(isNatal || isDesert) && (
        <group ref={propsGroup}>
          {propsLayout.map((p, idx) => (
            <group key={idx} position={[p.x, 0.5, 0]} scale={p.scale}>
              {isNatal && p.kind === 0 && (
                <group>
                  <mesh position={[0, 0.45, 0]}><cylinderGeometry args={[0.18, 0.22, 0.9, 8]} /><Surface color="#5c3a21" /></mesh>
                  <mesh position={[0, 1.4, 0]}><coneGeometry args={[1.1, 1.5, 8]} /><Surface color="#15803d" /></mesh>
                  <mesh position={[0, 2.25, 0]}><coneGeometry args={[0.85, 1.3, 8]} /><Surface color="#16a34a" /></mesh>
                  <mesh position={[0, 3.0, 0]}><coneGeometry args={[0.55, 1.0, 8]} /><Surface color="#22c55e" /></mesh>
                  <mesh position={[0, 3.65, 0]}><octahedronGeometry args={[0.24]} /><Surface color="#facc15" emissive="#facc15" emissiveIntensity={2.5} /></mesh>
                </group>
              )}
              {isNatal && p.kind === 1 && (
                <group>
                  <mesh position={[0, 0.35, 0]}><boxGeometry args={[0.75, 0.7, 0.75]} /><Surface color="#dc2626" /></mesh>
                  <mesh position={[0, 0.36, 0]}><boxGeometry args={[0.78, 0.14, 0.78]} /><Surface color="#facc15" emissive="#facc15" emissiveIntensity={0.6} /></mesh>
                  <mesh position={[0.45, 0.25, 0.35]}><boxGeometry args={[0.5, 0.5, 0.5]} /><Surface color="#16a34a" /></mesh>
                </group>
              )}
              {isNatal && p.kind === 2 && (
                <group>
                  <mesh position={[0, 0.42, 0]}><sphereGeometry args={[0.45, 12, 12]} /><Surface color="#f8fafc" /></mesh>
                  <mesh position={[0, 1.05, 0]}><sphereGeometry args={[0.32, 12, 12]} /><Surface color="#f8fafc" /></mesh>
                  <mesh position={[0, 1.5, 0]}><sphereGeometry args={[0.22, 12, 12]} /><Surface color="#f8fafc" /></mesh>
                  <mesh position={[0, 1.72, 0]}><cylinderGeometry args={[0.16, 0.16, 0.24, 10]} /><Surface color="#111827" /></mesh>
                </group>
              )}
              {isDesert && p.kind === 0 && (
                <group>
                  <mesh position={[0, 1.6, 0]}><boxGeometry args={[0.55, 3.2, 0.55]} /><Surface color="#eab308" /></mesh>
                  <mesh position={[0, 3.45, 0]}><coneGeometry args={[0.42, 0.55, 4]} /><Surface color="#facc15" emissive="#f59e0b" emissiveIntensity={0.8} /></mesh>
                </group>
              )}
              {isDesert && p.kind === 1 && (
                <group>
                  <mesh position={[0, 1.1, 0]}><cylinderGeometry args={[0.22, 0.26, 2.2, 8]} /><Surface color="#15803d" /></mesh>
                  <mesh position={[0.38, 1.35, 0]}><boxGeometry args={[0.55, 0.2, 0.2]} /><Surface color="#16a34a" /></mesh>
                  <mesh position={[0.58, 1.65, 0]}><cylinderGeometry args={[0.14, 0.14, 0.65, 8]} /><Surface color="#16a34a" /></mesh>
                </group>
              )}
              {isDesert && p.kind === 2 && (
                <group>
                  <mesh position={[0, 1.5, 0]}><cylinderGeometry args={[0.14, 0.24, 3.0, 7]} /><Surface color="#78350f" /></mesh>
                  <mesh position={[0, 3.0, 0]}><coneGeometry args={[1.25, 0.7, 7]} /><Surface color="#22c55e" /></mesh>
                </group>
              )}
            </group>
          ))}
        </group>
      )}

      {/* Trenó do Papai Noel com Renas ao lado da pista */}
      {isNatal && factor > 0 && (
        <group ref={sleighRef} position={[-6.8, 0.55, 0]}>
          <mesh position={[0, 0.45, 0]}><boxGeometry args={[1.3, 0.65, 2.1]} /><Surface color="#dc2626" /></mesh>
          <mesh position={[0, 0.12, 0]}><boxGeometry args={[1.36, 0.12, 2.3]} /><Surface color="#facc15" emissive="#facc15" emissiveIntensity={0.7} /></mesh>
          <mesh position={[0, 0.95, 0.2]}><sphereGeometry args={[0.38, 10, 10]} /><Surface color="#b91c1c" /></mesh>
          <mesh position={[0, 1.38, 0.2]}><sphereGeometry args={[0.22, 10, 10]} /><Surface color="#fde68a" /></mesh>
          <mesh position={[0, 0.9, -0.55]}><sphereGeometry args={[0.42, 10, 10]} /><Surface color="#15803d" /></mesh>
          {([-0.38, 0.38] as const).map((rx, ri) => (
            <group key={ri} position={[rx, 0.42, 2.3]}>
              <mesh><boxGeometry args={[0.34, 0.42, 0.85]} /><Surface color="#92400e" /></mesh>
              <mesh position={[0, 0.38, 0.35]}><boxGeometry args={[0.24, 0.34, 0.3]} /><Surface color="#78350f" /></mesh>
              {ri === 0 && (
                <mesh position={[0, 0.38, 0.54]}><sphereGeometry args={[0.08, 8, 8]} /><Surface color="#ef4444" emissive="#ef4444" emissiveIntensity={3} /></mesh>
              )}
            </group>
          ))}
        </group>
      )}

      {/* Portais sobre a pista */}
      {!isMetro && <group ref={gantries}>
        {Array.from({ length: GANTRIES }, (_, i) => (
          <group key={i}>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 4.6, 3.6, 0]} geometry={portals.box} material={portals.pillar} scale={[0.3, 6.2, 0.3]} />
            ))}
            <mesh position={[0, 6.6, 0]} geometry={portals.box} material={portals.beam} scale={[9.5, 0.35, 0.35]} />
            <mesh position={[0, 6.38, 0]} geometry={portals.box} material={i % 2 ? portals.odd : portals.even} scale={[9, 0.08, 0.12]} />
          </group>
        ))}
      </group>}
    </>
  );
}
