import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, Color, MeshBasicMaterial, MeshLambertMaterial, type Group } from "three";
import type { SimState } from "../sim/sim";

// Camera lift is capped at 7.5 units above a 4.9-unit portrait rig.
export const METRO_CEILING = 16;
const LENGTH = 280;
const CENTER = 30 - LENGTH / 2;

export function MetroArchitecture({ sim, factor }: { sim: { current: SimState }; factor: number }) {
  const sections = useRef<Group>(null);
  const box = useMemo(() => new BoxGeometry(), []);
  const cool = useMemo(() => new Color("#9ee9ff"), []);
  const signal = useMemo(() => new Color("#ffc37d"), []);
  const materials = useMemo(
    () => ({
      steel: new MeshLambertMaterial({ color: "#1c2b3b" }),
      tiles: new MeshLambertMaterial({ color: "#43566e" }),
      white: new MeshBasicMaterial({ color: "#9ee9ff" }),
      amber: new MeshBasicMaterial({ color: "#ffbd57" }),
      sign: new MeshBasicMaterial({ color: "#005477" }),
    }),
    [],
  );
  useEffect(
    () => () => {
      box.dispose();
      Object.values(materials).forEach((material) => material.dispose());
    },
    [box, materials],
  );
  useFrame(() => {
    const children = sections.current?.children;
    if (!children) return;
    for (let i = 0; i < children.length; i++)
      children[i]!.position.z = ((i * 28 + sim.current.distance) % LENGTH) + 30 - LENGTH;
    const pulse = 0.22 * factor * (0.5 + 0.5 * Math.sin(sim.current.distance / 29));
    materials.white.color.lerpColors(cool, signal, pulse);
  });
  return (
    <group>
      <mesh
        geometry={box}
        material={materials.steel}
        position={[0, METRO_CEILING + 0.4, CENTER]}
        scale={[25, 0.8, LENGTH]}
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            geometry={box}
            material={materials.tiles}
            position={[side * 10.2, 7.8, CENTER]}
            scale={[1, 16, LENGTH]}
          />
          <mesh
            geometry={box}
            material={materials.steel}
            position={[side * 8, 0.32, CENTER]}
            scale={[4.4, 0.64, LENGTH]}
          />
          <mesh
            geometry={box}
            material={materials.amber}
            position={[side * 5.85, 0.66, CENTER]}
            scale={[0.13, 0.04, LENGTH]}
          />
          <mesh
            geometry={box}
            material={materials.white}
            position={[side * 9.67, 5.5, CENTER]}
            scale={[0.06, 0.1, LENGTH]}
          />
        </group>
      ))}
      <group ref={sections}>
        {Array.from({ length: 10 }, (_, index) => (
          <group key={index}>
            <mesh
              geometry={box}
              material={materials.steel}
              position={[0, 14.3, 0]}
              scale={[20, 0.48, 0.66]}
            />
            <mesh
              geometry={box}
              material={materials.white}
              position={[0, 14, 0]}
              scale={[11, 0.1, 0.23]}
            />
            {[-1, 1].map((side) => (
              <group key={side}>
                <mesh
                  geometry={box}
                  material={materials.steel}
                  position={[side * 8.7, 7, 0]}
                  scale={[0.7, 14, 0.78]}
                />
                <mesh
                  geometry={box}
                  material={materials.sign}
                  position={[side * 7.3, 4.1, 0]}
                  scale={[2.8, 0.64, 0.1]}
                />
                <mesh
                  geometry={box}
                  material={materials.white}
                  position={[side * 7.3, 4.12, 0.062]}
                  scale={[2.2, 0.09, 0.025]}
                />
              </group>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}
