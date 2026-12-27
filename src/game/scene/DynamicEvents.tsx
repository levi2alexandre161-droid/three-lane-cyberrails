import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, DynamicDrawUsage, Object3D, type InstancedMesh, type MeshBasicMaterial } from "three";
import type { MapRow } from "@/lib/types";
import type { SimState } from "../sim/sim";
import { advanceEvents, createEventClock, eventLabel, mapClimate, type EventClock } from "../sim/dynamicEvents";
import type { Phase } from "./GameCanvas";
import { EFFECT_CAPACITY } from "./effectPool";

// Four permanent draw batches, fixed particle slots, no lights or collision entities.
export function DynamicEvents({ sim, phase, map, clock, banner, factor }: {
  sim: { current: SimState }; phase: { current: Phase }; map: MapRow;
  clock: EventClock; banner: { current: HTMLDivElement | null }; factor: number;
}) {
  const bodies = useRef<InstancedMesh>(null);
  const trims = useRef<InstancedMesh>(null);
  const beams = useRef<InstancedMesh>(null);
  const particles = useRef<InstancedMesh>(null);
  const previous = useRef<SimState | null>(null);
  const warm = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);
  const place = useMemo(() => (mesh: InstancedMesh, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix(); mesh.setMatrixAt(mesh.count++, dummy.matrix);
  }, [dummy]);
  const climate = mapClimate(map.name);
  const tint = useMemo(() => new Color(climate === "desert" ? "#fbd477" : climate === "snow" ? "#d8f4ff" : map.accent_color), [climate, map.accent_color]);
  const batches = useRef<InstancedMesh[]>([]);
  useLayoutEffect(() => {
    batches.current = [bodies.current!, trims.current!, beams.current!, particles.current!];
    for (const mesh of batches.current) mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  }, []);
  useFrame(() => {
    const s = sim.current;
    if (!factor) {
      if (banner.current) banner.current.hidden = true;
      clock.intensity = 0;
      return;
    }
    if (previous.current !== s) {
      Object.assign(clock, createEventClock(s.seed));
      previous.current = s;
    }
    const running = phase.current === "running" && !s.dead;
    if (running && !s.solo) advanceEvents(clock, s.time);
    const active = running || phase.current === "paused";
    if (!active) clock.intensity = 0;
    const age = s.time - clock.start;
    const storm = active && s.solo?.events?.kind === "storm";
    const kind = !active ? null : storm ? "weather" : s.solo ? null : clock.kind;
    const b = banner.current;
    if (b) {
      b.hidden = storm || !running || !kind || age >= 2.8;
      if (!b.hidden && kind) {
        const label = eventLabel(kind, climate);
        if (b.textContent !== label) b.textContent = label;
      }
    }
    const body = bodies.current, trim = trims.current, beam = beams.current, particle = particles.current;
    if (!body || !trim || !beam || !particle) return;
    if (!kind && warm.current >= 2 && !body.count && !particle.count) return;
    body.count = trim.count = beam.count = particle.count = 0;
    if (kind === "drones") {
      for (let i = 0; i < Math.round(3 * factor); i++) {
        const x = Math.sin(age * 0.6 + i * 2.1) * 13;
        const y = 9 + Math.sin(age * 1.2 + i) * 0.6;
        const z = -18 - i * 22 + Math.sin(age * 0.4) * 6;
        place(body, x, y, z, 1.1, 0.28, 0.7);
        place(body, x, y, z, 2.3, 0.08, 0.15);
        place(trim, x, y - 0.18, z, 0.65, 0.08, 0.4);
        place(beam, x, y / 2, z, 2.5, y - 0.3, 2.5);
        const side = i % 2 ? 1 : -1;
        const robotX = side * (6.4 + Math.sin(age * 1.6 + i) * 0.4);
        const robotZ = -18 - i * 16 + (age * 1.8 % 12);
        place(body, robotX, 1.1, robotZ, 0.75, 0.72, 0.6);
        place(body, robotX, 1.67, robotZ, 0.55, 0.4, 0.58);
        const stride = Math.sin(age * 9 + i) * 0.17;
        place(body, robotX - 0.22, 0.38, robotZ + stride, 0.22, 0.65, 0.27);
        place(body, robotX + 0.22, 0.38, robotZ - stride, 0.22, 0.65, 0.27);
        place(trim, robotX, 1.7, robotZ + 0.32, 0.4, 0.09, 0.05);
      }
    }
    if (kind === "express") {
      for (let side = -1; side <= 1; side += 2 / factor) {
        for (let offset = -0.65; offset <= 0.65; offset += 1.3) place(trim, side * 7.4 + offset, 0.55, -60, 0.07, 0.08, 160);
        const z = ((age * 58 + (side + 1) * 60) % 210) - 165;
        for (let car = 0; car < 3; car++) {
          // Inner edge is x=6.3: the playable track ends at x=4.
          place(body, side * 7.4, 1.9, z - car * 8, 2.2, 2.8, 7.4);
          place(trim, side * 7.4, 2.3, z - car * 8, 2.24, 0.45, 6.3);
          place(trim, side * 7.4, 0.7, z - car * 8, 2.24, 0.09, 7.5);
        }
      }
    }
    if (kind === "weather" || kind === "express") {
      const count = EFFECT_CAPACITY * factor;
      const color = (particle.material as MeshBasicMaterial).color;
      if (storm) color.setHex(0xe8faff);
      else color.copy(tint);
      for (let i = 0; i < count; i++) {
        const f = i / count;
        if (storm) {
          const x = ((i * 7.13) % 16) - 8 + Math.sin(s.time + i) * 0.55;
          const y = 14 - ((i * 3.21 + s.time * 3.4) % 14);
          const z = 5 - ((i * 5.48 + s.time * 4) % 28);
          place(particle, x, y, z, 0.047, 0.047, 0.047);
          continue;
        }
        const side = i % 2 ? -1 : 1;
        const x = kind === "express" ? ((i % 3) - 1) * 2.3 + (i % 2 ? -0.55 : 0.55)
          : side * (4.8 + ((i * 7) % 17) * 0.65) + Math.sin(age + i) * 0.35;
        const y = kind === "express" ? 0.23 + Math.sin(age * 8 + i) * 0.08
          : climate === "desert" ? 0.6 + ((f * 6 + age * 0.4) % 4) : 1 + ((f * 13 - age * (climate === "snow" ? 1.3 : 5)) % 12 + 12) % 12;
        const z = -4 - ((f * 85 + age * (kind === "express" ? 38 : 8)) % 85);
        place(particle, x, y, z, 0.055, climate === "city" && kind === "weather" ? 0.4 : 0.055, 0.055);
      }
    }
    // Warm the actual instanced shaders on the first rendered frames.
    if (warm.current < 2) for (const mesh of batches.current) place(mesh, 0, 0.2, -2, 0.005, 0.005, 0.005);
    for (const mesh of batches.current) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      const material = mesh.material as MeshBasicMaterial;
      material.opacity = warm.current < 2 ? 0.001 : storm ? 0.91 : clock.intensity * (mesh === beam ? 0.065 : mesh === particle ? 0.55 : 1);
    }
    warm.current++;
  });
  return <group name="dynamic-events" visible={factor > 0}>
    <instancedMesh ref={bodies} name="event-vehicles" args={[undefined, undefined, 20]} frustumCulled={false}>
      <boxGeometry /><meshBasicMaterial color={map.train_color} transparent depthWrite={false} />
    </instancedMesh>
    <instancedMesh ref={trims} name="event-neon" args={[undefined, undefined, 18]} frustumCulled={false}>
      <boxGeometry /><meshBasicMaterial color={tint} transparent depthWrite={false} toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={beams} name="event-beams" args={[undefined, undefined, 4]} frustumCulled={false} renderOrder={1}>
      <coneGeometry args={[1, 1, 8, 1, true]} /><meshBasicMaterial color={tint} transparent depthWrite={false} toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={particles} name="event-particles" args={[undefined, undefined, EFFECT_CAPACITY + 1]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 4]} /><meshBasicMaterial color={tint} transparent depthWrite={false} toneMapped={false} />
    </instancedMesh>
  </group>;
}
