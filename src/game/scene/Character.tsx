import type { Pose } from "../runner-style";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { Outfit } from "./Outfit";
import { ChristmasOutfit, HolidayCape } from "./ChristmasOutfit";
import {CyberRailsCosmetics,CosmeticLimbPaint} from "./CyberRailsCosmetics";
import {cosmeticId,capes,currentCape,type CapeId} from "../cosmetics";
import { ViralOutfit } from "./ViralOutfit";
import { getSkin } from "../skins";
import {
  blockyFaceTexture,
  blockyLogoTexture,
  crownNameTexture,
  jerseyNumberTexture,
  jesterFaceTexture,
  nameTagTexture,
  rankTagTexture,
  shadesFaceTexture,
  streetFaceTexture,
  tattooTexture,
} from "./textures";

const HAIR = "#2a1814";
const HOODIE_DARK = "#a80e0e";
const MAGE_BLUE = "#60a5fa";
const ASH_HAIR = "#6a584b";
const FADE_HAIR = "#2e231e";
const BROWN_HAIR = "#4a2a1a";
const FUR = "#f8fafc";
const DONA_HAIR = "#8a6642";
const GOLD = "#d4a72c";
const hairColor = (id: string) =>
  id === "frost"
    ? "#f6fcff"
    : id === "apex07"
      ? "#10101a"
      : id === "ryujin"
        ? "#39145a"
        : "#54281a";

const TUFTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (i / 11) * Math.PI * 2 + 0.3);
const SPIKES = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (i / 9) * Math.PI * 2 + 0.2);

import { ClosedFist, FaceTears, SprayCan } from "./CinematicCharacter";
import { progress, smooth } from "./cinematic-timing";

export interface Motion {
  mode: "idle" | "run" | "air" | "slide" | "dead";
  speed: number;
  paused?:boolean;
  roll?: number;
  lean?: number;
  rocketPose?: boolean;
  rocketTime?: number;
  boardPose?: boolean;
  expression?: number;
  pose?: Pose;
  cinematic?: { kind: "intro"; arm: number; painting: boolean } | { kind: "defeat"; elapsed: number };
}

// Light procedural character: every skin has its own silhouette (cap, antenna, katana, helmet, crown).
export function Character({
  skinId,
  motion,
  rank,
  starId,
  capeId = null,
  effects = 1, cosmeticFactor=effects, hideSkinEffects = false, withCinematics = false,
}: {
  skinId: string;
  motion: { current: Motion };
  /** Ranking position; the top 10 get a glowing tag above the head. */
  rank?: number | null;
  starId?:string|null;
  capeId?: string | null;
  effects?: number; cosmeticFactor?:number;
  hideSkinEffects?: boolean;
  withCinematics?: boolean;
}) {
  const skin = getSkin(skinId);
  const root = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const brows = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const legL = useRef<Group>(null);
  const legR = useRef<Group>(null);
  const cape = useRef<Group>(null);
  const t = useRef(0);
  const hoodie = skin.style === "blocky";
  const street = skin.style === "street";
  // Both share the same block body; each adds its own clothes and hair.
  const gamer = skin.style === "gamer";
  const jester = skin.style === "jester";
  const santa = skin.style === "santa";
  const baller = skin.style === "baller";
  const dona = skin.style === "streamer";
  const seasonal = skin.style === "seasonal";
  const spikeHair = seasonal ? hairColor(skin.id) : dona ? DONA_HAIR : BROWN_HAIR;
  const christmas = skin.style === "christmas";
  const cosmic=cosmeticId(skin.id);
  const currentCapeId = capeId ? currentCape(capeId) : null;
  const cloth = currentCapeId && Object.hasOwn(capes, currentCapeId) ? currentCapeId as CapeId : null;
  const viral = skin.style === "viral";
  const blocky = hoodie || street || gamer || jester || santa || baller || dona || seasonal || christmas || !!cosmic || viral;
  const mage = skin.style === "mage";
  const fistColor = jester ? FUR : skin.id === "frosty" ? "#4a362b" : mage ? MAGE_BLUE
    : skin.style === "robot" || skin.style === "ninja" ? skin.limbs : skin.head;
  const tex = useMemo(
    () =>
      hoodie
        ? {
            face: blockyFaceTexture(skin.head, HAIR),
            logo: blockyLogoTexture("#0d0d11"),
            logoRed: blockyLogoTexture(skin.body),
            tattoo: null,
          }
        : street
          ? {
              face: streetFaceTexture(skin.head, FADE_HAIR),
              logo: null,
              logoRed: null,
              tattoo: tattooTexture(skin.head),
            }
          : gamer
            ? {
                face: blockyFaceTexture(skin.head, "#0b0b0e", true),
                logo: crownNameTexture("CORINGA", skin.accent),
                logoRed: null,
                tattoo: null,
              }
            : jester
              ? {
                  face: jesterFaceTexture(skin.head, skin.body, skin.limbs, skin.accent),
                  logo: null,
                  logoRed: null,
                  tattoo: null,
                }
              : santa || baller
                ? {
                    face: blockyFaceTexture(skin.head, baller ? BROWN_HAIR : FUR),
                    logo: baller ? jerseyNumberTexture("11") : null,
                    logoRed: null,
                    tattoo: null,
                  }
                : dona
                  ? {
                      face: shadesFaceTexture(skin.head, DONA_HAIR),
                      logo: jerseyNumberTexture("19", GOLD, "DONA19"),
                      logoRed: null,
                      tattoo: null,
                    }
                  : seasonal || christmas || !!cosmic || viral
                    ? {
                        face: blockyFaceTexture(skin.head, christmas
                          ? skin.id === "frosty" ? skin.head : skin.id === "astro-rei" ? "#e9d3a9" : "#20202d"
                          : cosmic ? skin.id==="celestial" || skin.id==="glacial" ? "#e6f5ff" : "#16121e" : spikeHair),
                        logo: null,
                        logoRed: null,
                        tattoo: null,
                      }
                    : null,
    [
      seasonal,
      christmas,
      cosmic,
      viral,
      skin.id,
      spikeHair,
      dona,
      hoodie,
      street,
      gamer,
      jester,
      santa,
      baller,
      skin.head,
      skin.body,
      skin.limbs,
      skin.accent,
    ],
  );
  const tag = useMemo(
    () => (skin.label ? nameTagTexture(skin.label, skin.labelColor) : null),
    [skin.label, skin.labelColor],
  );
  const rankTag = useMemo(() => (rank && rank <= 10 ? rankTagTexture(rank) : null), [rank]);
  useEffect(() => () => rankTag?.dispose(), [rankTag]);
  useEffect(
    () => () => {
      tex?.face.dispose();
      tex?.logo?.dispose();
      tex?.logoRed?.dispose();
      tex?.tattoo?.dispose();
      tag?.dispose();
    },
    [tex, tag],
  );

  useFrame((_, deltaRaw) => {
    const dt = Math.min(deltaRaw, 0.05);
    const m = motion.current;
    const k = 1 - Math.exp(-14 * dt);
    let la = 0;
    let ra = 0;
    let ll = 0;
    let rl = 0;
    let lean = 0;
    let lift = 0;
    let leftAngle = 0;
    let rightAngle = 0;
    let turn = 0;
    let sway = 0;
    if (m.rocketPose) {
      const flightTime = m.rocketTime ?? 0;
      const sway = Math.sin(flightTime * 7);
      const launchKick = Math.sin(Math.min(1, flightTime / 0.6) * Math.PI);
      la = ra = -Math.PI + 0.18;
      ll = -0.22 + sway * 0.13 - launchKick * 0.62;
      rl = -0.37 - sway * 0.13 - launchKick * 0.36;
    } else if (m.boardPose && (m.mode === "run" || m.mode === "idle")) {
      la = -0.55;
      ra = 0.47;
      ll = 0.23;
      rl = -0.24;
      lean = -0.12;
      lift = 0.12;
    } else if (m.mode === "run") {
      const style = cosmic === "espectral" || cosmic === "soberano-eclipse"
        ? 0.88 : cosmic === "celestial" || cosmic === "glacial" ? 1.07 : cosmic ? 1.16 : 1;
      t.current += dt * (7 + m.speed * 0.35) * style;
      const s = Math.sin(t.current);
      ll = s * 0.95;
      rl = -s * 0.95;
      la = -s * 0.8;
      ra = s * 0.8;
      lean = -0.12;
      lift = Math.abs(Math.cos(t.current)) * 0.06;
    } else if (m.mode === "air") {
      ll = 0.9;
      rl = -0.5;
      la = -2.4;
      ra = -2.4;
      lean = -0.05;
    } else if (m.mode === "slide") {
      ll = -1.35;
      rl = -1.2;
      la = 0.5;
      ra = 0.5;
      lean = m.roll === undefined ? 1.25 : 0;
      lift = m.roll === undefined ? -0.55 : 0;
    } else if (m.mode === "dead") {
      lean = 1.5;
      lift = -0.6;
      la = -1.5;
      ra = -1.5;
    } else {
      t.current += dt * 2;
      la = Math.sin(t.current) * 0.08;
      ra = -la;
      lift = Math.sin(t.current) * 0.015;
    }
    if (m.expression && !m.cinematic && !m.rocketPose && !m.boardPose && m.mode !== "slide") {
      lean -= .22 * m.expression;
      la -= .44 * m.expression;
      ra -= .27 * m.expression;
      lift -= .12 * m.expression;
    }
    if (m.pose && !m.cinematic) {
      t.current += dt * 3;
      ll = rl = lift = 0;
      if (m.pose === "salute") { ra = -2.2; rightAngle = -.42 + Math.sin(t.current*3)*.15; la = .12; lean = -.03; }
      else if (m.pose === "triumph") { la = -2.75; ra = -2.75; leftAngle = .36; rightAngle = -.36; lift = Math.abs(Math.sin(t.current))*.06; lean = -.08; }
      else if (m.pose === "bow") { la = .3; ra = -.32; lean = .56 + Math.sin(t.current)*.1; }
      else { la = -.72; ra = .48; ll = .55; rl = -.28; lean = .24; lift = -.1; }
    }
    if (m.cinematic?.kind === "intro") {
      ra = m.cinematic.arm;
      if (m.cinematic.painting) {
        la = 0.36;
        ll *= 0.18;
        rl *= 0.18;
        lean = -0.07;
        lift *= 0.24;
      }
    } else if (m.cinematic?.kind === "defeat") {
      const time = m.cinematic.elapsed;
      const kneel = smooth(progress(time, 0.06, 0.44));
      const rub = Math.sin(time * 13);
      const rock = Math.sin(time * 5.6);
      const inward = blocky ? 0.43 : 0.32;
      la = (1.96 + rub * 0.145) * kneel;
      ra = (1.96 - rub * 0.145) * kneel;
      leftAngle = (inward + rub * 0.07) * kneel;
      rightAngle = (-inward + rub * 0.07) * kneel;
      ll = 1.12 * kneel;
      rl = 1.27 * kneel;
      lean = (0.22 + Math.sin(time * 21) * 0.05) * kneel;
      lift = (-0.43 + Math.abs(rock) * 0.027) * kneel;
      turn = rock * 0.24 * kneel;
      sway = rock * 0.115 * kneel;
    }
    if (brows.current) {
      brows.current.visible = !!m.expression && m.expression > .16 && !m.pose && !m.cinematic;
      if (brows.current.visible) brows.current.rotation.z = (m.lean ?? 0)*.4;
    }
    if (armL.current) armL.current.rotation.z += (leftAngle - armL.current.rotation.z) * k;
    if (armR.current) armR.current.rotation.z += (rightAngle - armR.current.rotation.z) * k;
    const lerp = (g: Group | null, target: number) => {
      if (g) g.rotation.x += (target - g.rotation.x) * k;
    };
    lerp(armL.current, la);
    lerp(armR.current, ra);
    lerp(legL.current, ll);
    lerp(legR.current, rl);
    if (root.current) {
      const lateral = !m.rocketPose && (m.mode === "run" || m.mode === "air") ? m.lean ?? 0 : 0;
      root.current.rotation.y += (turn - root.current.rotation.y) * k;
      root.current.rotation.z += (lateral + sway - root.current.rotation.z) * k;
      if (m.mode === "slide" && m.roll !== undefined) {
        const angle = -m.roll * Math.PI * 2;
        const tuck = Math.sin(m.roll * Math.PI);
        const scale = 1 - 0.55 * tuck;
        root.current.rotation.x = angle;
        root.current.scale.setScalar(scale);
        const center = 0.95 * scale;
        root.current.position.set(0, center * (1 - Math.cos(angle)), -center * Math.sin(angle));
      } else {
        if (root.current.rotation.x < -Math.PI) root.current.rotation.x += Math.PI * 2;
        root.current.rotation.x += (lean - root.current.rotation.x) * k;
        root.current.position.y += (lift - root.current.position.y) * k;
        root.current.position.z *= 1 - k;
        root.current.scale.setScalar(root.current.scale.x + (1 - root.current.scale.x) * k);
      }
    }
    if (cape.current) {
      const target =
        m.mode === "run" || m.mode === "air" ? 0.7 + Math.sin(t.current * 2) * 0.12 : 0.12;
      cape.current.rotation.x += (target - cape.current.rotation.x) * k;
    }
  });

  const body = (
    <meshStandardMaterial
      color={skin.body}
      roughness={0.55}
      metalness={skin.style === "robot" || skin.style === "king" ? 0.6 : 0.1}
    />
  );
  const limbs = (
    <meshStandardMaterial
      color={skin.limbs}
      roughness={0.6}
      metalness={skin.style === "robot" ? 0.6 : 0.05}
    />
  );
  const fur = <meshStandardMaterial color={FUR} roughness={0.95} />;
  const gold = <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.25} />;
  const black = <meshStandardMaterial color="#0b0b0e" roughness={0.4} />;
  const glow = (
    <meshStandardMaterial color={skin.accent} emissive={skin.accent} emissiveIntensity={1.6} />
  );

  // The character faces -z (running away from the camera); the back is at +z.
  return (
    <>
      <group ref={root}>
        {christmas && <ChristmasOutfit id={skin.id} coverBack={!!capeId} />}
        {viral && <ViralOutfit skin={skin} part="body" />}
        {(cosmic||cloth||starId) && <CyberRailsCosmetics skin={cosmic} hideSkinEffects={hideSkinEffects} motion={motion} quality={cosmeticFactor===0?"low":cosmeticFactor<1?"medium":"high"} cape={cloth} star={starId??null}/>}
        {capeId && !cloth && <HolidayCape id={capeId} motion={motion} effects={effects} />}
        {/* torso */}
        <mesh position={[0, 1.15, 0]} castShadow>
          {skin.style === "robot" ? (
            <boxGeometry args={[0.6, 0.62, 0.36]} />
          ) : blocky ? (
            <boxGeometry args={[0.6, 0.64, 0.32]} />
          ) : (
            <capsuleGeometry args={[0.25, 0.3, 6, 14]} />
          )}
          {body}
        </mesh>
        {/* head */}
        <mesh position={[0, 1.7, 0]} castShadow>
          {skin.style === "robot" ? (
            <boxGeometry args={[0.44, 0.38, 0.4]} />
          ) : blocky ? (
            <cylinderGeometry args={[0.22, 0.22, 0.4, 28]} />
          ) : (
            <sphereGeometry args={[0.23, 18, 14]} />
          )}
          <meshStandardMaterial
            color={blocky ? "#ffffff" : skin.head}
            map={tex?.face ?? null}
            roughness={0.6}
            metalness={skin.style === "robot" || mage ? 0.7 : 0}
          />
        </mesh>
        {(skin.style === "blocky" || skin.style === "street" || seasonal) && <group ref={brows} visible={false} position={[0,1.774,-.219]}>
          {[-1,1].map(side=><mesh key={side} position-x={side*.079} rotation-z={side*.27}>
            <boxGeometry args={[.078,.015,.018]} /><meshBasicMaterial color="#332627" />
          </mesh>)}
        </group>}
        {withCinematics && <FaceTears motion={motion} effects={effects} skin={skin} />}
        {/* arms */}
        {([-1, 1] as const).map((side) => (
          <group
            key={side}
            ref={side === -1 ? armL : armR}
            position={[side * (blocky ? 0.425 : 0.36), 1.38, 0]}
          >
            {withCinematics && side === 1 && <SprayCan motion={motion} />}
            {withCinematics && <ClosedFist motion={motion} color={fistColor} blocky={blocky} />}
            {cosmic && <CosmeticLimbPaint skin={cosmic} part="arm"/>}
            {viral && <ViralOutfit skin={skin} part="arm" side={side} />}
            {street ? (
              <>
                <mesh position={[0, -0.05, 0]} castShadow>
                  <boxGeometry args={[0.26, 0.26, 0.28]} />
                  {body}
                </mesh>
                <mesh position={[0, -0.36, 0]} castShadow>
                  <boxGeometry args={[0.235, 0.38, 0.255]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    map={tex?.tattoo ?? null}
                    roughness={0.65}
                  />
                </mesh>
              </>
            ) : gamer ? (
              <>
                <mesh position={[0, -0.05, 0]} castShadow>
                  <boxGeometry args={[0.26, 0.26, 0.28]} />
                  {body}
                </mesh>
                <mesh position={[0, -0.15, 0]}>
                  <boxGeometry args={[0.266, 0.035, 0.286]} />
                  {glow}
                </mesh>
                <mesh position={[0, -0.36, 0]} castShadow>
                  <boxGeometry args={[0.235, 0.38, 0.255]} />
                  <meshStandardMaterial color={skin.head} roughness={0.6} />
                </mesh>
                <mesh position={[0, -0.42, 0]}>
                  <boxGeometry args={[0.243, 0.08, 0.263]} />
                  {body}
                </mesh>
              </>
            ) : jester ? (
              <>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <boxGeometry args={[0.25, 0.42, 0.27]} />
                  <meshStandardMaterial
                    color={side === -1 ? skin.body : skin.limbs}
                    roughness={0.6}
                  />
                </mesh>
                <mesh position={[0, -0.36, 0]}>
                  <boxGeometry args={[0.275, 0.05, 0.295]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.8} />
                </mesh>
                <mesh position={[0, -0.47, 0]} castShadow>
                  <boxGeometry args={[0.235, 0.18, 0.255]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.6} />
                </mesh>
              </>
            ) : santa ? (
              <>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <boxGeometry args={[0.25, 0.42, 0.27]} />
                  {body}
                </mesh>
                <mesh position={[0, -0.34, 0]}>
                  <boxGeometry args={[0.285, 0.09, 0.305]} />
                  {fur}
                </mesh>
                <mesh position={[0, -0.47, 0]} castShadow>
                  <boxGeometry args={[0.235, 0.18, 0.255]} />
                  <meshStandardMaterial color={skin.head} roughness={0.6} />
                </mesh>
              </>
            ) : dona || seasonal ? (
              <>
                {seasonal && <Outfit id={skin.id} part="arm" side={side} />}
                <mesh position={[0, -0.14, 0]} castShadow>
                  <boxGeometry args={[0.25, 0.42, 0.27]} />
                  {body}
                </mesh>
                <mesh position={[0, -0.47, 0]} castShadow>
                  <boxGeometry args={[0.235, 0.18, 0.255]} />
                  <meshStandardMaterial color={skin.head} roughness={0.6} />
                </mesh>
              </>
            ) : baller ? (
              <>
                <mesh position={[0, -0.05, 0]} castShadow>
                  <boxGeometry args={[0.26, 0.26, 0.28]} />
                  {body}
                </mesh>
                <mesh position={[0, 0.07, 0]}>
                  <boxGeometry args={[0.264, 0.03, 0.284]} />
                  {limbs}
                </mesh>
                <mesh position={[0, -0.36, 0]} castShadow>
                  <boxGeometry args={[0.235, 0.38, 0.255]} />
                  <meshStandardMaterial color={skin.head} roughness={0.6} />
                </mesh>
              </>
            ) : christmas ? (
              <>
                <mesh position={[0, -0.14, 0]}>
                  <boxGeometry args={[0.25, 0.42, 0.27]} />{body}
                </mesh>
                {(skin.id === "elfo" ? [-0.17, -0.24, -0.31] : [-0.33]).map((y, index) => (
                  <mesh key={y} position={[0, y, 0]}>
                    <boxGeometry args={[0.255, 0.043, 0.275]} />
                    <meshStandardMaterial color={skin.id === "elfo" ? index % 2 ? "#b22234" : "#fff3dc" : skin.accent} />
                  </mesh>
                ))}
                <mesh position={[0, -0.47, 0]}>
                  <boxGeometry args={[0.235, 0.18, 0.255]} />
                  <meshStandardMaterial color={skin.id === "frosty" ? "#4a362b" : skin.head} />
                </mesh>
              </>
            ) : blocky ? (
              <>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <boxGeometry args={[0.25, 0.42, 0.27]} />
                  {body}
                </mesh>
                {[-0.2, -0.3].map((y) => (
                  <mesh key={y} position={[0, y, 0]}>
                    <boxGeometry args={[0.256, 0.05, 0.276]} />
                    {limbs}
                  </mesh>
                ))}
                <mesh position={[0, -0.45, 0]} castShadow>
                  <boxGeometry args={[0.235, 0.2, 0.255]} />
                  <meshStandardMaterial color={skin.head} roughness={0.6} />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, -0.25, 0]} castShadow>
                  <capsuleGeometry args={[0.085, 0.36, 4, 10]} />
                  {skin.style === "king" || skin.style === "runner" || mage ? body : limbs}
                </mesh>
                <mesh position={[0, -0.5, 0]}>
                  <sphereGeometry args={[0.095, 10, 8]} />
                  <meshStandardMaterial
                    color={
                      mage
                        ? MAGE_BLUE
                        : skin.style === "runner" || skin.style === "king"
                          ? skin.head
                          : skin.limbs
                    }
                    emissive={mage ? MAGE_BLUE : "#000000"}
                    emissiveIntensity={mage ? 1.2 : 0}
                  />
                </mesh>
                {mage && (
                  <mesh position={[0, -0.37, 0]}>
                    <cylinderGeometry args={[0.092, 0.092, 0.035, 10]} />
                    {glow}
                  </mesh>
                )}
              </>
            )}
          </group>
        ))}
        {/* legs */}
        {([-1, 1] as const).map((side) => (
          <group key={side} ref={side === -1 ? legL : legR} position={[side * 0.15, 0.86, 0]}>
            {cosmic && <CosmeticLimbPaint skin={cosmic} part="leg"/>}
            {viral && <ViralOutfit skin={skin} part="leg" side={side} />}
            {street || gamer ? (
              <>
                {/* baggy leg: cargo pocket (street) or neon side stripe (gamer) */}
                <mesh position={[0, -0.34, 0]} castShadow>
                  <boxGeometry args={[0.29, 0.62, 0.31]} />
                  {limbs}
                </mesh>
                {street && (
                  <>
                    <mesh position={[side * 0.155, -0.33, 0]}>
                      <boxGeometry args={[0.035, 0.2, 0.2]} />
                      <meshStandardMaterial color="#17171d" roughness={0.75} />
                    </mesh>
                    <mesh position={[side * 0.157, -0.255, 0]}>
                      <boxGeometry args={[0.04, 0.05, 0.215]} />
                      <meshStandardMaterial color="#1f1f27" roughness={0.75} />
                    </mesh>
                  </>
                )}
                {gamer && (
                  <mesh position={[side * 0.148, -0.34, 0]}>
                    <boxGeometry args={[0.012, 0.56, 0.08]} />
                    {glow}
                  </mesh>
                )}
                <mesh position={[0, -0.645, 0]}>
                  <boxGeometry args={[0.3, 0.04, 0.32]} />
                  <meshStandardMaterial color="#17171d" roughness={0.75} />
                </mesh>
                {/* black and white high-tops */}
                <mesh position={[0, -0.72, -0.06]} castShadow>
                  <boxGeometry args={[0.29, 0.15, 0.4]} />
                  <meshStandardMaterial color={skin.shoes} roughness={0.45} />
                </mesh>
                <mesh position={[0, -0.735, -0.2]}>
                  <boxGeometry args={[0.296, 0.11, 0.13]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
                <mesh position={[0, -0.735, 0.02]}>
                  <boxGeometry args={[0.296, 0.07, 0.16]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
                <mesh position={[0, -0.815, -0.06]}>
                  <boxGeometry args={[0.305, 0.05, 0.42]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
              </>
            ) : jester ? (
              <>
                <mesh position={[0, -0.34, 0]} castShadow>
                  <boxGeometry args={[0.28, 0.62, 0.28]} />
                  <meshStandardMaterial
                    color={side === -1 ? skin.limbs : skin.body}
                    roughness={0.6}
                  />
                </mesh>
                {/* pointed black shoes with a bell */}
                <mesh position={[0, -0.74, -0.06]} castShadow>
                  <boxGeometry args={[0.27, 0.17, 0.4]} />
                  <meshStandardMaterial color={skin.shoes} roughness={0.45} />
                </mesh>
                <mesh position={[0, -0.7, -0.3]} rotation={[-1.1, 0, 0]}>
                  <coneGeometry args={[0.07, 0.2, 6]} />
                  <meshStandardMaterial color={skin.shoes} roughness={0.45} />
                </mesh>
                <mesh position={[0, -0.65, -0.39]}>
                  <sphereGeometry args={[0.04, 8, 6]} />
                  <meshStandardMaterial color={skin.accent} metalness={0.9} roughness={0.25} />
                </mesh>
              </>
            ) : santa ? (
              <>
                <mesh position={[0, -0.34, 0]} castShadow>
                  <boxGeometry args={[0.28, 0.62, 0.28]} />
                  {body}
                </mesh>
                <mesh position={[0, -0.6, 0]}>
                  <boxGeometry args={[0.305, 0.09, 0.305]} />
                  {fur}
                </mesh>
                {/* black boots with a gold buckle */}
                <mesh position={[0, -0.75, -0.06]} castShadow>
                  <boxGeometry args={[0.29, 0.2, 0.4]} />
                  <meshStandardMaterial color={skin.shoes} roughness={0.35} />
                </mesh>
                <mesh position={[0, -0.72, -0.264]}>
                  <boxGeometry args={[0.12, 0.07, 0.012]} />
                  <meshStandardMaterial color="#fbbf24" metalness={0.9} roughness={0.25} />
                </mesh>
              </>
            ) : dona || seasonal ? (
              <>
                {seasonal && <Outfit id={skin.id} part="leg" side={side} />}
                <mesh position={[0, -0.34, 0]} castShadow>
                  <boxGeometry args={[0.28, 0.62, 0.28]} />
                  {limbs}
                </mesh>
                <mesh position={[0, -0.72, -0.06]} castShadow>
                  <boxGeometry args={[0.29, 0.15, 0.4]} />
                  {seasonal ? <meshStandardMaterial color={skin.shoes} /> : black}
                </mesh>
                <mesh position={[0, -0.7, -0.2]}>
                  <boxGeometry args={[0.2, 0.1, 0.13]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
                <mesh position={[0, -0.815, -0.06]}>
                  <boxGeometry args={[0.305, 0.05, 0.42]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
              </>
            ) : baller ? (
              <>
                {/* shorts, bare knee, long sock with a black stripe, white boots */}
                <mesh position={[0, -0.17, 0]} castShadow>
                  <boxGeometry args={[0.29, 0.32, 0.3]} />
                  {body}
                </mesh>
                <mesh position={[0, -0.39, 0]}>
                  <boxGeometry args={[0.25, 0.14, 0.26]} />
                  <meshStandardMaterial color={skin.head} roughness={0.6} />
                </mesh>
                <mesh position={[0, -0.56, 0]} castShadow>
                  <boxGeometry args={[0.265, 0.22, 0.275]} />
                  {body}
                </mesh>
                <mesh position={[0, -0.5, 0]}>
                  <boxGeometry args={[0.27, 0.03, 0.28]} />
                  {limbs}
                </mesh>
                <mesh position={[0, -0.72, -0.06]} castShadow>
                  <boxGeometry args={[0.29, 0.15, 0.4]} />
                  <meshStandardMaterial color={skin.shoes} roughness={0.45} />
                </mesh>
                <mesh position={[0, -0.815, -0.06]}>
                  <boxGeometry args={[0.305, 0.05, 0.42]} />
                  <meshStandardMaterial color="#d1d5db" roughness={0.5} />
                </mesh>
              </>
            ) : blocky ? (
              <>
                <mesh position={[0, -0.34, 0]} castShadow>
                  <boxGeometry args={[0.28, 0.62, 0.28]} />
                  {limbs}
                </mesh>
                <mesh position={[side * 0.142, -0.34, 0]}>
                  <boxGeometry args={[0.012, 0.62, 0.07]} />
                  {body}
                </mesh>
                {side === -1 && tex?.logoRed && (
                  <mesh position={[0, -0.47, -0.142]} rotation-y={Math.PI}>
                    <planeGeometry args={[0.15, 0.15]} />
                    <meshStandardMaterial map={tex.logoRed} transparent roughness={0.7} />
                  </mesh>
                )}
                <mesh position={[0, -0.72, -0.06]} castShadow>
                  <boxGeometry args={[0.29, 0.15, 0.4]} />
                  <meshStandardMaterial color={skin.shoes} roughness={0.45} />
                </mesh>
                <mesh position={[0, -0.815, -0.06]}>
                  <boxGeometry args={[0.305, 0.05, 0.42]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
                <mesh position={[0, -0.7, -0.262]}>
                  <boxGeometry args={[0.24, 0.09, 0.012]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, -0.36, 0]} castShadow>
                  <capsuleGeometry args={[0.105, 0.46, 4, 10]} />
                  {limbs}
                </mesh>
                <mesh position={[0, -0.76, -0.06]} castShadow>
                  <boxGeometry args={[0.2, 0.16, 0.36]} />
                  <meshStandardMaterial
                    color={skin.shoes}
                    roughness={0.4}
                    emissive={skin.shoes}
                    emissiveIntensity={0.12}
                  />
                </mesh>
                {mage && (
                  <mesh position={[0, -0.85, -0.06]}>
                    <boxGeometry args={[0.215, 0.035, 0.375]} />
                    {glow}
                  </mesh>
                )}
              </>
            )}
          </group>
        ))}

        {street && (
          <>
            {/* tattooed neck and two silver chains */}
            <mesh position={[0, 1.49, 0]}>
              <cylinderGeometry args={[0.15, 0.15, 0.08, 20]} />
              <meshStandardMaterial color="#ffffff" map={tex?.tattoo ?? null} roughness={0.65} />
            </mesh>
            {[0.105, 0.155].map((r) => (
              <mesh
                key={r}
                position={[0, 1.455, -0.166]}
                rotation={[0, 0, Math.PI]}
                scale={[1, 1.25, 1]}
              >
                <torusGeometry args={[r, 0.011, 6, 20, Math.PI]} />
                <meshStandardMaterial color={skin.accent} metalness={0.95} roughness={0.25} />
              </mesh>
            ))}
            {/* wraparound sunglasses */}
            {([-1, 1] as const).map((side) => (
              <group key={side}>
                <mesh position={[side * 0.1, 1.735, -0.2]} rotation={[0, -side * 0.42, 0]}>
                  <boxGeometry args={[0.17, 0.075, 0.03]} />
                  <meshStandardMaterial color="#050507" metalness={0.7} roughness={0.12} />
                </mesh>
                <mesh position={[side * 0.224, 1.745, -0.07]}>
                  <boxGeometry args={[0.014, 0.028, 0.2]} />
                  <meshStandardMaterial color="#050507" roughness={0.4} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 1.75, -0.226]}>
              <boxGeometry args={[0.06, 0.03, 0.02]} />
              <meshStandardMaterial color="#050507" roughness={0.4} />
            </mesh>
            {/* messy ash-brown top over a dark fade */}
            <mesh position={[0, 1.9, 0]} scale={[1, 0.5, 1]}>
              <sphereGeometry args={[0.245, 16, 10]} />
              <meshStandardMaterial color={ASH_HAIR} roughness={0.9} />
            </mesh>
            {TUFTS.map((a, i) => (
              <mesh
                key={a}
                position={[Math.cos(a) * 0.15, 1.97 + (i % 3) * 0.012, Math.sin(a) * 0.15 - 0.03]}
                rotation={[Math.sin(a) * 0.9 - 0.35, 0, -Math.cos(a) * 0.9]}
              >
                <coneGeometry args={[0.085, 0.2, 5]} />
                <meshStandardMaterial
                  color={i % 2 ? ASH_HAIR : "#84705f"}
                  roughness={0.9}
                  flatShading
                />
              </mesh>
            ))}
            {(
              [
                [0, 2.03, -0.1, -0.7],
                [-0.08, 2.03, 0, -0.45],
                [0.08, 2.03, -0.02, -0.5],
                [0, 2.02, 0.09, -0.2],
              ] as const
            ).map(([x, y, z, tilt]) => (
              <mesh key={`${x}${z}`} position={[x, y, z]} rotation={[tilt, 0, x * 3]}>
                <coneGeometry args={[0.09, 0.2, 5]} />
                <meshStandardMaterial color="#84705f" roughness={0.9} flatShading />
              </mesh>
            ))}
          </>
        )}
        {gamer && tex && (
          <>
            {/* signature print on chest and back, silver chain with a pendant */}
            <mesh position={[0, 1.08, -0.162]} rotation-y={Math.PI}>
              <planeGeometry args={[0.32, 0.16]} />
              <meshStandardMaterial map={tex.logo} transparent roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.18, 0.162]}>
              <planeGeometry args={[0.5, 0.25]} />
              <meshStandardMaterial map={tex.logo} transparent roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.455, -0.166]} rotation={[0, 0, Math.PI]} scale={[1, 1.25, 1]}>
              <torusGeometry args={[0.12, 0.013, 6, 20, Math.PI]} />
              <meshStandardMaterial color="#d1d5db" metalness={0.95} roughness={0.25} />
            </mesh>
            <mesh position={[0, 1.3, -0.172]}>
              <boxGeometry args={[0.055, 0.065, 0.02]} />
              <meshStandardMaterial color="#d1d5db" metalness={0.95} roughness={0.25} />
            </mesh>
            {/* backwards black cap with neon marks, messy black hair underneath */}
            <mesh position={[0, 1.83, 0]}>
              <sphereGeometry args={[0.25, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color="#08080b" roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.84, 0.3]} rotation={[-0.15, 0, 0]}>
              <boxGeometry args={[0.32, 0.03, 0.2]} />
              <meshStandardMaterial color="#08080b" roughness={0.7} />
            </mesh>
            <mesh position={[0.1, 1.97, -0.185]} scale={[1, 1, 0.3]}>
              <octahedronGeometry args={[0.04]} />
              {glow}
            </mesh>
            <mesh position={[0, 1.95, 0.225]} scale={[1, 1, 0.3]}>
              <octahedronGeometry args={[0.04]} />
              {glow}
            </mesh>
            {TUFTS.map((a) => (
              <mesh
                key={a}
                position={[Math.cos(a) * 0.2, 1.84, Math.sin(a) * 0.2]}
                rotation={[Math.sin(a) * 1.6, 0, -Math.cos(a) * 1.6]}
              >
                <coneGeometry args={[0.07, 0.18, 5]} />
                <meshStandardMaterial color="#0b0b0e" roughness={0.9} flatShading />
              </mesh>
            ))}
          </>
        )}
        {jester && (
          <>
            {/* two-tone tunic, ruff, gold buttons and a diamond on the back */}
            <mesh position={[0.151, 1.15, 0]}>
              <boxGeometry args={[0.302, 0.644, 0.324]} />
              {limbs}
            </mesh>
            <mesh position={[0, 1.47, 0]}>
              <cylinderGeometry args={[0.3, 0.3, 0.06, 12]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.8} />
            </mesh>
            {[1.3, 1.15, 1].map((y) => (
              <mesh key={y} position={[0, y, -0.165]}>
                <sphereGeometry args={[0.028, 8, 6]} />
                <meshStandardMaterial color={skin.accent} metalness={0.9} roughness={0.25} />
              </mesh>
            ))}
            <mesh position={[0, 1.15, 0.165]} rotation={[0, 0, Math.PI / 4]}>
              <boxGeometry args={[0.17, 0.17, 0.012]} />
              <meshStandardMaterial color={skin.accent} metalness={0.9} roughness={0.25} />
            </mesh>
            {/* jester hat: gold band and two horns with bells */}
            <mesh position={[0, 1.9, 0]}>
              <sphereGeometry args={[0.235, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
              {body}
            </mesh>
            <mesh position={[0, 1.88, 0]}>
              <cylinderGeometry args={[0.236, 0.236, 0.07, 20]} />
              <meshStandardMaterial color={skin.accent} metalness={0.9} roughness={0.25} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <group key={side}>
                <mesh position={[side * 0.16, 2.04, 0]} rotation={[0, 0, -side * 0.8]}>
                  <coneGeometry args={[0.13, 0.42, 8]} />
                  <meshStandardMaterial
                    color={side === -1 ? skin.body : skin.limbs}
                    roughness={0.6}
                  />
                </mesh>
                <mesh position={[side * 0.31, 2.19, 0]}>
                  <sphereGeometry args={[0.045, 8, 6]} />
                  <meshStandardMaterial color={skin.accent} metalness={0.9} roughness={0.25} />
                </mesh>
              </group>
            ))}
          </>
        )}
        {santa && (
          <>
            {/* coat: fur trim down the front and at the hem, black belt with a gold buckle */}
            <mesh position={[0, 1.15, -0.164]}>
              <boxGeometry args={[0.09, 0.64, 0.02]} />
              {fur}
            </mesh>
            <mesh position={[0, 0.855, 0]}>
              <boxGeometry args={[0.63, 0.09, 0.35]} />
              {fur}
            </mesh>
            <mesh position={[0, 1, 0]}>
              <boxGeometry args={[0.615, 0.085, 0.335]} />
              <meshStandardMaterial color="#0b0b0e" roughness={0.4} />
            </mesh>
            <mesh position={[0, 1, -0.172]}>
              <boxGeometry args={[0.14, 0.12, 0.02]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.9} roughness={0.25} />
            </mesh>
            <mesh position={[0, 1, -0.184]}>
              <boxGeometry args={[0.075, 0.06, 0.01]} />
              <meshStandardMaterial color="#0b0b0e" roughness={0.4} />
            </mesh>
            {/* beard, moustache and white hair at the back */}
            <mesh position={[0, 1.53, -0.1]} scale={[1.1, 0.85, 0.75]}>
              <sphereGeometry args={[0.2, 14, 10]} />
              {fur}
            </mesh>
            <mesh position={[0, 1.37, -0.17]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.11, 0.2, 8]} />
              {fur}
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh
                key={side}
                position={[side * 0.065, 1.648, -0.225]}
                rotation={[0, 0, -side * 0.3]}
                scale={[1.6, 0.7, 0.8]}
              >
                <sphereGeometry args={[0.05, 8, 6]} />
                {fur}
              </mesh>
            ))}
            <mesh position={[0, 1.6, 0]}>
              <cylinderGeometry args={[0.236, 0.236, 0.24, 16, 1, true, -Math.PI / 2, Math.PI]} />
              <meshStandardMaterial color={FUR} roughness={0.95} side={2} />
            </mesh>
            {/* hat: fur band, drooping tip and pompom */}
            <mesh position={[0, 1.9, 0]}>
              <cylinderGeometry args={[0.25, 0.25, 0.1, 20]} />
              {fur}
            </mesh>
            <mesh position={[0, 1.93, 0]}>
              <sphereGeometry args={[0.235, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
              {body}
            </mesh>
            <group position={[0, 2, 0.02]} rotation={[0.5, 0, -0.55]}>
              <mesh position={[0, 0.17, 0]}>
                <coneGeometry args={[0.2, 0.42, 12]} />
                {body}
              </mesh>
              <mesh position={[0, 0.4, 0]}>
                <sphereGeometry args={[0.075, 10, 8]} />
                {fur}
              </mesh>
            </group>
          </>
        )}
        {baller && tex && (
          <>
            {/* black collar and the number on the back */}
            <mesh position={[0, 1.475, 0]}>
              <boxGeometry args={[0.3, 0.025, 0.325]} />
              {limbs}
            </mesh>
            <mesh position={[0, 1.13, 0.162]}>
              <planeGeometry args={[0.36, 0.36]} />
              <meshStandardMaterial map={tex.logo} transparent roughness={0.7} />
            </mesh>
          </>
        )}
        {seasonal && <Outfit id={skin.id} part="body" />}
        {(baller || dona || seasonal) && (
          <>
            {/* spiky brown hair with a fringe */}
            <mesh position={[0, 1.88, 0]} scale={[1, 0.55, 1]}>
              <sphereGeometry args={[0.25, 16, 10]} />
              <meshStandardMaterial color={spikeHair} roughness={0.85} />
            </mesh>
            {SPIKES.map((a) => (
              <mesh
                key={a}
                position={[Math.cos(a) * 0.16, 1.98, Math.sin(a) * 0.16]}
                rotation={[Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6]}
              >
                <coneGeometry args={[0.095, 0.26, 6]} />
                <meshStandardMaterial color={spikeHair} roughness={0.85} flatShading />
              </mesh>
            ))}
            {([-0.07, 0.07] as const).map((x) => (
              <mesh key={x} position={[x, 2.07, 0]} rotation={[0, 0, -x * 3]}>
                <coneGeometry args={[0.1, 0.28, 6]} />
                <meshStandardMaterial color={spikeHair} roughness={0.85} flatShading />
              </mesh>
            ))}
            {([-0.11, 0, 0.11] as const).map((x) => (
              <mesh key={x} position={[x, 1.86, -0.2]} rotation={[Math.PI + 0.2, 0, x * 2]}>
                <coneGeometry args={[0.07, 0.15, 5]} />
                <meshStandardMaterial color={spikeHair} roughness={0.85} flatShading />
              </mesh>
            ))}
          </>
        )}
        {dona && tex && (
          <>
            {/* name and number on the back, gold collar */}
            <mesh position={[0, 1.15, 0.162]}>
              <planeGeometry args={[0.46, 0.46]} />
              <meshStandardMaterial map={tex.logo} transparent roughness={0.5} metalness={0.3} />
            </mesh>
            <mesh position={[0, 1.475, 0]}>
              <boxGeometry args={[0.3, 0.025, 0.325]} />
              {gold}
            </mesh>
            {/* gold chain with a pendant */}
            <mesh position={[0, 1.42, -0.03]} rotation={[1.15, 0, 0]}>
              <torusGeometry args={[0.17, 0.024, 6, 18]} />
              {gold}
            </mesh>
            <mesh position={[0, 1.27, -0.185]}>
              <boxGeometry args={[0.075, 0.1, 0.035]} />
              {gold}
            </mesh>
            {/* headphones */}
            <mesh position={[0, 1.74, 0]}>
              <torusGeometry args={[0.28, 0.024, 8, 20, Math.PI]} />
              {black}
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 0.25, 1.72, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.105, 0.105, 0.09, 16]} />
                {black}
              </mesh>
            ))}
          </>
        )}
        {hoodie && tex && (
          <>
            {/* hoodie: hem, hood, strings and the badge on chest and back */}
            <mesh position={[0, 0.855, 0]}>
              <boxGeometry args={[0.62, 0.07, 0.34]} />
              <meshStandardMaterial color={HOODIE_DARK} roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.4, 0.175]} rotation={[0.25, 0, 0]} castShadow>
              <boxGeometry args={[0.42, 0.17, 0.1]} />
              <meshStandardMaterial color={HOODIE_DARK} roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.455, -0.05]}>
              <boxGeometry args={[0.36, 0.035, 0.24]} />
              {limbs}
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 0.085, 1.37, -0.164]}>
                <boxGeometry args={[0.016, 0.17, 0.012]} />
                {limbs}
              </mesh>
            ))}
            <mesh position={[0, 1.13, -0.162]} rotation-y={Math.PI}>
              <planeGeometry args={[0.36, 0.36]} />
              <meshStandardMaterial map={tex.logo} transparent roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.11, 0.162]}>
              <planeGeometry args={[0.36, 0.36]} />
              <meshStandardMaterial map={tex.logo} transparent roughness={0.7} />
            </mesh>
            {/* headband with knot and tails */}
            <mesh position={[0, 1.8, 0]}>
              <cylinderGeometry args={[0.228, 0.228, 0.075, 28]} />
              {body}
            </mesh>
            <mesh position={[0, 1.8, 0.24]}>
              <boxGeometry args={[0.1, 0.09, 0.05]} />
              {body}
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh
                key={side}
                position={[side * 0.06, 1.66, 0.26]}
                rotation={[0.12, 0, side * 0.28]}
              >
                <boxGeometry args={[0.07, 0.26, 0.02]} />
                {body}
              </mesh>
            ))}
            {/* spiky hair */}
            <mesh position={[0, 1.88, 0]} scale={[1, 0.55, 1]}>
              <sphereGeometry args={[0.25, 16, 10]} />
              <meshStandardMaterial color={HAIR} roughness={0.85} />
            </mesh>
            {SPIKES.map((a) => (
              <mesh
                key={a}
                position={[Math.cos(a) * 0.17, 1.97, Math.sin(a) * 0.17]}
                rotation={[Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]}
              >
                <coneGeometry args={[0.1, 0.24, 6]} />
                <meshStandardMaterial color={HAIR} roughness={0.85} flatShading />
              </mesh>
            ))}
            {(
              [
                [0, 2.04, 0, 0.12],
                [-0.09, 2.02, -0.06, -0.25],
                [0.09, 2.02, 0.05, 0.3],
              ] as const
            ).map(([x, y, z, tilt]) => (
              <mesh key={x} position={[x, y, z]} rotation={[0, 0, tilt]}>
                <coneGeometry args={[0.1, 0.24, 6]} />
                <meshStandardMaterial color={HAIR} roughness={0.85} flatShading />
              </mesh>
            ))}
          </>
        )}
        {skin.style === "runner" && (
          <>
            {([-1, 1] as const).map(side => (
              <mesh key={side} position={[side * 0.082, 1.721, -0.212]} scale={[1, 1.27, 0.68]}>
                <sphereGeometry args={[0.021, 8, 6]} />
                {black}
              </mesh>
            ))}
            <mesh position={[0, 1.648, -0.225]} scale={[1, 0.32, 0.34]}>
              <sphereGeometry args={[0.043, 8, 6]} />
              <meshStandardMaterial color="#805346" roughness={0.8} />
            </mesh>
            <mesh position={[0, 1.8, 0]}>
              <sphereGeometry args={[0.245, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              {glow}
            </mesh>
            <mesh position={[0, 1.8, -0.27]} rotation={[0.15, 0, 0]}>
              <boxGeometry args={[0.3, 0.03, 0.22]} />
              {glow}
            </mesh>
            <mesh position={[0, 1.2, 0.3]} castShadow>
              <boxGeometry args={[0.4, 0.46, 0.2]} />
              <meshStandardMaterial color="#1e1b4b" roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.2, 0.405]}>
              <boxGeometry args={[0.28, 0.06, 0.02]} />
              {glow}
            </mesh>
          </>
        )}
        {skin.style === "robot" && (
          <>
            <mesh position={[0, 1.72, -0.205]}>
              <boxGeometry args={[0.34, 0.1, 0.02]} />
              {glow}
            </mesh>
            <mesh position={[0, 1.72, 0.205]}>
              <boxGeometry args={[0.2, 0.06, 0.02]} />
              {glow}
            </mesh>
            <mesh position={[0, 2.02, 0]}>
              <cylinderGeometry args={[0.015, 0.015, 0.28, 6]} />
              {limbs}
            </mesh>
            <mesh position={[0, 2.18, 0]}>
              <sphereGeometry args={[0.06, 10, 8]} />
              {glow}
            </mesh>
            <mesh position={[0, 1.18, 0.185]}>
              <boxGeometry args={[0.36, 0.3, 0.02]} />
              <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 1.18, 0.2]}>
              <circleGeometry args={[0.08, 16]} />
              {glow}
            </mesh>
          </>
        )}
        {skin.style === "ninja" && (
          <>
            <mesh position={[0, 1.76, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.232, 0.035, 8, 20]} />
              {glow}
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 0.07, 1.68, 0.36]} rotation={[0.5, side * 0.3, 0]}>
                <boxGeometry args={[0.07, 0.02, 0.32]} />
                {glow}
              </mesh>
            ))}
            <mesh position={[0, 1.7, -0.215]}>
              <boxGeometry args={[0.26, 0.05, 0.02]} />
              <meshStandardMaterial color="#f2c9a0" />
            </mesh>
            {([-1, 1] as const).map(side => (
              <mesh key={side} position={[side * 0.083, 1.702, -0.229]} scale={[1, 1.1, 0.45]}>
                <sphereGeometry args={[0.016, 8, 6]} />
                {black}
              </mesh>
            ))}
            <mesh position={[0.02, 1.3, 0.28]} rotation={[0, 0, 0.75]} castShadow>
              <boxGeometry args={[0.05, 1.05, 0.04]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.98, 0]}>
              <cylinderGeometry args={[0.265, 0.265, 0.07, 14]} />
              {glow}
            </mesh>
          </>
        )}
        {skin.style === "astro" && (
          <>
            <mesh position={[0, 1.72, 0]}>
              <sphereGeometry args={[0.31, 20, 16]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.2} />
            </mesh>
            <mesh position={[0, 1.73, -0.13]}>
              <sphereGeometry args={[0.22, 16, 12]} />
              <meshStandardMaterial
                color={skin.accent}
                metalness={1}
                roughness={0.12}
                emissive={skin.accent}
                emissiveIntensity={0.25}
              />
            </mesh>
            <mesh position={[0, 1.2, 0.32]} castShadow>
              <boxGeometry args={[0.46, 0.56, 0.24]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh key={side} position={[side * 0.13, 0.9, 0.34]}>
                <cylinderGeometry args={[0.06, 0.09, 0.14, 10]} />
                <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2} />
              </mesh>
            ))}
            <mesh position={[0, 1.02, 0]}>
              <cylinderGeometry args={[0.27, 0.27, 0.06, 14]} />
              <meshStandardMaterial color="#2563eb" />
            </mesh>
          </>
        )}
        {skin.style === "king" && (
          <>
            <mesh position={[0, 1.95, 0]}>
              <cylinderGeometry args={[0.21, 0.18, 0.13, 12, 1, true]} />
              <meshStandardMaterial
                color="#fde047"
                metalness={1}
                roughness={0.2}
                emissive="#f59e0b"
                emissiveIntensity={0.4}
                side={2}
              />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <mesh
                key={i}
                position={[
                  Math.cos((i / 6) * Math.PI * 2) * 0.2,
                  2.07,
                  Math.sin((i / 6) * Math.PI * 2) * 0.2,
                ]}
              >
                <coneGeometry args={[0.045, 0.14, 6]} />
                <meshStandardMaterial
                  color="#fde047"
                  metalness={1}
                  roughness={0.2}
                  emissive="#f59e0b"
                  emissiveIntensity={0.4}
                />
              </mesh>
            ))}
            <mesh position={[0, 1.96, -0.2]}>
              <octahedronGeometry args={[0.055]} />
              {glow}
            </mesh>
            <group ref={cape} position={[0, 1.45, 0.24]}>
              <mesh position={[0, -0.5, 0.02]} castShadow>
                <boxGeometry args={[0.66, 1, 0.04]} />
                <meshStandardMaterial color={skin.accent} roughness={0.8} />
              </mesh>
            </group>
            <mesh position={[0, 1.45, 0]}>
              <cylinderGeometry args={[0.3, 0.3, 0.08, 14]} />
              <meshStandardMaterial color="#fff7ed" roughness={0.9} />
            </mesh>
          </>
        )}
        {mage && (
          <>
            {/* hood, open at the front, with a pointed tip */}
            <mesh position={[0, 1.72, 0.03]} castShadow>
              <sphereGeometry args={[0.285, 20, 14, Math.PI * 1.5 + 0.62, Math.PI * 2 - 1.24]} />
              <meshStandardMaterial color={skin.body} roughness={0.75} side={2} />
            </mesh>
            <mesh position={[0, 1.93, 0.14]} rotation={[0.85, 0, 0]}>
              <coneGeometry args={[0.13, 0.3, 8]} />
              <meshStandardMaterial color={skin.body} roughness={0.75} />
            </mesh>
            {/* glowing eye slits on the gold mask */}
            {([-1, 1] as const).map((side) => (
              <mesh
                key={side}
                position={[side * 0.085, 1.73, -0.218]}
                rotation={[0, 0, side * 0.3]}
              >
                <boxGeometry args={[0.075, 0.022, 0.03]} />
                <meshStandardMaterial
                  color={MAGE_BLUE}
                  emissive={MAGE_BLUE}
                  emissiveIntensity={2.2}
                />
              </mesh>
            ))}
            {/* collar, belt and chest rune */}
            <mesh position={[0, 1.44, 0]}>
              <cylinderGeometry args={[0.27, 0.34, 0.11, 14]} />
              {body}
            </mesh>
            <mesh position={[0, 0.98, 0]}>
              <cylinderGeometry args={[0.262, 0.262, 0.05, 14]} />
              <meshStandardMaterial color={skin.head} metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 1.2, -0.25]} scale={[1, 1.4, 0.25]}>
              <octahedronGeometry args={[0.075]} />
              {glow}
            </mesh>
            {/* short mantle with a rune on the back */}
            <group ref={cape} position={[0, 1.45, 0.24]}>
              <mesh position={[0, -0.34, 0.02]} castShadow>
                <boxGeometry args={[0.6, 0.68, 0.04]} />
                {body}
              </mesh>
              <mesh position={[0, -0.3, 0.045]} rotation={[0, 0, Math.PI / 4]}>
                <boxGeometry args={[0.17, 0.17, 0.012]} />
                {glow}
              </mesh>
              <mesh position={[0, -0.665, 0.02]}>
                <boxGeometry args={[0.6, 0.03, 0.045]} />
                {glow}
              </mesh>
            </group>
            {/* energy ring floating behind the head */}
            <mesh position={[0, 1.86, 0.4]}>
              <torusGeometry args={[0.21, 0.016, 8, 28]} />
              <meshStandardMaterial
                color={MAGE_BLUE}
                emissive={MAGE_BLUE}
                emissiveIntensity={2.2}
              />
            </mesh>
          </>
        )}
      </group>
      {tag && (
        <sprite position={[0, 2.42, 0]} scale={[1.2, 0.3, 1]}>
          <spriteMaterial map={tag} transparent depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
      )}
      {rankTag && (
        <sprite position={[0, tag ? 2.74 : 2.42, 0]} scale={[0.96, 0.3, 1]}>
          <spriteMaterial
            map={rankTag}
            transparent
            depthWrite={false}
            fog={false}
            toneMapped={false}
          />
        </sprite>
      )}
    </>
  );
}
