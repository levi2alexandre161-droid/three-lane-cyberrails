import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import SkinPreview, { type PreviewGear } from "./SkinPreview";
import { Button } from "@/components/ui/button";
import { hybridRequest } from "@/lib/hybrid-backend";

type Preset = {
  id: number;
  name: string;
  gear: { skin: string; cape: string | null; trail: string | null; star: string | null };
};

export function AppearancePresets({ uid, current }: { uid: string; current: PreviewGear }) {
  const cache = useQueryClient();
  const queryKey = ["appearance-presets", uid] as const;
  const { data, isLoading, error } = useQuery({
    queryKey, queryFn: () => hybridRequest<Preset[]>("appearance.list", {}, uid), retry: false,
  });
  const [slot, setSlot] = useState(1);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [remove, setRemove] = useState(false);
  const selected = data?.find(item => item.id === slot);
  const gear = selected?.gear;
  async function update(action: "save" | "apply" | "delete") {
    if (pending || !data) return;
    setPending(true);
    try {
      const result = await hybridRequest<Preset[] | { ok: true }>("appearance." + action, {
        slot, ...(action === "save" ? { name } : {}),
      }, uid);
      if (Array.isArray(result)) cache.setQueryData(queryKey, result);
      else await cache.invalidateQueries({ queryKey: ["me"] });
      if (action === "delete") {
        setName("");
        setRemove(false);
      }
      toast.success(action === "apply" ? "Combinação equipada." : action === "save" ? "Combinação salva." : "Combinação excluída.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a combinação.");
    } finally {
      setPending(false);
    }
  }
  return <section className="clear-panel mt-3 grid gap-3 rounded-xl p-3">
    <h2 className="font-display text-lg">Minhas combinações</h2>
    {isLoading && <p>Carregando combinações…</p>}
    {error && <p role="status">As combinações estão indisponíveis.</p>}
    {data && <>
      <nav className="flex flex-wrap gap-2" aria-label="Espaços de aparência">
        {[1, 2, 3].map(id => <Button key={id} size="sm" variant={slot === id ? "hero" : "secondary"}
          disabled={pending} aria-pressed={slot === id}
          onClick={() => { setSlot(id); setName(data.find(item => item.id === id)?.name ?? ""); setRemove(false); }}>
          {data.find(item => item.id === id)?.name ?? `Espaço ${id}`}
        </Button>)}
      </nav>
      <div className="h-48" aria-label="Prévia da combinação">
        <SkinPreview {...(gear ? { ...gear, skinId: gear.skin } : current)} />
      </div>
      <label className="grid gap-1 text-sm">
        Nome da combinação
        <input className="rounded border bg-background p-2" value={name} maxLength={24}
          onChange={event => setName(event.currentTarget.value)} placeholder={selected?.name ?? "Minha combinação"} />
      </label>
      <p className="text-xs text-muted-foreground">Ao salvar, os itens equipados na sua conta ocupam este espaço.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="hero" disabled={pending || !name.trim()} onClick={() => void update("save")}>
          {selected ? "Atualizar com itens equipados" : "Salvar itens equipados"}
        </Button>
        {selected && <Button variant="secondary" disabled={pending} onClick={() => void update("apply")}>Equipar combinação</Button>}
        {selected && <Button variant={remove ? "destructive" : "ghost"} disabled={pending}
          onClick={() => remove ? void update("delete") : setRemove(true)}>
          {remove ? "Confirmar exclusão" : "Excluir"}
        </Button>}
        {remove && <Button variant="ghost" onClick={() => setRemove(false)}>Cancelar</Button>}
      </div>
    </>}
  </section>;
}
