import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BoxGeometry, CanvasTexture, Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from "three";
import { SIGNAL_ROLES, signalAspect, type SignalRole } from "../../../supabase/functions/_shared/runner/course";
import { entityX, type SimState } from "../sim/sim";
import { willPresent } from "./presentation";
import { uploadInstances } from "./view-frustum";

const labels: Record<SignalRole, string> = { clear: "LIVRE", siding: "TREM", upper: "↑ RAMPA", lower: "↓ AGACHE", gate: "PORTÃO", jump: "↑ SALTE", blocked: "TREM", "roof-end": "FIM DO TETO" };
const lampColor = { green: new Color("#52ffae"), amber: new Color("#ffd064"), red: new Color("#ff3a49") };
const maximum = 24;

export function TrackSignals({ sim }: { sim: { current: SimState } }) {
  const batch = useMemo(() => {
    const box = new BoxGeometry();
    const plane = new PlaneGeometry();
    const pole = new MeshLambertMaterial({ color: "#233844" });
    const light = new MeshBasicMaterial({ toneMapped: false });
    const textures = SIGNAL_ROLES.map(role => {
      const canvas = document.createElement("canvas");
      canvas.width = 192;
      canvas.height = 62;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#071620";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#bfe7ed";
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, 186, 56);
      ctx.fillStyle = "#f1fbff";
      ctx.textAlign = "center";
      ctx.font = "bold 31px system-ui";
      ctx.fillText(labels[role], 96, 42);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      return texture;
    });
    const materials = textures.map(map => new MeshBasicMaterial({ map, toneMapped: false }));
    const make = (geometry: BoxGeometry | PlaneGeometry, material: MeshBasicMaterial | MeshLambertMaterial) => {
      const mesh = new InstancedMesh(geometry, material, maximum);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.count = 0;
      return mesh;
    };
    const housing = make(box, pole);
    const lenses = make(box, light);
    lenses.setColorAt(0, lampColor.green);
    lenses.instanceColor?.setUsage(DynamicDrawUsage);
    const panels = materials.map(material => make(plane, material));
    return { all: [housing, lenses, ...panels], housing, lenses, panels, box, plane, pole, light, textures, materials, temp: new Object3D() };
  }, []);
  useEffect(() => () => {
    batch.all.forEach(mesh => mesh.dispose());
    [batch.box, batch.plane, batch.pole, batch.light, ...batch.textures, ...batch.materials].forEach(resource => resource.dispose());
  }, [batch]);
  useFrame(({ camera, clock }) => {
    if (!willPresent(camera, clock.elapsedTime)) return;
    for (const mesh of batch.all) mesh.count = 0;
    for (const entity of sim.current.entities) {
      if (!entity.signal || entity.z < -125 || entity.z > 16 || batch.lenses.count === maximum) continue;
      const x = entityX(entity) - 0.83;
      const z = entity.z;
      const lift = entity.signal === "roof-end" ? 1.3 : 0;
      const { temp } = batch;
      temp.position.set(x, 1.65 + lift / 2, z);
      temp.scale.set(0.15, 3.3 + lift, 0.15);
      temp.updateMatrix();
      batch.housing.setMatrixAt(batch.housing.count++, temp.matrix);
      temp.position.set(x, 3.14 + lift, z + 0.12);
      temp.scale.set(0.28, 0.26, 0.12);
      temp.updateMatrix();
      batch.lenses.setColorAt(batch.lenses.count, lampColor[signalAspect(entity.signal, -z + 9)]);
      batch.lenses.setMatrixAt(batch.lenses.count++, temp.matrix);
      temp.position.set(x + 0.46, 2.7 + lift, z + 0.13);
      temp.scale.set(1.42, 0.46, 1);
      temp.updateMatrix();
      const sign = batch.panels[SIGNAL_ROLES.indexOf(entity.signal)]!;
      sign.setMatrixAt(sign.count++, temp.matrix);
    }
    for (const mesh of batch.all) {
      mesh.visible = mesh.count > 0;
      uploadInstances(mesh.instanceMatrix, mesh.count);
    }
    if (batch.lenses.count && batch.lenses.instanceColor) batch.lenses.instanceColor.needsUpdate = true;
  });
  return <group name="rail-signals">{batch.all.map((mesh, i) => <primitive key={i} object={mesh} dispose={null} />)}</group>;
}
