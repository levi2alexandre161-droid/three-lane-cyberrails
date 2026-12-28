import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BoxGeometry, Color, CylinderGeometry, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry } from "three";
import type { Preferences } from "../Settings";
import type { SimState } from "../sim/sim";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";
import { masonryTexture, scenerySign } from "./textures";
import { surfacePieces } from "./TrackSurface";
import { TRACK_PERIOD as LENGTH, TRACK_TILE } from "./track-space";

// Camera lift is capped at 7.5 units above a 4.9-unit portrait rig.
export const METRO_CEILING = 16;

export function MetroArchitecture({ sim, factor, quality }: {
  sim: { current: SimState };
  factor: number;
  quality: Preferences["quality"];
}) {
  const low = quality === "Baixa";
  const layout = useMemo(() => {
    const frame: SceneryPiece[] = [];
    const panels: SceneryPiece[] = [];
    const lights: SceneryPiece[] = [];
    const signs: SceneryPiece[] = [];
    for (let index = 0; index < 10; index++) {
      const at = index * 28;
      frame.push({ at, position: [0, 14.3, 0], scale: [20, 0.48, 0.66], color: "#536574" });
      lights.push({ at, position: [0, 14, 0], scale: [11, 0.1, 0.23], color: "#c2edf5" });
      for (const side of [-1, 1]) {
        const x = side * 8.7;
        frame.push({ at, position: [x, 7, 0], scale: [0.84, 14, 0.88], color: "#215477" });
        panels.push({ at, position: [x, 1.37, 0], scale: [0.86, 1.46, 0.94], color: "#ebdfc5" });
        panels.push({ at, position: [side * 9.6, 2.74, 5], scale: [0.16, 4.2, 8.5], color: "#278b98" });
        frame.push({ at, position: [side * 7.65, 4.1, 0], scale: [3.02, 0.78, 0.17], color: "#233d50" });
        signs.push({ at, position: [side * 7.65, 4.1, 0.09], scale: [2.87, 0.7, 1], color: "#ffffff" });
        frame.push({ at, position: [side * 8.58, 3.5, 0.5], scale: [0.64, 1.8, 0.17], color: "#123f65" });
        lights.push({ at, position: [side * 8.58, 3.45, 0.6], scale: [0.45, 1.42, 0.07], color: "#6dbdd0" });
        frame.push({ at, position: [side * 8.6, 0.88, 8], scale: [0.74, 0.21, 3.2], color: "#b97954" });
        frame.push({ at, position: [side * 8.85, 1.15, 8], scale: [0.14, 0.48, 3.2], color: "#b97954" });
        if (low) continue;
        for (const z of [4.6, 8.8]) {
          panels.push({ at, position: [side * 9.45, 3.16, z], scale: [0.21, 1.36, 2.8], color: "#34667e" });
          lights.push({ at, position: [side * 9.3, 3.77, z], scale: [0.09, 0.12, 2.7], color: "#76c9df" });
        }
      }
    }
    return { frame, panels, lights, signs };
  }, [low]);

  const resources = useMemo(() => {
    const wall = masonryTexture("tile");
    wall.repeat.set(TRACK_TILE / 2.5, 8);
    const tile = masonryTexture("tile");
    const floor = masonryTexture("paving");
    floor.repeat.set(2, TRACK_TILE / 2.5);
    const sign = scenerySign("ESTAÇÃO 01", "#bff9ff", "#164961");
    const box = new BoxGeometry();
    const pipe = new CylinderGeometry(0.5, 0.5, 1, 8).rotateX(Math.PI / 2);
    const floorPlane = new PlaneGeometry().rotateX(-Math.PI / 2);
    const plane = new PlaneGeometry();
    const metal = new MeshLambertMaterial({ color: "#344859" });
    const wallMaterial = new MeshLambertMaterial({ color: "#f6e5c5", map: wall });
    const floorMaterial = new MeshLambertMaterial({ color: "#85979c", map: floor });
    const frame = new MeshLambertMaterial();
    const panels = new MeshLambertMaterial({ map: tile });
    const lights = new MeshBasicMaterial({ color: "#bce9ff" });
    const amber = new MeshBasicMaterial({ color: "#ffd077" });
    const line = new MeshLambertMaterial({ color: "#16657e" });
    const signs = new MeshBasicMaterial({ map: sign });
    return { box, pipe, plane, floorPlane, metal, wallMaterial, floorMaterial, frame, panels, lights, amber, signs, line,
      blue: new Color("#c5edff"), warm: new Color("#ffe5c3"),
      dispose() {
        for (const item of [wall, tile, floor, sign, box, pipe, plane, floorPlane, metal, wallMaterial, floorMaterial, frame, panels, lights, amber, signs, line])
          item.dispose();
      },
    };
  }, []);
  useEffect(() => () => resources.dispose(), [resources]);
  useFrame(() => {
    const d = sim.current.distance;
    resources.lights.color.lerpColors(resources.blue, resources.warm, 0.18 * factor * (0.5 + 0.5 * Math.sin(d / 29)));
  });
  const { box, plane, floorPlane, pipe, metal, wallMaterial, floorMaterial, frame, panels, lights, amber, signs, line } = resources;

  const tunnel = useMemo(() => {
    const sides = [-1, 1];
    const pair = (x: number, y: number, w: number, h: number) =>
      sides.flatMap(side => surfacePieces(side * x, y, w, h));
    return [
      { pieces: [...surfacePieces(0, METRO_CEILING + 0.4, 25, 0.8), ...pair(8, 0.32, 4.4, 0.64)], geometry: box, material: metal },
      { pieces: pair(10.2, 7.8, 1, 16), geometry: box, material: wallMaterial },
      { pieces: pair(8, 0.647, 4.4, 1), geometry: floorPlane, material: floorMaterial },
      { pieces: pair(5.86, 0.66, 0.28, 0.04), geometry: box, material: amber },
      { pieces: [...pair(9.64, 2.8, 0.13, 1.8), ...pair(9.62, 4.2, 0.14, 0.17)],
        geometry: box, material: line },
      { pieces: [...pair(9.67, 5.5, 0.06, 0.1), ...pair(3.5, METRO_CEILING - 0.08, 0.22, 0.12)],
        geometry: box, material: lights },
      { pieces: [...pair(9.12, 9.9, 0.38, 0.38), ...(low ? [] : pair(8.67, 10.3, 0.21, 0.21))],
        geometry: pipe, material: metal },
    ];
  }, [low, box, metal, wallMaterial, floorPlane, floorMaterial, amber, lights, pipe, line]);

  return (
    <group name="metro-surfaces">
      {tunnel.map(({pieces, geometry, material}, i) => <SceneryInstances key={i}
        distance={sim} period={LENGTH} pieces={pieces} geometry={geometry} material={material} />)}
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.frame} geometry={box} material={frame} />
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.panels} geometry={box} material={panels} />
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.lights} geometry={box} material={lights} />
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.signs} geometry={plane} material={signs} />
    </group>
  );
}
