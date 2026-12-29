import { useState } from "react";
import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import SkinPreview from "@/components/SkinPreview";
import { previewCosmeticSound } from "@/game/audio";
import { readPreferences } from "@/game/Settings";
import { BOARDS, ENTRIES, SOUND_STYLES, VICTORIES, readRunnerStyle, writeRunnerStyle, type RunnerStyle } from "@/game/runner-style";

export function StyleWorkshop({uid,skin}:{uid:string|undefined;skin:string}) {
  const [saved,setSaved]=useState(()=>readRunnerStyle(uid));
  const [preview,setPreview]=useState(saved);
  const [tab,setTab]=useState<"board"|"entry"|"victory"|"sounds">("board");
  const [message,setMessage]=useState("");
  const [muted]=useState(()=>{
    try {return localStorage.getItem("cyberrails.muted")==="1";}
    catch {return false;}
  });
  const volume=muted?0:readPreferences().effects;
  function change<T extends keyof RunnerStyle>(key:T,value:RunnerStyle[T]) {
    setPreview({...preview,[key]:value});
    setMessage("");
  }
  const dirty=JSON.stringify(saved)!==JSON.stringify(preview);
  return <section className="clear-panel mt-3 grid gap-3 rounded-xl p-3 sm:p-5" aria-label="Oficina de estilo">
    <div className="flex flex-wrap gap-2">
      {([["board","Pranchas"],["entry","Entrada"],["victory","Vitória"],["sounds","Sons"]] as const).map(([id,label])=>
        <Button key={id} type="button" size="sm" variant={tab===id?"hero":"secondary"} aria-pressed={tab===id}
          onClick={()=>setTab(id)}>{label}</Button>)}
    </div>
    {tab==="sounds" ? <div className="grid gap-3 sm:grid-cols-2">
      {(["coin","landing"] as const).map(kind=><div key={kind} className="grid gap-2">
        <label className="grid gap-1">{kind==="coin"?"Som de moeda":"Som de aterrissagem"}
          <select className="min-h-11 rounded-lg bg-background px-2" value={preview[kind]}
            onChange={event=>change(kind,event.target.value as RunnerStyle[typeof kind])}>
            {Object.entries(SOUND_STYLES).map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <Button size="sm" variant="secondary" disabled={!volume} onClick={()=>{
          void previewCosmeticSound(kind,preview[kind],volume).catch(()=>setMessage("O áudio está indisponível."));
        }}><Volume2 /> Ouvir prévia</Button>
      </div>)}
      {!volume && <p className="text-sm text-muted-foreground">O volume dos efeitos está desativado.</p>}
    </div> : <div className="grid gap-3 sm:grid-cols-2">
      <div className="shop-preview h-52 overflow-hidden rounded-xl">
        <SkinPreview skinId={skin} {...(tab==="board"?{board:preview.board}: {pose:preview[tab]})} />
      </div>
      <div className="grid content-center gap-2">
        {(Object.keys(tab==="board"?BOARDS:tab==="entry"?ENTRIES:VICTORIES) as string[]).map(id=>{
          const board=tab==="board" ? BOARDS[id as RunnerStyle["board"]] : null;
          const label=board ? board.name : tab==="entry" ? ENTRIES[id as RunnerStyle["entry"]] : VICTORIES[id as RunnerStyle["victory"]];
          return <Button key={id} aria-pressed={preview[tab]===id} variant={preview[tab]===id?"hero":"secondary"}
            onClick={()=>change(tab,id as RunnerStyle[typeof tab])}>{label}{board && ` · ${board.rarity}`}</Button>;
        })}
      </div>
    </div>}
    <Button variant="hero" disabled={!dirty} onClick={()=>{
      try { writeRunnerStyle(preview,uid);setSaved(preview);setMessage("Equipado neste aparelho."); }
      catch { setMessage("Não foi possível salvar neste aparelho."); }
    }}>Equipar</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
