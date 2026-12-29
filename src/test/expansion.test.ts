import { describe, expect, it } from "vitest";
import { expandedSection, liftHeight, SETPIECES, SOLO_COURSE_VERSION, validSection } from "../../supabase/functions/_shared/runner/course";
import { applyAction, createSoloSim, LANES, placeCourseSection, step, trainHeight } from "@/game/sim/sim";
import { RunReplay } from "@/game/scene/run-replay";
import { readRunnerStyle, writeRunnerStyle } from "@/game/runner-style";

describe("novos trechos da pista", () => {
  it.each([9.8,30,48])("garante uma rota segura em todas as formações a %s m/s", speed => {
    for(const kind of SETPIECES) for(const mirror of [false,true]) {
      const section=expandedSection(kind,mirror,speed);
      expect(validSection(section,speed,2.3/15,.73),kind).toBe(true);
      const s=createSoloSim(90,speed/30,false,false,"nocoin",SOLO_COURSE_VERSION);
      s.time=150;
      s.speed=speed;
      s.lane=section.safeLane;
      s.x=LANES[s.lane]!;
      s.nextSpawnAt=Infinity;
      placeCourseSection(s,section);
      expect(s.scenery?.[0]?.kind).toBe(kind);
      for(let tick=0;tick<1600&&!s.dead&&s.distance<110+section.depth+4;tick++) step(s,1/60);
      expect(s.dead,kind).toBe(false);
      expect(s.dizzyUntil,kind).toBe(0);
      expect(s.distance).toBeGreaterThanOrEqual(110+section.depth+4);
    }
  });

  it.each([9.8,30,48])("carrega o personagem durante a subida e descida a %s m/s",speed=>{
    const section=expandedSection("lift",false,speed);
    const s=createSoloSim(90,speed/30,false,false,"nocoin",SOLO_COURSE_VERSION);
    s.lane=section.setpiece!.lane;
    s.x=LANES[s.lane]!;
    s.time=150;
    s.speed=speed;
    s.nextSpawnAt=Infinity;
    placeCourseSection(s,section);
    const lift=s.entities.find(entity=>entity.lift)!;
    let reachedPeak=false;
    let reachedBase=false;
    for(let tick=0;tick<1500&&!s.dead&&s.distance<155;tick++){
      step(s,1/60);
      const front=lift.z+lift.len/2;
      if(front>=0&&front<lift.len-.6) {
        expect(trainHeight(lift)).toBeCloseTo(liftHeight(front,lift.len));
        expect(s.y).toBeCloseTo(trainHeight(lift));
        reachedPeak ||= s.y>1.2;
        reachedBase ||= reachedPeak && s.y<.7;
      }
    }
    expect(s.dead).toBe(false);
    expect(reachedPeak&&reachedBase).toBe(true);
  });

  it("treina salto, troca e deslize até a conclusão com zero contatos",()=>{
    const s=createSoloSim(11,1,false,false,"nocoin");
    s.solo!.training="precision";
    s.nextSpawnAt=0;
    let jump=false,change=false,slide=false;
    for(let tick=0;tick<2400&&!s.dead;tick++){
      const here=s.entities.filter(e=>e.lane===s.lane);
      if(!jump && here.some(e=>e.kind==="barrier" && e.z > -s.speed*.19)){applyAction(s,"jump");jump=true;}
      if(!change && here.some(e=>e.kind==="train" && e.z+e.len/2 > -s.speed*.43)){applyAction(s,"left");change=true;}
      if(!slide && here.some(e=>e.kind==="bar" && e.z > -s.speed*.14)){applyAction(s,"slide");slide=true;}
      step(s,1/60);
    }
    expect(jump&&change&&slide).toBe(true);
    expect(s.dead).toBe(true);
    expect(s.cause).toBeNull();
    expect(s.solo!.precisionMisses ?? 0).toBe(0);
    expect(s.solo!.precisionPassed).toBe(3);
  });
});

describe("recursos do jogador",()=>{
  it("limita o replay aos seis segundos finais e preserva a cópia do obstáculo",()=>{
    const s=createSoloSim(1);
    const replay=new RunReplay();
    const train={id:1,kind:"train" as const,lane:1,z:-3,len:15,vz:0,variant:0};
    s.entities.push(train);
    for(let tick=0;tick<1800;tick++) {
      s.time=tick/60;
      train.z=s.time;
      replay.record(s);
    }
    train.z=100;
    const clip=replay.clip();
    expect(clip.length).toBeLessThanOrEqual(97);
    expect(clip.at(-1)!.time-clip[0]!.time).toBeLessThanOrEqual(6);
    expect(clip.at(-1)!.entities[0]!.z).toBeLessThan(30);
    replay.reset();
    expect(replay.available()).toBe(false);
  });

  it("salva equipamentos cosméticos por jogador e ignora preferências inválidas",()=>{
    const chosen={...readRunnerStyle("ana"),board:"ember" as const,landing:"engine" as const};
    writeRunnerStyle(chosen,"ana");
    expect(readRunnerStyle("ana")).toEqual(chosen);
    expect(readRunnerStyle("outro").board).toBe("classic");
    localStorage.setItem("cyberrails.runner-style.v1:outro",JSON.stringify({board:"inexistente",coin:"crystal"}));
    expect(readRunnerStyle("outro")).toMatchObject({board:"classic",coin:"crystal"});
  });
});
