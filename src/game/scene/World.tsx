import { Environment, Lightformer, Stars } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, MeshLambertMaterial, type HemisphereLight, MeshStandardMaterial, Color, type Group } from "three";
import type { EventClock } from "../sim/dynamicEvents";
import type { MapRow } from "@/lib/data";
import type { Preferences } from "../Settings";
import { LANES, type SimState } from "../sim/sim";
import { MetroArchitecture } from "./MetroArchitecture";
import { TrackTransitions } from "./TrackTransitions";
import { masonryTexture, trackTexture } from "./textures";
import { DistrictScenery } from "./DistrictScenery";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";

const TRACK_LEN = 280;
const TRACK_Z = -TRACK_LEN / 2 + 30;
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

  const paving = useMemo(() => {
    const t = masonryTexture(isDesert ? "stone" : "paving");
    t.repeat.set(2, TRACK_LEN / 5);
    return t;
  }, [isDesert]);
  useEffect(() => () => track.dispose(), [track]);
  useEffect(() => () => paving.dispose(), [paving]);

  const propsGroup = useRef<Group>(null);
  const sleighRef = useRef<Group>(null);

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
    paving.offset.y = -(d / 5) % 1;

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
  const gantries = useMemo(() => {
    const pillars: SceneryPiece[] = [];
    const beams: SceneryPiece[] = [];
    const even: SceneryPiece[] = [];
    const odd: SceneryPiece[] = [];
    for (let i = 0; i < GANTRIES; i++) {
      const at = i * GANTRY_GAP;
      for (const side of [-1, 1]) pillars.push({
        at, position: [side * 4.6, 3.6, 0], scale: [0.3, 6.2, 0.3], color: "#ffffff",
      });
      beams.push({ at, position: [0, 6.6, 0], scale: [9.5, 0.35, 0.35], color: "#ffffff" });
      (i % 2 ? odd : even).push({ at, position: [0, 6.38, 0], scale: [9, 0.08, 0.12], color: "#ffffff" });
    }
    return { pillars, beams, even, odd };
  }, []);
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
            <Surface map={paving} color={isNatal ? "#e2e8f0" : isDesert ? "#bd935a" : isMetro ? "#728593" : "#758398"} roughness={0.85} />
          </mesh>
          <mesh position={[side * 4.05, 0.52, TRACK_Z]}>
            <boxGeometry args={[0.12, 0.04, TRACK_LEN]} />
            <Surface
              color={isNatal ? (side === -1 ? "#ef4444" : "#22c55e") : isDesert ? "#f97316" : accent}
              emissive={isNatal ? (side === -1 ? "#ef4444" : "#22c55e") : isDesert ? "#f97316" : accent}
              emissiveIntensity={isNatal || isFuture ? 1.45 : 0.65}
            />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[side * 40, -0.4, TRACK_Z]}>
            <planeGeometry args={[60, TRACK_LEN]} />
            <Surface color={isNatal ? "#cbd5e1" : isDesert ? "#aa784e" : isFuture ? "#141d38" : "#293247"} roughness={1} />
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

      {isMetro
        ? <MetroArchitecture sim={sim} quality={quality} factor={quality === "Baixa" ? 0 : factor} />
        : <DistrictScenery sim={sim} quality={quality} factor={factor} accent={map.accent_color} eventClock={eventClock}
            theme={isNatal ? "natal" : isDesert ? "desert" : isFuture ? "future" : "station"} />}
      {!isMetro && !isNatal && <TrackTransitions sim={sim} factor={quality === "Baixa" ? 0 : factor} />}

      {/* Objetos temáticos na borda da pista */}
      {(isNatal || isDesert) && (
        <group ref={propsGroup}>
          {propsLayout.map((p, idx) => (
            <group key={idx} position={[p.x, 0.5, 0]} scale={p.scale} visible={!low || idx % 2 === 0}>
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

      {!isMetro && <>
        <SceneryInstances distance={sim} period={TRACK_LEN} pieces={gantries.pillars} geometry={portals.box} material={portals.pillar} />
        <SceneryInstances distance={sim} period={TRACK_LEN} pieces={gantries.beams} geometry={portals.box} material={portals.beam} />
        <SceneryInstances distance={sim} period={TRACK_LEN} pieces={gantries.even} geometry={portals.box} material={portals.even} />
        <SceneryInstances distance={sim} period={TRACK_LEN} pieces={gantries.odd} geometry={portals.box} material={portals.odd} />
      </>}
    </>
  );
}
