import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, DoubleSide, PlaneGeometry, Shape, SRGBColorSpace, type Group } from "three";
import { CHRISTMAS_CAPES } from "../christmas";
import type { Motion } from "./Character";

const GOLD = "#edb747";
const WOOL = "#fff0db";
const RED = "#a51730";
const GREEN = "#295331";
const BLACK = "#171623";
const box = (at: [number, number, number], size: [number, number, number], color: string, key?: number) => (
  <mesh {...(key === undefined ? {} : { key })} position={at}><boxGeometry args={size} /><meshStandardMaterial color={color} /></mesh>
);
const orb = (at: [number, number, number], radius: number, color: string) => (
  <mesh position={at}><sphereGeometry args={[radius, 8, 6]} /><meshStandardMaterial color={color} /></mesh>
);
const ring = (at: [number, number, number], radius: number, color: string) => (
  <mesh position={at} rotation-x={Math.PI / 2}><torusGeometry args={[radius, 0.024, 5, 14]} /><meshStandardMaterial color={color} /></mesh>
);
const star = new Shape();
for (let i = 0; i < 10; i++) {
  const angle = Math.PI / 2 + i * Math.PI / 5;
  const r = i % 2 ? 0.45 : 1;
  if (i === 0) star.moveTo(r * Math.cos(angle), r * Math.sin(angle));
  else star.lineTo(r * Math.cos(angle), r * Math.sin(angle));
}
star.closePath();
const emblem = (at: [number, number, number], size: number, color = GOLD) => (
  <mesh position={at} scale={size}><shapeGeometry args={[star]} /><meshBasicMaterial color={color} side={DoubleSide} /></mesh>
);

export function ChristmasOutfit({ id, coverBack }: { id: string; coverBack: boolean }) {
  const frost = id === "frosty", elf = id === "elfo", drip = id === "noel-drip";
  const cyber = id === "cyber-noel", royal = id === "astro-rei";
  return <>
    {(frost || elf || drip) && <>
      <mesh position={[0, 1.99, 0]}>
        <cylinderGeometry args={[frost ? 0.16 : 0.03, 0.22, 0.27, 12]} />
        <meshStandardMaterial color={frost ? BLACK : elf ? GREEN : RED} />
      </mesh>
      {ring([0, 1.86, 0], frost ? 0.25 : 0.21, frost ? BLACK : elf ? GOLD : WOOL)}
      {orb([0.14, 2.12, 0], frost ? 0.037 : 0.047, elf ? GOLD : frost ? RED : WOOL)}
    </>}
    {frost && <>
      {ring([0, 1.49, 0], 0.24, RED)}
      {box([0.14, 1.28, -0.18], [0.11, 0.3, 0.06], RED)}
      {orb([0, 1.67, -0.226], 0.055, "#e7852c")}
      {[1.36, 1.21, 1.06].map(y => <group key={y}>{orb([0, y, -0.18], 0.03, BLACK)}</group>)}
    </>}
    {elf && <>
      {[-1, 1].map(side => <mesh key={side} position={[side * 0.227, 1.7, 0]} rotation-z={-side * 1.1}>
        <coneGeometry args={[0.052, 0.13, 5]} /><meshStandardMaterial color="#e8a971" />
      </mesh>)}
      {box([0, 1.05, 0], [0.46, 0.08, 0.34], "#513024")}
      {box([0, 1.05, -0.18], [0.095, 0.075, 0.016], GOLD)}
      {emblem([0, 1.41, -0.17], 0.073)}
    </>}
    {drip && <>
      {box([0, 1.72, -0.22], [0.34, 0.075, 0.04], "#211623")}
      {ring([0, 1.43, 0], 0.19, GOLD)}
      {orb([0, 1.35, -0.19], 0.055, GOLD)}
    </>}
    {cyber && <>
      {box([0, 1.72, -0.23], [0.36, 0.108, 0.06], BLACK)}
      {["#f147ff", "#ef55aa", "#ffbb33", "#acff3e", "#36ffce", "#44aaff"].map((color, i) =>
        box([-0.13 + i * 0.05, 1.713, -0.264], [0.035, 0.035 + 0.012 * (i % 3), 0.009], color, i))}
      {orb([-0.23, 1.73, 0], 0.082, "#17eafb")}
      {orb([0.23, 1.73, 0], 0.082, "#17eafb")}
      {[-0.15, -0.075, 0, 0.075, 0.15].map((x, i) => box([x, 1.92, 0], [0.07, 0.13, 0.28], i % 2 ? "#a9f33b" : BLACK, i))}
      {["#ef5dff", "#e94444", "#e5df41", "#46ec76", "#54efff"].map((color, i) =>
        box([-0.18 + i * 0.09, 1.19 + 0.05 * (i % 2), -0.18], [0.046, 0.05, 0.028], color, i))}
    </>}
    {royal && <>
      {[-0.16, -0.08, 0, 0.08, 0.16].map((x, i) => box([x, 1.89, -0.035], [0.06, 0.13 + (i % 2) * 0.045, 0.31], "#e9d3a9", i))}
      {ring([0, 1.97, 0], 0.205, GOLD)}
      {[-0.15, 0, 0.15].map(x => <group key={x}>{emblem([x, 2.06, -0.12], x === 0 ? 0.09 : 0.06)}</group>)}
      {box([-0.25, 1.44, 0], [0.13, 0.065, 0.29], GOLD)}
      {box([0.25, 1.44, 0], [0.13, 0.065, 0.29], GOLD)}
      {emblem([0, 1.36, -0.18], 0.075)}
    </>}
    {!coverBack && <group>
      {frost && [-0.12, -0.04, 0.04, 0.12].map((x, i) =>
        box([x, 1.18, 0.25], [0.065, 0.52 + (i % 2) * 0.06, 0.095], "#85522d", i))}
      {frost && box([0, 1.14, 0.31], [0.31, 0.049, 0.045], RED)}
      {elf && <>
        {box([0, 1.18, 0.24], [0.31, 0.33, 0.18], "#68422a")}
        {orb([0.105, 1.39, 0.28], 0.076, "#bd8a55")}
        {orb([0.05, 1.44, 0.28], 0.032, "#bd8a55")}
        {orb([0.157, 1.44, 0.28], 0.032, "#bd8a55")}
        {box([-0.093, 1.38, 0.28], [0.13, 0.075, 0.1], RED)}
        {box([-0.132, 1.43, 0.28], [0.04, 0.05, 0.045], GOLD)}
      </>}
      {drip && <>
        {orb([0, 1.17, 0.26], 0.21, RED)}
        {box([0, 1.34, 0.28], [0.25, 0.045, 0.16], GOLD)}
        {box([-0.06, 1.42, 0.27], [0.12, 0.13, 0.11], GREEN)}
        {box([0.08, 1.39, 0.3], [0.109, 0.1, 0.11], "#eeb249")}
      </>}
      {cyber && [0, 1, 2].map(i => <mesh key={i} position={[0, 1.08 + 0.15 * i, 0.26]}>
        <coneGeometry args={[0.22 - 0.05 * i, 0.31, 7]} />
        <meshStandardMaterial color="#17bb68" emissive="#0d9a57" emissiveIntensity={0.65} />
      </mesh>)}
      {cyber && emblem([0, 1.57, 0.27], 0.072)}
      {royal && emblem([0, 1.21, 0.183], 0.22)}
    </group>}
  </>;
}

function capeTexture(cape: (typeof CHRISTMAS_CAPES)[number]) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 0, 128, 0);
  bg.addColorStop(0, cape.color);
  bg.addColorStop(0.45, "#10142c");
  bg.addColorStop(1, cape.color);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 192);
  ctx.strokeStyle = cape.id === "glacial" ? "#7de7ff" : GOLD;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 120, 184);
  if (cape.id === "glacial") {
    ctx.strokeStyle = "#48e7df";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(9, 154);
    ctx.bezierCurveTo(66, 90, 140, 154, 109, 68);
    ctx.stroke();
  }
  ctx.font = "55px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = cape.id === "glacial" ? "#d7f7ff" : "#ffe6a5";
  ctx.fillText(cape.icon, 64, 101);
  ctx.font = "20px sans-serif";
  ctx.fillText(cape.id === "real" ? "▲ ▲ ▲ ▲" : cape.id === "glacial" ? "◇ ◇ ◇ ◇" : "●  ●  ●", 64, 160);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function HolidayCape({ id, motion, effects = 1 }: { id: string; motion: { current: Motion }; effects?: number }) {
  const cape = CHRISTMAS_CAPES.find(item => item.id === id);
  const texture = useMemo(() => cape ? capeTexture(cape) : null, [cape]);
  useEffect(() => () => texture?.dispose(), [texture]);
  const cloth = useMemo(() => {
    const geometry = new PlaneGeometry(1, 1, 8, 8);
    const position = geometry.attributes["position"]!;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const down = 0.5 - position.getY(i);
      const hem = id === "glacial" ? Math.cos(x * Math.PI * 8) * 0.025 : 0.035 * Math.cos(x * Math.PI);
      position.setXYZ(i, x * (0.42 + 0.25 * down), -0.83 * down - hem * down ** 4,
        0.016 + 0.032 * Math.cos(x * Math.PI * 7) * down + 0.07 * down);
    }
    geometry.computeVertexNormals();
    return geometry;
  }, [id]);
  useEffect(() => () => cloth.dispose(), [cloth]);
  const pivot = useRef<Group>(null);
  useFrame((state, dt) => {
    if (!pivot.current) return;
    const active = motion.current.mode !== "idle";
    const angle = motion.current.mode === "slide" ? -0.48 : active ? -0.25 : -0.06;
    const wave = active ? Math.sin(state.clock.elapsedTime * 8) * effects * 0.07 : 0;
    pivot.current.rotation.x += (angle + wave - pivot.current.rotation.x) * Math.min(dt * 10, 1);
  });
  if (!cape || !texture) return null;
  return <group position={[0, 1.43, 0.3]} ref={pivot}>
    <mesh geometry={cloth}>
      <meshStandardMaterial map={texture} side={DoubleSide} roughness={0.94} />
    </mesh>
    {box([0, -0.012, 0.026], [0.54, 0.07, 0.06], cape.id === "real" ? WOOL : cape.color)}
    {orb([-0.21, 0, 0.038], 0.039, cape.id === "glacial" ? "#c7f4ff" : GOLD)}
    {orb([0.21, 0, 0.038], 0.039, cape.id === "glacial" ? "#c7f4ff" : GOLD)}
  </group>;
}
