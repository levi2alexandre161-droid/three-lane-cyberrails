import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Shape, type Group } from "three";
import { BOARDS, type BoardId } from "../runner-style";
import { hoverboardDeckTexture } from "./textures";

export function RocketModel({ flying = false }: { flying?: boolean }) {
  const exhaust = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (exhaust.current) exhaust.current.scale.y = 1 + Math.sin(clock.elapsedTime * 21) * 0.12;
  });
  return <group rotation-z={flying ? 0 : -0.28}>
    <mesh>
      <cylinderGeometry args={[0.14, 0.095, 0.54, 8]} />
      <meshStandardMaterial color="#244762" metalness={0.6} roughness={0.35} />
    </mesh>
    <mesh position-y={0.36}>
      <coneGeometry args={[0.14, 0.2, 8]} />
      <meshBasicMaterial color="#58effd" />
    </mesh>
    <mesh position-y={-0.19}>
      <cylinderGeometry args={[0.135, 0.1, 0.075, 8]} />
      <meshBasicMaterial color="#ffa453" />
    </mesh>
    {[-1, 1].map(side => <mesh key={side} position={[side * 0.12, -0.16, 0]} rotation-z={side * -0.48}>
      <boxGeometry args={[0.09, 0.26, 0.12]} />
      <meshStandardMaterial color="#6259c7" />
    </mesh>)}
    {flying && <group ref={exhaust} position-y={-0.22}>
      <mesh position-y={-0.36} rotation-z={Math.PI}>
        <coneGeometry args={[0.115, 0.72, 8]} />
        <meshBasicMaterial color="#ff822f" transparent opacity={0.84} depthWrite={false} />
      </mesh>
      <mesh position-y={-0.18} rotation-z={Math.PI}>
        <coneGeometry args={[0.084, 0.36, 8]} />
        <meshBasicMaterial color="#fff1a9" />
      </mesh>
    </group>}
  </group>;
}

export function RocketHarness() {
  return <group>
    <group position={[0, 2.52, -0.5]} scale={1.2} rotation-x={-0.18}>
      <RocketModel flying />
    </group>
    <mesh position={[0, 2.47, -0.25]} rotation-x={0.11}>
      <boxGeometry args={[0.22, 0.13, 0.64]} />
      <meshStandardMaterial color="#39556d" metalness={0.52} roughness={0.48} />
    </mesh>
    <mesh position={[0, 2.49, 0.03]} rotation-z={Math.PI / 2}>
      <cylinderGeometry args={[0.06, 0.06, 1.02, 8]} />
      <meshStandardMaterial color="#607990" metalness={0.55} roughness={0.42} />
    </mesh>
    {[-1, 1].map(side => <group key={side} position={[side * 0.42, 2.22, 0.11]}>
      <mesh position-y={0.08} rotation-x={-0.18}>
        <boxGeometry args={[0.085, 0.45, 0.092]} />
        <meshStandardMaterial color="#63778a" metalness={0.55} roughness={0.4} />
      </mesh>
      <mesh position-y={-0.18} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.06, 0.06, 0.24, 10]} />
        <meshStandardMaterial color="#e2ac78" roughness={0.53} />
      </mesh>
    </group>)}
  </group>;
}

const boardDeck = new Shape();
boardDeck.moveTo(-0.42, 0);
boardDeck.lineTo(-0.42, -0.48);
boardDeck.quadraticCurveTo(-0.39, -0.88, 0, -1.04);
boardDeck.quadraticCurveTo(0.39, -0.88, 0.42, -0.48);
boardDeck.lineTo(0.42, 0.56);
boardDeck.quadraticCurveTo(0.42, 0.94, 0, 0.96);
boardDeck.quadraticCurveTo(-0.42, 0.94, -0.42, 0.56);
boardDeck.closePath();

export function HoverboardModel({ id = "classic", effects = true }: { id?: BoardId; effects?: boolean }) {
  const style = BOARDS[id];
  const lights = useRef<Group>(null);
  const deck = useMemo(() => hoverboardDeckTexture(style.deck, style.shell, style.glow, style.insignia), [style]);
  useFrame(({ clock }) => {
    if (lights.current) lights.current.scale.z = 1 + Math.sin(clock.elapsedTime * 4) * 0.16;
  });
  useEffect(() => () => deck.dispose(), [deck]);
  return <group position-y={0.014} scale={[style.width,1,style.length]}>
    <mesh rotation-x={-Math.PI / 2}>
      <extrudeGeometry args={[boardDeck, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.012,
        bevelSize: 0.035, bevelSegments: 1, curveSegments: 7 }]} />
      <meshStandardMaterial attach="material-0" map={deck} roughness={0.72} emissive="#315667" emissiveIntensity={0.16} />
      <meshStandardMaterial attach="material-1" color={style.shell} metalness={0.33} roughness={0.46} />
    </mesh>
    {[-1, 1].map(side => <mesh key={side} position={[side * 0.4, 0.068, 0]}>
      <boxGeometry args={[0.042, 0.07, 1.22]} />
      <meshBasicMaterial color={style.glow} />
    </mesh>)}
    {[-0.53, 0.53].map(z => <group key={z} position={[0, 0.11, z]}>
      <mesh><boxGeometry args={[0.61, 0.014, 0.34]} /><meshStandardMaterial color="#272538" roughness={0.9} /></mesh>
      <mesh position-z={0.12}><boxGeometry args={[0.49, 0.017, 0.032]} /><meshBasicMaterial color="#e4ba7e" /></mesh>
    </group>)}
    {effects && id!=="classic" && <group ref={lights}>{[-1,1].map(side=>
      <mesh key={side} position={[side*.36,.013,.61]}>
        <boxGeometry args={[.12,.02,.56]} />
        <meshBasicMaterial color={style.glow} transparent opacity={.48} depthWrite={false} toneMapped={false} />
      </mesh>)}</group>}
  </group>;
}
