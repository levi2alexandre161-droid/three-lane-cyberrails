import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { BoxGeometry, Color, CylinderGeometry, Object3D, type Group, type InstancedMesh } from "three";
import type { SimState } from "../sim/sim";
import { LANES } from "../sim/sim";
import { nameTagTexture } from "./textures";
import { uploadInstances } from "./view-frustum";
import { willPresent } from "./presentation";

type Marker = NonNullable<SimState["scenery"]>[number];
type Vector = [number, number, number];
const cube = new BoxGeometry();
const round = new CylinderGeometry(1, 1, 1, 8);
const teal = "#5cf4d5";

function Block({ at, size, color, angle = 0, light = false }: { at: Vector; size: Vector; color: string; angle?: number; light?: boolean }) {
  return <mesh geometry={cube} position={at} scale={size} rotation-y={angle}>
    {light ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshLambertMaterial color={color} />}
  </mesh>;
}

function Crossover({ lane }: {lane:number}) {
  const inward = lane === 0 ? 1 : -1;
  return <group position-x={LANES[lane]}>
    {[0, 1].map(segment => <group key={segment} position={[inward * (segment + 0.5) * 2.3, 0, -12 - segment * 16]} rotation-y={-inward * Math.atan2(2.3, 8)}>
      {[-0.48,0.48].map(x => <Block key={x} at={[x, 0.08, 0]} size={[0.09,0.1,8.3]} color="#b0bbcf" />)}
      {[-3,-1.5,0,1.5,3].map(z => <Block key={z} at={[0, 0.045, z]} size={[1.45,0.06,0.24]} color="#59423b" />)}
    </group>)}
    {[3,19].map(z => <group key={z} position={[inward * (z === 3 ? 0 : 2.3), 0.12, -z]}>
      <Block at={[0,0,0]} size={[0.55,0.024,0.14]} color="#ffe080" light />
      <Block at={[inward*0.21,0,-0.12]} size={[0.29,0.025,0.1]} color="#ffe080" angle={inward*0.7} light />
    </group>)}
  </group>;
}

function Station({ secret, lane, low }: {secret:boolean; lane:number; low:boolean}) {
  const sides = secret ? [lane === 0 ? -1 : 1] : [-1,1];
  const length= secret ? 26 : 40;
  return <>
    {sides.map(side => <group key={side} position={[side*4.25,0,-length/2-3]}>
      <Block at={[0,0.28,0]} size={[1.9,0.56,length]} color={secret?"#322948":"#758ba3"} />
      <Block at={[-side*.94,.57,0]} size={[.11,.035,length]} color={secret?teal:"#ffc86a"} light />
      {(low ? [-length*.4, length*.4] : [-length*.4,-length*.12,length*.12,length*.4]).map(z => <group key={z} position-z={z}>
        <Block at={[side*.42,3.2,0]} size={[.24,5.8,.24]} color={secret?"#344156":"#31485e"} />
        <Block at={[-side*.6,5.96,0]} size={[2.4,.14,.22]} color={secret?teal:"#c0f0ff"} light />
      </group>)}
      <Block at={[-side*.6,6.08,0]} size={[3,.16,length]} color={secret?"#382a50":"#385777"} />
    </group>)}
    {!secret && <Block at={[0,6.6,-20]} size={[10.9,.28,24]} color="#66859a" />}
  </>;
}

function SeaBridge({ length, low }: { length:number; low:boolean }) {
  const ripples = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (ripples.current) ripples.current.position.x = Math.sin(clock.elapsedTime * 1.3) * .9;
  });
  return <>
    {[-1,1].map(side => <group key={side} position={[side*21,0,-length/2]}>
      <Block at={[0,.23,0]} size={[34,.16,length]} color="#1788a2" />
      <Block at={[-side*16.65,.51,0]} size={[.18,.78,length]} color="#365c72" />
      <Block at={[-side*16.65,.96,0]} size={[.13,.076,length]} color="#ffdda4" />
      <mesh geometry={round} position={[side*8,.27,-14]} scale={[4,.52,3.2]}><meshLambertMaterial color="#d1b07a" /></mesh>
      <mesh geometry={round} position={[side*8,.8,-14]} scale={[2.7,.7,2.1]}><meshLambertMaterial color="#397c76" /></mesh>
    </group>)}
    {!low && <group ref={ripples}>{Array.from({ length:12 }, (_,i) => <Block key={i} at={[(i%2===0?-1:1)*(6+i%4*4),.32,-5-i*4.3]}
      size={[1.8+i%3,.015,.17]} color="#98dfec" light />)}</group>}
  </>;
}

function Hologram() {
  const label=useMemo(()=>nameTagTexture("HOLOGRAMA",teal),[]);
  useEffect(()=>()=>label.dispose(),[label]);
  return <group position={[0,1.35,-15]}>
    <mesh geometry={cube} scale={[1.8,2.35,18]}>
      <meshBasicMaterial color="#54ffe6" transparent opacity={0.15} depthWrite={false} toneMapped={false} />
    </mesh>
    {[-8,-4,0,4,8].map(z => <mesh key={z} geometry={cube} position-z={z} scale={[1.88,2.42,.2]}>
      <meshBasicMaterial color="#62e7ff" transparent opacity={0.29} wireframe depthWrite={false} />
    </mesh>)}
    <Block at={[0,1.35,4]} size={[1.6,.07,9]} color="#67ffee" light />
    <mesh position={[0,.85,9.05]}><planeGeometry args={[1.65,.42]} />
      <meshBasicMaterial map={label} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  </group>;
}

const peopleColors=["#ab4545","#4c80a7","#9f7145"].map(color=>new Color(color));
const skin=new Color("#d2916b"), clothing=new Color("#263348"), windows=new Color("#427682");

function Residents({ sim, low }: {sim: {current:SimState}; low:boolean}) {
  const group = useRef<InstancedMesh>(null);
  const dummy = useMemo(()=>new Object3D(),[]);
  const people=low?3:7;
  useFrame(({camera, clock}) => {
    const mesh=group.current;
    if (!mesh || !willPresent(camera, clock.elapsedTime)) return;
    let count=0;
    function part(at: Vector, scale: Vector, color: Color, angle=0) {
      dummy.position.set(...at);
      dummy.scale.set(...scale);
      dummy.rotation.set(0,0,angle);
      dummy.updateMatrix();
      mesh!.setMatrixAt(count,dummy.matrix);
      mesh!.setColorAt(count++,color);
    }
    for(let i=0;i<people;i++) {
      const z=((sim.current.distance+i*14)%82)-70;
      const at=sim.current.distance-z;
      if(sim.current.scenery?.some(marker=>marker.kind==="ocean" && at>=marker.at && at<=marker.at+marker.length)) continue;
      const inWindow=i%3===2;
      const x=(i%2===0?-1:1)*(inWindow ? 6.65 : 5.22);
      const floor=inWindow ? 2.65 : .07;
      const walk=Math.sin(clock.elapsedTime*4+i);
      const y=floor+walk*.035;
      if(inWindow) part([x,floor+.58,z-.17],[.9,1.35,.2],windows);
      part([x,y+.77,z],[.34,.56,.25],peopleColors[i%3]!);
      part([x,y+1.15,z],[.25,.25,.25],skin);
      part([x+.26,y+.84,z],[.1,.44,.12],skin,.22+walk*.18+(Math.abs(z)<9?1.1:0));
      part([x-.09,y+.29,z+walk*.07],[.13,.45,.18],clothing);
      part([x+.09,y+.29,z-walk*.07],[.13,.45,.18],clothing);
    }
    mesh.count=count;
    uploadInstances(mesh.instanceMatrix,count);
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  });
  return <instancedMesh ref={group} args={[cube,undefined,people*6]} frustumCulled={false} count={0}>
    <meshLambertMaterial />
  </instancedMesh>;
}

function SceneryPiece({ marker, sim, low }: {marker:Marker; sim:{current:SimState}; low:boolean}) {
  const group=useRef<Group>(null);
  useFrame(() => {
    if (!group.current) return;
    group.current.position.z = sim.current.distance-marker.at;
    group.current.visible = group.current.position.z > -130 && group.current.position.z < marker.length+30;
  });
  return <group ref={group} visible={false}>
    {marker.kind==="crossing" && <Crossover lane={marker.lane} />}
    {(marker.kind==="station" || marker.kind==="secret") && <Station secret={marker.kind==="secret"} lane={marker.lane} low={low} />}
    {marker.kind==="lift" && <group position={[LANES[marker.lane]!,0,-21]}>
      {[-.99,.99].map(x => <Block key={x} at={[x,0.15,0]} size={[.075,.26,25]} color="#ffc65a" light />)}
    </group>}
    {marker.kind==="ocean" && <SeaBridge length={marker.length} low={low} />}
    {marker.kind==="hologram" && <Hologram />}
  </group>;
}

export function ExpansionScenery({ sim, low, city }: {sim:{current:SimState}; low:boolean; city:boolean}) {
  const [pieces,setPieces]=useState<Marker[]>([]);
  useFrame(() => {
    const markers=sim.current.scenery;
    if ((markers?.length ?? 0)!==pieces.length || markers?.[0]!==pieces[0] || markers?.at(-1)!==pieces.at(-1))
      setPieces(markers?.slice() ?? []);
  });
  return <>
    {city && <Residents sim={sim} low={low} />}
    {pieces.map(marker=><SceneryPiece key={marker.at} marker={marker} sim={sim} low={low} />)}
  </>;
}
