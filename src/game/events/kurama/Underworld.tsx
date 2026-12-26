import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";

export const UNDERWORLD_MIN_SECONDS=60;
export const UNDERWORLD_MAX_SECONDS=180;
export function chooseUnderworldDuration(random:()=>number=Math.random){
 const n=random();
 return 60+Math.floor(Math.max(0,Math.min(.999999,Number.isFinite(n)?n:0))*121);
}
type Props={distance:number|{current:{distance:number}};laneSpacing:number;quality?:"low"|"medium"|"high";forwardSign?:1|-1;theme?:"underworld"|"metro"};
const LENGTH=24;
const mod=(n:number,m:number)=>((n%m)+m)%m;
// Visual environment only. The existing simulation remains responsible for
// obstacles, coins, player movement and collisions. Distance is in world units.
export function Underworld({distance,laneSpacing,quality="medium",forwardSign=-1,theme="underworld"}:Props){
 const root=useRef<THREE.Group>(null);
 const metro=theme==="metro";
 const chunks=quality==="low"?5:quality==="medium"?7:9;
 const width=laneSpacing*1.5+2;
 const crystals=useMemo(()=>Array.from({length:quality==="low"?4:8},(_,i)=>({
  x:(i%2?1:-1)*(width+1+(i%3)*.8),z:(i*7.31)%LENGTH-LENGTH/2,
  h:1.2+(i*.73%1)*2.8, tilt:(i%2?1:-1)*.25
 })),[quality,width]);
 useFrame(()=>{
  root.current?.children.forEach((child,i)=>{
   child.position.z=forwardSign*(mod(i*LENGTH-(typeof distance==='number'?distance:distance.current.distance)+LENGTH,chunks*LENGTH)-LENGTH);
  });
 });
 return <>
  {metro&&<><color attach="background" args={["#080d1c"]}/><fog attach="fog" args={["#10182b",18,quality==="low"?75:110]}/></>}
  <group>
  <ambientLight intensity={0.8}/>
  <group ref={root}>
   {Array.from({length:chunks},(_,i)=><group key={i} position={[0,0,forwardSign*i*LENGTH]}>
    <mesh position={[0,-.35,0]}><boxGeometry args={[width*2,.7,LENGTH]}/><meshStandardMaterial color={metro?"#242b3b":"#211b30"} roughness={.95}/></mesh>
    {[-1,0,1].map(lane=><group key={lane} position={[lane*laneSpacing,0,0]}>
     {[-1,1].map(s=><mesh key={s} position={[s*laneSpacing*.23,.025,0]}><boxGeometry args={[.09,.05,LENGTH]}/><meshStandardMaterial color="#77639a" emissive="#452579" emissiveIntensity={.55} metalness={.55}/></mesh>)}
    </group>)}
    {[-1,1].map(s=><group key={s}>
     <mesh position={[s*(width+2.1),2.2,0]}><boxGeometry args={[4,5,LENGTH]}/><meshStandardMaterial color={metro?"#263747":"#30233c"} roughness={1}/></mesh>
     <mesh position={[s*(width+.15),-.12,0]}><boxGeometry args={[.24,.12,LENGTH]}/><meshBasicMaterial color={metro?"#ffcb32":"#a24bff"}/></mesh>
     <mesh position={[s*(width+1.1),3.8,0]} rotation={[0,0,s*.35]}><boxGeometry args={[1.8,3.5,LENGTH]}/><meshStandardMaterial color={metro?"#182639":"#23192f"} roughness={1}/></mesh>
     {metro&&<><mesh position={[s*(width-.4),.18,0]}><boxGeometry args={[2,.4,LENGTH]}/><meshStandardMaterial color="#727c8b" roughness={.85}/></mesh><mesh position={[s*(width-.4),.42,0]}><boxGeometry args={[.15,.06,LENGTH]}/><meshBasicMaterial color="#f3be38"/></mesh><mesh position={[s*(width+1),3,-4]}><boxGeometry args={[.12,1.4,3]}/><meshBasicMaterial color="#31d9e4"/></mesh></>}
    </group>)}
    <mesh position={[0,7,0]}><boxGeometry args={[width*2+6,.7,LENGTH]}/><meshStandardMaterial color={metro?"#172334":"#21182b"} roughness={1}/></mesh>
    {metro?<><mesh position={[0,6.5,0]}><boxGeometry args={[width*2,.1,.5]}/><meshBasicMaterial color="#c8faff"/></mesh><mesh position={[0,5.3,-8]}><boxGeometry args={[4.6,.85,.12]}/><meshBasicMaterial color="#122942"/></mesh><mesh position={[0,5.3,-7.92]}><boxGeometry args={[3.9,.16,.03]}/><meshBasicMaterial color="#33e8e4"/></mesh></>:crystals.map((c,j)=><mesh key={j} position={[c.x,c.h*.5,c.z]} rotation={[.12,0,c.tilt]} scale={[.55,c.h*.5,.55]}><octahedronGeometry args={[1,0]}/><meshStandardMaterial color={j%3?"#914cff":"#3de4de"} emissive={j%3?"#6320c0":"#137c88"} emissiveIntensity={.85} roughness={.35}/></mesh>)}
   </group>)}
  </group>
  {quality!=="low"&&<pointLight position={[0,4,0]} color={metro?"#b4f4ff":"#9b60ff"} intensity={4} distance={22}/>}
  </group>
 </>;
}
export default Underworld;
