import { useTexture } from "@react-three/drei";
import { capes, currentCape } from "@/game/cosmetics";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { PreviewBoundary, PreviewScene, previewCamera, previewKey, type PreviewGear } from "./SkinPreview";

export const thumbnailCache = new Map<string, string>();

function Snapshot({ gear, onReady }: { gear: PreviewGear; onReady: (key: string, url: string | null) => void }) {
  const cape = currentCape(gear.cape ?? "");
  useTexture(Object.hasOwn(capes, cape) ? [`/cape-textures/${cape}.webp`] : []);
  const invalidate = useThree(state => state.invalidate);
  const elapsed = useRef(0);
  const finished = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(frame);
  }, [invalidate]);
  useFrame((state, delta) => {
    if (finished.current) return;
    // Warm the real trail emitter while working on just one item at a time.
    elapsed.current += Math.min(delta, 0.05);
    if (elapsed.current < (gear.trail ? 0.52 : 0.07)) {
      state.invalidate();
      return;
    }
    finished.current = true;
    const key = previewKey(gear);
    try {
      state.gl.render(state.scene, state.camera);
      const url = state.gl.domElement.toDataURL("image/png");
      onReady(key, url);
    } catch {
      onReady(key, null);
    }
  }, 1);
  return <PreviewScene gear={gear} still compact />;
}

export function ShopThumbnails({ gear, onReady, onFailure }: {
  gear: PreviewGear | undefined; onReady: (key: string, url: string | null) => void; onFailure: () => void;
}) {
  return <div className="pointer-events-none fixed -left-[1000px] top-0 size-32" aria-hidden="true">
    <PreviewBoundary fallback={null} onFailure={onFailure}>
      <Canvas frameloop="demand" dpr={1} camera={previewCamera} gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}>
        {gear && <Snapshot key={previewKey(gear)} gear={gear} onReady={onReady} />}
      </Canvas>
    </PreviewBoundary>
  </div>;
}
