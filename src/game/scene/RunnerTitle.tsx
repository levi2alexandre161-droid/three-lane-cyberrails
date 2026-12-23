import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Sprite } from "three";
import type { Insignia } from "@/lib/insignias";
import type { SimState } from "../sim/sim";
import type { Phase } from "./GameCanvas";
import { nameTagTexture } from "./textures";

// One cached texture and one billboard; no React updates or network reads per frame.
export function RunnerTitle({ item, sim, phase, height }: {
  item: Insignia;
  sim: { current: SimState };
  phase: { current: Phase };
  height: number;
}) {
  const sprite = useRef<Sprite>(null);
  const texture = useMemo(() => nameTagTexture(item.name, item.color), [item.name, item.color]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    if (!sprite.current) return;
    sprite.current.visible = !sim.current.dead && (phase.current === "running" || phase.current === "paused");
    sprite.current.position.y = sim.current.slideT > 0 ? 1.65 : height;
  });
  return <sprite ref={sprite} name="equipped-player-title" visible={false} position={[0, height, 0]} scale={[1.3, 0.24, 1]}>
    <spriteMaterial map={texture} transparent depthWrite={false} fog={false} toneMapped={false} />
  </sprite>;
}