import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Copy, Users, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Profile, MapRow } from "@/lib/types";
import { skinRow } from "../catalog";
import { formatTime } from "../sim/reward";
import { ensureSocial, watchFriends, sendFriend, answerFriend, readSocial, inviteFriend, watchInvites, dismissInvite } from "./friends";
import { createRoom, joinRoom } from "./rooms";
import type { FriendRequest, SocialProfile } from "./types";
import { DuelSpectator } from "./DuelSpectator";
import { OnlineInvitations } from "./OnlineInvitations";
import { hybridEnabled, hybridRequest, watchHybrid } from "@/lib/hybrid-backend";

export function SocialPanel({ uid, profile, map, openRoom }: { uid?: string; profile?: Profile; map: MapRow; openRoom: (code: string) => void }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<"friends" | "online" | null>(null);
  const [social, setSocial] = useState<SocialProfile | null>(null);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [people, setPeople] = useState<Record<string, SocialProfile>>({});
  const [invites, setInvites] = useState<{ id: string; from: string; code: string }[]>([]);
  const [challenges, setChallenges] = useState<{ id: string; from: string; to: string }[]>([]);
  const [friendCode, setFriendCode] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const blocked = useQuery({
    queryKey: ["online-blocks", uid],
    queryFn: () => hybridRequest<{ uid: string; name: string }[]>("online.blocks", {}, uid),
    enabled: !!uid && hybridEnabled && open === "friends",
    retry: false,
  });
  useEffect(() => {
    if (!uid || !profile) { setSocial(null); setRequests([]); setPeople({}); setInvites([]); return; }
    let active = true;
    void ensureSocial(uid, profile).then((p) => { if (active) { setSocial(p); setError(""); } }).catch(() => { if (active) setError("Não foi possível carregar os amigos. Tente novamente."); });
    return () => { active = false; };
  }, [uid, profile?.display_name, profile?.equipped_skin, profile?.best_time_ms]);
  useEffect(() => {
    if (!uid || !social) return;
    return watchFriends(uid, setRequests, () => setError("Não foi possível carregar pedidos de amizade."));
  }, [uid, social]);
  useEffect(() => {
    if (!uid || !social) return;
    return watchInvites(uid, setInvites, () => setError("Não foi possível carregar convites."));
  }, [uid, social]);
  useEffect(() => {
    if (!uid || !hybridEnabled || open !== "friends") return;
    return watchHybrid("challenges.list", setChallenges, () => {}, uid, 12000);
  }, [uid, open]);
  useEffect(() => {
    let active = true;
    const ids = [...new Set([...requests.flatMap((r) => r.members), ...invites.map((i) => i.from)])].filter((id) => id !== uid);
    void Promise.all(ids.map(readSocial)).then((rows) => {
      if (active) setPeople(Object.fromEntries(rows.filter((p): p is SocialProfile => !!p).map((p) => [p.uid, p])));
    }).catch(() => { if (active) setError("Não foi possível carregar os jogadores."); });
    return () => { active = false; };
  }, [requests, invites, uid]);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError(e instanceof Error && !e.message.includes("permission") ? e.message : "Acesso indisponível. Confira as novas regras no Firebase."); } finally { setBusy(false); }
  };
  const player = { name: profile?.display_name ?? "Jogador", skin: profile?.equipped_skin ?? "volt", ready: false, connected: true };
  const create = async (friend?: string) => {
    if (!uid) return;
    const code = await createRoom(uid, player, map);
    openRoom(code); setOpen(null);
    if (friend) {
      try { await inviteFriend(uid, friend, code); toast.success("Convite enviado!"); }
      catch { toast.error(`Sala ${code} criada, mas o convite falhou. Compartilhe o código.`); }
    }
  };
  const enter = async (code: string) => {
    if (!uid) return;
    await joinRoom(uid, player, code); openRoom(code); setOpen(null);
  };
  const accepted = requests.filter((r) => r.status === "accepted");
  const incoming = requests.filter((r) => r.status === "pending" && r.to === uid);
  async function respondChallenge(id: string, accept: boolean) {
    if (!uid) return;
    if (accept) {
      const code = await createRoom(uid, player, map);
      try {
        await hybridRequest("challenges.accept", { id, code }, uid);
        toast.success("Amigo convidado para a sala.");
      } catch {
        toast.info(`Sala ${code} criada. Compartilhe o código com seu amigo.`);
      }
      openRoom(code);
      setOpen(null);
    } else await hybridRequest("challenges.dismiss", { id }, uid);
    setChallenges(items => items.filter(item => item.id !== id));
  }
  return <>
    <div className="rail-social grid grid-cols-2 gap-2">
      <Button variant="secondary" onClick={() => setOpen("friends")}><Users /> Amigos{incoming.length > 0 ? ` (${incoming.length})` : ""}</Button>
      <Button variant="secondary" onClick={() => setOpen("online")}><Swords /> Jogar Online (1v1)</Button>
    </div>
    {uid && profile && <OnlineInvitations key={uid} uid={uid}
      create={() => createRoom(uid, player, map)}
      openHosted={openRoom}
      enter={async code => { await enter(code); }}
      startRanked={async () => { await navigate({ to: "/ranqueado" }); }} />}
    {invites.length > 0 && <Button className="mt-2 w-full" variant="gold" onClick={() => setOpen("online")}>{invites.length} convite(s) para duelo</Button>}
    <Dialog open={open !== null} onOpenChange={(value) => { if (!value) setOpen(null); }}>
      <DialogContent className="max-h-[85svh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border-border bg-background/95 touch-pan-y">
        <DialogTitle>{open === "friends" ? "Amigos" : "Jogar Online (1v1)"}</DialogTitle>
        <DialogDescription>{open === "friends" ? "Conecte-se com seus amigos e desafie-os na pista." : "Duelo casual com fantasma ao vivo. O mapa é escolhido pelo criador."}</DialogDescription>
        {!uid || !profile ? <div className="space-y-3"><p>Entre na sua conta para adicionar amigos e jogar online.</p><Button asChild><Link to="/auth">Entrar na conta</Link></Button></div> : <>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {open === "friends" ? <>
            <div className="rounded-xl border border-border bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Seu Código de Amigo</p><div className="flex items-center justify-between gap-2"><strong className="font-mono text-xl">{social ? `#${social.code}` : "Gerando código..."}</strong><Button size="icon" variant="ghost" aria-label="Copiar Código de Amigo" disabled={!social} onClick={() => void act(async () => { await navigator.clipboard.writeText(`#${social!.code}`); toast.success("Código copiado!"); })}><Copy /></Button></div></div>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void act(async () => { await sendFriend(uid, friendCode); setFriendCode(""); toast.success("Pedido enviado!"); }); }}><Input aria-label="Código de Amigo" placeholder="#CR8492" maxLength={7} value={friendCode} onChange={(e) => setFriendCode(e.target.value)} /><Button disabled={busy || !social} type="submit">Enviar pedido</Button></form>
            <h3 className="font-semibold">Pedidos recebidos</h3>
            {!incoming.length && <p className="text-sm text-muted-foreground">Nenhum pedido recebido.</p>}
            {incoming.map((r) => <div key={r.id} className="rounded-xl border border-border p-3"><p>{people[r.from]?.name ?? "Jogador"}</p><div className="mt-2 flex gap-2"><Button disabled={busy} onClick={() => void act(() => answerFriend(r, true))}>Aceitar</Button><Button variant="secondary" disabled={busy} onClick={() => void act(() => answerFriend(r, false))}>Recusar</Button></div></div>)}
            {requests.some((r) => r.from === uid && r.status === "pending") && <p className="text-xs text-muted-foreground">Você tem pedidos enviados aguardando resposta.</p>}
            <h3 className="font-semibold">Meus amigos ({accepted.length})</h3>
            {!accepted.length && <p className="text-sm text-muted-foreground">Envie um código para encontrar seu primeiro rival.</p>}
            {accepted.map((r) => { const id = r.members.find((p) => p !== uid)!; const friend = people[id]; return <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border p-3"><div className="min-w-0"><p className="truncate font-semibold">{friend?.name ?? "Jogador"}</p><p className="text-xs text-muted-foreground">{skinRow(friend?.skin ?? "volt")?.name ?? "VOLT"} · Recorde {formatTime(friend?.best ?? 0)}</p></div><Button size="sm" disabled={busy} onClick={() => void act(() => create(id))}>Desafiar 1v1</Button>
              {hybridEnabled && <Button size="sm" variant="ghost" className="col-span-2 justify-self-start" disabled={busy}
                onClick={() => void act(async () => { await hybridRequest("challenges.send", { to: id }, uid); toast.success("Desafio enviado para a fila de amigos."); })}>Desafiar depois</Button>}
            </div>; })}
            {hybridEnabled && challenges.length > 0 && <section className="grid gap-2">
              <h3 className="font-semibold">Desafios pendentes</h3>
              {challenges.map(item => <div key={item.id} className="flex flex-wrap items-center gap-2 rounded border p-2 text-sm">
                <span>{item.from === uid ? "Enviado para " + (people[item.to]?.name ?? "amigo") : "De " + (people[item.from]?.name ?? "amigo")}</span>
                {item.to === uid && <Button size="sm" disabled={busy} onClick={() => void act(() => respondChallenge(item.id, true))}>Abrir duelo</Button>}
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => respondChallenge(item.id, false))}>
                  {item.to === uid ? "Recusar" : "Cancelar"}
                </Button>
              </div>)}
            </section>}
            {!!blocked.data?.length && <details className="space-y-2 text-sm">
              <summary>Convites bloqueados</summary>
              {blocked.data.map(person => <div key={person.uid} className="flex items-center justify-between gap-2">
                {person.name}
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(async () => {
                  await hybridRequest("online.block", { other: person.uid, enabled: false }, uid);
                  await blocked.refetch();
                })}>Desbloquear</Button>
              </div>)}
            </details>}
          </> : <>
            <div className="rounded-xl bg-muted/40 p-3 text-sm">Mapa da sua sala: <strong>{map.name}</strong></div>
            <Button variant="hero" disabled={busy} onClick={() => void act(() => create())}>Criar Sala</Button>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => enter(roomCode)); }}><Input aria-label="Código da sala" placeholder="4 dígitos" inputMode="numeric" maxLength={4} value={roomCode} onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, ""))} /><Button type="submit" disabled={busy}>Entrar na Sala</Button></form>
            <DuelSpectator enabled={open === "online"} />
            {invites.map((i) => <div key={i.id} className="rounded-xl border border-border p-3"><p>{people[i.from]?.name ?? "Um amigo"} convidou você · Sala {i.code}</p><div className="mt-2 flex gap-2"><Button disabled={busy} onClick={() => void act(async () => { await enter(i.code); await dismissInvite(uid!, i.id); })}>Entrar no duelo</Button><Button disabled={busy} variant="secondary" onClick={() => void act(async () => { await dismissInvite(uid!, i.id); })}>Recusar convite</Button></div></div>)}
          </>}
        </>}
      </DialogContent>
    </Dialog>
  </>;
}
