import { useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type KuramaPose = "idle" | "roar" | "charge" | "attack";
type Props = { pose?: KuramaPose; scale?: number };

const fur = "#e86b23", dark = "#713019", cream = "#ffd09a";
function Shape({position, size, color=fur, rotation=[0,0,0]}:{position:[number,number,number];size:[number,number,number];color?:string;rotation?:[number,number,number]}) {
  return <mesh position={position} scale={size} rotation={rotation}><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color={color} roughness={0.82}/></mesh>;
}
function Fang({position, size=0.23, flip=false}:{position:[number,number,number];size?:number;flip?:boolean}) {
  return <mesh position={position} rotation={[flip?Math.PI:0,0,0]}><coneGeometry args={[size*0.34,size,8]}/><meshStandardMaterial color="#fff1d4"/></mesh>;
}
function Tail({index,pose}:{index:number;pose:KuramaPose}) {
  const joints=useRef<(THREE.Group|null)[]>([]);
  const spread=(index-4)*0.26;
  useFrame(({clock})=>{
    const t=clock.elapsedTime;
    const energy=pose==="charge"||pose==="attack"?1.6:1;
    joints.current.forEach((j,k)=>{if(j){j.rotation.x=-0.13+Math.sin(t*2.1+index*0.8-k*0.55)*0.16*energy;j.rotation.z=Math.sin(t*1.6+index*0.9-k*0.4)*0.11*energy;}});
  });
  function segment(k:number):ReactNode {
    if(k===8)return null;
    const r=0.48*(1-k/9);
    return <group position={[0,k===0?0:0.78,0]} ref={el=>{joints.current[k]=el;}}>
      <Shape position={[0,0.43,0]} size={[r,0.65,r]} color={k>5?dark:fur}/>
      {segment(k+1)}
    </group>;
  }
  return <group position={[(index-4)*0.17,2.05,-2.1]} rotation={[-0.8,0,-spread]}>{segment(0)}</group>;
}
export function KuramaModel({pose="idle",scale=1}:Props) {
  const body=useRef<THREE.Group>(null), head=useRef<THREE.Group>(null), jaw=useRef<THREE.Group>(null);
  const legs=useRef<(THREE.Group|null)[]>([]);
  const aura=useRef<THREE.Group>(null);
  useFrame(({clock},dt)=>{
    const t=clock.elapsedTime, active=pose!=="idle";
    const smooth=1-Math.exp(-dt*7);
    if(body.current){body.current.position.y=Math.sin(t*2)*0.045;body.current.scale.y=1+Math.sin(t*2)*0.018;}
    if(head.current){head.current.rotation.x=THREE.MathUtils.lerp(head.current.rotation.x,pose==="charge"?-0.22:pose==="attack"?0.25:Math.sin(t*1.3)*0.045,smooth);head.current.rotation.y=Math.sin(t*0.8)*0.08;}
    if(jaw.current)jaw.current.rotation.x=THREE.MathUtils.lerp(jaw.current.rotation.x,active?0.48:0.04,smooth);
    legs.current.forEach((l,i)=>{if(l)l.rotation.x=Math.sin(t*1.8+i)*0.035;});
    if(aura.current){aura.current.rotation.y=t*0.32;aura.current.children.forEach((p,i)=>{p.position.y=0.4+((t*0.7+i*0.37)%4.8);p.scale.setScalar((active?1.4:0.7)*(0.7+0.3*Math.sin(t*3+i)));});}
  });
  return <group scale={scale}>
    <group ref={body}>
      <Shape position={[0,2.25,-0.5]} size={[1.18,1.25,2.25]}/>
      <Shape position={[0,2.6,0.95]} size={[1.22,1.48,1.15]}/>
      <Shape position={[0,2.1,1.5]} size={[0.84,1.05,0.66]} color={cream}/>
      {[-1,1].map((side)=>[0,1].map(back=><group key={side+":"+back} position={[side*0.88,1.95,back?-1.65:1.05]} ref={el=>{legs.current[(side===1?2:0)+back]=el;}}>
        <Shape position={[0,-0.38,0]} size={[0.48,0.92,0.53]}/>
        <Shape position={[0,-1.28,0.2]} size={[0.4,0.62,0.42]}/>
        <Shape position={[0,-1.72,0.48]} size={[0.51,0.28,0.69]}/>
        {[-1,0,1].map(i=><mesh key={i} position={[i*0.25,-1.73,1.04]} rotation={[Math.PI/2,0,0]}><coneGeometry args={[0.1,0.36,8]}/><meshStandardMaterial color="#38231c"/></mesh>)}
      </group>))}
      <group ref={head} position={[0,3.15,1.65]}>
        <Shape position={[0,0.25,0]} size={[0.98,0.86,0.98]}/>
        <Shape position={[0,-0.16,0.85]} size={[0.63,0.42,0.85]} color={cream}/>
        <Shape position={[0,0.02,1.55]} size={[0.32,0.2,0.22]} color="#24161a"/>
        {[-1,1].map(s=><group key={s}>
          <mesh position={[s*0.65,1.0,-0.2]} rotation={[0,0,-s*0.32]}><coneGeometry args={[0.38,1.45,5]}/><meshStandardMaterial color={fur}/></mesh>
          <mesh position={[s*0.65,1.05,0.02]} rotation={[0,0,-s*0.32]}><coneGeometry args={[0.21,0.92,5]}/><meshStandardMaterial color={dark}/></mesh>
          <Shape position={[s*0.53,0.37,0.69]} size={[0.34,0.19,0.19]} color="#30151a" rotation={[0,s*0.25,s*0.3]}/>
          <mesh position={[s*0.53,0.37,0.85]} scale={[0.22,0.12,0.07]}><sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#ff351c" emissive="#ff2100" emissiveIntensity={2}/></mesh>
          <Shape position={[s*0.53,0.37,0.92]} size={[0.045,0.11,0.025]} color="#14080a"/>
          <Shape position={[s*0.7,0.02,0.67]} size={[0.1,0.29,0.08]} color={dark} rotation={[0,0,s*0.65]}/>
          <Fang position={[s*0.38,-0.43,1.08]} size={0.37} flip/>
        </group>)}
        <group ref={jaw} position={[0,-0.42,0.25]}>
          <Shape position={[0,-0.09,0.63]} size={[0.56,0.22,0.75]} color={cream}/>
          <Shape position={[0,0.06,0.65]} size={[0.43,0.07,0.59]} color="#4b161c"/>
          {[-1,1].map(s=><Fang key={s} position={[s*0.38,0.15,0.96]} size={0.26}/>)}
        </group>
      </group>
      {Array.from({length:9},(_,i)=><Tail key={i} index={i} pose={pose}/>)}
    </group>
    <group ref={aura}>{Array.from({length:24},(_,i)=><mesh key={i} position={[Math.cos(i*2.4)*(2+i%3*0.4),i%5,Math.sin(i*2.4)*(2+i%3*0.4)]}><octahedronGeometry args={[0.09,0]}/><meshBasicMaterial color={i%2?"#ff8a23":"#ffca55"} transparent opacity={0.75}/></mesh>)}</group>
  </group>;
}
export default KuramaModel;
