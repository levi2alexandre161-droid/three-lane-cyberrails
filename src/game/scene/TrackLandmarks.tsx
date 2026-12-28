import { useEffect, useMemo } from "react";
import {
  BoxGeometry, ExtrudeGeometry, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry,
  PlaneGeometry, Shape, SphereGeometry,
} from "three";
import type { DistrictTheme } from "./DistrictScenery";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";
import { scenerySign } from "./textures";
import { TRACK_PERIOD } from "./track-space";
import type { SimState } from "../sim/sim";

const themes = {
  station: { sign: "ESTAÇÃO CENTRAL", ink: "#fff4c5", background: "#203a36", column: "#36574d", accent: "#f4bf65" },
  future: { sign: "DISTRITO NEXO", ink: "#a7fbff", background: "#19244e", column: "#627d9f", accent: "#57e9ff" },
  desert: { sign: "ROTA DO DESERTO", ink: "#ffe6a5", background: "#743a26", column: "#a85c35", accent: "#df8b49" },
  natal: { sign: "VILA DE NATAL", ink: "#fff2b2", background: "#783247", column: "#34684c", accent: "#e36a79" },
} satisfies Record<DistrictTheme, { sign: string; ink: string; background: string; column: string; accent: string }>;

function sandstoneArch() {
  const arch = new Shape();
  arch.moveTo(-7, 0);
  arch.lineTo(-7, 13.5);
  arch.lineTo(-5.8, 13.5);
  arch.lineTo(-5.8, 16);
  arch.lineTo(5.8, 16);
  arch.lineTo(5.8, 13.5);
  arch.lineTo(7, 13.5);
  arch.lineTo(7, 0);
  arch.lineTo(4.9, 0);
  arch.lineTo(4.9, 11.5);
  arch.quadraticCurveTo(0, 15.3, -4.9, 11.5);
  arch.lineTo(-4.9, 0);
  arch.closePath();
  return new ExtrudeGeometry(arch, { depth: 1.7, bevelEnabled: false, curveSegments: 6 });
}

export function TrackLandmarks({ sim, theme }: { sim: { current: SimState }; theme: DistrictTheme }) {
  const resources = useMemo(() => {
    const style = themes[theme];
    const box = new BoxGeometry();
    const solid = new MeshLambertMaterial();
    const light = new MeshBasicMaterial();
    const face = new PlaneGeometry();
    const signTexture = scenerySign(style.sign, style.ink, style.background);
    const signage = new MeshBasicMaterial({ map: signTexture });
    const feature = theme === "desert" ? sandstoneArch()
      : theme === "station" ? new SphereGeometry(0.5, 8, 6) : new OctahedronGeometry(0.5);
    const spans: SceneryPiece[] = [];
    const lights: SceneryPiece[] = [];
    const signs: SceneryPiece[] = [];
    const features: SceneryPiece[] = [];
    // Put the first landmark within sight from the starting position.
    for (const at of [10, 80, 150, 220]) {
      const add = (batch: SceneryPiece[], x: number, y: number, z: number,
        w: number, h: number, d: number, color: string, yaw = 0) => {
        batch.push({ at, position: [x, y, z], scale: [w, h, d], color, yaw });
      };
      if (theme === "desert") {
        add(features, 0, 0, 0, 1, 1, 1, "#bb7249");
        for (const side of [-1, 1]) {
          add(spans, side * 6, 4.3, 1.7, 2, 0.45, 0.32, "#e5a35c");
          add(spans, side * 6, 9.4, 1.7, 1.9, 0.66, 0.32, "#8f4933");
          add(spans, side * 6, 12.5, 1.7, 1.9, 0.49, 0.35, "#e5a35c");
        }
      } else if (theme === "future") {
        add(spans, 0, 14.3, 0, 13.5, 2.4, 2.6, "#d2e8f6");
        add(spans, 0, 14.6, 1.28, 12.5, 1.24, 0.1, "#2f5981");
        add(lights, 0, 13.38, 1.37, 12.8, 0.17, 0.12, "#54e5fb");
        for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) {
          add(spans, x, 14.6, 1.39, 0.2, 1.3, 0.09, "#edfaff");
        }
        for (const side of [-1, 1]) {
          add(spans, side * 5.8, 6.65, 0, 0.9, 13.3, 1.5, style.column);
          add(lights, side * 5.8, 7.0, 0.78, 0.28, 10, 0.1, side > 0 ? "#dc91ff" : style.accent);
          add(features, side * 6.8, 8.4, -1, 1.15, 2.2, 0.75, "#aa91e9");
        }
      } else if (theme === "natal") {
        for (const side of [-1, 1]) {
          add(spans, side * 5.6, 6.8, 0, 0.75, 13.6, 0.75, style.column);
          for (const h of [2.4, 4.4, 6.4, 8.4, 10.4, 12.4]) {
            add(spans, side * 5.6, h, 0, 0.86, 0.55, 0.86, "#fff1e5");
          }
          add(features, side * 5.6, 14.3, 0, 1.9, 2.2, 1.45, "#ffe093");
        }
        add(spans, 0, 13.65, 0, 12.2, 0.7, 0.7, "#267959");
        for (const x of [-4.7, -3.5, -2.3, -1.1, 1.1, 2.3, 3.5, 4.7]) {
          add(lights, x, 13.2, 0.38, 0.26, 0.29, 0.26, x < 0 ? "#ffbd66" : "#f98198");
        }
      } else {
        for (const side of [-1, 1]) {
          add(spans, side * 5.65, 6.7, 0, 0.58, 13.4, 0.8, style.column);
          add(spans, side * 5.65, 1.25, 0, 1.03, 2.5, 1.1, "#bd9671");
          add(features, side * 5.65, 13.85, 0, 0.95, 0.95, 0.95, style.accent);
        }
        add(spans, 0, 13.6, 0, 12, 0.78, 0.85, "#4a5947");
        add(spans, 0, 14.15, 0, 12.5, 0.28, 1.1, "#b97455");
      }
      const panelY = theme === "future" ? 4.2 : 4.6;
      for (const side of [-1, 1]) {
        add(spans, side * 6.35, panelY, 1.8, 3.12, 0.96, 0.16, style.column, -side * 0.28);
        add(signs, side * 6.35, panelY, 1.91, 2.98, 0.83, 1, "#ffffff", -side * 0.28);
      }
    }
    return {
      batches: [
        { pieces: spans, geometry: box, material: solid },
        { pieces: lights, geometry: box, material: light },
        { pieces: signs, geometry: face, material: signage },
        { pieces: features, geometry: feature, material: solid },
      ],
      dispose: () => [box, face, feature, solid, light, signage, signTexture].forEach(resource => resource.dispose()),
    };
  }, [theme]);
  useEffect(() => () => resources.dispose(), [resources]);
  return <group name="track-landmarks">
    {resources.batches.map(({ pieces, geometry, material }, index) => pieces.length > 0 &&
      <SceneryInstances key={index} distance={sim} period={TRACK_PERIOD} {...{ pieces, geometry, material }} />)}
  </group>;
}
