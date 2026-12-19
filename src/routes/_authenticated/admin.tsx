import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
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
import { supabase } from "@/integrations/supabase/client";
import { skinsQuery, useMe, type MapRow, type SkinRow } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Painel Admin — Neon Rails" },
      { name: "description", content: "Painel de administração do Neon Rails." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Painel Admin — Neon Rails" },
      { property: "og:description", content: "Painel de administração do Neon Rails." },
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
  const { me, loading } = useMe();
  if (loading) return <SiteShell title="Painel Admin">{null}</SiteShell>;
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
    <SiteShell title="Painel Admin" subtitle="Jogadores, símbolos, códigos, mapas e anúncios." wide>
      <Tabs defaultValue="players">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="players">Jogadores</TabsTrigger>
          <TabsTrigger value="codes">Códigos</TabsTrigger>
          <TabsTrigger value="maps">Mapas</TabsTrigger>
          <TabsTrigger value="news">Anúncios</TabsTrigger>
        </TabsList>
        <TabsContent value="players">
          <Players />
        </TabsContent>
        <TabsContent value="codes">
          <Codes />
        </TabsContent>
        <TabsContent value="maps">
          <Maps />
        </TabsContent>
        <TabsContent value="news">
          <News />
        </TabsContent>
      </Tabs>
    </SiteShell>
  );
}

const adminMapsQuery = {
  queryKey: ["admin", "maps"],
  queryFn: async (): Promise<MapRow[]> => {
    const { data, error } = await supabase.from("maps").select("*").order("created_at");
    if (error) throw new Error(error.message);
    return data;
  },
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
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_search_players", { _q: q });
      if (error) throw new Error(error.message);
      return data;
    },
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
          placeholder="Nome ou e-mail do jogador"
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

  const toggleBadge = async (badge: BadgeKind) => {
    const has = player.badges.includes(badge);
    const { error } = has
      ? await supabase.from("player_badges").delete().eq("user_id", player.id).eq("badge", badge)
      : await supabase.from("player_badges").insert({ user_id: player.id, badge });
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
    const { error } = await supabase.rpc("admin_grant_coins", {
      _user: player.id,
      _amount: sign * n,
    });
    if (fail(error)) return;
    toast.success(sign > 0 ? `${n} moedas enviadas` : `${n} moedas removidas`);
    await onChange();
  };
  const giveSkin = async () => {
    const { error } = await supabase.rpc("admin_grant_skin", { _user: player.id, _skin: skin });
    if (fail(error)) return;
    toast.success("Personagem enviado");
    setSkin("");
    await onChange();
  };
  const giveMap = async () => {
    const { error } = await supabase.rpc("admin_grant_map", { _user: player.id, _map: map });
    if (fail(error)) return;
    toast.success("Mapa enviado");
    setMap("");
  };
  const missing = skins.filter((s) => !player.skins.includes(s.id));

  return (
    <div className="mt-3 grid gap-4 border-t border-border pt-3">
      <div>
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
      </div>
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
    queryFn: async () => {
      const { data, error } = await supabase
        .from("codes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const [code, setCode] = useState("");
  const [coins, setCoins] = useState("0");
  const [skin, setSkin] = useState("");
  const [map, setMap] = useState("");
  const [expires, setExpires] = useState("");
  const [max, setMax] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "codes"] });

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const c = Math.max(0, Math.floor(Number(coins) || 0));
    if (c === 0 && !skin && !map) {
      toast.error("Defina pelo menos uma recompensa.");
      return;
    }
    const maxUses = max.trim() === "" ? null : Math.floor(Number(max));
    if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1)) {
      toast.error("Limite de usos inválido.");
      return;
    }
    const { error } = await supabase.from("codes").insert({
      code: code.trim().toUpperCase(),
      reward_coins: c,
      reward_skin: skin || null,
      reward_map: map || null,
      expires_at: expires ? new Date(expires).toISOString() : null,
      max_uses: maxUses,
    });
    if (error) {
      toast.error(
        error.message.includes("duplicate") ? "Já existe um código com esse nome." : error.message,
      );
      return;
    }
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
            placeholder="EX: NEON2027"
          />
        </Field>
        <Field label="Moedas">
          <Input type="number" min={0} value={coins} onChange={(e) => setCoins(e.target.value)} />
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
            c.reward_skin
              ? `Personagem ${skins.find((s) => s.id === c.reward_skin)?.name ?? c.reward_skin}`
              : null,
            c.reward_map ? `Mapa ${maps.find((m) => m.id === c.reward_map)?.name ?? ""}` : null,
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
                    const { error } = await supabase
                      .from("codes")
                      .update({ active: !c.active })
                      .eq("id", c.id);
                    if (!fail(error)) await refresh();
                  }}
                >
                  {c.active ? "Desativar" : "Ativar"}
                </Button>
                <Button
                  size="icon"
                  variant="destructive"
                  aria-label={`Excluir código ${c.code}`}
                  onClick={async () => {
                    const { error } = await supabase.from("codes").delete().eq("id", c.id);
                    if (!fail(error)) await refresh();
                  }}
                >
                  <Trash2 />
                </Button>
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
    const { error } = await supabase
      .from("maps")
      .insert({ name: name.trim(), ...colors, speed_mul: s, is_free: free, published });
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
                  const { error } = await supabase
                    .from("maps")
                    .update({ published: !m.published })
                    .eq("id", m.id);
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
                  const { error } = await supabase.from("maps").delete().eq("id", m.id);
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
    queryFn: async () => {
      const { data, error } = await supabase
        .from("announcements")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["admin", "news"] });
    await qc.invalidateQueries({ queryKey: ["announcements"] });
  };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase
      .from("announcements")
      .insert({ title: title.trim(), body: body.trim() });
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
                  const { error } = await supabase
                    .from("announcements")
                    .update({ active: !a.active })
                    .eq("id", a.id);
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
                  const { error } = await supabase.from("announcements").delete().eq("id", a.id);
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
