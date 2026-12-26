import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type BijudamaProps = {
  position: [number, number, number];
  radius?: number;
  progress?: number;
  phase?: "charge" | "flight";
  quality?: "low" | "medium" | "high";
  finalAttack?: boolean;
  direction?: [number, number, number];
};

const vertex = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vView;
void main(){
 vP=position;
 vN=normalize(normalMatrix*normal);
 vec4 p=modelViewMatrix*vec4(position,1.);
 vView=normalize(-p.xyz);
 gl_Position=projectionMatrix*p;
}`;
const fragment = `
uniform float time;
uniform float power;
varying vec3 vP;
varying vec3 vN;
varying vec3 vView;
void main(){
 vec3 p=normalize(vP);
 float a=sin(p.x*19.+sin(p.y*13.+time*2.)*3.+p.z*9.);
 float b=sin(p.z*23.-time*3.+sin(p.x*12.+p.y*8.)*4.);
 float veins=pow(max(0.,1.-abs(a+b)*.65),8.);
 float rim=pow(1.-max(0.,dot(normalize(vN),normalize(vView))),2.4);
 vec3 col=vec3(.018,.003,.035)+veins*vec3(.43,.025,.75)*power;
 col+=rim*vec3(.75,.08,.35)*power;
 gl_FragColor=vec4(col,1.);
}`;

export function Bijudama({position,radius=1.5,progress=1,phase="charge",quality="medium",finalAttack=false,direction=[0,0,1]}:BijudamaProps){
 const root=useRef<THREE.Group>(null);
 const rings=useRef<THREE.Group>(null);
 const particles=useRef<THREE.InstancedMesh>(null);
 const trail=useRef<THREE.InstancedMesh>(null);
 const arcs=useRef<THREE.Group>(null);
 const light=useRef<THREE.PointLight>(null);
 const material=useRef<THREE.ShaderMaterial>(null);
 const count=quality==="low"?24:quality==="medium"?64:120;
 const segments=quality==="low"?16:quality==="medium"?24:40;
 const uniforms=useMemo(()=>({time:{value:0},power:{value:1}}),[]);
 const dummy=useMemo(()=>new THREE.Object3D(),[]);
 const axis=useMemo(()=>new THREE.Vector3(),[]);
 const seed=useMemo(()=>Array.from({length:count},(_,i)=>({
  angle:i*2.39996323, height:1-2*(i+.5)/count, offset:(i*.61803398875)%1
 })),[count]);
 const arcCurves=useMemo(()=>Array.from({length:quality==="low"?2:5},(_,j)=>{
  const points=Array.from({length:19},(_,i)=>{
   const a=i/18*Math.PI*1.35+j*1.7;
   const r=1.08+Math.sin(i*8.7+j)*.08;
   return new THREE.Vector3(Math.cos(a)*r,Math.sin(i*1.8+j)*.12,Math.sin(a)*r);
  });
  return new THREE.CatmullRomCurve3(points);
 }),[quality]);
 useFrame(({clock})=>{
  const t=clock.elapsedTime;
  const p=THREE.MathUtils.clamp(progress,0,1);
  const power=finalAttack?1.45:1;
  const size=radius*(finalAttack?1.65:1)*(phase==="charge"?Math.max(.025,p*p*(3-2*p)):1);
  if(root.current)root.current.scale.setScalar(size*(1+.025*Math.sin(t*12)));
  if(material.current){material.current.uniforms["time"]!.value=t;material.current.uniforms["power"]!.value=power;}
  if(rings.current){rings.current.rotation.set(t*.35,t*.6,t*.22);rings.current.children.forEach((r,i)=>{r.rotation.z=t*(i%2?-.7:.9)+i;});}
  if(arcs.current){arcs.current.rotation.set(t*.9,-t*.7,t*.45);arcs.current.children.forEach((a,i)=>{a.visible=Math.sin(t*19+i*2.7)>-.35;});}
  if(light.current){light.current.intensity=(phase==="charge"?p:1)*power*4;light.current.distance=radius*7;}
  if(particles.current){
   seed.forEach((s,i)=>{
    const a=s.angle+t*(.7+s.offset);
    const r=phase==="charge"?1.02+2.1*(1-((t*.75+s.offset)%1)):1.08+.35*Math.sin(t*4+i);
    const h=Math.sqrt(Math.max(0,1-s.height*s.height));
    dummy.position.set(Math.cos(a)*h*r,s.height*r,Math.sin(a)*h*r);
    dummy.scale.setScalar(.025+.025*s.offset);
    dummy.updateMatrix();particles.current!.setMatrixAt(i,dummy.matrix);
   });particles.current.instanceMatrix.needsUpdate=true;
  }
  if(trail.current){
   axis.set(...direction);if(axis.lengthSq()<.0001)axis.set(0,0,1);axis.normalize();
   for(let i=0;i<count;i++){
    const s=seed[i]!, f=(t*1.6+s.offset)%1;
    dummy.position.copy(axis).multiplyScalar(-(.8+f*4));
    dummy.position.x+=Math.cos(s.angle+t*3)*f*.45;
    dummy.position.y+=Math.sin(s.angle+t*3)*f*.45;
    dummy.scale.setScalar(phase==="flight"?.08*(1-f):0);
    dummy.updateMatrix();trail.current.setMatrixAt(i,dummy.matrix);
   }trail.current.instanceMatrix.needsUpdate=true;
  }
 });
 return <group position={position}>
  {quality!=="low"&&<pointLight ref={light} color="#b52cff" intensity={0} decay={2}/>}
  <group ref={root} scale={.025}>
   <mesh><sphereGeometry args={[1,segments,segments]}/><shaderMaterial ref={material} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms}/></mesh>
   <mesh scale={1.035}><sphereGeometry args={[1,segments,segments]}/><meshBasicMaterial color="#a526ff" transparent opacity={.07} side={THREE.BackSide} depthWrite={false} blending={THREE.AdditiveBlending}/></mesh>
   <group ref={rings}>{Array.from({length:quality==="low"?2:4},(_,i)=><group key={i} rotation={[i*.91,i*.72,0]}><mesh><torusGeometry args={[1.13+i*.065,.018,6,segments*2]}/><meshBasicMaterial color={i%2?"#ff245d":"#a445ff"} transparent opacity={.68} depthWrite={false} blending={THREE.AdditiveBlending}/></mesh></group>)}</group>
   <group ref={arcs}>{arcCurves.map((curve,i)=><mesh key={i} rotation={[i*.8,i*1.1,0]}><tubeGeometry args={[curve,24,.015,4,false]}/><meshBasicMaterial color={i%2?"#ff547c":"#d7a2ff"} transparent opacity={.9} depthWrite={false} blending={THREE.AdditiveBlending}/></mesh>)}</group>
   <instancedMesh key={count} ref={particles} args={[undefined,undefined,count]} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#cf66ff" transparent opacity={.85} depthWrite={false} blending={THREE.AdditiveBlending}/></instancedMesh>
   <instancedMesh key={"trail"+count} ref={trail} args={[undefined,undefined,count]} frustumCulled={false} visible={phase==="flight"}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#ff367f" transparent opacity={.65} depthWrite={false} blending={THREE.AdditiveBlending}/></instancedMesh>
  </group>
 </group>;
}
export default Bijudama;
