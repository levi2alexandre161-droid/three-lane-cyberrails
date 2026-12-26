import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
type Props={position:[number,number,number];elapsed:number;finalAttack?:boolean;airborne?:boolean;quality?:"low"|"medium"|"high"};
export function ImpactEffects({position,elapsed,finalAttack=false,airborne=false,quality="medium"}:Props){
 const dust=useRef<THREE.InstancedMesh>(null), debris=useRef<THREE.InstancedMesh>(null);
 const rings=useRef<THREE.Group>(null), flash=useRef<THREE.Mesh>(null);
 const light=useRef<THREE.PointLight>(null);
 const count=quality==="low"?24:quality==="medium"?60:100;
 const size=finalAttack?2.8:1;
 const dummy=useMemo(()=>new THREE.Object3D(),[]);
 const seeds=useMemo(()=>Array.from({length:count},(_,i)=>({a:i*2.39996323,s:1+(i*.6180339%1)*5,h:1+(i*.41421356%1)*4,r:.2+(i*.73205%1)*.7})),[count]);
 useFrame(()=>{
  const t=Math.max(0,elapsed);
  if(flash.current){flash.current.scale.setScalar(size*(.2+Math.min(t,0.35)*14));(flash.current.material as THREE.MeshBasicMaterial).opacity=Math.max(0,1-t*2.8);}
  if(light.current)light.current.intensity=Math.max(0,1-t*1.8)*size*12;
  rings.current?.children.forEach((obj,i)=>{
   const mesh=obj as THREE.Mesh;
   const age=Math.max(0,t-i*.18);
   mesh.visible=t>=i*.18&&age<2;
   mesh.scale.setScalar(size*(.3+age*8));
   (mesh.material as THREE.MeshBasicMaterial).opacity=Math.max(0,1-age/2)*.85;
  });
  seeds.forEach((s,i)=>{
   const d=Math.min(t,3)*s.s*size;
   dummy.position.set(Math.cos(s.a)*d,Math.max(0,t*s.h-t*t*.65)*size,Math.sin(s.a)*d);
   dummy.rotation.set(0,0,0);
   dummy.scale.setScalar(s.r*size*(.3+t*.9)*Math.max(0,1-t/5));
   dummy.updateMatrix();dust.current?.setMatrixAt(i,dummy.matrix);
   dummy.position.set(Math.cos(s.a)*t*s.s*size,Math.max(0,t*s.h*2-t*t*4.9)*size,Math.sin(s.a)*t*s.s*size);
   dummy.rotation.set(t*s.s,t*s.h,t);
   dummy.scale.setScalar(!airborne&&t<3?s.r*.35*size*Math.max(0,1-t/3):0);
   dummy.updateMatrix();debris.current?.setMatrixAt(i,dummy.matrix);
  });
  if(dust.current){dust.current.instanceMatrix.needsUpdate=true;(dust.current.material as THREE.MeshBasicMaterial).opacity=Math.max(0,1-t/5)*.22;}
  if(debris.current)debris.current.instanceMatrix.needsUpdate=true;
 });
 return <group position={position} visible={elapsed>=0&&elapsed<5}>
  {quality!=="low"&&<pointLight ref={light} color="#d09aff" distance={size*20} intensity={0}/>}
  <mesh ref={flash}><sphereGeometry args={[1,16,12]}/><meshBasicMaterial color="#f5d8ff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending}/></mesh>
  <group ref={rings}>{Array.from({length:finalAttack?3:2},(_,i)=><mesh key={i} rotation={airborne?[i*.6,0,0]:[-Math.PI/2,0,0]}><torusGeometry args={[1,.035,6,48]}/><meshBasicMaterial color={i%2?"#ff7138":"#c078ff"} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending}/></mesh>)}</group>
  <instancedMesh key={count} ref={dust} args={[undefined,undefined,count]} frustumCulled={false}><icosahedronGeometry args={[1,1]}/><meshBasicMaterial color={airborne?"#9858c9":"#78695e"} transparent opacity={0} depthWrite={false}/></instancedMesh>
  <instancedMesh key={"debris"+count} ref={debris} args={[undefined,undefined,count]} frustumCulled={false}><dodecahedronGeometry args={[1,0]}/><meshStandardMaterial color="#51464b" roughness={1}/></instancedMesh>
 </group>;
}
export default ImpactEffects;
