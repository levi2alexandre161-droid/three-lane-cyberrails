import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BoxGeometry, Color, CylinderGeometry, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry } from "three";
import type { Preferences } from "../Settings";
import type { SimState } from "../sim/sim";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";
import { masonryTexture, scenerySign } from "./textures";

// Camera lift is capped at 7.5 units above a 4.9-unit portrait rig.
export const METRO_CEILING = 16;
const LENGTH = 280;
const CENTER = 30 - LENGTH / 2;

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
        frame.push({ at, position: [x, 7, 0], scale: [0.7, 14, 0.78], color: "#4d6676" });
        panels.push({ at, position: [x, 1.37, 0], scale: [0.86, 1.46, 0.94], color: "#8fb8bf" });
        panels.push({ at, position: [side * 9.6, 2.74, 5], scale: [0.16, 4.2, 8.5], color: "#72a6ac" });
        frame.push({ at, position: [side * 7.65, 4.1, 0], scale: [3.02, 0.78, 0.17], color: "#233d50" });
        signs.push({ at, position: [side * 7.65, 4.1, 0.09], scale: [2.87, 0.7, 1], color: "#ffffff" });
        if (low) continue;
        for (const z of [4.6, 8.8]) {
          panels.push({ at, position: [side * 9.45, 3.16, z], scale: [0.21, 1.36, 2.8], color: "#34667e" });
          lights.push({ at, position: [side * 9.3, 3.77, z], scale: [0.09, 0.12, 2.7], color: "#76c9df" });
        }
        frame.push({ at, position: [side * 8.2, 0.86, 8], scale: [0.63, 0.18, 3.2], color: "#7a827f" });
        frame.push({ at, position: [side * 8.48, 1.12, 8], scale: [0.14, 0.46, 3.2], color: "#7a827f" });
      }
    }
    return { frame, panels, lights, signs };
  }, [low]);

  const resources = useMemo(() => {
    const wall = masonryTexture("tile");
    wall.repeat.set(LENGTH / 2.8, 8);
    const tile = masonryTexture("tile");
    const floor = masonryTexture("paving");
    floor.repeat.set(LENGTH / 2.4, 2);
    const sign = scenerySign("ESTAÇÃO 01", "#bff9ff", "#164961");
    const box = new BoxGeometry();
    const pipe = new CylinderGeometry(0.5, 0.5, 1, 8);
    const plane = new PlaneGeometry();
    const metal = new MeshLambertMaterial({ color: "#344859" });
    const wallMaterial = new MeshLambertMaterial({ color: "#9ebcc2", map: wall });
    const floorMaterial = new MeshLambertMaterial({ color: "#85979c", map: floor });
    const frame = new MeshLambertMaterial();
    const panels = new MeshLambertMaterial({ map: tile });
    const lights = new MeshBasicMaterial({ color: "#bce9ff" });
    const amber = new MeshBasicMaterial({ color: "#e7b76a" });
    const signs = new MeshBasicMaterial({ map: sign });
    return { box, pipe, plane, metal, wallMaterial, floorMaterial, frame, panels, lights, amber, signs,
      blue: new Color("#c5edff"), warm: new Color("#ffe5c3"),
      dispose() {
        for (const item of [wall, tile, floor, sign, box, pipe, plane, metal, wallMaterial, floorMaterial, frame, panels, lights, amber, signs])
          item.dispose();
      },
    };
  }, []);
  useEffect(() => () => resources.dispose(), [resources]);
  useFrame(() => {
    const d = sim.current.distance;
    resources.wallMaterial.map!.offset.x = (d / 2.8) % 1;
    resources.floorMaterial.map!.offset.x = (d / 2.4) % 1;
    resources.lights.color.lerpColors(resources.blue, resources.warm, 0.18 * factor * (0.5 + 0.5 * Math.sin(d / 29)));
  });
  const { box, plane, pipe, metal, wallMaterial, floorMaterial, frame, panels, lights, amber, signs } = resources;

  return (
    <group>
      <mesh geometry={box} material={metal} position={[0, METRO_CEILING + 0.4, CENTER]} scale={[25, 0.8, LENGTH]} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh geometry={box} material={wallMaterial} position={[side * 10.2, 7.8, CENTER]} scale={[1, 16, LENGTH]} />
          <mesh geometry={box} material={metal} position={[side * 8, 0.32, CENTER]} scale={[4.4, 0.64, LENGTH]} />
          <mesh geometry={plane} material={floorMaterial} rotation={[-Math.PI / 2, 0, Math.PI / 2]}
            position={[side * 8, 0.647, CENTER]} scale={[LENGTH, 4.4, 1]} />
          <mesh geometry={box} material={amber} position={[side * 5.85, 0.66, CENTER]} scale={[0.13, 0.04, LENGTH]} />
          <mesh geometry={box} material={lights} position={[side * 9.67, 5.5, CENTER]} scale={[0.06, 0.1, LENGTH]} />
          <mesh geometry={box} material={lights} position={[side * 3.5, METRO_CEILING - 0.08, CENTER]} scale={[0.22, 0.12, LENGTH]} />
          <mesh geometry={pipe} material={metal} rotation-x={Math.PI / 2}
            position={[side * 9.12, 9.9, CENTER]} scale={[0.38, LENGTH, 0.38]} />
          {!low && <mesh geometry={pipe} material={metal} rotation-x={Math.PI / 2}
            position={[side * 8.67, 10.3, CENTER]} scale={[0.21, LENGTH, 0.21]} />}
        </group>
      ))}
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.frame} geometry={box} material={frame} />
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.panels} geometry={box} material={panels} />
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.lights} geometry={box} material={lights} />
      <SceneryInstances distance={sim} period={LENGTH} pieces={layout.signs} geometry={plane} material={signs} />
    </group>
  );
}
