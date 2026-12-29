import { useEffect, useState } from "react";
import { Download, Image, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { deleteMoment, listMoments, type Moment } from "@/game/moments";

function GalleryPhoto({ moment, remove }: {moment:Moment;remove:()=>void}) {
  const [url,setUrl] = useState("");
  useEffect(()=>{
    const next=URL.createObjectURL(moment.photo);
    setUrl(next);
    return ()=>URL.revokeObjectURL(next);
  },[moment.photo]);
  return <li className="overflow-hidden rounded-xl border border-border bg-card">
    {url && <img src={url} alt={`Captura em ${moment.map}`} className="aspect-video w-full object-cover" />}
    <div className="grid gap-2 p-2">
      <p className="text-sm">{moment.map}</p>
      <div className="flex flex-wrap gap-1">
        {url && <Button asChild size="sm" variant="secondary"><a href={url} download={`cyber-rails-${moment.at}.jpg`}><Download /> Salvar</a></Button>}
        <Button size="sm" variant="ghost" onClick={remove}><Trash2 /> Excluir</Button>
      </div>
    </div>
  </li>;
}

export function MomentsGallery({uid}:{uid:string|undefined}) {
  const [items,setItems]=useState<Moment[]|null>(null);
  const [error,setError]=useState("");
  const load=()=>{
    setError("");
    void listMoments(uid).then(setItems,()=>setError("Não foi possível abrir a galeria."));
  };
  return <Dialog onOpenChange={open=>{if(open) load();}}>
    <DialogTrigger asChild><Button variant="secondary"><Image /> Galeria</Button></DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto touch-pan-y sm:max-w-2xl">
      <DialogTitle>Galeria de momentos</DialogTitle>
      <DialogDescription>As imagens ficam neste navegador. Use Salvar para baixar uma cópia.</DialogDescription>
      {error && <p role="alert">{error}</p>}
      {!error && items===null && <p role="status">Abrindo galeria…</p>}
      {items?.length===0 && <p className="text-sm text-muted-foreground">Use a câmera durante a corrida para guardar uma imagem.</p>}
      {!!items?.length && <ul className="grid gap-3 sm:grid-cols-2">{items.map(moment=>
        <GalleryPhoto key={moment.id} moment={moment} remove={()=>{
          if (!window.confirm("Excluir esta captura da galeria?")) return;
          void deleteMoment(moment.id,uid).then(load,()=>setError("Não foi possível excluir a captura."));
        }} />
      )}</ul>}
    </DialogContent>
  </Dialog>;
}
