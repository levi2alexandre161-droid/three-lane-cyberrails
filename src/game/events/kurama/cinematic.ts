// Pure cinematic timeline, driven by an independent monotonic event clock.
// Never drive this clock from the paused gameplay simulation.
export type CinematicPhase="dust"|"fadeOut"|"blackout"|"reveal"|"falling"|"underground";
export const CINEMATIC_TIMING=Object.freeze({dust:0.8,fadeOut:0.6,blackout:2.5,reveal:1.1,fall:1.8});
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
export function sampleCinematic(seconds:number){
 const t=Math.max(0,Number.isFinite(seconds)?seconds:0);
 const a=CINEMATIC_TIMING.dust,b=a+CINEMATIC_TIMING.fadeOut,c=b+CINEMATIC_TIMING.blackout,d=c+CINEMATIC_TIMING.reveal,e=d+CINEMATIC_TIMING.fall;
 const phase:CinematicPhase=t<a?"dust":t<b?"fadeOut":t<c?"blackout":t<d?"reveal":t<e?"falling":"underground";
 return {
  phase,
  opacity:t<a?0:t<b?ease((t-a)/(b-a)):t<c?1:t<d?1-ease((t-c)/(d-c)):0,
  craterProgress:ease((t-b)/(d-b)),
  fallProgress:ease((t-d)/(e-d)),
  shake:t<a?1.35*Math.exp(-t*2):t<b?.25*(1-ease((t-a)/(b-a))):t<d?0:t<e?.12*Math.sin(Math.PI*clamp((t-d)/(e-d))):0,
  pauseGameplay:t<e,
  pauseCompetitiveClock:t<e,
  eventShield:t<e,
  // The surface may be unloaded only after underground assets are ready
  // and the integration has committed the transition.
  undergroundRequested:t>=e,
 };
}
export function cameraShakeOffset(seconds:number,intensity:number,reducedMotion=false):[number,number,number]{
 const t=Number.isFinite(seconds)?seconds:0;
 const s=Math.max(0,Math.min(1.5,intensity))*(reducedMotion?.15:1);
 return [s*(Math.sin(t*43)+.35*Math.sin(t*71))*.12,s*(Math.sin(t*37)+.25*Math.cos(t*59))*.09,s*Math.sin(t*29)*.035];
}
// Apply offsets to a fresh base camera transform each frame, never accumulate.
// Keep blackout in a screen-space overlay above the 3D canvas.
// Do not resume gameplay until underground loading has actually completed.
