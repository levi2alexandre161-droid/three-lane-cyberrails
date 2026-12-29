import { ExpansionScenery } from "./ExpansionScenery";
import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, ConeGeometry, CylinderGeometry, MeshLambertMaterial, OctahedronGeometry, SphereGeometry, type HemisphereLight, Color, type Group } from "three";
import type { EventClock } from "../sim/dynamicEvents";
import type { MapRow } from "@/lib/data";
import type { Preferences } from "../Settings";
import type { SimState } from "../sim/sim";
import { MetroArchitecture } from "./MetroArchitecture";
import { TrackTransitions } from "./TrackTransitions";
import { TrackTunnels } from "./TrackTunnels";
import { TrackSurface } from "./TrackSurface";
import { trackAnchorZ, TRACK_PERIOD as TRACK_LEN } from "./track-space";
import { DistrictScenery, type DistrictTheme } from "./DistrictScenery";
import { DistrictSky } from "./DistrictSky";
import { TrackLandmarks } from "./TrackLandmarks";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";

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
  const district: DistrictTheme = isNatal ? "natal" : isDesert ? "desert" : isFuture ? "future" : "station";

  const sleighRef = useRef<Group>(null);

  const light = useRef<HemisphereLight>(null);
  const sky = useMemo(() => {
    const daylight = isMetro ? "#879ba3" : isNatal ? "#739dc4" : isDesert ? "#edb27d" : isFuture ? "#64b8f5" : "#aedeea";
    const horizon = isMetro ? "#7d959c" : isNatal ? "#a3bbd1" : isDesert ? "#e5c5a7" : isFuture ? "#c0ddf0" : "#c9e2ea";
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

  const low = quality === "Baixa";
  const Surface = low ? "meshLambertMaterial" : "meshStandardMaterial";
  const reflectionsEnabled = !low;
  // Drei captures the cube again when its children change identity.
  const reflections = useMemo(() => reflectionsEnabled ?
    <Environment>
      <Lightformer intensity={2.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#e0f2fe" />
      <Lightformer intensity={1.5} color={isNatal ? "#ef4444" : isDesert ? "#f59e0b" : "#60a5fa"} position={[-6, 2, -2]} rotation-y={Math.PI / 2} scale={[20, 2, 1]} />
      <Lightformer intensity={1.5} color={isNatal ? "#22c55e" : map.accent_color} position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
    </Environment> : null,
    [reflectionsEnabled, isNatal, isDesert, map.accent_color]);
  return (
    <>
      <color attach="background" args={[sky.normal]} />
      {!isMetro && <DistrictSky theme={district} horizon={sky.normal} storm={sky.storm} blend={blend} />}
      <fog attach="fog" args={[sky.fog, 44, quality === "Alta" ? 150 : quality === "Média" ? 125 : 100]} />
      <hemisphereLight ref={light} args={[sky.ambient, isDesert ? "#c48564" : "#718197", 1.2]} />
      <directionalLight position={[6, 14, 8]} intensity={isMetro ? 1.15 : isNatal ? 1.34 : 2.05} color={isDesert ? "#ffdfb6" : isNatal ? "#d4e9ff" : "#fff5e8"} />
      <directionalLight position={[-8, 6, -12]} intensity={0.38} color={isDesert ? "#ffdfa8" : isNatal ? "#ffc28f" : "#b7e9ff"} />
      {reflections}
      <TrackSurface sim={sim} ground={map.ground_color} desert={isDesert} natal={isNatal}
        metro={isMetro} future={isFuture} accent={map.accent_color} />

      <ExpansionScenery sim={sim} low={low} city={!isMetro && !isDesert} />
      {isMetro
        ? <MetroArchitecture sim={sim} quality={quality} factor={quality === "Baixa" ? 0 : factor} />
        : <DistrictScenery sim={sim} quality={quality} factor={factor} accent={map.accent_color} eventClock={eventClock}
            theme={district} />}
      {!isMetro && !isNatal && <TrackTransitions sim={sim} factor={quality === "Baixa" ? 0 : factor} />}
      {!!sim.current.course && !isMetro && !isNatal && <TrackTunnels sim={sim} low={low} futuristic={isFuture} />}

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

      {!isMetro && <TrackLandmarks sim={sim} theme={district} />}
    </>
  );
}
