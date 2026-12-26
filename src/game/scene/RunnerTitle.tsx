import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Sprite } from "three";
import type { Insignia } from "@/lib/insignias";
import type { SimState } from "../sim/sim";
import type { Phase } from "./GameCanvas";
import { paths } from "@/components/TagDesigner";
import { nameTagTexture } from "./textures";

// One cached texture and one billboard; no React updates or network reads per frame.
export function RunnerTitle({
  item,
  sim,
  phase,
  height,
}: {
  item: Insignia;
  sim: { current: SimState };
  phase: { current: Phase };
  height: number;
}) {
  const sprite = useRef<Sprite>(null);
  const texture = useMemo(() => {
    const result = nameTagTexture(item.name, item.color);
    if (!item.symbol || !item.model || !paths[item.symbol]) return result;
    const ctx = (result.image as HTMLCanvasElement).getContext("2d")!;
    ctx.resetTransform();
    ctx.clearRect(0, 0, 512, 128);
    ctx.beginPath();
    ctx.roundRect(6, 8, 500, 112, item.model === "selo" ? 56 : 14);
    ctx.fillStyle = item.model === "faixa" ? item.color + "cc" : "#0c1024dd";
    ctx.fill();
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 62px system-ui";
    ctx.fillText(item.name, 302, 64, 378);
    ctx.translate(24, 27);
    ctx.scale(3, 3);
    ctx.lineWidth = 1.6;
    const shape = new Path2D(paths[item.symbol]);
    if (item.model === "contorno") ctx.stroke(shape);
    else ctx.fill(shape);
    return result;
  }, [item.name, item.color, item.symbol, item.model]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    if (!sprite.current) return;
    sprite.current.visible =
      !sim.current.dead && (phase.current === "running" || phase.current === "paused");
    sprite.current.position.y = sim.current.slideT > 0 ? 1.65 : height;
  });
  return (
    <sprite
      ref={sprite}
      name="equipped-player-title"
      visible={false}
      position={[0, height, 0]}
      scale={[1.3, 0.24, 1]}
    >
      <spriteMaterial map={texture} transparent depthWrite={false} fog={false} toneMapped={false} />
    </sprite>
  );
}
