import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RadioTower } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { hybridEnabled, hybridRequest } from "@/lib/hybrid-backend";
import { useOnlinePresence, type InviteKind, type OnlineActivity, type OnlineInvite } from "./OnlinePresence";
import { RankDisplay } from "../RankDisplay";

type Player = { uid: string; name: string; points: number; status: OnlineActivity };
type Directory = { players: Player[]; more: boolean; blocked: Pick<Player,"uid"|"name">[] };
type Visibility = "private" | "friends" | "public";
type Privacy = { profile: Visibility; ghost: "private" | "friends" };
const labels = { lobby: "Disponível", solo: "Correndo no Solo", duel: "Em duelo", ranked: "No ranqueado" };

export function PlayersOnline({ uid, create, openHosted, enter, startRanked }: {
  uid: string;
  create: () => Promise<string>;
  openHosted: (code: string) => void;
  enter: (code: string) => Promise<void>;
  startRanked: () => Promise<void>;
}) {
  const presence = useOnlinePresence();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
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
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(input.trim()); setPage(0); }, 250);
    return () => window.clearTimeout(timer);
  }, [input]);
  const directory = useQuery({
    queryKey: ["online-directory", uid, search, page],
    queryFn: () => hybridRequest<Directory>("online.directory", { search, offset: page * 25 }, uid),
    enabled: open && hybridEnabled && !!presence.summary,
    refetchInterval: 6_000,
    retry: false,
  });
  const privacy = useQuery({
    queryKey: ["online-privacy", uid],
    queryFn: () => hybridRequest<Privacy>("profile.visibility.get", {}, uid),
    enabled: open && hybridEnabled && !!presence.summary,
    retry: false,
  });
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
  function challenge(other: string, kind: InviteKind) {
    return perform(async () => {
      await hybridRequest("online.invite", { other, kind }, uid);
      toast.success("Convite enviado.");
    });
  }
  function block(other: string, enabled: boolean) {
    return perform(async () => {
      await hybridRequest("online.block", { other, enabled }, uid);
      await directory.refetch();
    });
  }

  if (!hybridEnabled) return null;
  return <>
    <Button className="mt-2 w-full" type="button" variant={received.length ? "gold" : "secondary"}
      onClick={() => { setOpen(true); presence.update(); }}>
      <RadioTower /> Jogadores online{presence.summary ? ` · ${presence.summary.total}` : ""}
      {received.length ? ` · ${received.length} convite(s)` : ""}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85svh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl touch-pan-y">
        <DialogTitle>Central de Jogadores Online</DialogTitle>
        <DialogDescription>
          {presence.summary ? `${presence.summary.total} conta(s) conectada(s). A lista respeita a visibilidade dos perfis.` : "Conecte-se para ver jogadores e convites."}
        </DialogDescription>
        {presence.error && <p role="status" className="text-sm text-muted-foreground">{presence.error}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {privacy.data && <label className="grid gap-1 text-sm">
          Quem pode me encontrar
          <select className="rounded border bg-background p-2" disabled={busy} value={privacy.data.profile}
            onChange={event => {
              const profile = event.currentTarget.value as Visibility;
              void perform(async () => {
                await hybridRequest("profile.visibility.set", { profile, ghost: privacy.data?.ghost ?? "private" }, uid);
                await Promise.all([privacy.refetch(), directory.refetch()]);
              });
            }}>
            <option value="private">Só eu</option><option value="friends">Amigos</option><option value="public">Todos</option>
          </select>
        </label>}
        {!!invites?.length && <section className="space-y-2">
          <h3 className="font-semibold">Convites</h3>
          {invites.map(item => <div key={item.id} className="rounded border p-2 text-sm">
            <p>{item.from === uid ? "Para" : "De"} <strong>{item.name}</strong> · {item.kind === "duel" ? "1v1" : "Ranqueado direto"}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {item.state === "pending" && item.to === uid && <>
                <Button size="sm" disabled={busy} onClick={() => void respond(item,true)}>Aceitar</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void respond(item,false)}>Recusar</Button>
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
        {presence.summary && <>
          <Input aria-label="Buscar pelo nick" placeholder="Buscar pelo nick" value={input} maxLength={32}
            onChange={event => setInput(event.target.value)} />
          {directory.isPending && <p role="status">Buscando jogadores…</p>}
          {directory.isError && <p role="alert">Não foi possível carregar a lista.</p>}
          {directory.data?.players.length === 0 && <p className="text-sm text-muted-foreground">Nenhum jogador visível encontrado.</p>}
          {directory.data?.players.map(player => <div key={player.uid} className="rounded-lg border p-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="truncate font-semibold">{player.name}{player.uid === uid ? " (você)" : ""}</p>
                <p className="text-xs text-muted-foreground">{labels[player.status] ?? "Online"}</p></div>
              <RankDisplay points={player.points} compact />
            </div>
            {player.uid !== uid && <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" disabled={busy || player.status !== "lobby"} onClick={() => void challenge(player.uid,"duel")}>Convidar 1v1</Button>
              <Button size="sm" variant="secondary" disabled={busy || player.status !== "lobby"} onClick={() => void challenge(player.uid,"ranked")}>Convidar ranqueado</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void block(player.uid,true)}>Bloquear</Button>
            </div>}
          </div>)}
          {(page > 0 || directory.data?.more) && <div className="flex justify-between">
            <Button type="button" variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
            <Button type="button" variant="ghost" disabled={!directory.data?.more} onClick={() => setPage(page + 1)}>Próxima</Button>
          </div>}
          {!!directory.data?.blocked.length && <details className="text-sm"><summary>Jogadores bloqueados</summary>
            {directory.data.blocked.map(player => <div key={player.uid} className="flex items-center justify-between gap-2 py-1">
              {player.name}<Button size="sm" variant="ghost" disabled={busy} onClick={() => void block(player.uid,false)}>Desbloquear</Button>
            </div>)}
          </details>}
        </>}
      </DialogContent>
    </Dialog>
  </>;
}
