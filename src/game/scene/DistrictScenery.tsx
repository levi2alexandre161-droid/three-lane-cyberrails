import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, MeshBasicMaterial,
  MeshLambertMaterial, PlaneGeometry, Shape,
} from "three";
import type { EventClock } from "../sim/dynamicEvents";
import type { SimState } from "../sim/sim";
import type { Preferences } from "../Settings";
import { facadeTextures, masonryTexture, scenerySign } from "./textures";
import { SceneryInstances, type SceneryPiece } from "./SceneryInstances";

export type DistrictTheme = "station" | "future" | "desert" | "natal";
import { TRACK_PERIOD as DISTANCE } from "./track-space";
const paints = {
  station: ["#e18f72", "#f5d59c", "#82bdad", "#b2acc9", "#dd9e72"],
  future: ["#eef6fe", "#cddcea", "#deedf1", "#bfcce9", "#b3cedb"],
  desert: ["#dfaf79", "#d5a682", "#e0b58c", "#e9c99e", "#c99575"],
  natal: ["#ae6a71", "#699a87", "#bf9b89", "#78a4b6", "#ba7168"],
} as const;
const roofColors = ["#854733", "#4b5065", "#626e64", "#653f52"];
const leaves = ["#4b9764", "#419276", "#77a955"];

const parts = ["dune", "stone", "structure", "glass", "shop", "roof", "hipRoof", "rock", "trunk", "light", "sign", "fan"] as const;
type PieceKind = (typeof parts)[number];

function duneGeometry() {
  const dune = new PlaneGeometry(1, 1, 16, 12).rotateX(-Math.PI / 2);
  const vertices = dune.getAttribute("position");
  for (let index = 0; index < vertices.count; index++) {
    const x = vertices.getX(index) + 0.5;
    const z = vertices.getZ(index) + 0.5;
    const ridge = 0.38 + 0.08 * Math.sin(z * 2 * Math.PI);
    const slope = x < ridge ? x / ridge : (1 - x) / (1 - ridge);
    vertices.setY(index, slope ** 1.4 * Math.sin(Math.PI * z) ** 1.3);
  }
  dune.computeVertexNormals();
  return dune;
}

function districtLayout(theme: DistrictTheme, quality: Preferences["quality"], accent: string) {
  const result = Object.fromEntries(parts.map((part) => [part, []])) as unknown as Record<PieceKind, SceneryPiece[]>;
  const low = quality === "Baixa";
  const detailed = quality === "Alta";
  const desert = theme === "desert";
  const future = theme === "future";
  const natal = theme === "natal";
  let seed = 71;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const at = i * 20 + random() * 6;
      const paint = paints[theme][i % paints[theme].length]!;
      const glow = future ? (i % 3 ? "#61e5f8" : "#e589df") : natal ? (i % 2 ? "#80d9a3" : "#ef8d86") : "#ffda9d";
      const yaw = -side * Math.PI / 2;
      function add(kind: PieceKind, x: number, y: number, z: number, w: number, h: number, d: number,
        color: string, extra: Partial<Pick<SceneryPiece, "yaw" | "sway" | "spin">> = {}) {
        result[kind].push({ at, position: [side * x, y, z], scale: [w, h, d], color, ...extra });
      }

      const depth = 6.8 + random() * 3.2;
      const x = 10 + depth / 2 + random() * 2;
      const facade = x - depth / 2;
      const length = 10 + random() * 5;
      const shop = future ? i % 3 === 0 : i % 4 === 1;
      if (future) {
        const h = 13 + random() * 24;
        add("glass", x, h / 2, 0, depth, h, length, paint);
        add("structure", x, h + 1.05, 0, depth * 0.78, 2.1, length * 0.78, "#3c4963");
        add("light", x, h + 2.17, 0, depth * 0.72, 0.13, length * 0.72, glow);
        add("structure", x + 0.8, h + 3.3, -1.3, 0.18, 3.2, 0.18, "#4b5d77");
        for (const z of [-length * 0.37, length * 0.37]) {
          add("structure", facade - 0.15, h / 2, z, 0.34, h, 0.4, "#445f7a");
          add("light", facade - 0.34, h * 0.55, z, 0.08, h * 0.79, 0.12, glow);
        }
        add("shop", x - depth * 0.2, 1.65, 0, depth * 0.91, 3.3, length * 0.94, "#7587aa");
        add("structure", facade - 0.85, 3.75, 0, 2.2, 0.38, length * 0.95, "#35425f");
        if (!low && i % 2 === 0) add("sign", facade - 0.34, 5.7 + i % 4, 1.5, 4.4, 1.12, 1, "#ffffff", { yaw });
      } else if (desert) {
        const h = 2.8 + random() * 4.8;
        if (i % 3 === 1) {
          add("dune", 18.6, 0, 0, 15, 5.1, 22, "#d99052", { yaw: side < 0 ? Math.PI : 0 });
          add("dune", 27, 0, -5, 25, 7 + random() * 2, 31, "#e1ab68", { yaw: 0.18 * side });
        } else {
          add("stone", x, h * 0.5, 0, depth, h, length, paint);
          add("stone", x + depth * 0.12, h + 0.78, 0, depth * 0.7, 1.56, length * 0.87, "#d6af78");
          add("structure", x, h + 0.1, 0, depth + 0.35, 0.25, length + 0.35, "#e4ba80");
          for (const z of [-length * 0.34, 0, length * 0.34]) {
            add("stone", facade - 0.13, h / 2, z, 0.6, h, 0.46, "#c69460");
            if (z !== 0) add("structure", facade - 0.09, h * 0.67, z * 0.72, 0.08, 0.72, 1.1, "#624535");
          }
          add("structure", facade - 0.04, 1.22, 0, 0.08, 1.48, 1.45, "#573e32");
          add("structure", facade - 0.48, 2.04, 0, 1.18, 0.29, 2.35, "#d9b17b");
        }
        const far = 36 + random() * 14;
        add("rock", far, 1.3, -3, 24 + random() * 13, 7 + random() * 12, 27, "#bf895b", { yaw: random() });
        add("rock", far + 17, 2.4, 8, 37, 13 + random() * 10, 35, "#9a654d");
        if (i % 3 === 0) {
          add("roof", far - 10, 1.6, 3, 14, 11, 14, "#ba8a56", { yaw: Math.PI / 4 });
          add("stone", far - 10, 0.65, 3, 14, 1.3, 14, "#ac7a49");
        }
      } else if (!natal && i % 4 === 2) {
        add("stone", 11.7, 0.32, 1, 6.8, 0.64, 11.7, "#b4a381");
        add("structure", 11.7, 0.67, 1, 6.18, 0.12, 11.1, "#61a779");
        for (const z of [-2.7, 4.6]) {
          add("trunk", 10.2, 1.94, z, 0.36, 2.55, 0.36, "#77523c");
          add("rock", 10.2, 3.7, z, 3.1, 2.75, 3.1, "#56985b", { sway: 0.038 });
          add("rock", 11.1, 3.56, z + 0.3, 1.65, 1.8, 1.65, "#9aba68");
        }
        add("structure", 11.7, 3.25, 1.2, 3.6, 0.24, 3.35, "#905833");
        add("roof", 11.7, 3.3, 1.2, 4.1, 1.48, 3.8, "#b3674d");
        for (const z of [-0.15, 2.55]) {
          add("structure", 10.25, 1.95, z, 0.22, 2.52, 0.22, "#76563d");
          add("structure", 13.15, 1.95, z, 0.22, 2.52, 0.22, "#76563d");
        }
      } else {
        const h = shop ? 5.6 : 3.4 + random() * (natal ? 3.5 : 5.2);
        add("stone", x, h / 2, 0, depth, h, length, paint);
        add("structure", x, 0.53, 0, depth + 0.3, 0.5, length + 0.28, "#586072");
        const roof = i % 3 === 1 || (!natal && i % 3 === 0) ? "hipRoof" : "roof";
        add(roof, x, h, 0, depth + 0.9, 1.55 + random() * 1.8, length + 0.9,
          natal ? "#e6eff8" : roofColors[i % roofColors.length]!);
        add("structure", x + depth * 0.23, h + 1.3, -1.8, 0.65, 2.6, 0.68, "#965f54");
        add("structure", x + depth * 0.23, h + 2.59, -1.8, 0.8, 0.2, 0.8, "#454551");
        add("structure", facade - 0.04, 1.45, 0, 0.13, 1.86, 1.14, "#4e4247");
        add("structure", facade - 0.27, 0.57, 0, 0.64, 0.18, 1.4, "#8a8582");
        for (const z of [-length * 0.29, length * 0.29]) {
          for (const y of h > 5 ? [2.2, h - 1.35] : [2.1]) {
            add("structure", facade - 0.08, y, z, 0.16, 1.22, 1.68, "#ddd0bd");
            add("light", facade - 0.17, y, z, 0.04, 0.94, 1.26, (i + side) % 3 ? "#daa45f" : "#5f8899");
            add("structure", facade - 0.2, y, z, 0.09, 1.03, 0.085, "#726155");
          }
        }
        if (shop || !low && i % 3 === 0) {
          add("structure", facade - 0.7, shop ? 3.4 : h - 2.12, shop ? 0 : 2.8,
            1.54, 0.22, shop ? length * 0.87 : 2.9, shop ? "#ddaa78" : "#777e83");
          if (shop) {
            add("shop", x + 0.16, 2.02, 0, depth + 0.38, 2.76, length * 0.92, "#849ea1");
            add("sign", facade - 1.09, 3.45, 0, 4.8, 0.78, 1, "#ffffff", { yaw });
          } else if (detailed) {
            add("structure", facade - 1.39, h - 1.74, 2.8, 0.08, 0.72, 2.83, "#544e59");
          }
        }
      }

      // The second row uses tall silhouettes and one facade pass per building.
      if (!desert && (!low || i % 2 === 0)) {
        const far = 28 + random() * 14;
        const h = (future ? 31 : natal ? 9 : 13) + random() * (future ? 25 : 13);
        add(natal ? "stone" : "glass", far, h / 2, -5, 9 + i % 4, h, 10 + i % 5,
          future ? "#a6c3d9" : natal ? "#725768" : "#9baeb9");
        if (future && i % 2 === 0) add("structure", far, h + 2, -5, 5, 4, 7, "#4e638a");
      }

      // Platforms/sidewalks start outside the three playable lanes.
      if (i % 2 === 0 || !low) {
        const street = desert ? 8.8 : 7.2;
        add("trunk", street, 2.18, -5, 0.14, 3.3, 0.14, "#354356");
        add("structure", street - 0.5, 3.78, -5, 1.1, 0.12, 0.18, "#3b4b5e");
        add("light", street - 0.93, 3.72, -5, 0.4, 0.09, 0.36, glow);
        if (!low && i % 4 === 2) {
          add("structure", street, 2.83, -5, 0.29, 0.64, 0.32, "#263443");
          add("light", street - 0.16, 2.69, -5, 0.06, 0.14, 0.14, "#77b99d");
          add("light", street - 0.16, 2.96, -5, 0.06, 0.14, 0.14, "#e9827c");
        }
      }
      if (!desert && i % 2 === 1) {
        add("stone", 8.65, 0.72, 4.5, 1.65, 0.44, 1.9, future ? "#4a5874" : "#7c7776");
        add("trunk", 8.65, 1.95, 4.5, 0.23, 2.8, 0.23, "#674b3c");
        add("rock", 8.69, 3.46, 4.5, 2.1, 2.65, 1.85, natal ? "#8bafaa" : leaves[i % 3]!, { sway: 0.035 });
        if (!low) add("rock", 8.3, 3.13, 4.9, 1.55, 1.75, 1.6, natal ? "#c4dbdd" : "#648c54", { sway: 0.048 });
      }
      if (!future && !desert && !natal && i % 2 === 0) {
        add("stone", 9.65, 0.56, 4, 1.44, 0.13, 3.4, "#bd957a");
        add("structure", 9.65, 0.64, 4, 1.19, 0.10, 3.12, "#618c63");
        for (const z of [-0.85, 0, 0.85])
          add("rock", 9.65, 0.76, 4 + z, 0.31, 0.30, 0.33, z ? "#dc8e8e" : "#eac87c", { sway: 0.045 });
      }
      if (!low && i % 3 === 1 && !desert) {
        add("structure", 6.2, 0.99, 5, 0.61, 0.12, 1.88, "#95715b");
        add("structure", 6.45, 1.26, 5, 0.15, 0.44, 1.88, "#996d53");
        add("structure", 6.22, 0.73, 4.33, 0.48, 0.37, 0.11, "#404c5c");
        add("structure", 6.22, 0.73, 5.67, 0.48, 0.37, 0.11, "#404c5c");
      }
      if (detailed && (future || shop) && i % 3 === 0) {
        add("structure", facade - 0.15, 7.4, -3.4, 0.44, 1.34, 1.52, "#3b495e");
        add("fan", facade - 0.41, 7.4, -3.4, 0.048, 0.15, 1.04, "#9bafc4", { spin: true });
      }
      if (future && i % 4 === 0) add("light", facade - 0.3, 4.15, -length * 0.23, 0.12, 0.15, 2.9, accent);
    }
  }
  return result;
}

export function DistrictScenery({ sim, theme, quality, factor, accent, eventClock }: {
  sim: { current: SimState };
  theme: DistrictTheme;
  quality: Preferences["quality"];
  factor: number;
  accent: string;
  eventClock: EventClock;
}) {
  const layout = useMemo(() => districtLayout(theme, quality, accent), [theme, quality, accent]);
  const resources = useMemo(() => {
    const profile = new Shape();
    profile.moveTo(-0.5, 0);
    profile.lineTo(0.5, 0);
    profile.lineTo(0.42, 0.19);
    profile.lineTo(0, 1);
    profile.lineTo(-0.42, 0.19);
    profile.closePath();
    const gable = new ExtrudeGeometry(profile, { depth: 1, bevelEnabled: false });
    gable.translate(0, 0, -0.5);
    const pyramid = new ConeGeometry(0.706, 1, 4);
    pyramid.translate(0, 0.5, 0);
    const box = new BoxGeometry();
    const hipRoof = new BoxGeometry().translate(0, 0.5, 0);
    const roofVertices = hipRoof.getAttribute("position");
    for (let index = 0; index < roofVertices.count; index++) {
      if (roofVertices.getY(index) === 0) continue;
      roofVertices.setX(index, roofVertices.getX(index) * 0.16);
      roofVertices.setZ(index, roofVertices.getZ(index) * 0.60);
    }
    hipRoof.computeVertexNormals();
    const rock = new IcosahedronGeometry(0.58);
    const dune = theme === "desert" ? duneGeometry() : box;
    const trunk = new CylinderGeometry(0.43, 0.5, 1, 6);
    const signFace = new PlaneGeometry();
    const masonry = masonryTexture(theme === "desert" ? "stone" : "brick");
    const [tower, towerGlow] = facadeTextures("tower", theme === "future");
    const [shop, shopGlow] = facadeTextures("shop");
    const sign = scenerySign(theme === "future" ? "NEXO // 09" : theme === "natal" ? "VILA DE NATAL" : "MERCEARIA",
      theme === "future" ? "#8debff" : "#f5d29a");
    const wall = new MeshLambertMaterial({ map: masonry });
    const neutral = new MeshLambertMaterial();
    const glow = new MeshLambertMaterial({ map: tower, emissiveMap: towerGlow, emissive: "#ffffff", emissiveIntensity: 0.5 });
    const store = new MeshLambertMaterial({ map: shop, emissiveMap: shopGlow, emissive: "#ffe8c8", emissiveIntensity: 0.4 });
    const light = new MeshBasicMaterial();
    const signage = new MeshBasicMaterial({ map: sign });
    const geometry = { dune, stone: box, structure: box, glass: box, shop: box, roof: theme === "desert" ? pyramid : gable,
      hipRoof, rock, trunk, light: box, sign: signFace, fan: box };
    const material = { dune: neutral, stone: wall, structure: neutral, glass: glow, shop: store, roof: neutral, hipRoof: neutral, rock: neutral,
      trunk: neutral, light, sign: signage, fan: neutral };
    return { geometry, material, dispose() {
      for (const item of new Set([...Object.values(geometry), ...Object.values(material), ...[
        gable, pyramid, masonry, tower, towerGlow, shop, shopGlow, sign,
      ]])) item.dispose();
    } };
  }, [theme]);
  useEffect(() => () => resources.dispose(), [resources]);

  useFrame(({ clock }) => {
    const pulse = Math.sin(clock.elapsedTime * 0.9) * factor;
    const weather = eventClock.kind === "weather" && sim.current.solo?.events?.kind !== "storm"
      ? factor * eventClock.intensity * (0.3 + 0.25 * Math.sin(sim.current.time * 2)) : 0;
    resources.material.glass.emissiveIntensity = 0.57 + pulse * 0.08 + weather;
    resources.material.shop.emissiveIntensity = 0.42 - pulse * 0.06;
    resources.material.sign.color.setScalar(0.91 + pulse * 0.07);
  });

  return <>{parts.map((part) => layout[part].length > 0 &&
    <SceneryInstances key={part} distance={sim} period={DISTANCE}
      pieces={layout[part]} geometry={resources.geometry[part]} material={resources.material[part]}
      animate={quality === "Baixa" ? 0 : factor} clearSetpieces />)}</>;
}
