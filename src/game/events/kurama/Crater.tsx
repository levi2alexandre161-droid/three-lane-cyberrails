import {useMemo} from "react";
import * as THREE from "three";
type Props={position:[number,number,number];progress:number;laneSpacing:number;trackHalfWidth:number;quality?:"low"|"medium"|"high"};
// This component replaces a local surface patch. The host must hide the
// original ground and rails within its footprint and disable their collisions.
export function Crater({position,progress,laneSpacing,trackHalfWidth,quality="medium"}:Props){
 const p=THREE.MathUtils.clamp(progress,0,1);
 const radius=Math.max(trackHalfWidth+1.5,laneSpacing+2);
 const length=radius*1.45;
 const n=quality==="low"?16:quality==="medium"?24:36;
 const sectors=useMemo(()=>Array.from({length:n},(_,i)=>{
  const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2;
  const r=1+.09*Math.sin(i*7.13);
  return {a,b,r};
 }),[n]);
 const walls=useMemo(()=>{
  const vertices:number[]=[];
  for(let i=0;i<n;i++){
   const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2;
   const ra=1+.09*Math.sin(i*7.13),rb=1+.09*Math.sin(((i+1)%n)*7.13);
   const A=[Math.cos(a)*ra,0,Math.sin(a)*ra],B=[Math.cos(b)*rb,0,Math.sin(b)*rb];
   const C=[B[0]!*.72,-1,B[2]!*.72],D=[A[0]!*.72,-1,A[2]!*.72];
   vertices.push(...A,...B,...C,...A,...C,...D);
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return g;
 },[n]);
 return <group position={position}>
  <mesh geometry={walls} scale={[radius,Math.max(.01,p*radius*2.2),length]} visible={p>0}><meshStandardMaterial color="#352b38" roughness={1} side={THREE.DoubleSide}/></mesh>
  <mesh position={[0,-radius*2.2*p-.03,0]} rotation={[-Math.PI/2,0,0]} scale={[radius*.74,length*.74,1]}><circleGeometry args={[1,n]}/><meshBasicMaterial color="#090510"/></mesh>
  {sectors.map(({a,b,r},i)=>{
   const angle=(a+b)/2;
   // Radial slabs cover the opening initially, then slide and tilt outward.
   const radial=radius*(.48+p*.88);
   const x=Math.cos(angle)*radial,z=Math.sin(angle)*radial*1.45;
   return <group key={i} position={[x,-p*(.25+(i%4)*.16),z]} rotation={[0,-angle,0]}>
    <mesh rotation={[0,0,-p*(.35+(i%3)*.17)]}><boxGeometry args={[radius*r,.34,2*Math.PI*radius/n*1.35]}/><meshStandardMaterial color={i%2?"#51474d":"#443c43"} roughness={1}/></mesh>
    <mesh position={[radius*.44,.19,0]} rotation={[0,0,-p*.45]}><boxGeometry args={[radius*.18,.045,.045]}/><meshBasicMaterial color="#e57b45" transparent opacity={p*(1-p)*2}/></mesh>
   </group>;
  })}
  {[-1,0,1].map(lane=>[-1,1].map(end=><group key={lane+":"+end} position={[lane*laneSpacing,-p*.65,end*length*(.48+p*.55)]} rotation={[end*p*.72,0,lane*p*.09]}>
   {[-1,1].map(side=><mesh key={side} position={[side*laneSpacing*.24,.14,0]}><boxGeometry args={[.10,.13,length*.94]}/><meshStandardMaterial color="#8c858d" metalness={.7} roughness={.45}/></mesh>)}
   {Array.from({length:7},(_,i)=><mesh key={i} position={[0,.02,(i-3)*length*.13]}><boxGeometry args={[laneSpacing*.68,.12,.16]}/><meshStandardMaterial color="#4a3430" roughness={1}/></mesh>)}
  </group>))}
  {p>0&&quality!=="low"&&<pointLight position={[0,-radius*p,0]} color="#843cff" intensity={p*5} distance={radius*4}/>}
 </group>;
}
export default Crater;
