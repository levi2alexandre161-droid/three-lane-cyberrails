import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry, BufferAttribute, type BufferGeometry, Color, type Group, MeshLambertMaterial,
  OctahedronGeometry, SphereGeometry, type Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { SimState } from "../sim/sim";
import type { Phase } from "./GameCanvas";
import { progress, smooth, type SceneSound } from "./cinematic-timing";
import { willPresent } from "./presentation";

type Triple = [number, number, number];
type Piece = ["box" | "rounded" | "round" | "badge", string, Triple, Triple, (number | Triple)?];

export const DOG_RIGHT_OFFSET = 1.12;

function patrolModels() {
  const shapes = {
    box: new BoxGeometry(),
    rounded: new RoundedBoxGeometry(1, 1, 1, 2, 0.18),
    round: new SphereGeometry(0.5, 10, 8),
    badge: new OctahedronGeometry(0.5),
  };
  const navy = "#202f45";
  const coat = "#287783";
  const teal = "#215b65";
  const lime = "#a9edaf";
  const leather = "#141c2b";
  const brass = "#efb35e";
  const trim = "#b5dad6";
  const skin = "#cd956f";
  const blush = "#a56850";
  const sand = "#cd9b60";
  const fur = "#71472e";
  const white = "#f3dbc4";
  // Each articulated part is one draw. Color and the individual shapes are baked once.
  const bake = (pieces: Piece[]): BufferGeometry => {
    const transformed = pieces.map(([shape, color, position, scale, angle]) => {
      const template = shapes[shape];
      const [pitch, yaw, roll] = Array.isArray(angle) ? angle : [angle ?? 0, 0, 0];
      const geometry = (template.index ? template.toNonIndexed() : template.clone())
        .scale(...scale).rotateX(pitch).rotateY(yaw).rotateZ(roll).translate(...position);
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
      ["rounded", teal, [0, 1.125, 0], [.60, .70, .39]],
      ["rounded", coat, [0, 1.285, .012], [.66, .34, .407]],
      ["rounded", navy, [0, 1.43, -.002], [.36, .12, .31]],
      ["round", skin, [0, 1.505, 0], [.23, .18, .23]],
      ["box", leather, [0, 1.13, -.199], [.033, .49, .028]],
      ["box", brass, [0, 1.272, -.218], [.028, .069, .015]],
      ["rounded", navy, [0, .857, 0], [.605, .092, .408]],
      ["rounded", brass, [0, .861, -.213], [.124, .084, .03]],
      ["box", leather, [0, .861, -.232], [.068, .036, .009]],
      ["rounded", navy, [-.173, 1.31, -.205], [.118, .156, .068], [0, 0, -.11]],
      ["box", trim, [-.173, 1.383, -.228], [.027, .089, .023]],
      ["box", lime, [-.173, 1.323, -.244], [.063, .022, .012]],
      ["badge", brass, [.167, 1.32, -.2], [.16, .18, .08]],
      ["badge", trim, [.167, 1.32, -.242], [.081, .093, .026]],
      ["rounded", navy, [0, 1.281, .192], [.475, .235, .068]],
      ["badge", brass, [0, 1.289, .23], [.154, .175, .035]],
      ["box", trim, [-.134, 1.28, .232], [.124, .032, .016], [0, 0, -.23]],
      ["box", trim, [.134, 1.28, .232], [.124, .032, .016], [0, 0, .23]],
      ["box", lime, [0, 1.065, .205], [.51, .033, .026]],
    ]),
    officerHead: bake([
      ["rounded", skin, [0, -.002, 0], [.424, .361, .354]],
      ["round", skin, [0, -.087, -.037], [.369, .247, .309]],
      ["round", blush, [0, -.101, -.162], [.164, .061, .045]],
      ["round", leather, [0, -.098, -.182], [.121, .024, .019]],
      ["round", skin, [0, -.021, -.17], [.109, .09, .114]],
      ["rounded", navy, [0, .147, .023], [.454, .193, .421], [.07, 0, 0]],
      ["rounded", coat, [0, .199, .037], [.469, .132, .404], [.08, 0, .073]],
      ["rounded", leather, [0, .097, -.164], [.444, .04, .251], [-.11, 0, 0]],
      ["box", brass, [0, .138, -.19], [.33, .026, .013]],
      ["badge", brass, [0, .174, -.182], [.104, .102, .038]],
      ...[-1, 1].flatMap((side): Piece[] => [
        ["round", skin, [side * .211, -.022, .007], [.099, .122, .114]],
        ["round", blush, [side * .232, -.019, -.034], [.044, .065, .028]],
        ["rounded", leather, [side * .183, .052, .019], [.082, .126, .182]],
        ["round", white, [side * .097, .025, -.168], [.105, .073, .039]],
        ["round", teal, [side * .095, .027, -.187], [.048, .054, .031]],
        ["round", leather, [side * .095, .027, -.2], [.024, .032, .018]],
        ["round", "#fff5df", [side * .095 - .007, .037, -.208], [.012, .016, .01]],
        ["rounded", leather, [side * .095, .075, -.164], [.109, .026, .026], [0, 0, side * .14]],
      ]),
    ]),
    sleeve: bake([
      ["rounded", teal, [0, -.127, 0], [.203, .318, .212]],
      ["rounded", coat, [0, -.016, .004], [.22, .114, .232]],
      ["rounded", trim, [0, -.077, .007], [.218, .036, .225]],
    ]),
    forearm: bake([
      ["rounded", teal, [0, -.09, 0], [.169, .228, .178]],
      ["rounded", navy, [0, -.181, 0], [.179, .058, .191]],
      ["rounded", leather, [0, -.253, 0], [.142, .153, .165]],
      ["round", navy, [0, -.239, -.068], [.116, .087, .066]],
    ]),
    thigh: bake([
      ["rounded", navy, [0, -.14, 0], [.25, .42, .265]],
      ["rounded", teal, [0, -.134, -.121], [.166, .177, .054]],
      ["box", trim, [0, -.161, -.15], [.11, .022, .011]],
    ]),
    boot: bake([
      ["rounded", navy, [0, -.143, .004], [.223, .335, .215]],
      ["rounded", leather, [0, -.3, -.064], [.244, .18, .339]],
      ["rounded", teal, [0, -.31, -.157], [.222, .105, .16]],
      ["rounded", "#37465a", [0, -.37, -.064], [.25, .045, .348]],
      ["box", trim, [0, -.243, -.13], [.13, .026, .042]],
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
  const torso = useRef<Group>(null);
  const officerHead = useRef<Group>(null);
  const arms = useRef<(Group | null)[]>([]);
  const elbows = useRef<(Group | null)[]>([]);
  const thighs = useRef<(Group | null)[]>([]);
  const knees = useRef<(Group | null)[]>([]);
  const paws = useRef<(Group | null)[]>([]);
  const ears = useRef<(Group | null)[]>([]);
  const patrol = useRef({ run: sim.current, stun: 0, bumps: 0, close: 0, until: 0, sprint: 0, call: -5, step: -1, caught: false });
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
      data.stun = data.bumps = data.close = data.until = data.sprint = 0;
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
    const gait = defeat ? data.sprint + elapsed.current * 8.2 : data.sprint;
    const intensity = defeat ? 1 - smooth(progress(approach, 0.68, 1)) : 1;
    const stride = Math.sin(gait) * intensity;
    const bounce = Math.sin(gait) ** 2 * (defeat ? 0.025 : 0.083) * intensity;
    const chaseZ = 4.65 - data.close * 2.48;
    const guardZ = defeat ? chaseZ + (defeatPosition.z + 1.62 - chaseZ) * approach : chaseZ;
    const floor = defeat ? defeatPosition.y * approach : 0;
    officer.current.position.set(state.x, floor + bounce, guardZ);
    dog.current.position.set(state.x + DOG_RIGHT_OFFSET, floor + bounce * 0.86, guardZ - 0.74 + approach * 0.95);
    officer.current.rotation.y = smooth(progress(approach, 0.42, 1)) * 1.02;
    dog.current.rotation.y = approach * 0.56;
    if (torso.current) {
      torso.current.rotation.x = (defeat ? -0.045 : -0.15) * intensity;
      torso.current.rotation.y = stride * (defeat ? 0.13 : 0.22);
      torso.current.rotation.z = Math.cos(gait) * 0.051 * intensity;
    }
    for (let index = 0; index < 2; index++) {
      const direction = index === 0 ? 1 : -1;
      const swing = direction * stride;
      const transfer = Math.max(0, direction * Math.cos(gait)) * intensity;
      const upperArm = arms.current[index];
      const elbow = elbows.current[index];
      const thigh = thighs.current[index];
      const knee = knees.current[index];
      if (upperArm) {
        upperArm.rotation.x = swing * (defeat ? 0.32 : 0.69) + (defeat ? 0.06 : 0.21) * intensity;
        upperArm.rotation.z = -direction * (0.105 + 0.045 * transfer);
      }
      if (elbow) elbow.rotation.x = -0.16 - (defeat ? 0.21 : 0.8) * intensity + swing * 0.23;
      if (thigh) thigh.rotation.x = -swing * (defeat ? 0.45 : 0.87) - transfer * 0.25;
      if (knee) knee.rotation.x = transfer * (defeat ? 0.57 : 1.38);
      if (ears.current[index]) ears.current[index]!.rotation.x = direction * Math.sin(gait * 1.64) * 0.2 * intensity - approach * 0.13;
    }
    for (let index = 0; index < paws.current.length; index++) {
      if (paws.current[index]) paws.current[index]!.rotation.x = (index === 0 || index === 3 ? 1 : -1) * stride * 0.69;
    }
    if (head.current) {
      head.current.rotation.x = Math.cos(gait * 2) * 0.106 * intensity - approach * 0.19;
      head.current.rotation.y = Math.sin(gait * 0.35) * 0.107 * intensity;
    }
    if (officerHead.current) {
      officerHead.current.rotation.x = Math.sin(gait * 2) * 0.045 * intensity + approach * 0.12;
      officerHead.current.rotation.y = -stride * 0.13 + approach * 0.31;
    }
    if (tail.current) {
      tail.current.rotation.y = Math.sin(gait * 1.8) * (intensity * 0.44 + 0.12);
      tail.current.rotation.x = -0.42 + bounce * 0.6;
    }
  });

  const { material } = parts;
  return <>
    <group name="rail-officer" ref={officer} visible={false}>
      <group ref={torso} position-y={0.78}>
        <group position-y={-0.78}>
          <mesh geometry={parts.jacket} material={material} />
          <group ref={officerHead} position={[0, 1.64, 0]}>
            <mesh geometry={parts.officerHead} material={material} />
          </group>
          {[-1, 1].map((side, index) => (
            <group key={side} ref={value => { arms.current[index] = value; }} position={[side * 0.362, 1.363, 0]}>
              <mesh geometry={parts.sleeve} material={material} />
              <group ref={value => { elbows.current[index] = value; }} position-y={-0.274}>
                <mesh geometry={parts.forearm} material={material} />
              </group>
            </group>
          ))}
        </group>
      </group>
      {[-1, 1].map((side, index) => (
        <group key={side} ref={value => { thighs.current[index] = value; }} position={[side * 0.153, 0.77, 0]}>
          <mesh geometry={parts.thigh} material={material} />
          <group ref={value => { knees.current[index] = value; }} position-y={-0.376}>
            <mesh geometry={parts.boot} material={material} />
          </group>
        </group>
      ))}
    </group>
    <group name="rail-dog" ref={dog} visible={false}>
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
