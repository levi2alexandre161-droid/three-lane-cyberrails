import { Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { hybridEnabled, hybridRequest } from "@/lib/hybrid-backend";
import { useOnlinePresence, type OnlineInvite } from "./OnlinePresence";
export function OnlineInvitations({ uid, create, openHosted, enter, startRanked }: {
  uid: string;
  create: () => Promise<string>;
  openHosted: (code: string) => void;
  enter: (code: string) => Promise<void>;
  startRanked: () => Promise<void>;
}) {
  const presence = useOnlinePresence();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const notified = useRef(new Set<string>());
  const invites = presence.summary?.invites;
  const received = useMemo(() => invites?.filter(item => item.to === uid && item.state === "pending") ?? [], [invites, uid]);
  const answered = useMemo(() => invites?.filter(item => item.from === uid && item.state === "accepted") ?? [], [invites, uid]);
  useEffect(() => {
    const active = new Set([...received, ...answered].map(item => item.id));
    for (const id of notified.current) if (!active.has(id)) notified.current.delete(id);
    for (const item of received) {
      if (!notified.current.has(item.id)) toast.info(`${item.name} convidou você para ${item.kind === "duel" ? "um duelo 1v1" : "uma disputa ranqueada"}.`, {
        id: item.id, action: { label: "Ver", onClick: () => setOpen(true) },
      });
      notified.current.add(item.id);
    }
    for (const item of answered) {
      if (!notified.current.has(item.id)) toast.success(`${item.name} aceitou seu convite.`, {
        id: item.id, action: { label: "Entrar", onClick: () => setOpen(true) },
      });
      notified.current.add(item.id);
    }
  }, [received, answered]);
  async function perform(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await work(); presence.update(); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível concluir."); }
    finally { setBusy(false); }
  }
  function respond(item: OnlineInvite, accept: boolean) {
    return perform(async () => {
      const room = accept && item.kind === "duel" ? await create() : undefined;
      const result = await hybridRequest<{ room: string | null; match: string | null }>(
        "online.answer", { other: item.from, id: item.id, accept, ...(room ? { room } : {}) }, uid,
      );
      if (result.room) openHosted(result.room);
      if (result.match) await startRanked();
      if (accept) setOpen(false);
    });
  }
  if (!hybridEnabled) return null;
  return <>
    {!!invites?.length && <Button type="button" variant={received.length ? "gold" : "secondary"}
      onClick={() => { setOpen(true); presence.update(); }}>
      <Mail /> Convites de jogo{received.length ? ` (${received.length})` : ""}
    </Button>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85svh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl touch-pan-y">
        <DialogTitle>Convites de jogo</DialogTitle>
        <DialogDescription>Veja os convites para duelos e disputas ranqueadas.</DialogDescription>
        {presence.error && <p role="status" className="text-sm text-muted-foreground">{presence.error}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!invites?.length && !presence.error && <p className="text-sm text-muted-foreground">Nenhum convite ativo.</p>}
        {!!invites?.length && <section className="space-y-2">
          <h3 className="font-semibold">Convites</h3>
          {invites.map(item => <div key={item.id} className="rounded border p-2 text-sm">
            <p>{item.from === uid ? "Para" : "De"} <strong>{item.name}</strong> · {item.kind === "duel" ? "1v1" : "Ranqueado direto"}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {item.state === "pending" && item.to === uid && <>
                <Button size="sm" disabled={busy} onClick={() => void respond(item,true)}>Aceitar</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void respond(item,false)}>Recusar</Button>
                <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => void perform(() => hybridRequest("online.block", { other: item.from, enabled: true }, uid))}>
                  Bloquear convites
                </Button>
              </>}
              {item.state === "pending" && item.from === uid && <Button size="sm" variant="secondary" disabled={busy}
                onClick={() => void perform(() => hybridRequest("online.cancel", { other:item.to, id:item.id },uid))}>Cancelar</Button>}
              {item.state === "accepted" && item.kind === "duel" && item.room && <Button size="sm" disabled={busy}
                onClick={() => void perform(async () => {
                  if (item.to === uid) openHosted(item.room!); else await enter(item.room!);
                  setOpen(false);
                })}>Entrar no duelo</Button>}
              {item.state === "accepted" && item.kind === "ranked" && <Button asChild size="sm"><Link to="/ranqueado" onClick={() => setOpen(false)}>Abrir disputa</Link></Button>}
            </div>
          </div>)}
        </section>}
      </DialogContent>
    </Dialog>
  </>;
}
