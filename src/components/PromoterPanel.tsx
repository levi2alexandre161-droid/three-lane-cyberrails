
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { SKIN_CATALOG } from "@/game/catalog";
import { CHRISTMAS_CAPES } from "@/game/christmas";
import { CREATOR_UID } from "@/game/creator";
import { preparePromotionPractice, type LocalEvent } from "@/game/promotionPractice";
import { PREMIUM_TRAILS } from "@/game/season";
import { SOLO_EVENTS } from "@/game/sim/soloEvents";
import { adminSearchPlayers, attempt } from "@/lib/api";
import { clearPromoterLive, createPromoterCode, packItems, promoterCodeLog, publishPromoterLive, setPromoter, usePromoter } from "@/lib/promoters";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

const selectClass = "min-h-10 rounded-lg border border-border bg-background px-2";
function GearSelect({ label, choices, value, change }: {
  label: string; choices: readonly { id: string; name: string }[]; value: string; change: (id: string) => void;
}) {
  return <label className="grid gap-1 text-sm">{label}
    <select className={selectClass} value={value} onChange={e => change(e.target.value)}>
      <option value="">Usar equipamento atual</option>
      {choices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  </label>;
}

export function PromoterPanel({ uid, name }: { uid: string; name: string }) {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [maxUses, setMaxUses] = useState(50);
  const [items, setItems] = useState<string[]>([]);
  const [item, setItem] = useState("");
  const [skin, setSkin] = useState("");
  const [cape, setCape] = useState("");
  const [trail, setTrail] = useState("");
  const [event, setEvent] = useState<LocalEvent | "">("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await attempt(() => createPromoterCode(uid, code, items, maxUses));
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Código criado."); setCode(""); setItems([]); }
  };
  const live = async (active: boolean) => {
    const { error } = await attempt(() => active ? publishPromoterLive(uid, name, message) : clearPromoterLive(uid));
    if (error) toast.error(error.message);
    else toast.success(active ? "Aviso de live publicado." : "Aviso removido.");
  };
  return <div className="grid gap-4 lg:grid-cols-2">
    <form className="panel grid gap-3 p-4" onSubmit={event => void submitCode(event)}>
      <h2 className="font-display text-lg">Códigos de pacote</h2>
      <p className="text-sm text-muted-foreground">Até 3 itens por código, 10 códigos por dia e 50 resgates por código. O limite diário é renovado à meia-noite, no horário de Brasília.</p>
      <Input aria-label="Código" placeholder="Código" required maxLength={40} value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
      <label className="grid gap-1 text-sm">Limite de resgates
        <Input type="number" min={1} max={50} required value={maxUses} onChange={e => setMaxUses(Number(e.target.value))} />
      </label>
      <div className="flex gap-2">
        <select aria-label="Item do pacote" className={`${selectClass} min-w-0 flex-1`} value={item} onChange={e => setItem(e.target.value)}>
          <option value="">Escolha um item</option>
          {packItems.map(choice => <option key={`${choice.kind}:${choice.id}`} value={`${choice.kind}:${choice.id}`}>{choice.name}</option>)}
        </select>
        <Button type="button" disabled={!item || items.length >= 3 || items.includes(item)} onClick={() => setItems([...items, item])}>Adicionar</Button>
      </div>
      {items.map(id => <Button type="button" key={id} variant="outline" onClick={() => setItems(items.filter(itemKey => itemKey !== id))}>
        {packItems.find(choice => `${choice.kind}:${choice.id}` === id)?.name} ×
      </Button>)}
      <Button variant="hero" disabled={busy || !items.length}>Criar código</Button>
    </form>
    <div className="grid gap-4">
      <section className="panel grid gap-3 p-4">
        <h2 className="font-display text-lg">Testador de vitrine</h2>
        <GearSelect label="Skin" choices={SKIN_CATALOG} value={skin} change={setSkin} />
        <GearSelect label="Capa" choices={CHRISTMAS_CAPES} value={cape} change={setCape} />
        <GearSelect label="Trilha" choices={PREMIUM_TRAILS} value={trail} change={setTrail} />
        <label className="grid gap-1 text-sm">Evento local
          <select className={selectClass} value={event} onChange={e => setEvent(e.target.value as LocalEvent | "")}>
            <option value="">Sorteio normal</option>
            {Object.entries(SOLO_EVENTS).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <Button variant="hero" onClick={() => {
          preparePromotionPractice(uid, { skin, cape: cape || null, trail: trail || null, event: event || null });
          void navigate({ to: "/" });
        }}>Preparar corrida de teste</Button>
      </section>
      <section className="panel grid gap-3 p-4">
        <h2 className="font-display text-lg">Divulgador ao vivo</h2>
        <Input aria-label="Aviso de live" maxLength={100} value={message} onChange={e => setMessage(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={!message.trim()} onClick={() => void live(true)}>Publicar aviso</Button>
          <Button variant="outline" onClick={() => void live(false)}>Retirar aviso</Button>
        </div>
      </section>
    </div>
  </div>;
}

export function ManagePromoters() {
  const [nick, setNick] = useState("");
  const [search, setSearch] = useState("");
  const [uid, setUid] = useState("");
  const [badge, setBadge] = useState(true);
  const players = useQuery({ queryKey: ["promoter-search", search], queryFn: () => adminSearchPlayers(search), enabled: !!search });
  const log = useQuery({ queryKey: ["promoter-code-log"], queryFn: promoterCodeLog });
  const enabled = usePromoter(uid || undefined);
  const changeRole = async (value: boolean) => {
    const { error } = await attempt(() => setPromoter(uid, value, badge));
    if (error) toast.error(error.message);
    else toast.success(value ? "Cargo de divulgador ativo." : "Cargo removido.");
  };
  return <section className="panel mt-4 grid gap-3 p-4">
    <h2 className="font-display text-lg">👥 Gerenciar Divulgadores</h2>
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setUid(""); setSearch(nick.trim()); }}>
      <Input aria-label="Nick do jogador" required value={nick} onChange={e => setNick(e.target.value)} />
      <Button>Buscar</Button>
    </form>
    {search && <select className={selectClass} aria-label="Conta" value={uid} onChange={e => setUid(e.target.value)}>
      <option value="">Selecione uma conta</option>
      {players.data?.filter(player => player.id !== CREATOR_UID).map(player =>
        <option key={player.id} value={player.id}>{player.display_name} · {player.id}</option>)}
    </select>}
    {uid && <>
      <p className="text-sm">{enabled ? "Cargo ativo" : "Sem cargo"}</p>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={badge} onChange={e => setBadge(e.target.checked)} /> Entregar insígnia 🎥 DIVULGADOR</label>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void changeRole(true)}>{enabled ? "Atualizar insígnia" : "Dar cargo"}</Button>
        <Button variant="destructive" disabled={!enabled} onClick={() => void changeRole(false)}>Remover cargo</Button>
      </div>
    </>}
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-semibold">Log de códigos</h3><Button size="sm" variant="outline" onClick={() => void log.refetch()}>Atualizar</Button>
    </div>
    {log.data?.map(row => <p className="break-all border-t border-border pt-1 text-sm" key={row.code}>
      {row.code} · {row.uid} · {row.at?.toLocaleString("pt-BR")}
    </p>)}
    {log.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum código de divulgador.</p>}
  </section>;
}
