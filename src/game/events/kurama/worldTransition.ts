// Host adapter: the game supplies real scene loading, disposal and pause hooks.
export type WorldPhase="surface"|"entering"|"underground"|"returning"|"failed";
export interface WorldAdapter {
 pause():void;
 resume():void;
 setEventShield(active:boolean):void;
 loadWorld(world:"surface"|"underground",signal:AbortSignal):Promise<void>;
 activateWorld(world:"surface"|"underground"):void;
 unloadWorld(world:"surface"|"underground"):void;
 // Preserve the existing player, simulation clock, coins and run identity.
 // Loading and activation must never create a new run.
}
export class WorldTransition {
 private phase:WorldPhase="surface";
 private remaining=0;
 private controller:AbortController|null=null;
 private generation=0;
 constructor(private readonly host:WorldAdapter){}
 get state(){return this.phase;}
 get secondsRemaining(){return this.remaining;}
 async enter(duration:number){
  if(this.phase!=="surface")return false;
  this.remaining=Math.max(60,Math.min(180,Math.round(Number.isFinite(duration)?duration:60)));
  return this.switchWorld("underground");
 }
 async tick(activeSeconds:number){
  if(this.phase!=="underground")return false;
  if(Number.isFinite(activeSeconds)&&activeSeconds>0)this.remaining=Math.max(0,this.remaining-activeSeconds);
  if(this.remaining===0)return this.switchWorld("surface");
  return false;
 }
 private async switchWorld(target:"surface"|"underground"){
  const source=target==="surface"?"underground":"surface";
  const token=++this.generation;
  const controller=new AbortController();
  this.controller=controller;
  this.phase=target==="underground"?"entering":"returning";
  this.host.pause();
  try{
   await this.host.loadWorld(target,controller.signal);
   if(token!==this.generation||controller.signal.aborted)return false;
   this.host.activateWorld(target);
   this.host.unloadWorld(source);
   this.host.setEventShield(false);
   this.phase=target;
   this.host.resume();
   return true;
  }catch{
   if(token!==this.generation)return false;
   // Fail closed: remain paused rather than run into an unloaded world.
   this.phase="failed";
   this.host.setEventShield(false);
   return false;
  }finally{
   if(token===this.generation)this.controller=null;
  }
 }
 // Called on run death, cancellation or component disposal.
 // The host owns final scene cleanup and must not resume a terminated run.
 cancel(){
  ++this.generation;
  this.controller?.abort();
  this.controller=null;
  this.remaining=0;
  this.phase="failed";
  this.host.setEventShield(false);
 }
}
