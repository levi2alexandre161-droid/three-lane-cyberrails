import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, ConeGeometry, CylinderGeometry, MeshLambertMaterial, OctahedronGeometry, SphereGeometry, type HemisphereLight, MeshStandardMaterial, Color, type Group } from "three";
import type { EventClock } from "../sim/dynamicEvents";
import type { MapRow } from "@/lib/data";
import type { Preferences } from "../Settings";
import type { SimState } from "../sim/sim";
import { MetroArchitecture } from "./MetroArchitecture";
import { TrackTransitions } from "./TrackTransitions";
import { TrackSurface } from "./TrackSurface";
import { trackAnchorZ, TRACK_PERIOD as TRACK_LEN } from "./track-space";
import { DistrictScenery } from "./DistrictScenery";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";

const GANTRIES = 7;
const GANTRY_GAP = TRACK_LEN / GANTRIES;
const SIDE_PROPS = 22;

function WaysideProps({ sim, natal, low }: { sim: { current: SimState }; natal: boolean; low: boolean }) {
  const props = useMemo(() => {
    const geometries = {
      box: new BoxGeometry(),
      cone: new ConeGeometry(0.5, 1, 8),
      cylinder: new CylinderGeometry(0.46, 0.5, 1, 8),
      sphere: new SphereGeometry(0.5, 10, 8),
      star: new OctahedronGeometry(0.5),
    };
    const material = new MeshLambertMaterial();
    const parts: Record<keyof typeof geometries, SceneryPiece[]> = { box: [], cone: [], cylinder: [], sphere: [], star: [] };
    let seed = 99;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < SIDE_PROPS; i++) {
      const x = (i % 2 === 0 ? -1 : 1) * (5.2 + random() * 1.5);
      const scale = 0.9 + random() * 0.35;
      if (low && i % 4 >= 2) continue;
      const at = (i / SIDE_PROPS) * TRACK_LEN;
      const add = (shape: keyof typeof geometries, dx: number, y: number, z: number, w: number, h: number, d: number, color: string) => {
        parts[shape].push({ at, position: [x + dx * scale, 0.5 + y * scale, z * scale],
          scale: [w * scale, h * scale, d * scale], color });
      };
      const kind = i % 3;
      if (natal && kind === 0) {
        add("cylinder", 0, 0.45, 0, 0.44, 0.9, 0.44, "#5c3a21");
        add("cone", 0, 1.4, 0, 2.2, 1.5, 2.2, "#15803d");
        add("cone", 0, 2.25, 0, 1.7, 1.3, 1.7, "#16a34a");
        add("cone", 0, 3, 0, 1.1, 1, 1.1, "#22c55e");
        add("star", 0, 3.65, 0, 0.48, 0.48, 0.48, "#facc15");
      } else if (natal && kind === 1) {
        add("box", 0, 0.35, 0, 0.75, 0.7, 0.75, "#dc2626");
        add("box", 0, 0.36, 0, 0.78, 0.14, 0.78, "#facc15");
        add("box", 0.45, 0.25, 0.35, 0.5, 0.5, 0.5, "#16a34a");
      } else if (natal) {
        add("sphere", 0, 0.45, 0, 0.9, 0.9, 0.9, "#f8fafc");
        add("sphere", 0, 1.05, 0, 0.64, 0.64, 0.64, "#f8fafc");
        add("sphere", 0, 1.5, 0, 0.44, 0.44, 0.44, "#f8fafc");
        add("cylinder", 0, 1.72, 0, 0.32, 0.24, 0.32, "#111827");
      } else if (kind === 0) {
        add("box", 0, 1.6, 0, 0.55, 3.2, 0.55, "#eab308");
        add("cone", 0, 3.45, 0, 0.84, 0.55, 0.84, "#facc15");
      } else if (kind === 1) {
        add("cylinder", 0, 1.1, 0, 0.52, 2.2, 0.52, "#15803d");
        add("box", 0.38, 1.35, 0, 0.55, 0.2, 0.2, "#16a34a");
        add("cylinder", 0.58, 1.65, 0, 0.28, 0.65, 0.28, "#16a34a");
      } else {
        add("cylinder", 0, 1.5, 0, 0.48, 3, 0.48, "#78350f");
        add("cone", 0, 3, 0, 2.5, 0.7, 2.5, "#22c55e");
      }
    }
    return { geometries, material, parts };
  }, [natal, low]);
  useEffect(() => () => {
    props.material.dispose();
    Object.values(props.geometries).forEach(geometry => geometry.dispose());
  }, [props]);
  return (Object.keys(props.parts) as (keyof typeof props.parts)[]).map(shape =>
    props.parts[shape].length > 0 && <SceneryInstances key={shape} pieces={props.parts[shape]}
      geometry={props.geometries[shape]} material={props.material} distance={sim} period={TRACK_LEN} />);
}

export function World({ sim, map, quality, factor, eventClock }: { factor: number; sim: { current: SimState }; map: MapRow; quality: Preferences["quality"]; eventClock: EventClock }) {
  const isNatal = /natal|xmas|christmas|noel/i.test(map.name);
  const isDesert = !isNatal && /deserto|egito|piramide|pirâmide|areia/i.test(map.name);
  const isMetro = /metrô subterrâneo/i.test(map.name);
  const isFuture = /cidade futurista/i.test(map.name);

  const sleighRef = useRef<Group>(null);

  const light = useRef<HemisphereLight>(null);
  const sky = useMemo(() => {
    const daylight = isMetro ? "#879ba3" : isNatal ? "#a9d6ef" : isDesert ? "#f1c99e" : isFuture ? "#87c8f4" : "#a3d9f3";
    const horizon = isMetro ? "#7d959c" : isNatal ? "#c4dcec" : isDesert ? "#e5c5a7" : isFuture ? "#c0ddf0" : "#c9e2ea";
    return {
      normal: new Color(map.sky_color).lerp(new Color(daylight), isMetro ? 0.68 : 0.88),
      fog: new Color(map.fog_color).lerp(new Color(horizon), 0.87),
      ambient: new Color(isDesert ? "#ffe0b5" : "#d4eeff"),
      storm: new Color("#7996bd"), haze: new Color("#d9f3ff"),
    };
  }, [isNatal, isDesert, isFuture, isMetro, map.sky_color, map.fog_color]);
  const blend = useRef(0);
  useFrame(({ scene }, delta) => {
    const snow = !sim.current.dead && sim.current.solo?.events?.kind === "storm";
    const t = blend.current = Math.max(0, Math.min(1, blend.current + (snow ? 1 : -1) * delta * 2));
    if (scene.background instanceof Color) scene.background.lerpColors(sky.normal, sky.storm, t);
    scene.fog?.color.lerpColors(sky.fog, sky.haze, t);
    if (light.current) {
      light.current.color.lerpColors(sky.ambient, sky.haze, t);
      light.current.intensity = (isMetro ? 1.05 : 1.3) + 0.45 * t;
    }
    if (isNatal && sleighRef.current) {
      sleighRef.current.position.z = trackAnchorZ(0, sim.current.distance);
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
      pillar: metal(isNatal ? "#14532d" : isDesert ? "#a76d49" : "#628092"),
      beam: metal(isNatal ? "#7f1d1d" : isDesert ? "#b88260" : "#a3bac8"),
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
        at, position: [side * 4.6, 5, 0], scale: [0.3, 9, 0.3], color: "#ffffff",
      });
      beams.push({ at, position: [0, 9.4, 0], scale: [9.5, 0.35, 0.35], color: "#ffffff" });
      (i % 2 ? odd : even).push({ at, position: [0, 9.18, 0], scale: [9, 0.08, 0.12], color: "#ffffff" });
    }
    return { pillars, beams, even, odd };
  }, []);
  return (
    <>
      <color attach="background" args={[sky.normal]} />
      <fog attach="fog" args={[sky.fog, 44, quality === "Alta" ? 150 : quality === "Média" ? 125 : 100]} />
      <hemisphereLight ref={light} args={[sky.ambient, isDesert ? "#c48564" : "#718197", 1.2]} />
      <directionalLight position={[6, 14, 8]} intensity={isMetro ? 1.15 : 2.05} color={isDesert ? "#ffdfb6" : "#fff5e8"} />
      <directionalLight position={[-8, 6, -12]} intensity={0.38} color={isDesert ? "#ffdfa8" : "#b7e9ff"} />
      {quality !== "Baixa" && <Environment>
        <Lightformer intensity={2.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#e0f2fe" />
        <Lightformer intensity={1.5} color={isNatal ? "#ef4444" : isDesert ? "#f59e0b" : "#60a5fa"} position={[-6, 2, -2]} rotation-y={Math.PI / 2} scale={[20, 2, 1]} />
        <Lightformer intensity={1.5} color={isNatal ? "#22c55e" : map.accent_color} position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
      </Environment>}
      <TrackSurface sim={sim} ground={map.ground_color} desert={isDesert} natal={isNatal}
        metro={isMetro} future={isFuture} accent={map.accent_color} />

      {isMetro
        ? <MetroArchitecture sim={sim} quality={quality} factor={quality === "Baixa" ? 0 : factor} />
        : <DistrictScenery sim={sim} quality={quality} factor={factor} accent={map.accent_color} eventClock={eventClock}
            theme={isNatal ? "natal" : isDesert ? "desert" : isFuture ? "future" : "station"} />}
      {!isMetro && !isNatal && <TrackTransitions sim={sim} factor={quality === "Baixa" ? 0 : factor} />}

      {(isNatal || isDesert) && <WaysideProps sim={sim} natal={isNatal} low={low} />}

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
