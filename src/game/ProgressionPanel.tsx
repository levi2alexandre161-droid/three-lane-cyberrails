import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { hybridRequest } from "@/lib/hybrid-backend";

type Reward = { id: string; name: string; value: number; target: number; coins: number; unit: string; skin: string | null; claimed: boolean };
type Progress = { season: string; previous: string; endsAt: string; seasonPoints: number; previousPoints: number;
  level: number; goal: number; bestSeconds: number; rewards: Reward[] };
const integer = new Intl.NumberFormat("pt-BR");

export function ProgressionPanel({ uid }: { uid: string }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const cache = useQueryClient();
  const queryKey = ["progression", uid];
  const { data, isLoading, error } = useQuery({
    queryKey, enabled: open, retry: false, queryFn: () => hybridRequest<Progress>("progression.get", {}, uid),
  });
  async function save(action: "claim" | "goal", input: Record<string, unknown>) {
    if (saving) return;
    setSaving(action === "claim" ? String(input["id"]) : "goal");
    setStatus("");
    try {
      await hybridRequest("progression." + action, input, uid);
      await Promise.all([cache.invalidateQueries({ queryKey }), cache.invalidateQueries({ queryKey: ["me"] })]);
      setStatus(action === "claim" ? "Recompensa resgatada." : "Meta salva.");
    } catch (failure) {
      setStatus(failure instanceof Error ? failure.message : "Não foi possível concluir.");
    } finally {
      setSaving(null);
    }
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="secondary">Conquistas e temporada</Button></DialogTrigger>
    <DialogContent className="max-h-[86dvh] overflow-y-auto" aria-describedby="progression-description">
      <DialogTitle>Conquistas e temporada</DialogTitle>
      <DialogDescription id="progression-description">O passe gratuito avança com corridas Solo online de pelo menos 20 segundos.</DialogDescription>
      {isLoading && <p>Carregando progresso…</p>}
      {error && <p role="alert">O progresso está indisponível nesta versão da API.</p>}
      {data && <>
        <div className="rounded-lg border p-3">
          <p className="font-semibold">Nível {data.level} · Temporada {data.season.split("-").reverse().join("/")}</p>
          <p className="text-sm">{integer.format(data.seasonPoints)} pontos na temporada</p>
          <p className="text-xs text-muted-foreground">Termina em {new Date(data.endsAt).toLocaleString("pt-BR")}</p>
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("goal");
          void save("goal", { seconds: Number(value) });
        }}>
          <label className="grid gap-1 text-sm">Meta pessoal em segundos
            <input className="w-28 rounded border bg-background p-2" name="goal" key={data.goal}
              required type="number" min={20} max={600} defaultValue={data.goal} />
          </label>
          <Button type="submit" variant="secondary" disabled={saving !== null}>Salvar meta</Button>
          <p className="w-full text-xs">Melhor tempo registrado para a meta · {data.bestSeconds} s</p>
        </form>
        <ul className="grid gap-2">
          {data.rewards.map(item => <li key={item.id} className="rounded-lg border p-3">
            <strong className="text-sm">{item.name}</strong>
            <p className="text-xs text-muted-foreground">{integer.format(Math.min(item.value, item.target))}/{integer.format(item.target)} {item.unit}</p>
            <progress aria-label={item.name} value={Math.min(item.value, item.target)} max={item.target} className="w-full accent-cyan-400" />
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{item.skin ? "Skin Sentinela da Pista" : `${integer.format(item.coins)} moedas`}</span>
              <Button size="sm" variant="secondary" disabled={saving !== null || item.claimed || item.value < item.target}
                onClick={() => void save("claim", { id: item.id })}>
                {item.claimed ? "Resgatado" : saving === item.id ? "Resgatando…" : "Resgatar"}
              </Button>
            </div>
          </li>)}
        </ul>
      </>}
      {status && <p role="status">{status}</p>}
    </DialogContent>
  </Dialog>;
}
