import { useEffect, useMemo } from "react";
import { BoxGeometry, MeshBasicMaterial, MeshLambertMaterial } from "three";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";
import type { SimState } from "../sim/sim";

const period = 720;
const step = 10;
const ceiling = 14;
const palettes = {
  industrial: { wall: "#465565", ceiling: "#384350", rib: "#697988", rail: "#f9ad64", light: "#ffce92" },
  future: { wall: "#25435c", ceiling: "#233751", rib: "#4e7299", rail: "#74d7fc", light: "#9df4ff" },
};
export function TrackTunnels({ sim, low, futuristic }: { sim: { current: SimState }; low: boolean; futuristic: boolean }) {
  const pieces = useMemo(() => {
    const solids: SceneryPiece[] = [];
    const lights: SceneryPiece[] = [];
    for (const [index, start] of [258, 566].entries()) {
      const future = futuristic ? index === 0 : index === 1;
      const theme = future ? palettes.future : palettes.industrial;
      for (let section = 0; section < (future ? 6 : 5); section++) {
        const at = start + section * step;
        const rim = section === 0 || section === (future ? 5 : 4);
        const add = (group: SceneryPiece[], x: number, y: number, z: number, w: number, h: number, d: number, color: string) =>
          group.push({ at, position: [x, y, z], scale: [w, h, d], color });
        for (const side of [-1, 1]) {
          add(solids, side * 5.85, ceiling / 2, 0, 0.65, ceiling, step + 0.035, theme.wall);
          add(solids, side * 5.48, 0.42, 0, 0.48, 0.8, step, theme.rib);
          add(lights, side * 5.49, future ? 4.8 : 2.65, 0, 0.065, 0.16, step, theme.rail);
          if (rim || !low || section % 2 === 0) add(solids, side * 5.51, ceiling / 2, -4.6, 0.42, ceiling, 0.6, theme.rib);
          if (future) {
            add(solids, side * 5.45, 2.85, 0, 0.24, 2.25, 8.6, "#375771");
            if (!low) add(lights, side * 5.29, 6.8, -4.4, 0.09, 3.8, 0.13, theme.light);
          } else {
            add(solids, side * 5.48, 1.34, 0, 0.20, 0.36, step, "#775638");
            if (!low) add(solids, side * 5.36, 7.6, 0, 0.17, 0.34, step, theme.rib);
          }
        }
        add(solids, 0, ceiling + 0.28, 0, 12.35, 0.58, step + 0.035, theme.ceiling);
        if (rim || !low) add(solids, 0, ceiling - 0.12, -4.6, 11.4, 0.22, 0.85, theme.rib);
        add(lights, 0, ceiling - 0.29, -4.58, future ? 8.8 : 3.2, 0.12, 0.52, theme.light);
        if (rim) add(lights, 0, ceiling - 0.29, 4.52, 11.4, 0.15, 0.2, theme.rail);
      }
    }
    return { solids, lights };
  }, [low, futuristic]);
  const models = useMemo(() => ({
    box: new BoxGeometry(), wall: new MeshLambertMaterial(), light: new MeshBasicMaterial({ toneMapped: false }),
  }), []);
  useEffect(() => () => Object.values(models).forEach(model => model.dispose()), [models]);
  return <group name="track-tunnels">
    <SceneryInstances distance={sim} pieces={pieces.solids} geometry={models.box} material={models.wall} period={period} />
    <SceneryInstances distance={sim} pieces={pieces.lights} geometry={models.box} material={models.light} period={period} />
  </group>;
}
