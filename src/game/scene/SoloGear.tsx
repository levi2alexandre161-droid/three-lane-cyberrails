export function RocketModel({ flying = false }: { flying?: boolean }) {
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
    {flying && <mesh position-y={-0.62} rotation-z={Math.PI}>
      <coneGeometry args={[0.11, 0.64, 8]} />
      <meshBasicMaterial color="#fb9b35" transparent opacity={0.78} />
    </mesh>}
  </group>;
}

export function HoverboardModel() {
  return <group position-y={0.035}>
    <mesh>
      <boxGeometry args={[0.61, 0.075, 1.36]} />
      <meshStandardMaterial color="#321854" metalness={0.55} roughness={0.37} />
    </mesh>
    {[-1, 1].map(side => <mesh key={side} position={[side * 0.27, -0.015, 0]}>
      <boxGeometry args={[0.085, 0.07, 1.3]} />
      <meshBasicMaterial color="#51ffe0" />
    </mesh>)}
    <mesh position={[0, 0.075, -0.65]} rotation-x={-0.3}>
      <boxGeometry args={[0.53, 0.09, 0.23]} />
      <meshBasicMaterial color="#ae79fc" />
    </mesh>
  </group>;
}
