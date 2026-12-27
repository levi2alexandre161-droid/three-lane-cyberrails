import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { hybridRequest } from "@/lib/hybrid-backend";
import { formatTime } from "@/game/sim/reward";
import { RankDisplay } from "@/game/RankDisplay";

type Visibility = { profile: "private" | "friends" | "public"; ghost: "private" | "friends" };
const names = { private: "Só eu", friends: "Amigos", public: "Todos" };

export function ProfileVisibility({ uid, enabled }: { uid: string; enabled: boolean }) {
  const key = ["visibility", uid];
  const query = useQuery({ queryKey: key, enabled, retry: false,
    queryFn: () => hybridRequest<Visibility>("profile.visibility.get", {}, uid) });
  const cache = useQueryClient();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(values: Visibility) {
    setBusy(true);
    try {
      const value = await hybridRequest<Visibility>("profile.visibility.set", values, uid);
      cache.setQueryData(key, value);
      void cache.invalidateQueries({ queryKey: ["public-profile"] });
      setStatus("Privacidade salva.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  if (!query.data) return null;
  const { profile, ghost } = query.data;
  return <fieldset className="grid gap-2 border-t pt-2" disabled={busy}>
    <legend className="text-sm font-semibold">Privacidade</legend>
    <label className="flex flex-wrap items-center justify-between gap-2 text-sm">Detalhes do perfil
      <select className="rounded border bg-background p-1" value={profile}
        onChange={event => void change({ profile: event.currentTarget.value as Visibility["profile"], ghost })}>
        {(["private", "friends", "public"] as const).map(value => <option key={value} value={value}>{names[value]}</option>)}
      </select>
    </label>
    <label className="flex flex-wrap items-center justify-between gap-2 text-sm">Fantasma do recorde
      <select className="rounded border bg-background p-1" value={ghost}
        onChange={event => void change({ profile, ghost: event.currentTarget.value as Visibility["ghost"] })}>
        <option value="private">Só eu</option><option value="friends">Amigos</option>
      </select>
    </label>
    <p className="text-xs text-muted-foreground">Seu apelido e tempo continuam no ranking competitivo.</p>
    {profile !== "private" && <Button variant="secondary" size="sm" onClick={async () => {
      try {
        await navigator.clipboard.writeText(new URL("/ranking?perfil=" + encodeURIComponent(uid), location.origin).href);
        setStatus("Link copiado.");
      } catch { setStatus("Não foi possível copiar o link."); }
    }}>Copiar link do perfil</Button>}
    {status && <p role="status" className="text-xs">{status}</p>}
  </fieldset>;
}

export function PublicProfile({ target, viewer, close }: { target: string | null; viewer?: string | undefined; close: () => void }) {
  const query = useQuery({
    queryKey: ["public-profile", target, viewer], enabled: !!target, retry: false,
    queryFn: () => hybridRequest<{ name: string; best: number; points: number }>("profile.public", { uid: target }),
  });
  return <Dialog open={!!target} onOpenChange={open => { if (!open) close(); }}>
    <DialogContent>
      <DialogTitle>{query.data?.name ?? "Perfil do jogador"}</DialogTitle>
      <DialogDescription>Recorde e patente do jogador.</DialogDescription>
      {query.isLoading && <p>Carregando…</p>}
      {query.error && <p role="status">Perfil privado ou indisponível.</p>}
      {query.data && <><p>Recorde No Coin · {formatTime(query.data.best)}</p><RankDisplay points={query.data.points} compact /></>}
    </DialogContent>
  </Dialog>;
}

export function SuggestionBox({ uid }: { uid: string }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return <Dialog>
    <DialogTrigger asChild><Button variant="secondary">Enviar sugestão</Button></DialogTrigger>
    <DialogContent onKeyDown={event => event.stopPropagation()}>
      <DialogTitle>Sugestão para o Cyber Rails</DialogTitle>
      <DialogDescription>Sua mensagem vai para o proprietário. Limite de duas por dia.</DialogDescription>
      <form className="grid gap-2" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          await hybridRequest("suggestion.submit", { message: text }, uid);
          setText("");
          setMessage("Sugestão enviada.");
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "Não foi possível enviar.");
        } finally { setBusy(false); }
      }}>
        <label className="grid gap-1 text-sm">Mensagem
          <textarea className="min-h-28 rounded border bg-background p-2" required minLength={15} maxLength={500}
            value={text} onChange={event => setText(event.currentTarget.value)} />
        </label>
        <Button variant="hero" type="submit" disabled={busy}>Enviar</Button>
        {message && <p role="status" className="text-sm">{message}</p>}
      </form>
    </DialogContent>
  </Dialog>;
}

export function SuggestionsInbox({ uid }: { uid: string }) {
  const key = ["suggestions-inbox", uid];
  const { data, error, refetch } = useQuery({ queryKey: key, retry: false,
    queryFn: () => hybridRequest<{ id: string; uid: string; at: string; message: string }[]>("owner.suggestions", {}, uid) });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState("");
  return <section className="grid gap-3" aria-label="Sugestões da comunidade">
    {error && <p role="alert">Caixa de sugestões indisponível.</p>}
    {data?.length === 0 && <p>Nenhuma sugestão pendente.</p>}
    {data?.map(entry => <article key={entry.id} className="clear-panel grid gap-2 p-3">
      <time className="text-xs" dateTime={entry.at}>{new Date(entry.at).toLocaleString("pt-BR")}</time>
      <p className="whitespace-pre-wrap break-words">{entry.message}</p>
      <Button className="w-fit" size="sm" variant="secondary" disabled={!!busy} onClick={async () => {
        setBusy(entry.id);
        try {
          await hybridRequest("owner.suggestion.review", { id: entry.id }, uid);
          await refetch();
          setStatus("Sugestão marcada como lida.");
        } catch (failure) { setStatus(failure instanceof Error ? failure.message : "Não foi possível concluir."); }
        finally { setBusy(""); }
      }}>Marcar como lida</Button>
    </article>)}
    {status && <p role="status">{status}</p>}
  </section>;
}
