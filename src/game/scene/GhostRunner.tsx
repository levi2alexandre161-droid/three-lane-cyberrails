import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, Mesh, MeshBasicMaterial, type Material } from "three";
import type { GhostState } from "../online/types";
import type { SimState } from "../sim/sim";
import { LANES } from "../sim/sim";
import { Character, type Motion } from "./Character";
import { RunnerTitle } from "./RunnerTitle";
import type { Insignia } from "@/lib/insignias";
import type { Phase } from "./GameCanvas";

export function GhostRunner({ state, sim, skin, title, phase, ai = false }: { state: { current: GhostState | null }; sim: { current: SimState }; skin: string; title: Insignia | null; ai?: boolean; phase: { current: Phase } }) {
  const root = useRef<Group>(null);
  const motion = useRef<Motion>({ mode: "run", speed: 14 });
  useEffect(() => {
    const originals = new Map<Mesh, Material | Material[]>();
    const hologram = new MeshBasicMaterial({ color: "#66eeff", transparent: true, opacity: ai ? 0.72 : 0.38, depthWrite: false, toneMapped: false });
    root.current?.traverse((object) => {
      if (object instanceof Mesh) { originals.set(object, object.material); object.material = hologram; }
    });
    return () => { originals.forEach((material, mesh) => { mesh.material = material; }); hologram.dispose(); };
  }, [skin, ai]);
  useFrame((_, delta) => {
    const ghost = state.current;
    const group = root.current;
    if (!group) return;
    group.visible = !!ghost;
    if (!ghost) return;
    const ease = 1 - Math.exp(-12 * Math.min(delta, 0.05));
    const lateral = (ghost.x ?? LANES[ghost.lane] ?? 0) - group.position.x;
    group.position.x += lateral * ease;
    group.position.y += (ghost.y - group.position.y) * ease;
    const z = Math.max(-35, Math.min(12, sim.current.distance - ghost.distance - (ai ? 1.75 : 0.5)));
    group.position.z += (z - group.position.z) * ease;
    motion.current.mode = ghost.mode;
    motion.current.speed = ghost.speed ?? sim.current.speed;
    if (ai) motion.current.lean = Math.max(-0.2, Math.min(0.2, -lateral * 0.19));
    if (ghost.roll !== undefined) motion.current.roll = ghost.roll;
  });
  return <group ref={root} visible={false}><Character key={skin} skinId={skin} motion={motion} />
    {title && <RunnerTitle item={title} sim={sim} phase={phase} height={2.64} />}
  </group>;
}
