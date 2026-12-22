import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { jacketTexture } from "./textures";

const gold = "#ffca60",
  silver = "#d7e3f7",
  black = "#10101a",
  blue = "#228fff";
type Piece = "arm" | "leg" | "body";

// Bake rigid details into one draw per moving limb, once when the outfit changes.
function details(id: string, part: Piece, side: number) {
  const frost = id === "frost",
    apex = id === "apex07",
    dragon = id === "ryujin",
    jersey = id === "dona19vip";
  const trim = frost ? "#eafaff" : apex ? silver : gold;
  const pieces: BufferGeometry[] = [];
  function add(shape: BufferGeometry, color: string, x: number, y: number, z: number) {
    const rgb = new Color(color);
    const colors = new Float32BufferAttribute(
      new Float32Array(shape.getAttribute("position").count * 3),
      3,
    );
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    shape.setAttribute("color", colors);
    pieces.push(shape.translate(x, y, z));
  }
  function box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
  ) {
    add(new BoxGeometry(w, h, d).rotateZ(tilt), color, x, y, z);
  }
  function oval(color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    add(new SphereGeometry(1, 10, 7).scale(w, h, d), color, x, y, z);
  }
  function ring(
    color: string,
    x: number,
    y: number,
    z: number,
    radius: number,
    tube: number,
    tilt = 0,
  ) {
    add(new TorusGeometry(radius, tube, 5, 16).rotateX(tilt), color, x, y, z);
  }
  if (part === "leg") {
    const cloth = frost ? "#225690" : dragon ? "#28173e" : "#262633";
    box(cloth, side * 0.14, -0.34, 0, 0.042, 0.21, 0.24);
    box(apex ? "#f02b38" : trim, side * 0.14, -0.26, 0, 0.05, 0.026, 0.24);
    if (apex) {
      for (let i = 0; i < 6; i++)
        ring(silver, side * 0.145, -0.11 - 0.022 * i, -0.11 + 0.024 * i, 0.021, 0.006, i % 2);
    }
    if (frost) box("#abcfff", side * 0.085, -0.22, -0.153, 0.04, 0.35, 0.014, side * 0.2);
    if (dragon) box("#21172f", 0, -0.39, 0, 0.298, 0.47, 0.31);
    box(dragon ? black : trim, 0, -0.715, 0.142, 0.22, 0.036, 0.014);
  } else if (part === "arm") {
    box(trim, 0, -0.327, 0, 0.254, 0.028, 0.278);
    if (apex) {
      box(black, 0, -0.424, 0, 0.245, 0.136, 0.27);
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 2; j++)
          box(
            (i + j) % 2 ? black : "#fff",
            0.127 * side,
            0.028 - i * 0.052,
            (j - 0.5) * 0.052,
            0.012,
            0.052,
            0.052,
          );
    } else if (dragon) {
      for (const z of [-0.137, 0.137])
        for (const i of [-1, 0, 1]) {
          oval(gold, 0.059 * i, -0.19 - Math.abs(i) * 0.032, z, 0.056, 0.05, 0.008);
          oval("#873bc9", 0.059 * i, -0.19 - Math.abs(i) * 0.032, z * 1.04, 0.05, 0.044, 0.008);
        }
    } else if (frost) {
      for (let i = 0; i < 3; i++) box(trim, 0, -0.15, 0, 0.018, 0.16, 0.28, (i * Math.PI) / 3);
      box("#4987c7", 0, -0.37, 0, 0.25, 0.077, 0.27);
    } else box(black, 0, -0.137, 0, 0.09, 0.41, 0.276);
  } else {
    // Accessories stay inside the existing spiky hair and shoulder envelope.
    const eyeY = frost ? 1.868 : 1.706;
    for (const d of [-1, 1]) {
      if (dragon) {
        ring(gold, d * 0.094, eyeY, -0.224, 0.076, 0.01);
        oval("#481d75", d * 0.094, eyeY, -0.223, 0.073, 0.073, 0.018);
        box(gold, d * 0.086, 0.87, -0.185, 0.019, 0.16, 0.018, d * 0.19);
      } else {
        box(jersey ? "#ffffff" : silver, d * 0.096, eyeY, -0.219, 0.197, 0.114, 0.04, d * 0.07);
        box(
          apex ? "#ce1231" : frost ? "#03b8ff" : black,
          d * 0.096,
          eyeY,
          -0.245,
          0.164,
          0.086,
          0.022,
          d * 0.07,
        );
      }
      box(frost ? "#b1ffff" : "#ffffff", d * 0.11, eyeY + 0.018, -0.26, 0.014, 0.045, 0.004, -0.38);
      if (frost || jersey) {
        oval(frost ? blue : black, d * 0.235, 1.71, 0, 0.065, 0.114, 0.109);
        if (frost)
          for (let i = 0; i < 3; i++)
            add(
              new BoxGeometry(0.014, 0.14, 0.014).rotateX((i * Math.PI) / 3),
              "#b6ffff",
              d * 0.3,
              1.71,
              0,
            );
      }
    }
    if (jersey || frost) {
      add(new TorusGeometry(0.263, 0.02, 5, 16, Math.PI), frost ? blue : black, 0, 1.74, 0);
    }
    if (jersey) {
      box(black, 0.197, 1.633, -0.144, 0.026, 0.028, 0.29);
      oval(black, 0.17, 1.63, -0.279, 0.056, 0.034, 0.032);
    } else if (dragon) {
      oval("#421463", 0, 2.105, 0.018, 0.126, 0.097, 0.113);
      ring(gold, 0, 2.058, 0, 0.114, 0.014, Math.PI / 2);
      ring(gold, -0.222, 1.558, 0, 0.046, 0.011);
      box(gold, 0, eyeY, -0.22, 0.05, 0.017, 0.017);
      box("#8129bb", 0, 1.268, -0.202, 0.072, 0.072, 0.055, Math.PI / 4);
    } else if (apex) {
      for (let i = 0; i < 9; i++) {
        const a = (i * 2 * Math.PI) / 9;
        add(
          new ConeGeometry(0.045, 0.192, 5)
            .rotateX(Math.sin(a) * 0.75)
            .rotateZ(-Math.cos(a) * 0.75),
          "#cc102b",
          0.219 * Math.cos(a),
          1.965,
          0.219 * Math.sin(a),
        );
      }
      ring(silver, 0, 1.425, -0.05, 0.192, 0.009, 1.05);
    } else {
      for (const d of [-1, 1]) {
        for (let i = 0; i < 4; i++)
          box("#f4fbff", d * 0.221, 1.383 - i * 0.15, -0.17, 0.154, 0.14, 0.065);
        box("#4386c9", d * 0.169, 1.39, 0.164, 0.066, 0.178, 0.055, d * 0.3);
      }
      box("#e5f6ff", 0, 1.15, 0.241, 0.422, 0.48, 0.16);
      box("#1e68b0", 0, 1.15, 0.28, 0.37, 0.427, 0.127);
      box("#5198d6", 0, 1.03, 0.35, 0.31, 0.17, 0.04);
      for (let i = 0; i < 3; i++)
        box("#e0ffff", 0, 1.235, 0.352, 0.02, 0.161, 0.016, (i * Math.PI) / 3);
      ring(silver, 0.208, 1.21, 0.335, 0.05, 0.01);
      oval("#fff", 0.208, 1.017, 0.35, 0.066, 0.085, 0.05);
      oval("#fff", 0.208, 1.104, 0.35, 0.08, 0.067, 0.062);
      for (const d of [-1, 1]) {
        oval("#fff", 0.208 + d * 0.054, 1.156, 0.35, 0.032, 0.03, 0.03);
        oval(black, 0.208 + d * 0.03, 1.106, 0.411, 0.01, 0.011, 0.01);
      }
      oval(black, 0.208, 1.079, 0.414, 0.015, 0.01, 0.009);
    }
    ring(trim, 0, 1.394, -0.045, 0.196, jersey || dragon ? 0.022 : 0.011, 1.05);
  }
  const geometry = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  return geometry;
}

export function Outfit({ id, part, side = 0 }: { id: string; part: Piece; side?: number }) {
  const mesh = useMemo(() => details(id, part, side), [id, part, side]);
  const prints = useMemo(
    () => (part === "body" ? [jacketTexture(id, false), jacketTexture(id, true)] : []),
    [part, id],
  );
  useEffect(
    () => () => {
      mesh.dispose();
      prints.forEach((t) => t.dispose());
    },
    [mesh, prints],
  );
  return (
    <>
      <mesh geometry={mesh}>
        <meshStandardMaterial vertexColors roughness={0.46} metalness={0.15} />
      </mesh>
      {prints.map((map, i) => (
        <mesh key={i} position={[0, 1.15, i ? 0.162 : -0.162]} rotation-y={i ? 0 : Math.PI}>
          <planeGeometry args={[0.6, 0.64]} />
          <meshStandardMaterial map={map} roughness={0.66} />
        </mesh>
      ))}
    </>
  );
}
