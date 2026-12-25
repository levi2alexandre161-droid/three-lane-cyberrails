import {useRef,useState} from "react";
export type KuramaCommand="start"|"stop";
type Props={
 isAdmin:boolean;
 active:boolean;
 // Must call an authenticated backend that independently checks admin rights.
 // Resolve only after the command is accepted by that backend.
 sendCommand:(command:KuramaCommand)=>Promise<void>;
};
export function KuramaAdminControls({isAdmin,active,sendCommand}:Props){
 const [busy,setBusy]=useState(false);
 const [confirm,setConfirm]=useState<KuramaCommand|null>(null);
 const [message,setMessage]=useState("");
 const pending=useRef(false);
 if(!isAdmin)return null;
 async function execute(command:KuramaCommand){
  if(!isAdmin||pending.current)return;
  pending.current=true;setBusy(true);setMessage("");setConfirm(null);
  try{
   await sendCommand(command);
   setMessage("Comando aceito. Aguardando sincronização do evento.");
  }catch{
   setMessage("Não foi possível enviar o comando. Verifique a conexão e as permissões.");
  }finally{pending.current=false;setBusy(false);}
 }
 return <section aria-label="Controle do evento Kurama" className="rounded-lg border p-4 space-y-3">
  <h3 className="font-bold">Evento Kurama</h3>
  <p role="status">Estado: {active?"Ativo":"Inativo"}</p>
  <p className="text-sm">O evento protege o jogador até a entrada no submundo. A ativação depende da sincronização autorizada do servidor.</p>
  <div className="flex flex-wrap gap-2">
   <button type="button" disabled={busy||active} onClick={()=>setConfirm("start")} className="rounded border px-3 py-2 disabled:opacity-50">Ativar evento</button>
   <button type="button" disabled={busy||!active} onClick={()=>setConfirm("stop")} className="rounded border px-3 py-2 disabled:opacity-50">Encerrar evento</button>
  </div>
  {confirm&&<div role="group" aria-label="Confirmar comando" className="space-y-2">
   <p>{confirm==="start"?"Confirma a ativação do evento Kurama?":"Confirma o encerramento do evento? Jogadores devem retornar por uma transição segura."}</p>
   <button type="button" disabled={busy} onClick={()=>void execute(confirm)} className="rounded border px-3 py-2">Confirmar</button>
   <button type="button" onClick={()=>setConfirm(null)} className="rounded border px-3 py-2">Cancelar</button>
  </div>}
  {message&&<p role="status" aria-live="polite">{message}</p>}
 </section>;
}
export default KuramaAdminControls;
