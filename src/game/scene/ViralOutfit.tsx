import type { SkinDef } from "../skins";

type V3 = [number, number, number];
const box = (position: V3, size: V3, color: string, key?: number) => (
  <mesh key={key ?? position.join("/")} position={position}>
    <boxGeometry args={size} /><meshStandardMaterial color={color} />
  </mesh>
);
const ball = (position: V3, radius: number, color: string, scale: V3 = [1, 1, 1]) => (
  <mesh position={position} scale={scale}><sphereGeometry args={[radius, 12, 8]} /><meshStandardMaterial color={color} /></mesh>
);
const cylinder = (position: V3, radius: number, bottom: number, height: number, color: string, rotation: V3 = [0, 0, 0]) => (
  <mesh position={position} rotation={rotation}><cylinderGeometry args={[radius, bottom, height, 12]} /><meshStandardMaterial color={color} /></mesh>
);
const teeth = Array.from({ length: 6 }, (_, i) => i);
function Blade({ length, position, rotate = 0 }: { length: number; position: V3; rotate?: number }) {
  return <group position={position} rotation-x={rotate}>
    {box([0, 0, -length / 2], [0.056, 0.083, length], "#8795a4")}
    {teeth.map(i => <mesh key={i} position={[0, 0.045, -length * (i + 0.5) / teeth.length]} rotation-z={Math.PI / 4}>
      <boxGeometry args={[0.035, 0.033, 0.026]} /><meshBasicMaterial color="#e4ebef" />
    </mesh>)}
  </group>;
}

export function ViralOutfit({ skin, part, side = 1 }: { skin: SkinDef; part: "body" | "arm" | "leg"; side?: number }) {
  const id = skin.id;
  if (part === "arm") {
    if (id === "tung-tung-sahur" && side === 1)
      return cylinder([0.03, -0.46, -0.19], 0.02, 0.043, 0.48, "#935128", [Math.PI * 0.62, 0, 0]);
    if (id === "chainsaw-man") return <Blade position={[0, -0.3, -0.15]} length={0.35} rotate={-0.62} />;
    if (id === "ben-10" && side === -1) return <>
      {box([0, -0.4, 0], [0.249, 0.065, 0.265], "#16191b")}
      <mesh position={[-0.128, -0.4, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.067, 0.067, 0.028, 12]} />
        <meshStandardMaterial color="#96ff57" emissive="#46bd17" emissiveIntensity={0.7} />
      </mesh>
    </>;
    if (id === "skibidi-toilet") return ball([0, -0.3, 0], 0.11, "#87959e");
    return null;
  }
  if (part === "leg") {
    if (id === "baiacu-reef") return box([0, -0.747, -0.24], [0.285, 0.065, 0.33], "#fc912d");
    if (id === "chainsaw-man") return box([0, -0.72, -0.27], [0.23, 0.095, 0.05], "#da263e");
    if (id === "skibidi-toilet") return box([0, -0.39, -0.15], [0.17, 0.12, 0.045], "#899baa");
    return null;
  }
  switch (id) {
    case "tung-tung-sahur": return <>
      {cylinder([0, 1.17, 0], 0.32, 0.32, 0.65, skin.body)}
      {cylinder([0, 1.7, 0], 0.235, 0.235, 0.43, skin.head)}
      {[-0.17, -0.09, 0.09, 0.17].map((x, i) => box([x, 1.16, -0.3], [0.014, 0.43 - 0.08 * (i % 2), 0.009], "#844623", i))}
      {[-0.084, 0.084].map(x => <group key={x}>{ball([x, 1.75, -0.219], 0.061, "#fff4d9")}
        {ball([x, 1.745, -0.271], 0.028, "#301c16")}</group>)}
      {ball([0, 1.69, -0.25], 0.061, "#ba7339", [0.75, 0.9, 1.65])}
      {ball([0, 1.602, -0.219], 0.09, "#60321f", [1, 0.27, 0.2])}
    </>;
    case "skibidi-toilet": return <>
      {ball([0, 1.19, -0.045], 0.34, "#fbfdff", [1, 0.83, 1])}
      {box([0, 1.25, 0.21], [0.42, 0.48, 0.18], "#f7f9ff")}
      {ball([0, 1.68, 0.18], 0.29, "#e7eff7", [0.9, 1.14, 0.18])}
      <mesh position={[0, 1.42, -0.07]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.24, 0.052, 6, 20]} /><meshStandardMaterial color="#fffefa" roughness={0.14} />
      </mesh>
    </>;
    case "baiacu-reef": return <>
      {ball([0, 1.71, 0], 0.245, "#4bc1e9", [1.14, 0.96, 1])}
      {teeth.map(i => {
        const angle = i * Math.PI / 3;
        return <mesh key={i} position={[Math.cos(angle) * 0.252, 1.75, Math.sin(angle) * 0.238]} rotation={[Math.sin(angle) * 1.2, 0, -Math.cos(angle) * 1.2]}>
          <coneGeometry args={[0.045, 0.1, 5]} /><meshStandardMaterial color="#267eae" />
        </mesh>;
      })}
      {[-0.093, 0.093].map(x => <group key={x}>
        {ball([x, 1.72, -0.225], 0.054, "#efffff")}
        {ball([x, 1.72, -0.266], 0.025, "#193048")}
        {box([x, 1.88, -0.195], [0.16, 0.078, 0.045], "#102c51")}
        {box([x, 1.88, -0.221], [0.126, 0.043, 0.018], "#71e3df")}
      </group>)}
      <mesh position={[0, 1.17, 0.27]}><cylinderGeometry args={[0.18, 0.18, 0.39, 14]} />
        <meshStandardMaterial color="#67dfff" transparent opacity={0.46} depthWrite={false} />
      </mesh>
      {ball([0, 1.23, 0.29], 0.105, "#fb70bd", [1, 0.58, 1])}
      {[-0.06, 0, 0.06].map((x, i) => box([x, 1.14, 0.3], [0.019, 0.11, 0.022], "#ff9ad5", i))}
    </>;
    case "chainsaw-man": return <>
      {box([0, 1.76, 0], [0.44, 0.31, 0.39], "#f17638")}
      {box([0, 1.67, -0.196], [0.36, 0.08, 0.035], "#29262b")}
      {teeth.map(i => box([(i - 2.5) * 0.05, 1.66, -0.219], [0.029, 0.033, 0.022], "#e1e3d9", i))}
      <Blade length={0.44} position={[0, 1.84, -0.13]} />
      {box([0, 1.24, -0.173], [0.055, 0.3, 0.023], "#18181c")}
    </>;
    default: return <>
      {box([0, 1.15, -0.169], [0.112, 0.6, 0.02], "#202220")}
      {box([0, 1.15, 0.169], [0.112, 0.6, 0.02], "#202220")}
      {[-0.16, -0.08, 0, 0.08, 0.16].map((x, i) => box([x, 1.9 + 0.015 * (i % 2), -0.03], [0.09, 0.16, 0.32], i % 2 ? "#604126" : "#472c1d", i))}
      {[-0.08, 0.08].map(x => <group key={x}>{ball([x, 1.733, -0.209], 0.024, "#76b646")}</group>)}
    </>;
  }
}
