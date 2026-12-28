import { useEffect, useMemo } from "react";
import { BoxGeometry, Color, MeshLambertMaterial, PlaneGeometry } from "three";
import type { SimState } from "../sim/sim";
import { LANES } from "../sim/sim";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";
import { TRACK_PERIOD, TRACK_TILE, trackTileAnchors } from "./track-space";
import { masonryTexture, trackTexture } from "./textures";

export function surfacePieces(x: number, y: number, w: number, h: number, color = "#ffffff"): SceneryPiece[] {
  return trackTileAnchors.map(at => ({
    at, position: [x, y, TRACK_TILE / 2], scale: [w, h, TRACK_TILE], color,
  }));
}

export function TrackSurface({ sim, ground, desert, natal, metro, future, accent }: {
  sim: { current: SimState }; ground: string; desert: boolean; natal: boolean; metro: boolean; future: boolean; accent: string;
}) {
  const surface = useMemo(() => {
    const stone = "#" + new Color(ground).lerp(new Color(metro ? "#788693" : future ? "#8197bc" : "#a4aa9c"), 0.72).getHexString();
    const track = trackTexture(natal ? "#d6eafa" : desert ? "#d0955a" : stone);
    track.repeat.set(1, TRACK_TILE / 4);
    const paving = masonryTexture(desert ? "stone" : "paving");
    paving.repeat.set(2, TRACK_TILE / 5);
    const plane = new PlaneGeometry().rotateX(-Math.PI / 2);
    const box = new BoxGeometry();
    const bed = new MeshLambertMaterial({ map: track });
    const walks = new MeshLambertMaterial({ map: paving });
    const verge = new MeshLambertMaterial();
    const rail = new MeshLambertMaterial({ color: "#c8d7e2" });
    const curb = new MeshLambertMaterial({
      emissive: future ? "#45daed" : "#8bd4ef", emissiveIntensity: future ? 0.44 : 0.16,
    });
    const surfaces = [
      { parts: surfacePieces(0, 0, 8, 1), geometry: plane, material: bed },
      { parts: [-1, 1].flatMap(side => surfacePieces(side * 7.5, 0.25, 7, 0.5,
        natal ? "#edf5fb" : desert ? "#deb086" : metro ? "#7d929d" : future ? "#b6cadf" : "#c9b9a8")), geometry: box, material: walks },
      { parts: [-1, 1].flatMap(side => surfacePieces(side * 40, 0, 60, 1,
        natal ? "#e1edf7" : desert ? "#c79668" : future ? "#88a9c1" : "#88a18a")), geometry: plane, material: verge },
      { parts: [-1, 1].flatMap(side => surfacePieces(side * 4.10, 0.52, future || natal ? 0.22 : 0.12, 0.045,
        natal ? (side < 0 ? "#e56f72" : "#62bf99") : desert ? "#e8a555" : future ? (side < 0 ? "#72ecf3" : "#ba99ec") : accent)), geometry: box, material: curb },
      { parts: LANES.flatMap(x => [-0.55, 0.55].flatMap(o => surfacePieces(x + o, 0.07, 0.09, 0.14,
        desert ? "#c99a75" : "#d3e0e9"))), geometry: box, material: rail },
    ];
    return { surfaces, dispose: () => [track, paving, plane, box, bed, walks, verge, curb, rail].forEach(item => item.dispose()) };
  }, [ground, desert, natal, metro, future, accent]);
  useEffect(() => () => surface.dispose(), [surface]);
  return <group name="track-surfaces">
    {surface.surfaces.map(({ parts, geometry, material }, index) =>
      <SceneryInstances key={index} pieces={parts} geometry={geometry} material={material} distance={sim} period={TRACK_PERIOD} />)}
  </group>;
}
