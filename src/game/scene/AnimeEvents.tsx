import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, Object3D, type Group, type InstancedMesh, type MeshBasicMaterial } from "three";
import {
  ANIME_DURATION,
  ANIME_EVENTS,
  isAnimeKind,
  type AnimeKind,
  type GlobalAnimeEvent,
} from "../../../supabase/functions/_shared/anime-events";
import type { SimState } from "../sim/sim";
import type { Phase } from "./GameCanvas";

const kinds = Object.keys(ANIME_EVENTS) as AnimeKind[];
const PARTICLES = 64;

export function AnimeEvents({
  sim,
  phase,
  command,
  factor,
  announcement,
}: {
  sim: { current: SimState };
  phase: { current: Phase };
  command: { current: GlobalAnimeEvent | null };
  announcement: { current: HTMLDivElement | null };
  factor: number;
}) {
  const root = useRef<Group>(null);
  const objects = useRef<InstancedMesh>(null);
  const dust = useRef<InstancedMesh>(null);
  const frame = useMemo(
    () => ({ dummy: new Object3D(), sky: new Color(), base: new Color(), tint: new Color() }),
    [],
  );
  const clock = useRef({
    sim: null as SimState | null,
    kind: null as AnimeKind | null,
    start: 0,
    last: "",
    next: 0,
    round: 0,
  });
  useFrame(({ scene }) => {
    const state = sim.current;
    const c = clock.current;
    if (c.sim !== state) {
      c.sim = state;
      c.kind = null;
      c.round = 0;
      c.next = 28 + (state.seed % 23);
    }
    const running = phase.current === "running" && !state.dead;
    const active = running || phase.current === "paused";
    const pending = command.current;
    if (pending && pending.at !== c.last) {
      c.last = pending.at;
      if (
        running &&
        isAnimeKind(pending.kind) &&
        Math.abs(Date.now() - Date.parse(pending.at)) < 20_000
      ) {
        c.kind = pending.kind;
        c.start = state.time;
        c.next = state.time + 55;
      }
    }
    if (running && state.solo && state.time >= c.next) {
      c.kind = kinds[(state.seed + c.round++) % kinds.length]!;
      c.start = state.time;
      c.next = state.time + 55 + ((state.seed >>> (c.round % 24)) % 22);
    }
    const age = state.time - c.start;
    const kind = active && age < ANIME_DURATION ? c.kind : null;
    if (announcement.current) {
      const hidden = !kind || age >= 3;
      if (announcement.current.hidden !== hidden) announcement.current.hidden = hidden;
      if (kind && announcement.current.textContent !== ANIME_EVENTS[kind].title)
        announcement.current.textContent = ANIME_EVENTS[kind].title;
    }
    if (!root.current || !objects.current || !dust.current) return;
    root.current.visible = Boolean(kind);
    if (!kind) return;
    const config = ANIME_EVENTS[kind];
    const strength = Math.min(1, age / 1.3, (ANIME_DURATION - age) / 2);
    if (scene.background instanceof Color) {
      frame.base.copy(scene.background);
      scene.background.lerpColors(frame.base, frame.sky.set(config.sky), 0.62 * strength);
    }
    const spheres = objects.current;
    const sparks = dust.current;
    (spheres.material as MeshBasicMaterial).color.set(config.color);
    (sparks.material as MeshBasicMaterial).color.set(config.accent);
    (spheres.material as MeshBasicMaterial).opacity = strength * 0.86;
    (sparks.material as MeshBasicMaterial).opacity = strength * 0.5;
    spheres.count = config.count;
    sparks.count = Math.floor(PARTICLES * factor);
    const { dummy } = frame;
    for (let i = 0; i < spheres.count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const wave = age * 1.4 + i * 1.82;
      dummy.position.set(
        side * (6.6 + Math.cos(wave) * 1.6),
        2.1 + (i % 3) * 1.4 + Math.sin(wave) * 0.7,
        -14 - i * 7,
      );
      dummy.rotation.set(wave * 0.3, wave, wave * 0.5);
      const scale = 0.28 + Math.sin(wave * 2) * 0.06;
      if (kind === "dragon") dummy.scale.setScalar(scale);
      else if (kind === "breathing") dummy.scale.set(scale * 2.8, scale * 0.38, scale * 0.8);
      else dummy.scale.set(scale * 0.43, scale * 2.8, scale * 0.43);
      dummy.updateMatrix();
      spheres.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < sparks.count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const wave = age * (kind === "breathing" ? 2.6 : 1.2) + i * 1.41;
      dummy.position.set(
        side * (5.9 + (i % 8) * 0.51 + Math.sin(wave) * 0.6),
        0.5 + (kind === "breathing" ? 1.4 + Math.sin(wave) : (i * 1.37 + age * 1.4) % 6),
        -6 - ((i * 3.9 + age * 9) % 70),
      );
      dummy.scale.set(0.046, kind === "rift" ? 0.19 : 0.05, kind === "breathing" ? 0.42 : 0.08);
      dummy.updateMatrix();
      sparks.setMatrixAt(i, dummy.matrix);
    }
    spheres.instanceMatrix.needsUpdate = true;
    sparks.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root} visible={false}>
      <instancedMesh ref={objects} args={[undefined, undefined, 7]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 2]} />
        <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={dust} args={[undefined, undefined, PARTICLES]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
