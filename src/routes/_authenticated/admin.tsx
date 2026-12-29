import { ANIME_EVENTS } from "../../../supabase/functions/_shared/anime-events";
import { SuggestionsInbox } from "@/components/CommunityTools";
import { hybridEnabled, hybridRequest } from "@/lib/hybrid-backend";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { collection, getCountFromServer, doc, setDoc, serverTimestamp, getDocs, getDoc, query, where, limit, startAfter, orderBy, type QueryDocumentSnapshot, type DocumentData } from "firebase/firestore";
import {
  BADGE_INFO,
  BADGE_ORDER,
  BadgeIcon,
  CoinIcon,
  PlayerName,
  type BadgeKind,
} from "@/components/Badges";
import { SiteShell } from "@/components/SiteShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatTime } from "@/game/sim/reward";
import { SOLO_EVENTS } from "@/game/sim/soloEvents";
import { CHRISTMAS_BADGES, CHRISTMAS_CAPES } from "@/game/christmas";
import { PREMIUM_TRAILS } from "@/game/season";
import { ManagePromoters, PromoterPanel } from "@/components/PromoterPanel";
import { usePromoter } from "@/lib/promoters";
import { InsigniaIcon } from "@/components/Insignia";
import {TagDesigner} from "@/components/TagDesigner";
import {stars,capes} from "@/game/cosmetics";
import { archiveInsignia,deleteInsignia, grantInsignia, insigniaCatalog, insigniaGrants, saveInsignia, legacyInsignias, type Insignia } from "@/lib/insignias";
import { gameSuspended, setGameSuspension } from "@/lib/api";
import {
  adminCreateAnnouncement,
  adminCreateCode,
  adminCreateMap,
  adminDeleteAnnouncement,
  adminDeleteCode,
  adminDeleteMap,
  adminGrantCoins,
  adminGrantMap,
  adminGrantSkin,
  adminListAnnouncements,
  adminListCodes,
  adminListMaps,
  adminSearchPlayers,
  adminResetRecord,
  creatorGrantTestBalance,
  adminSetAnnouncementActive,
  adminSetCodeActive,
  adminSetMapPublished,
  adminSetBadge,
  attempt,
} from "@/lib/api";
import { leaderboardQuery, skinsQuery, useMe, type MapRow, type SkinRow } from "@/lib/data";
import { db } from "@/lib/firebase";
import { getFunctions, httpsCallable } from "firebase/functions";
import { CREATOR_UID, isCreator, creatorOptions, saveCreatorOptions, type CreatorOptions } from "@/game/creator";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Painel Admin — CYBER RAILS" },
      { name: "description", content: "Painel de administração do CYBER RAILS." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Painel Admin — CYBER RAILS" },
      { property: "og:description", content: "Painel de administração do CYBER RAILS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

function fail(error: { message: string } | null): boolean {
  if (error) toast.error(error.message);
  return !!error;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

function AdminPage() {
  const { me, loading, user } = useMe();
  const promoter = usePromoter(user?.id);
  if (loading) return <SiteShell title="Painel Admin">{null}</SiteShell>;
  if (promoter && user && me && !me.isAdmin) {
    return <SiteShell title="Painel do Divulgador" wide><PromoterPanel uid={user.id} name={me.profile.display_name} />{import.meta.env["VITE_ENABLE_CLOUD_FUNCTIONS"] === "true" && <IndividualCreatorReferrals uid={user.id} />}</SiteShell>;
  }
  if (!me?.isAdmin) {
    return (
      <SiteShell title="Acesso negado">
        <p className="panel p-6 text-muted-foreground">
          Este painel é exclusivo do administrador do jogo.
        </p>
      </SiteShell>
    );
  }
  return (
    <SiteShell title="CYBER COMMAND" subtitle="Central de administração do CYBER RAILS" wide>
      <Tabs defaultValue="overview">
        <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-2 rounded-xl border border-cyan-400/20 bg-slate-950/90 p-2">
          <TabsTrigger className="min-h-11 flex-1" value="overview">📊 Visão Geral</TabsTrigger>
          <TabsTrigger className="min-h-11 flex-1" value="codes">🎟️ Códigos & Eventos</TabsTrigger>
          {isCreator(user) && <TabsTrigger className="min-h-11 flex-1" value="badges">🏅 Gerenciar Insígnias</TabsTrigger>}
          <TabsTrigger className="min-h-11 flex-1" value="players">🛡️ Moderação</TabsTrigger>
          <TabsTrigger className="min-h-11 flex-1" value="security">Alertas Antitrapaça</TabsTrigger>
          <TabsTrigger className="min-h-11 flex-1" value="maps">🗺️ Mapas</TabsTrigger>
          {import.meta.env["VITE_ENABLE_CLOUD_FUNCTIONS"] === "true" && isCreator(user) && <TabsTrigger className="min-h-11 flex-1" value="influencers">Gestão de Influenciadores</TabsTrigger>}
          {isCreator(user) && <TabsTrigger className="min-h-11 flex-1" value="creator">👑 Área Secreta</TabsTrigger>}
          {hybridEnabled && isCreator(user) && <TabsTrigger className="min-h-11 flex-1" value="suggestions">Sugestões</TabsTrigger>}
        </TabsList>
        <TabsContent value="overview">
          <Overview />
          {hybridEnabled && user && isCreator(user) && <OnlinePlayerCount uid={user.id} />}
          {import.meta.env["VITE_ENABLE_CLOUD_FUNCTIONS"] === "true" && user && (promoter || isCreator(user)) && <IndividualCreatorReferrals uid={user.id} />}
        </TabsContent>
        {isCreator(user) && <>
          <TabsContent value="creator"><CreatorPanel /><ManagePromoters /></TabsContent>
          {import.meta.env["VITE_ENABLE_CLOUD_FUNCTIONS"] === "true" && <TabsContent value="influencers"><CreatorReferralManagement /></TabsContent>}
          <TabsContent value="badges"><ManageInsignias /></TabsContent>
        </>}
        <TabsContent value="security"><SecurityAlerts /></TabsContent>
        {hybridEnabled && user && isCreator(user) && <TabsContent value="suggestions"><SuggestionsInbox uid={user.id} /></TabsContent>}
        <TabsContent value="players">
          <Players />
        </TabsContent>
        <TabsContent value="codes" className="space-y-4">
          <Codes /><LiveEvents /><News />
        </TabsContent>
        <TabsContent value="maps">
          <Maps />
        </TabsContent>
      </Tabs>
    </SiteShell>
  );
}

const emptyInsignia: Insignia = { id: "", name: "", icon: "✦", color: "#7dd3fc", glow: false };
function ManageInsignias() {
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState("");
  const [draft, setDraft] = useState(emptyInsignia);
  const [pending, setPending] = useState(false);
  const catalog = useQuery({ queryKey: ["insignia-catalog"], queryFn: insigniaCatalog });
  const players = useQuery({
    queryKey: ["insignia-players", search],
    queryFn: () => adminSearchPlayers(search),
    enabled: !!search,
  });
  const grants = useQuery({
    queryKey: ["insignia-grants", target],
    queryFn: () => insigniaGrants(target),
    enabled: !!target,
  });
  const act = async (work: () => Promise<void>) => {
    setPending(true);
    try {
      const { error } = await attempt(work);
      if (fail(error)) return;
      toast.success("Atualizado.");
      await queryClient.invalidateQueries({queryKey:["me"]});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["insignia-catalog"] }),
        queryClient.invalidateQueries({ queryKey: ["insignia-grants"] }),
        queryClient.invalidateQueries({ queryKey: ["insignia"] }),
      ]);
    } finally {
      setPending(false);
    }
  };
  return <div className="grid gap-4 lg:grid-cols-2">
    <form className="clear-panel grid gap-3 border-cyan-400/30 p-4" onSubmit={event => {
      event.preventDefault();
      if (!draft.name.trim() || !draft.icon.trim()) return;
      void act(async () => {
        await saveInsignia({ ...draft, id: draft.id || crypto.randomUUID() });
        setDraft(emptyInsignia);
      });
    }}>
      <h2 className="font-display font-bold">{draft.id ? "Editar insígnia" : "Criar insígnia"}</h2>
      {hybridEnabled&&<TagDesigner draft={draft} onChange={patch=>{const next={...draft,...patch};if(!patch){delete next.symbol;delete next.model}setDraft(next)}}/>}
      <Input aria-label="Nome da insígnia" placeholder="Nome" required maxLength={draft.symbol?32:40} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
      <div className="flex flex-wrap items-center gap-2">
        <Input hidden={!!draft.symbol} aria-label="Ícone" className="w-20" required maxLength={8} value={draft.icon} onChange={e => setDraft({ ...draft, icon: e.target.value })} />
        <Input aria-label="Cor" className="w-14" type="color" value={draft.color} onChange={e => setDraft({ ...draft, color: e.target.value })} />
        <label className="flex items-center gap-1"><input type="checkbox" checked={draft.glow} onChange={e => setDraft({ ...draft, glow: e.target.checked })} /> Brilho</label>
        {hybridEnabled&&<Input aria-label="Cor hexadecimal" className="w-28" required pattern="#[0-9a-fA-F]{6}" value={draft.color} onChange={e=>setDraft({...draft,color:e.target.value})}/>}
        <InsigniaIcon item={draft} />
      </div>
      <Button variant="hero" type="submit" disabled={pending}>Salvar insígnia</Button>
      {draft.id && <Button type="button" variant="outline" onClick={() => setDraft(emptyInsignia)}>Cancelar edição</Button>}
    </form>
    <section className="clear-panel grid gap-3 border-violet-400/30 p-4">
      <h2 className="font-display font-bold">Entregar e retirar insígnias</h2>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setSearch(input.trim()); setTarget(""); }}>
        <Input aria-label="Jogador por nick ou UID" placeholder="Nick ou UID" value={input} onChange={e => setInput(e.target.value)} />
        <Button type="submit">Buscar</Button>
      </form>
      {!!search && <select className="w-full rounded-lg border border-border bg-background p-2" aria-label="Jogador" value={target} onChange={event => setTarget(event.target.value)}>
        <option value="">Selecione o jogador</option>
        {players.data?.map(player => <option key={player.id} value={player.id}>{player.display_name} · {player.id}</option>)}
      </select>}
      {hybridEnabled && target && <div className="flex gap-2 flex-wrap">Entregar estrelas
      {Object.entries(stars).map(([id,label])=><Button key={id} size="sm" disabled={pending} onClick={()=>void act(()=>hybridRequest<void>("owner.star.grant",{uid:target,id}))}>{label}</Button>)}</div>}
      {catalog.data?.map(item => {
        const custom = !legacyInsignias.some(badge => badge.id === item.id) && !CHRISTMAS_BADGES.some(badge => badge.id === item.id);
        const has = grants.data?.includes(item.id) === true;
        return <div key={item.id} className="flex flex-wrap items-center gap-2 border-t border-border pt-2 text-sm">
          <span className="mr-auto"><InsigniaIcon item={item} /> {!item.symbol&&item.name} {item.archived&&"· Arquivada"}</span>
          {target && target !== CREATOR_UID && (!item.archived||has) && <Button size="sm" disabled={pending || grants.isPending} onClick={() => void act(() => grantInsignia(target, item.id, !has))}>{has ? "Retirar" : "Entregar"}</Button>}
          {custom && <>
            <Button size="sm" variant="outline" onClick={() => setDraft(item)}>Editar</Button>
            {hybridEnabled ? <Button size="sm" disabled={pending} onClick={()=>void act(()=>archiveInsignia(item.id,!item.archived))}>{item.archived?"Restaurar":"Arquivar"}</Button> : <Button size="sm" variant="destructive" disabled={pending} onClick={() => {
              if (window.confirm("Excluir esta insígnia de todas as contas?")) void act(() => deleteInsignia(item.id));
            }}>Excluir</Button>}
          </>}
        </div>;
      })}
    </section>
  </div>;
}

function CreatorPanel() {
  const [options, setOptions] = useState(creatorOptions);
  const qc = useQueryClient();
  const items: [keyof CreatorOptions, string][] = [
    ["immortal", "Imortalidade total"],
    ["collect", "Coleta segura"],
    ["noRank", "Bloquear envio para o Top Global"],
    ["cleanHud", "Modo gravação (HUD limpo)"],
  ];
  return <div className="grid gap-4 rounded-2xl border border-violet-400/30 bg-slate-950/90 p-5">
    <h2 className="text-xl font-bold text-violet-200">👑 Área do Criador</h2>
    <p className="text-sm text-slate-300">As opções valem para partidas solo iniciadas neste aparelho.</p>
    {items.map(([key, label]) => <label key={key} className="flex min-h-12 items-center justify-between gap-4 rounded-lg border border-white/10 px-3">
      <span>{label}</span><input type="checkbox" className="size-5 accent-violet-500" checked={options[key]} onChange={(event) => {
        const next = { ...options, [key]: event.target.checked }; setOptions(next); saveCreatorOptions(next);
      }} />
    </label>)}
    <div className="grid gap-2 sm:grid-cols-2">
      {([['coins', '+1.000 moedas'], ['tokens', '+10 Tokens de Natal']] as const).map(([kind, label]) => <Button key={kind} variant="secondary" onClick={async () => {
        const { error } = await attempt(() => creatorGrantTestBalance(kind));
        if (!fail(error)) { toast.success("Saldo de teste adicionado"); await qc.invalidateQueries({ queryKey: ["me"] }); }
      }}>{label}</Button>)}
    </div>
    <p className="text-xs text-amber-200">Os poderes afetam o jogo neste aparelho. Com o bloqueio desligado, o recorde pode entrar no ranking.</p>
  </div>;
}

function LiveEvents() {
  const { user } = useMe();
  const [busy, setBusy] = useState(false);
  return <section className="panel mb-4 grid gap-3 p-4">
    <h2 className="font-bold text-cyan-200">Eventos ao vivo</h2>
    <p className="text-sm text-muted-foreground">Envia o evento às corridas solo conectadas neste momento.</p>
    <div className="grid gap-2 sm:grid-cols-2">{Object.entries(SOLO_EVENTS).map(([kind, label]) => <Button key={kind} disabled={busy} variant="secondary" onClick={async () => {
      setBusy(true);
      const { error } = await attempt(() => hybridEnabled ? hybridRequest<void>("admin.event", { kind }) : setDoc(doc(db(), "live_controls", "event"), { kind, at: serverTimestamp() }));
      if (!fail(error)) toast.success("Evento enviado");
      setBusy(false);
    }}>{label}</Button>)}</div>
    {hybridEnabled && isCreator(user) && <div className="grid gap-2 sm:grid-cols-3">
      {Object.entries(ANIME_EVENTS).map(([kind, event]) => <Button variant="secondary" key={kind} disabled={busy} onClick={async () => {
        setBusy(true);
        const { error } = await attempt(() => hybridRequest("owner.anime", { kind }, user?.id));
        if (!fail(error)) toast.success("Evento visual enviado");
        setBusy(false);
      }}>{event.title}</Button>)}
    </div>}
  </section>;
}

function OnlinePlayerCount({ uid }: { uid: string }) {
  const count = useQuery({
    queryKey: ["admin", "online-count", uid],
    queryFn: () => hybridRequest<{ total: number }>("online.count", {}, uid),
    refetchInterval: 18_000,
    retry: false,
  });
  return (
    <section aria-label="Jogadores online" className="mt-3 rounded-2xl border border-cyan-400/25 bg-slate-950/85 p-5">
      <h2 className="text-sm text-slate-300">Jogadores online</h2>
      <p className="mt-2 text-2xl font-bold tabular-nums text-cyan-200" role="status">
        {count.data?.total.toLocaleString("pt-BR") ?? "—"}
      </p>
      <p className="text-xs text-slate-400">
        {count.isError ? "Não foi possível atualizar a contagem." : "Contas conectadas ao jogo."}
      </p>
    </section>
  );
}

function Overview() {
  const count = useQuery({ queryKey: ["admin", "player-count"], queryFn: async () => hybridEnabled ? hybridRequest<number>("admin.count") : (await getCountFromServer(collection(db(), "profiles"))).data().count });
  const codes = useQuery({ queryKey: ["admin", "codes"], queryFn: adminListCodes });
  const ranking = useQuery(leaderboardQuery);
  const now = Date.now();
  const active = codes.data?.filter((code) => code.active && (code.max_uses === null || code.uses < code.max_uses) && (!code.expires_at || new Date(code.expires_at).getTime() > now)).length;
  return <div className="grid gap-3 sm:grid-cols-3">
    {[["Jogadores", count.data?.toLocaleString("pt-BR")], ["Recorde global", ranking.data?.[0] ? formatTime(ranking.data[0].best_time_ms) : ranking.isSuccess ? "Sem recorde" : undefined], ["Códigos ativos", active?.toLocaleString("pt-BR")]].map(([label, value]) => (
      <div key={label} className="rounded-2xl border border-cyan-400/25 bg-slate-950/85 p-5 shadow-[0_0_20px_rgba(34,211,238,0.08)]">
        <p className="text-sm text-slate-300">{label}</p><p className="mt-2 text-2xl font-bold text-cyan-200">{value ?? "—"}</p>
      </div>
    ))}
    {(count.error || codes.error || ranking.error) && <p className="text-sm text-destructive sm:col-span-3">Não foi possível carregar todos os dados.</p>}
  </div>;
}

const adminMapsQuery = {
  queryKey: ["admin", "maps"],
  queryFn: adminListMaps,
};

/* ---------------- players ---------------- */

function Players() {
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const skins = useQuery(skinsQuery).data ?? [];
  const maps = useQuery(adminMapsQuery).data ?? [];
  const players = useQuery({
    queryKey: ["admin", "players", q],
    queryFn: () => adminSearchPlayers(q),
  });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["admin", "players"] });
    await qc.invalidateQueries({ queryKey: ["me"] });
    await qc.invalidateQueries({ queryKey: ["leaderboard"] });
  };

  return (
    <div className="grid gap-3">
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(input.trim());
        }}
      >
        <Input
          aria-label="Pesquisar jogadores"
          placeholder="Nome, UID ou e-mail do jogador"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <Button type="submit">Pesquisar</Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Lista ordenada pelo maior recorde. Toque em um jogador para gerenciar.
      </p>
      {players.error && <p className="text-destructive">Não foi possível carregar os jogadores.</p>}
      {players.data?.length === 0 && (
        <p className="panel p-4 text-muted-foreground">Nenhum jogador encontrado.</p>
      )}
      <ul className="grid gap-2">
        {players.data?.map((p) => (
          <li key={p.id} className="panel p-3">
            <button
              type="button"
              className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-left"
              onClick={() => setOpen(open === p.id ? null : p.id)}
              aria-expanded={open === p.id}
            >
              <span className="min-w-0">
                <PlayerName name={p.display_name} badges={p.badges as BadgeKind[]} />
                <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                <span className="block truncate text-xs text-muted-foreground">UID {p.id}</span>
              </span>
              <span className="shrink-0 text-right text-sm">
                <span className="flex items-center justify-end gap-1 font-semibold text-gold">
                  <CoinIcon className="size-4" /> {p.coins}
                </span>
                <span className="block text-xs text-muted-foreground">
                  Recorde {formatTime(p.best_time_ms)} · {p.runs_count} corridas
                </span>
              </span>
            </button>
            {open === p.id && (
              <PlayerTools
                player={{ id: p.id, badges: p.badges as BadgeKind[], skins: p.skins }}
                skins={skins}
                maps={maps}
                onChange={refresh}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlayerTools({
  player,
  skins,
  maps,
  onChange,
}: {
  player: { id: string; badges: BadgeKind[]; skins: string[] };
  skins: SkinRow[];
  maps: MapRow[];
  onChange: () => Promise<void>;
}) {
  const [amount, setAmount] = useState("100");
  const [skin, setSkin] = useState("");
  const [map, setMap] = useState("");
  const { user } = useMe();
  const suspension = useQuery({ queryKey: ["game-suspension", player.id], queryFn: () => gameSuspended(player.id) });

  const toggleBadge = async (badge: BadgeKind) => {
    const has = player.badges.includes(badge);
    const { error } = await attempt(() => adminSetBadge(player.id, badge, !has));
    if (fail(error)) return;
    toast.success(has ? "Símbolo removido" : "Símbolo concedido");
    await onChange();
  };
  const coins = async (sign: 1 | -1) => {
    const n = Math.floor(Number(amount));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error("Informe uma quantidade válida.");
      return;
    }
    const { error } = await attempt(() => adminGrantCoins(player.id, sign * n));
    if (fail(error)) return;
    toast.success(sign > 0 ? `${n} moedas enviadas` : `${n} moedas removidas`);
    await onChange();
  };
  const giveSkin = async () => {
    const { error } = await attempt(() => adminGrantSkin(player.id, skin));
    if (fail(error)) return;
    toast.success("Personagem enviado");
    setSkin("");
    await onChange();
  };
  const giveMap = async () => {
    const { error } = await attempt(() => adminGrantMap(player.id, map));
    if (fail(error)) return;
    toast.success("Mapa enviado");
    setMap("");
  };
  const missing = skins.filter(s => !player.skins.includes(s.id) && s.id !== "cyber-noel" && s.id !== "astro-rei");

  return (
    <div className="mt-3 grid gap-4 border-t border-border pt-3">
      <Button variant="destructive" onClick={async () => {
        if (!window.confirm("Zerar o recorde deste jogador e removê-lo do Top Global?")) return;
        const { error } = await attempt(() => adminResetRecord(player.id));
        if (!fail(error)) { toast.success("Recorde zerado"); await onChange(); }
      }}>Zerar recorde do Top Global</Button>
      {player.id !== CREATOR_UID && <Button variant="destructive" disabled={suspension.isPending} onClick={async () => {
        const suspended = !suspension.data;
        if (!window.confirm(suspended ? "Suspender o acesso online desta conta?" : "Reativar o acesso online desta conta?")) return;
        const { error } = await attempt(() => setGameSuspension(player.id, suspended));
        await suspension.refetch();
        if (!fail(error)) { toast.success(suspended ? "Conta suspensa" : "Conta reativada"); await onChange(); }
      }}>{suspension.data ? "Reativar conta" : "Suspender conta"}</Button>}
      {isCreator(user) && <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Símbolos e títulos
        </p>
        <div className="flex flex-wrap gap-2">
          {BADGE_ORDER.map((b) => {
            const has = player.badges.includes(b);
            return (
              <Button
                key={b}
                size="sm"
                variant={has ? "default" : "outline"}
                aria-pressed={has}
                onClick={() => void toggleBadge(b)}
              >
                <BadgeIcon kind={b} className="size-4" /> {has ? "Remover" : "Dar"}{" "}
                {BADGE_INFO[b].label}
              </Button>
            );
          })}
        </div>
      </div>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`coins-${player.id}`}>Moedas</Label>
          <Input
            id={`coins-${player.id}`}
            type="number"
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="gold" onClick={() => void coins(1)}>
              Dar
            </Button>
            <Button size="sm" variant="outline" onClick={() => void coins(-1)}>
              Remover
            </Button>
          </div>
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`skin-${player.id}`}>Personagem</Label>
          <select
            id={`skin-${player.id}`}
            className={selectClass}
            value={skin}
            onChange={(e) => setSkin(e.target.value)}
          >
            <option value="">{missing.length ? "Escolher..." : "Já tem todos"}</option>
            {missing.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <Button size="sm" disabled={!skin} onClick={() => void giveSkin()}>
            Dar personagem
          </Button>
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`map-${player.id}`}>Mapa</Label>
          <select
            id={`map-${player.id}`}
            className={selectClass}
            value={map}
            onChange={(e) => setMap(e.target.value)}
          >
            <option value="">Escolher...</option>
            {maps
              .filter((m) => !m.is_free)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
          <Button size="sm" disabled={!map} onClick={() => void giveMap()}>
            Dar mapa
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- codes ---------------- */

function Codes() {
  const qc = useQueryClient();
  const skins = useQuery(skinsQuery).data ?? [];
  const maps = useQuery(adminMapsQuery).data ?? [];
  const codes = useQuery({
    queryKey: ["admin", "codes"],
    queryFn: adminListCodes,
  });
  const [code, setCode] = useState("");
  const [coins, setCoins] = useState("0");
  const [tokens, setTokens] = useState("0");
  const [skin, setSkin] = useState("");
  const [cape, setCape] = useState("");
  const [trail, setTrail] = useState("");
  const [map, setMap] = useState("");
  const [expires, setExpires] = useState("");
  const [max, setMax] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "codes"] });

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const c = Math.max(0, Math.floor(Number(coins) || 0));
    const t = Math.max(0, Math.floor(Number(tokens) || 0));
    if (c === 0 && t === 0 && !skin && !map && !cape && !trail) {
      toast.error("Defina pelo menos uma recompensa.");
      return;
    }
    const maxUses = max.trim() === "" ? null : Math.floor(Number(max));
    if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1)) {
      toast.error("Limite de usos inválido.");
      return;
    }
    const { error } = await attempt(() =>
      adminCreateCode({
        code: code.trim().toUpperCase(),
        reward_coins: c,
        reward_tokens: t,
        reward_skin: skin || null,
        reward_map: map || null,
        ...(cape ? { reward_cape: cape } : {}),
        ...(trail ? { reward_trail: trail } : {}),
        expires_at: expires ? new Date(expires) : null,
        max_uses: maxUses,
      }),
    );
    if (fail(error)) return;
    toast.success("Código criado");
    setCode("");
    await refresh();
  };

  return (
    <div className="grid gap-4">
      <form
        onSubmit={(e) => void create(e)}
        className="panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <Field label="Código">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            required
            minLength={3}
            maxLength={40}
            placeholder="EX: CYBER2027"
          />
        </Field>
        <Field label="Moedas">
          <Input type="number" min={0} value={coins} onChange={(e) => setCoins(e.target.value)} />
        </Field>
        <Field label="Tokens de Natal">
          <Input type="number" min={0} value={tokens} onChange={(e) => setTokens(e.target.value)} />
        </Field>
        <Field label="Personagem (skin)">
          <select className={selectClass} value={skin} onChange={(e) => setSkin(e.target.value)}>
            <option value="">Nenhum</option>
            {skins.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mapa">
          <select className={selectClass} value={map} onChange={(e) => setMap(e.target.value)}>
            <option value="">Nenhum</option>
            {maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Capa">
          <select className={selectClass} value={cape} onChange={e => setCape(e.target.value)}>
            <option value="">Nenhuma</option>
            {hybridEnabled&&Object.entries(capes).map(([id,label])=><option key={id} value={id}>{label}</option>)}
            {CHRISTMAS_CAPES.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
        <Field label="Trilha">
          <select className={selectClass} value={trail} onChange={e => setTrail(e.target.value)}>
            <option value="">Nenhuma</option>
            {PREMIUM_TRAILS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
        <Field label="Validade (opcional)">
          <Input
            type="datetime-local"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        </Field>
        <Field label="Limite de usos (opcional)">
          <Input
            type="number"
            min={1}
            value={max}
            onChange={(e) => setMax(e.target.value)}
            placeholder="Sem limite"
          />
        </Field>
        <Button type="submit" variant="hero" className="sm:col-span-2 lg:col-span-3">
          Criar código
        </Button>
      </form>

      {codes.data?.length === 0 && (
        <p className="text-muted-foreground">Nenhum código criado ainda.</p>
      )}
      <ul className="grid gap-2">
        {codes.data?.map((c) => {
          const rewards = [
            c.reward_coins > 0 ? `${c.reward_coins} moedas` : null,
            c.reward_tokens > 0 ? `${c.reward_tokens} Tokens de Natal` : null,
            c.reward_skin
              ? `Personagem ${skins.find((s) => s.id === c.reward_skin)?.name ?? c.reward_skin}`
              : null,
            c.reward_map ? `Mapa ${maps.find((m) => m.id === c.reward_map)?.name ?? ""}` : null,
            ...c.reward_skins.map(id => skins.find(item => item.id === id)?.name ?? id),
            ...c.reward_capes.map(id => CHRISTMAS_CAPES.find(item => item.id === id)?.name ?? id),
            ...c.reward_trails.map(id => PREMIUM_TRAILS.find(item => item.id === id)?.name ?? id),
            c.created_by ? `Divulgador ${c.created_by}` : null,
          ].filter(Boolean);
          return (
            <li
              key={c.id}
              className="panel grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3"
            >
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold tracking-wider">
                  {c.code}
                </p>
                <p className="text-xs text-muted-foreground">
                  {rewards.join(" + ")} · {c.uses}/{c.max_uses ?? "∞"} usos ·{" "}
                  {c.expires_at
                    ? `expira ${new Date(c.expires_at).toLocaleString("pt-BR")}`
                    : "sem validade"}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  size="sm"
                  variant={c.active ? "outline" : "default"}
                  onClick={async () => {
                    const { error } = await attempt(() => adminSetCodeActive(c.id, !c.active));
                    if (!fail(error)) await refresh();
                  }}
                >
                  {c.active ? "Desativar" : "Ativar"}
                </Button>
                {c.uses > 0 ? (
                  <span
                    className="self-center text-xs text-muted-foreground"
                    title="Códigos com resgates permanecem no histórico."
                  >
                    Histórico preservado
                  </span>
                ) : (
                  <Button
                    size="icon"
                    variant="destructive"
                    aria-label={`Excluir código ${c.code}`}
                    onClick={async () => {
                      const { error } = await attempt(() => adminDeleteCode(c.id));
                      if (!fail(error)) await refresh();
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------- maps ---------------- */

const MAP_COLORS = [
  ["sky_color", "Céu"],
  ["fog_color", "Neblina"],
  ["ground_color", "Chão"],
  ["accent_color", "Luzes"],
  ["train_color", "Trens"],
] as const;

function Maps() {
  const qc = useQueryClient();
  const maps = useQuery(adminMapsQuery);
  const [name, setName] = useState("");
  const [colors, setColors] = useState({
    sky_color: "#07061a",
    fog_color: "#120a35",
    ground_color: "#15122b",
    accent_color: "#7c3aed",
    train_color: "#2563eb",
  });
  const [speed, setSpeed] = useState("1");
  const [free, setFree] = useState(true);
  const [published, setPublished] = useState(false);
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["admin", "maps"] });
    await qc.invalidateQueries({ queryKey: ["maps"] });
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const s = Math.min(1.6, Math.max(0.7, Number(speed) || 1));
    const { error } = await attempt(() =>
      adminCreateMap({ name: name.trim(), ...colors, speed_mul: s, is_free: free, published }),
    );
    if (fail(error)) return;
    toast.success(published ? "Mapa criado e publicado" : "Mapa criado como rascunho");
    setName("");
    await refresh();
  };

  return (
    <div className="grid gap-4">
      <form onSubmit={(e) => void create(e)} className="panel grid gap-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome do mapa">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={40}
            />
          </Field>
          <Field label="Velocidade (0.7 a 1.6)">
            <Input
              type="number"
              step="0.1"
              min={0.7}
              max={1.6}
              value={speed}
              onChange={(e) => setSpeed(e.target.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {MAP_COLORS.map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                type="color"
                className="h-10 w-full cursor-pointer rounded-md border border-input bg-background"
                value={colors[key]}
                onChange={(e) => setColors({ ...colors, [key]: e.target.value })}
              />
            </Field>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={free}
            onChange={(e) => setFree(e.target.checked)}
          />
          Liberado para todos (desmarque para liberar só por código ou pelo admin)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
          />
          Publicar agora
        </label>
        <Button type="submit" variant="hero">
          Criar mapa
        </Button>
      </form>

      <ul className="grid gap-2">
        {maps.data?.map((m) => (
          <li
            key={m.id}
            className="panel grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold">{m.name}</p>
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="flex gap-1">
                  {MAP_COLORS.map(([key]) => (
                    <span
                      key={key}
                      className="size-4 rounded-full border border-border"
                      style={{ background: m[key] }}
                    />
                  ))}
                </span>
                Velocidade x{Number(m.speed_mul).toFixed(1)} ·{" "}
                {m.is_free ? "Liberado para todos" : "Só por código"} ·{" "}
                <span className={m.published ? "text-azure" : "text-gold"}>
                  {m.published ? "Publicado" : "Rascunho"}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                variant={m.published ? "outline" : "default"}
                onClick={async () => {
                  const { error } = await attempt(() => adminSetMapPublished(m.id, !m.published));
                  if (!fail(error)) await refresh();
                }}
              >
                {m.published ? "Despublicar" : "Publicar"}
              </Button>
              <Button
                size="icon"
                variant="destructive"
                aria-label={`Excluir mapa ${m.name}`}
                onClick={async () => {
                  const { error } = await attempt(() => adminDeleteMap(m.id));
                  if (!fail(error)) await refresh();
                }}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- announcements ---------------- */

function News() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const news = useQuery({
    queryKey: ["admin", "news"],
    queryFn: adminListAnnouncements,
  });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["admin", "news"] });
    await qc.invalidateQueries({ queryKey: ["announcements"] });
  };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await attempt(() => adminCreateAnnouncement(title.trim(), body.trim()));
    if (fail(error)) return;
    toast.success("Anúncio enviado");
    setTitle("");
    setBody("");
    await refresh();
  };
  return (
    <div className="grid gap-4">
      <form onSubmit={(e) => void send(e)} className="panel grid gap-3 p-4">
        <Field label="Título">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} />
        </Field>
        <Field label="Mensagem">
          <textarea
            className="min-h-20 rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={300}
          />
        </Field>
        <Button type="submit" variant="hero">
          Enviar anúncio
        </Button>
      </form>
      {news.data?.length === 0 && (
        <p className="text-muted-foreground">Nenhum anúncio enviado ainda.</p>
      )}
      <ul className="grid gap-2">
        {news.data?.map((a) => (
          <li
            key={a.id}
            className="panel grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold">{a.title}</p>
              <p className="text-xs text-muted-foreground">
                {a.body} · {new Date(a.created_at).toLocaleString("pt-BR")} ·{" "}
                {a.active ? "Visível" : "Oculto"}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const { error } = await attempt(() =>
                    adminSetAnnouncementActive(a.id, !a.active),
                  );
                  if (!fail(error)) await refresh();
                }}
              >
                {a.active ? "Ocultar" : "Mostrar"}
              </Button>
              <Button
                size="icon"
                variant="destructive"
                aria-label={`Excluir anúncio ${a.title}`}
                onClick={async () => {
                  const { error } = await attempt(() => adminDeleteAnnouncement(a.id));
                  if (!fail(error)) await refresh();
                }}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}


const referralGoals = [5, 10, 25, 50, 75, 100] as const;
const referralDefaultRewards: Record<number, number> = {5:25000,10:50000,25:100000,50:250000,75:500000,100:1000000};
function CreatorReferralManagement() {
  const client = useQueryClient();
  const [uid, setUid] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const stats = useQuery({
    queryKey: ["creator-referral-admin"],
    queryFn: async () => hybridEnabled ? hybridRequest<{ uid:string; name:string; code:string; active:boolean; count:number; delivered:number[]; customPending:boolean }[]>("owner.creators") : (await getDocs(collection(db(), "creator_stats"))).docs.map(d => ({
      uid: d.id, name: String(d.get("display_name") ?? d.id), code: String(d.get("code") ?? ""),
      active: d.get("active") === true, count: Number(d.get("registered_count") ?? 0),
      delivered: (d.get("delivered_goals") ?? []) as number[],
      customPending: d.get("custom_items_pending") === true,
    })),
    staleTime: 60000,
  });
  const settings = useQuery({
    queryKey: ["creator-referral-settings"],
    queryFn: async () => hybridEnabled ? hybridRequest<{goals?: Record<number,number>}>("creator.settings") : (await getDoc(doc(db(), "creator_settings", "global"))).data(),
    staleTime: 60000,
  });
  const call = async (name: string, data: Record<string, unknown>) => {
    setBusy(true);
    try {
      if (hybridEnabled) await hybridRequest(name === "manageCreatorCode" ? "owner.creator.manage" : "owner.creator.pay", data);
      else await httpsCallable(getFunctions(db().app, "us-central1"), name)(data);
      await client.invalidateQueries({queryKey: ["creator-referral-admin"]});
      toast.success("Atualizado.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally { setBusy(false); }
  };
  return <section className="panel space-y-4 p-4">
    <h2 className="text-xl font-bold">Gestão de Influenciadores</h2>
    <CreatorReferralHistory />
    <Field label="UID do influenciador"><Input value={uid} onChange={e => setUid(e.target.value)} /></Field>
    <Field label="Código de criador"><Input value={code} maxLength={40} onChange={e => setCode(e.target.value.toUpperCase())} /></Field>
    <Button disabled={busy || !uid.trim() || !code.trim()} onClick={() => void call("manageCreatorCode", {uid:uid.trim(),code:code.trim(),active:true})}>Criar ou substituir código</Button>
    <Button variant="secondary" disabled={busy} onClick={() => void stats.refetch()}>Atualizar lista</Button>
    {stats.isError && <p role="alert">Não foi possível carregar os influenciadores.</p>}
    {stats.data?.map(item => <article key={item.uid} className="rounded-lg border p-3 space-y-2">
      <h3 className="font-bold">{item.name}</h3>
      <p className="text-sm break-all">{item.uid}</p>
      <p>{item.code} — {item.active ? "Ativo" : "Inativo"}</p>
      <p>Recrutados: {item.count}</p>
      <Button variant="secondary" disabled={busy} onClick={() => void call("manageCreatorCode",{uid:item.uid,code:item.code,active:!item.active})}>{item.active ? "Desativar" : "Ativar"}</Button>
      {referralGoals.map(goal => <div key={goal} className="flex flex-wrap items-center justify-between gap-2">
        <span>{goal} recrutados — {Number(settings.data?.["goals"]?.[goal] ?? referralDefaultRewards[goal]).toLocaleString("pt-BR")} moedas</span>
        <Button size="sm" disabled={busy || settings.isError || settings.isPending || item.count < goal || item.delivered.includes(goal)} onClick={() => {
          if (window.confirm("Liberar a recompensa desta meta?")) void call("markCreatorMilestoneDelivered",{uid:item.uid,goal});
        }}>{item.delivered.includes(goal) ? "Entregue" : item.count < goal ? "Não atingida" : "Liberar recompensa"}</Button>
      </div>)}
      {item.customPending && <p>Entrega manual da skin e capa personalizadas pendente.</p>}
      <CreatorPaymentHistory uid={item.uid} />
    </article>)}
  </section>;
}


function IndividualCreatorReferrals({uid}: {uid: string}) {
  const stats = useQuery({
    queryKey: ["creator-referral-self", uid],
    queryFn: async () => {
      if (hybridEnabled) return hybridRequest<Record<string,unknown> | null>("creator.stats", { uid });
      const snap = await getDoc(doc(db(), "creator_stats", uid));
      return snap.exists() ? snap.data() : null;
    },
    staleTime: 60000,
  });
  const settings = useQuery({
    queryKey: ["creator-referral-settings"],
    queryFn: async () => hybridEnabled ? hybridRequest<{goals?: Record<number,number>}>("creator.settings") : (await getDoc(doc(db(), "creator_settings", "global"))).data(),
    staleTime: 60000,
  });
  const count = Number(stats.data?.["registered_count"] ?? 0);
  const delivered = (stats.data?.["delivered_goals"] ?? []) as number[];
  return <section className="panel space-y-3 p-4 mt-4">
    <h2 className="text-xl font-bold">Meu Código de Criador</h2>
    {stats.isPending ? <p>Carregando...</p> : stats.isError ? <p role="alert">Não foi possível carregar seu código.</p> :
      !stats.data ? <p>Aguarde o dono atribuir seu código.</p> : <>
        <p className="text-lg font-bold break-all">{String(stats.data["code"] ?? "")}</p>
        <p>{stats.data["active"] === true ? "Código ativo" : "Código inativo"}</p>
        <Button variant="secondary" disabled={stats.data["active"] !== true} onClick={() => void navigator.clipboard.writeText(String(stats.data?.["code"] ?? "")).then(() => toast.success("Código copiado!")).catch(() => toast.error("Não foi possível copiar."))}>Copiar código</Button>
        <p>Recrutados no total: <strong>{count}</strong></p>
        <progress className="w-full" max={100} value={Math.min(100, count)} />
        {referralGoals.map(goal => <div key={goal} className="rounded border p-2">
          <p className="font-medium">Meta: {goal} jogadores</p>
          <p>{Number(settings.data?.["goals"]?.[goal] ?? referralDefaultRewards[goal]).toLocaleString("pt-BR")} moedas</p>
          <p className="text-sm">{delivered.includes(goal) ? "Entregue" : count >= goal ? "Aguardando liberação do dono" : "Em progresso"}</p>
        </div>)}
        {stats.data["custom_items_pending"] === true && <p>Skin e capa personalizadas aguardando entrega.</p>}
        <CreatorPaymentHistory uid={uid} />
      </>}
    <Button variant="secondary" onClick={() => void stats.refetch()}>Atualizar progresso</Button>
  </section>;
}


function CreatorReferralHistory() {
  const [cursor, setCursor] = useState<{id:string} | null>(null);
  const [filter, setFilter] = useState("");
  const history = useQuery({
    queryKey: ["creator-referral-history", filter, cursor?.id ?? ""],
    queryFn: async () => {
      if (hybridEnabled) {
        const rows = await hybridRequest<(Record<string,unknown> & {id:string})[]>("owner.referrals", { filter: filter.trim(), after: cursor?.id });
        return rows.map(row => ({ id: row.id, data: () => row }));
      }
      const base = collection(db(), "creator_referrals");
      const constraints = filter.trim() ? [where("creator_uid", "==", filter.trim())] : [];
      const q = cursor ? query(base, ...constraints, startAfter(cursor as QueryDocumentSnapshot<DocumentData>), limit(50)) : query(base, ...constraints, limit(50));
      return (await getDocs(q)).docs;
    },
    staleTime: 60000,
  });
  return <section className="rounded border p-3 space-y-2">
    <h3 className="font-bold">Histórico de indicações</h3>
    <Field label="Filtrar pelo UID do influenciador"><Input value={filter} onChange={e => {setFilter(e.target.value);setCursor(null);}} /></Field>
    {history.isError && <p role="alert">Não foi possível carregar o histórico.</p>}
    {history.data?.map(d => {
      const row = d.data();
      const date = typeof row["created_at"] === "string" ? new Date(row["created_at"]) : row["created_at"]?.toDate?.();
      return <article key={d.id} className="border-b py-2 text-sm break-all">
        <p className="font-medium">{String(row["display_name"] ?? "Jogador")}</p>
        <p>UID: {d.id}</p><p>Influenciador: {String(row["creator_uid"] ?? "")}</p>
        <p>Código: {String(row["code"] ?? "")}</p>
        <p>{date ? date.toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo"}) : "Data indisponível"}</p>
      </article>;
    })}
    <Button variant="secondary" disabled={!cursor} onClick={() => setCursor(null)}>Primeira página</Button>
    <Button variant="secondary" disabled={(history.data?.length ?? 0) < 50} onClick={() => {const last = history.data?.at(-1);if(last)setCursor(last);}}>Próxima página</Button>
  </section>;
}


function CreatorPaymentHistory({uid}: {uid: string}) {
  const [open, setOpen] = useState(false);
  const receipts = useQuery({
    queryKey: ["creator-payment-history", uid],
    queryFn: async () => hybridEnabled ? (await hybridRequest<{id:string;goal:number;amount:number;delivered_at:string}[]>("creator.payments", { uid }))
      .map(d => ({...d, date:new Date(d.delivered_at)})) : (await getDocs(collection(db(), "creator_stats", uid, "deliveries"))).docs.map(d => ({
      id: d.id, goal: Number(d.get("goal")), amount: Number(d.get("amount")),
      date: d.get("delivered_at")?.toDate?.() as Date | undefined,
    })).sort((a,b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0)),
    enabled: open,
    staleTime: 60000,
  });
  return <section className="space-y-2">
    <Button variant="secondary" onClick={() => { if (!open) void receipts.refetch(); setOpen(v => !v); }}>{open ? "Fechar histórico de pagamentos" : "Histórico de pagamentos"}</Button>
    {open && <>
      {receipts.isPending && <p>Carregando pagamentos...</p>}
      {receipts.isError && <p role="alert">Não foi possível carregar os pagamentos.</p>}
      {receipts.data?.length === 0 && <p>Nenhum pagamento registrado.</p>}
      {receipts.data?.map(row => <div key={row.id} className="rounded border p-2 text-sm">
        <p>Meta: {row.goal} jogadores</p>
        <p>{row.amount.toLocaleString("pt-BR")} moedas entregues</p>
        <p>{row.date?.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}) ?? "Data indisponível"}</p>
      </div>)}
    </>}
  </section>;
}


function SecurityAlerts() {
  const alerts = useQuery({
    queryKey: ["security-alerts"],
    queryFn: async () => hybridEnabled ? (await hybridRequest<{id:string;uid?:string;display_name?:string;reason?:string;evidence?:string;created_at:string;status?:string}[]>("admin.alerts"))
      .map(d => ({...d, created_at:{toDate:()=>new Date(d.created_at)}})) : (await getDocs(query(collection(db(), "security_alerts"), orderBy("created_at", "desc"), limit(50)))).docs.map(d => ({id:d.id, ...d.data()} as {id:string; uid?:string; display_name?:string; reason?:string; evidence?:string; created_at?:{toDate:()=>Date}; status?:string})),
    staleTime: 60000,
  });
  return <section className="panel space-y-3 p-4">
    <h2 className="text-xl font-bold">Central de Alertas Antitrapaça</h2>
    <p className="text-sm text-muted-foreground">Ocorrências registradas pelo servidor. Um alerta não comprova sozinho uma trapaça.</p>
    <Button variant="secondary" disabled={alerts.isFetching} onClick={() => void alerts.refetch()}>Atualizar alertas</Button>
    {alerts.isPending && <p>Carregando...</p>}
    {alerts.isError && <p role="alert">Não foi possível consultar os alertas.</p>}
    {alerts.data?.length === 0 && <p>Nenhum alerta registrado. Isso não significa que todas as trapaças sejam detectadas.</p>}
    {alerts.data?.map(a => <article key={a.id} className="rounded border p-3 space-y-1 break-all">
      <p className="font-bold">{a.display_name ?? "Jogador"}</p>
      <p className="text-sm">UID: {a.uid ?? "Não informado"}</p>
      <p>Motivo: {a.reason ?? "Não informado"}</p>
      {a.evidence && <p className="text-sm">Evidência: {String(a.evidence)}</p>}
      <p className="text-sm">{a.created_at?.toDate?.().toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}) ?? "Data indisponível"}</p>
      <p>Status: {a.status ?? "Pendente de análise"}</p>
    </article>)}
    <p className="text-xs text-muted-foreground">Exibindo até 50 ocorrências recentes. Use a aba Moderação para investigar contas.</p>
  </section>;
}
