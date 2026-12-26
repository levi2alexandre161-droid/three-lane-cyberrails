import {KuramaModel} from "./KuramaModel";
import {Bijudama} from "./Bijudama";
import {ImpactEffects} from "./ImpactEffects";
import {Crater} from "./Crater";
import {sampleAttack,impactTime,impactTarget,type AttackSpec,type EncounterGeometry,type Vec3} from "./attackSequence";
import {sampleCinematic} from "./cinematic";

type Props={sequence:readonly AttackSpec[];elapsed:number;quality?:"low"|"medium"|"high"};
const geometry:EncounterGeometry={mouth:[0,6,-22],trackCenter:[0,0,0],laneSpacing:2.3,trackHalfWidth:3.45,projectileRadius:1.5};
// Encounter coordinates already match the runner's world: forward is -Z.
export function KuramaEncounter({sequence,elapsed,quality="medium"}:Props){
 const frame=sampleAttack(sequence,elapsed,geometry);
 const last=sequence[sequence.length-1];
 const finalAge=last?elapsed-impactTime(last):-1;
 const cinema=finalAge>=0?sampleCinematic(finalAge):null;
 const pose=frame.phase==="charge"?"charge":frame.phase==="flight"?"attack":frame.phase==="impact"?"roar":"idle";
 return <>
  {(!cinema||cinema.phase==="dust"||cinema.phase==="fadeOut")&&<group position={[0,0,-27]}><KuramaModel scale={1.5} pose={pose}/></group>}
  {(frame.phase==="charge"||frame.phase==="flight")&&<Bijudama position={frame.position} radius={geometry.projectileRadius} progress={frame.progress} phase={frame.phase} finalAttack={frame.attack?.finalAttack ?? false} direction={frame.direction} quality={quality}/>}
  {sequence.map(a=>{
   const age=elapsed-impactTime(a);
   return age>=0&&age<5?<ImpactEffects key={a.index} position={impactTarget(a,geometry)} elapsed={age} finalAttack={a.finalAttack} airborne={a.direction==="up"} quality={quality}/>:null;
  })}
  {cinema&&cinema.craterProgress>0&&cinema.phase!=="underground"&&<Crater position={geometry.trackCenter as Vec3} progress={cinema.craterProgress} laneSpacing={geometry.laneSpacing} trackHalfWidth={geometry.trackHalfWidth} quality={quality}/>}
 </>;
}
