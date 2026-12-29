import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { hybridRequest } from "@/lib/hybrid-backend";
import { ProfileVisibility } from "./CommunityTools";

export function PlayerNickname({ uid, name }: { uid: string; name: string }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState(name);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <Dialog open={open} onOpenChange={next => {
    if (busy) return;
    if (next) { setInput(name); setMessage(""); }
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Alterar apelido"><Pencil className="size-3" /></Button>
    </DialogTrigger>
    <DialogContent className="max-h-[85dvh] max-w-[min(92vw,26rem)] overflow-y-auto touch-pan-y" onKeyDown={event => event.stopPropagation()}>
      <DialogTitle>Alterar apelido</DialogTitle>
      <DialogDescription>O apelido aparece no ranking e nas novas salas. Você pode alterá-lo uma vez a cada 24 horas.</DialogDescription>
      <form className="grid gap-3" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setMessage("");
        try {
          await hybridRequest("profile.nickname", { name: input }, uid);
          await Promise.all([cache.invalidateQueries({ queryKey: ["me"] }),
            cache.invalidateQueries({ queryKey: ["leaderboard"] }), cache.invalidateQueries({ queryKey: ["ranking-archive"] })]);
          setOpen(false);
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "Não foi possível salvar.");
        } finally {
          setBusy(false);
        }
      }}>
        <label className="grid gap-1 text-sm">Novo apelido
          <input required minLength={3} maxLength={20} className="rounded-md border bg-background p-2"
            value={input} onChange={event => setInput(event.currentTarget.value)} />
        </label>
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        <Button type="submit" variant="hero" disabled={busy}>{busy ? "Salvando…" : "Salvar apelido"}</Button>
      </form>
      <ProfileVisibility uid={uid} enabled={open} />
    </DialogContent>
  </Dialog>;
}
