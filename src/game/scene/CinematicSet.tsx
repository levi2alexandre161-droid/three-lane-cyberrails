import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, CanvasTexture, Color, type Group, type InstancedMesh, MeshLambertMaterial, Object3D, SRGBColorSpace } from "three";
import type { Phase } from "./GameCanvas";
import { forEachPaintSegment, INTRO_END, PAINT_END, PAINT_PANEL, PAINT_START, progress, samplePaint, smooth } from "./cinematic-timing";
import { uploadInstances } from "./view-frustum";
import { willPresent } from "./presentation";

export function CinematicSet({ phase, elapsed, effects, trainColor }: {
  phase: { current: Phase }; elapsed: { current: number }; effects: number; trainColor: string;
}) {
  const train = useRef<Group>(null);
  const mist = useRef<InstancedMesh>(null);
  const lastInkFrame = useRef(-1);
  const particles = effects > 0.5 ? 12 : 6;
  const resources = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 96;
    const context = canvas.getContext("2d")!;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    const box = new BoxGeometry();
    const steel = new MeshLambertMaterial({ color: "#3f4e66" });
    const glass = new MeshLambertMaterial({ color: "#173a57", emissive: "#23536c", emissiveIntensity: 0.34 });
    const cream = new MeshLambertMaterial({ color: "#c8d9cf" });
    return { canvas, context, texture, box, steel, glass, cream, dummy: new Object3D() };
  }, []);
  useEffect(() => () => {
    for (const part of [resources.texture, resources.box, resources.steel, resources.glass, resources.cream]) part.dispose();
  }, [resources]);

  useFrame(({ camera, clock }) => {
    if (!train.current || !mist.current || !willPresent(camera, clock.elapsedTime)) return;
    const launching = phase.current === "launch";
    train.current.visible = launching;
    mist.current.count = 0;
    if (!launching) {
      lastInkFrame.current = -1;
      return;
    }
    const time = elapsed.current;
    train.current.position.z = -smooth(progress(time, 3.74, INTRO_END)) * 22;
    const ink = Math.floor(progress(time, PAINT_START, PAINT_END) * 52);
    if (ink !== lastInkFrame.current) {
      lastInkFrame.current = ink;
      const { canvas, context, texture } = resources;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.beginPath();
      forEachPaintSegment(ink / 52, ([x, y], nextX, nextY) => {
        context.moveTo(x * canvas.width, y * canvas.height);
        context.lineTo(nextX * canvas.width, nextY * canvas.height);
      });
      context.lineCap = "round";
      context.strokeStyle = "#492766";
      context.lineWidth = 12;
      context.stroke();
      context.strokeStyle = "#67e9bd";
      context.lineWidth = 7;
      context.stroke();
      context.strokeStyle = "#f8edb0";
      context.lineWidth = 2.3;
      context.stroke();
      texture.needsUpdate = true;
    }
    const point = samplePaint(time);
    if (!point.spraying) return;
    const { dummy } = resources;
    for (let index = 0; index < particles; index++) {
      const age = (time * 4 + index * 0.173) % 1;
      const radius = 0.025 + age * 0.099;
      const angle = index * 2.4;
      dummy.position.set(PAINT_PANEL.x - 0.23 + age * 0.215,
        point.y + Math.sin(angle) * radius + age * 0.06, point.z + Math.cos(angle) * radius);
      dummy.scale.setScalar(0.018 + 0.026 * (1 - age));
      dummy.updateMatrix();
      mist.current.setMatrixAt(index, dummy.matrix);
    }
    mist.current.count = particles;
    uploadInstances(mist.current.instanceMatrix, particles);
  });

  const livery = useMemo(() => new Color(trainColor).lerp(new Color("#449291"), 0.51), [trainColor]);
  return <>
    <group ref={train} visible={false}>
      <mesh geometry={resources.box} position={[2.39, 1.47, -2.9]} scale={[2.1, 2.54, 8]}>
        <meshLambertMaterial color={livery} />
      </mesh>
      <mesh geometry={resources.box} material={resources.steel} position={[2.39, 0.35, -2.9]} scale={[1.78, 0.32, 7.98]} />
      <mesh geometry={resources.box} material={resources.cream} position={[2.39, 2.78, -2.9]} scale={[2.15, 0.20, 8.04]} />
      <mesh geometry={resources.box} material={resources.cream} position={[1.322, 0.72, -2.9]} scale={[0.03, 0.11, 7.96]} />
      {[-5.9, -4.44, -2.99, -1.54, -0.10].map(z =>
        <mesh key={z} geometry={resources.box} material={resources.glass} position={[1.33, 2.25, z]} scale={[0.055, 0.58, 1.04]} />)}
      <mesh geometry={resources.box} material={resources.steel} position={[1.329, PAINT_PANEL.y, PAINT_PANEL.z]} scale={[0.035, PAINT_PANEL.height + 0.04, PAINT_PANEL.width + 0.06]} />
      <mesh position={[PAINT_PANEL.x - 0.012, PAINT_PANEL.y, PAINT_PANEL.z]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[PAINT_PANEL.width, PAINT_PANEL.height]} />
        <meshBasicMaterial map={resources.texture} transparent depthWrite={false} />
      </mesh>
      {[-5.75, -.10].map(z => <mesh key={z} material={resources.steel} position={[1.54, 0.28, z]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.27, 0.27, 0.16, 10]} />
      </mesh>)}
    </group>
    <instancedMesh ref={mist} args={[undefined, undefined, particles]} count={0} frustumCulled={false}>
      <sphereGeometry args={[1, 5, 4]} />
      <meshBasicMaterial color="#8af1cd" transparent opacity={0.45} depthWrite={false} />
    </instancedMesh>
  </>;
}
