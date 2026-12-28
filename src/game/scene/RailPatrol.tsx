import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry, BufferAttribute, type BufferGeometry, Color, type Group, MeshLambertMaterial,
  OctahedronGeometry, SphereGeometry, type Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SimState } from "../sim/sim";
import type { Phase } from "./GameCanvas";
import { progress, smooth, type SceneSound } from "./cinematic-timing";
import { willPresent } from "./presentation";

type Triple = [number, number, number];
type Piece = ["box" | "round" | "badge", string, Triple, Triple, number?];

function patrolModels() {
  const shapes = {
    box: new BoxGeometry(),
    round: new SphereGeometry(0.5, 8, 6),
    badge: new OctahedronGeometry(0.5),
  };
  const navy = "#202f45";
  const teal = "#23696b";
  const lime = "#a9edaf";
  const skin = "#b98068";
  const sand = "#cd9b60";
  const fur = "#71472e";
  const white = "#f3dbc4";
  // Each articulated part is one draw. Color and the individual shapes are baked once.
  const bake = (pieces: Piece[]): BufferGeometry => {
    const transformed = pieces.map(([shape, color, position, scale, angle]) => {
      const template = shapes[shape];
      const geometry = (template.index ? template.toNonIndexed() : template.clone())
        .scale(...scale).rotateX(angle ?? 0).translate(...position);
      const count = geometry.getAttribute("position").count;
      const pixels = new Float32Array(count * 3);
      const tint = new Color(color);
      for (let n = 0; n < count; n++) tint.toArray(pixels, n * 3);
      geometry.setAttribute("color", new BufferAttribute(pixels, 3));
      return geometry;
    });
    const joined = mergeGeometries(transformed)!;
    transformed.forEach(geometry => geometry.dispose());
    return joined;
  };
  const models = {
    jacket: bake([
      ["box", teal, [0, 1.12, 0], [.58,.71,.37]],
      ["box", lime, [0, 1.2, .194], [.57,.065,.018]],
      ["box", lime, [0, 1.2, -.194], [.57,.067,.018]],
      ["badge", lime, [.17, 1.36, -.2], [.137,.137,.137]],
    ]),
    officerHead: bake([
      ["round", skin, [0,0,0], [.46,.48,.43]],
      ["box", navy, [0,.176,.025], [.47,.15,.42]],
      ["box", teal, [0,.112,-.125], [.51,.043,.40]],
      ["box", navy, [0,.034,-.191], [.34,.064,.04]],
    ]),
    arm: bake([
      ["box", teal, [0,-.18,0], [.165,.4,.2]],
      ["box", lime, [0,-.31,0], [.172,.07,.207]],
      ["round", navy, [0,-.415,0], [.165,.17,.17]],
    ]),
    boot: bake([
      ["box", navy, [0,-.31,0], [.24,.62,.23]],
      ["box", navy, [0,-.68,-.065], [.24,.177,.33]],
    ]),
    harness: bake([
      ["round", sand, [0,.38,.07], [.48,.39,.85]],
      ["box", teal, [0,.42,.07], [.49,.27,.29]],
      ["box", lime, [0,.554,.07], [.19,.028,.29]],
    ]),
    muzzle: bake([
      ["round", sand, [0,0,0], [.4,.38,.38]],
      ["round", white, [0,-.074,-.16], [.29,.19,.28]],
      ["round", navy, [0,-.035,-.288], [.11,.075,.07]],
      ["round", navy, [-.108,.041,-.157], [.046,.046,.046]],
      ["round", navy, [.108,.041,-.157], [.046,.046,.046]],
    ]),
    ear: bake([["badge", fur, [0,.09,0], [.146,.29,.13]]]),
    paw: bake([
      ["round", sand, [0,-.15,0], [.13,.28,.15]],
      ["round", white, [0,-.274,-.025], [.16,.12,.2]],
    ]),
    tail: bake([
      ["round", fur, [0,.124,.13], [.115,.30,.135], -.71],
      ["round", white, [0,.23,.2], [.11,.11,.11]],
    ]),
    material: new MeshLambertMaterial({ vertexColors: true }),
  };
  Object.values(shapes).forEach(geometry => geometry.dispose());
  return models;
}

export function RailPatrol({ sim, phase, elapsed, defeatPosition, sound }: {
  sim: { current: SimState }; phase: { current: Phase }; elapsed: { current: number }; defeatPosition: Vector3; sound: (cue: SceneSound) => void;
}) {
  const officer = useRef<Group>(null);
  const dog = useRef<Group>(null);
  const head = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const officerHead = useRef<Group>(null);
  const arms = useRef<(Group | null)[]>([]);
  const boots = useRef<(Group | null)[]>([]);
  const paws = useRef<(Group | null)[]>([]);
  const ears = useRef<(Group | null)[]>([]);
  const patrol = useRef({ run: sim.current, stun: 0, bumps: 0, close: 0, until: 0, path: 0, sprint: 0, call: -5, step: -1, caught: false });
  const parts = useMemo(patrolModels, []);
  useEffect(() => () => Object.values(parts).forEach(part => part.dispose()), [parts]);

  useFrame(({ clock, camera }, dtRaw) => {
    if (!officer.current || !dog.current) return;
    const state = sim.current;
    const playing = phase.current === "running";
    const paused = phase.current === "paused";
    const defeat = phase.current === "defeat";
    const visible = playing || paused || defeat;
    officer.current.visible = dog.current.visible = visible;
    if (!visible) return;
    const data = patrol.current;
    if (data.run !== state) {
      data.run = state;
      data.stun = data.bumps = data.close = data.until = data.sprint = data.path = 0;
      data.call = -5;
      data.step = -1;
      data.caught = false;
    }
    const bumps = state.solo?.bursts ?? 0;
    if (playing && (state.dizzyUntil > data.stun || bumps > data.bumps)) {
      data.until = state.time + 3.4;
      if (state.time - data.call > 2.5) {
        sound("dog");
        data.call = state.time;
      }
    }
    data.stun = state.dizzyUntil;
    data.bumps = bumps;
    const dt = Math.min(0.05, dtRaw);
    const alarm = playing && state.time < data.until;
    if (playing) {
      data.sprint += dt * (6.5 + Math.min(29, state.speed) * 0.34);
      data.path += (state.x - data.path) * (1 - Math.exp(-2.7 * dt));
      data.close += (Number(alarm) - data.close) * (1 - Math.exp(-2.1 * dt));
    }
    const approach = defeat ? smooth(progress(elapsed.current, 0.12, 1.7)) : 0;
    if (defeat && approach >= 0.78 && !data.caught) {
      data.caught = true;
      sound("dog");
    }
    if (alarm || (defeat && approach > 0 && approach < 0.94)) {
      const beat = Math.floor(clock.elapsedTime * 3.7);
      if (beat !== data.step) {
        data.step = beat;
        sound("step");
      }
    }
    if (!willPresent(camera, clock.elapsedTime)) return;
    const close = data.close + (1 - data.close) * approach;
    const walk = defeat ? elapsed.current * 12 : data.sprint;
    const intensity = defeat ? 1 - smooth(progress(approach, 0.55, 1)) : 1;
    const stride = Math.sin(walk) * intensity;
    const bounce = Math.abs(Math.cos(walk)) * 0.071 * intensity;
    const center = defeat ? state.x + (defeatPosition.x - state.x) * approach : data.path;
    const offset = defeat ? (defeatPosition.z - 1.16) * approach : 0;
    const floor = defeat ? defeatPosition.y * approach : 0;
    officer.current.position.set(center + 1.34 - close * 0.38, floor + bounce, 4.9 - close * 3.09 + offset);
    dog.current.position.set(center - 1.75 + close * 0.85, floor + bounce * 0.85, 3.85 - close * 1.97 + offset);
    officer.current.rotation.y = -approach * 0.20;
    dog.current.rotation.y = approach * 0.25;
    for (let index = 0; index < 2; index++) {
      const direction = index === 0 ? 1 : -1;
      if (arms.current[index]) arms.current[index]!.rotation.x = direction * stride * 0.62 - 0.16;
      if (boots.current[index]) boots.current[index]!.rotation.x = -direction * stride * 0.81;
      if (ears.current[index]) ears.current[index]!.rotation.x = direction * Math.sin(walk * 1.64) * 0.2 * intensity - approach * 0.13;
    }
    for (let index = 0; index < paws.current.length; index++) {
      if (paws.current[index]) paws.current[index]!.rotation.x = (index === 0 || index === 3 ? 1 : -1) * stride * 0.69;
    }
    if (head.current) {
      head.current.rotation.x = Math.cos(walk * 2) * 0.106 * intensity - approach * 0.19;
      head.current.rotation.y = Math.sin(walk * 0.35) * 0.107 * intensity;
    }
    if (officerHead.current) officerHead.current.rotation.x = bounce * 0.85 + approach * 0.16;
    if (tail.current) {
      tail.current.rotation.y = Math.sin(walk * 1.8) * (intensity * 0.44 + 0.12);
      tail.current.rotation.x = -0.42 + bounce * 0.6;
    }
  });

  const { material } = parts;
  return <>
    <group ref={officer} visible={false}>
      <mesh geometry={parts.jacket} {...{ material }} />
      <group ref={officerHead} position={[0, 1.59, 0]}>
        <mesh geometry={parts.officerHead} {...{ material }} />
      </group>
      {[-1, 1].map((side, index) => <group key={side}>
        <group ref={value => { arms.current[index] = value; }} position={[side * 0.372, 1.35, 0]}>
          <mesh geometry={parts.arm} {...{ material }} />
        </group>
        <group ref={value => { boots.current[index] = value; }} position={[side * 0.147, 0.77, 0]}>
          <mesh geometry={parts.boot} {...{ material }} />
        </group>
      </group>)}
    </group>
    <group ref={dog} visible={false}>
      <mesh geometry={parts.harness} {...{ material }} />
      <group ref={head} position={[0, 0.55, -0.29]}>
        <mesh geometry={parts.muzzle} {...{ material }} />
        {[-1, 1].map((side, index) => <group key={side} rotation-z={side * -0.29}
          ref={value => { ears.current[index] = value; }} position={[side * 0.145, 0.109, 0.021]}>
          <mesh geometry={parts.ear} {...{ material }} />
        </group>)}
      </group>
      {[-1, 1].flatMap((side, x) => [-1, 1].map((end, z) =>
        <group key={x * 2 + z} ref={value => { paws.current[x * 2 + z] = value; }} position={[side * 0.163, 0.34, 0.06 + end * 0.265]}>
          <mesh geometry={parts.paw} {...{ material }} />
        </group>))}
      <group ref={tail} position={[0, 0.43, 0.42]}>
        <mesh geometry={parts.tail} {...{ material }} />
      </group>
    </group>
  </>;
}
