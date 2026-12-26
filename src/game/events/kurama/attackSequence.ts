// Pure event choreography. Coordinates are local to the encounter:
// +Y is up, +Z points toward the runner, X spans the three lanes.
// The integration layer must transform these coordinates into world space.
export type Vec3 = [number, number, number];
export type MissDirection = "left" | "right" | "up";
export type AttackDirection = MissDirection | "center";
export type AttackPhase = "waiting" | "charge" | "flight" | "impact" | "complete";
export interface AttackSpec {
  index: 1 | 2 | 3;
  direction: AttackDirection;
  start: number;
  charge: number;
  flight: number;
  recovery: number;
  finalAttack: boolean;
}
export interface EncounterGeometry {
  mouth: Vec3;
  trackCenter: Vec3;
  laneSpacing: number;
  trackHalfWidth: number;
  projectileRadius: number;
}
export interface AttackFrame {
  phase: AttackPhase;
  attack: AttackSpec | null;
  progress: number;
  position: Vec3;
  direction: Vec3;
  cameraShake: number;
  canDamagePlayer: false;
}
export const MISS_PAIRS: ReadonlyArray<readonly [MissDirection, MissDirection]> = [
  ["left","right"], ["right","left"], ["up","right"],
  ["right","up"], ["up","left"], ["left","up"],
];
const clamp = (v:number) => Math.max(0,Math.min(1,v));
const smooth = (v:number) => v*v*(3-2*v);
const mix = (a:Vec3,b:Vec3,t:number):Vec3 => [
  a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t
];
export function createAttackSequence(random:()=>number=Math.random):AttackSpec[]{
  const sample=random();
  const pair=MISS_PAIRS[Math.min(5,Math.max(0,Math.floor((Number.isFinite(sample)?sample:0)*6)))]!;
  const first:AttackSpec={index:1,direction:pair[0],start:0,charge:3.5,flight:1.8,recovery:2.5,finalAttack:false};
  const second:AttackSpec={index:2,direction:pair[1],start:first.charge+first.flight+first.recovery,charge:4,flight:1.6,recovery:3,finalAttack:false};
  const third:AttackSpec={index:3,direction:"center",start:second.start+second.charge+second.flight+second.recovery,charge:7,flight:2.2,recovery:0,finalAttack:true};
  return [first,second,third];
}
export function impactTarget(a:AttackSpec,g:EncounterGeometry):Vec3{
  const [x,y,z]=g.trackCenter;
  const clearance=Math.max(g.trackHalfWidth,g.laneSpacing)+g.projectileRadius+3;
  if(a.direction==="left")return [x-clearance,y,z];
  if(a.direction==="right")return [x+clearance,y,z];
  if(a.direction==="up")return [x,y+Math.max(12,g.projectileRadius*3+5),z];
  return [x,y,z];
}
function trajectory(a:AttackSpec,g:EncounterGeometry,p:number):Vec3{
  const target=impactTarget(a,g);
  const t=clamp(p);
  // Quadratic Bezier: initial aim toward the selected safe corridor,
  // then a descending arc for ground impacts or rising arc for sky bursts.
  const control:Vec3=[
    target[0],
    Math.max(g.mouth[1],target[1])+ (a.direction==="up"?5:2),
    (g.mouth[2]+target[2])*.5
  ];
  return mix(mix(g.mouth,control,t),mix(control,target,t),t);
}
function tangent(a:AttackSpec,g:EncounterGeometry,p:number):Vec3{
  const from=trajectory(a,g,Math.max(0,p-.001));
  const to=trajectory(a,g,Math.min(1,p+.001));
  const x=to[0]-from[0],y=to[1]-from[1],z=to[2]-from[2];
  const len=Math.hypot(x,y,z)||1;
  return [x/len,y/len,z/len];
}
export function impactTime(a:AttackSpec):number{return a.start+a.charge+a.flight;}
export function sampleAttack(sequence:readonly AttackSpec[],elapsed:number,g:EncounterGeometry):AttackFrame{
  const base={position:g.mouth,direction:[0,0,1] as Vec3,cameraShake:0,canDamagePlayer:false as const};
  if(!sequence.length||elapsed<sequence[0]!.start)return {...base,phase:"waiting",attack:null,progress:0};
  for(const a of sequence){
    const local=elapsed-a.start;
    if(local<0)break;
    if(local<a.charge){
      const p=clamp(local/a.charge);
      return {...base,phase:"charge",attack:a,progress:smooth(p),cameraShake:a.finalAttack?.85*p*p:.08*p};
    }
    if(local<a.charge+a.flight){
      const p=clamp((local-a.charge)/a.flight);
      return {...base,phase:"flight",attack:a,progress:p,position:trajectory(a,g,p),direction:tangent(a,g,p),cameraShake:a.finalAttack?.85+.15*p:.1};
    }
    if(local<a.charge+a.flight+a.recovery){
      return {...base,phase:"impact",attack:a,progress:clamp((local-a.charge-a.flight)/Math.max(.001,a.recovery)),position:impactTarget(a,g)};
    }
  }
  const last=sequence[sequence.length-1]!;
  return {...base,phase:"complete",attack:last,progress:1,position:impactTarget(last,g)};
}
// Call with the previous and current event-clock values. This catches
// impacts even if a slow frame skips the exact impact timestamp.
// Consumers must dispatch each returned impact only once per encounter.
export function crossedImpacts(sequence:readonly AttackSpec[],previous:number,current:number):AttackSpec[]{
  if(current<previous)return [];
  return sequence.filter(a=>previous<impactTime(a)&&current>=impactTime(a));
}
