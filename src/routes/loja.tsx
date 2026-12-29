import { StyleWorkshop } from "@/components/StyleWorkshop";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CoinIcon } from "@/components/Badges";
import { SiteShell } from "@/components/SiteShell";
import SkinPreview, { previewKey, type PreviewGear } from "@/components/SkinPreview";
import { ShopThumbnails, thumbnailCache } from "@/components/ShopThumbnails";
import { ShopCarousel } from "@/components/ShopCarousel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getSkin } from "@/game/skins";
import { CHRISTMAS_OFFERS, PREMIUM_TRAILS, type ChristmasOffer } from "@/game/season";
import {InsigniaIcon} from "@/components/Insignia";
import {stars,capes as newCapes,ownsCape,currentCape,IMPERIAL_DRAGON_CAPE} from "@/game/cosmetics";
import {hybridEnabled, hybridRequest} from "@/lib/hybrid-backend";
import { AppearancePresets } from "@/components/AppearancePresets";
import { attempt, buyHolidayItem, buySkin, equipBadge, equipCape, equipSkin, equipTrail, purchaseExtra } from "@/lib/api";
import { skinsQuery, useMe } from "@/lib/data";
import { ChristmasCountdown } from "@/game/ChristmasCountdown";
import { CHRISTMAS_BADGES, CHRISTMAS_CAPES, CHRISTMAS_SKINS, CHRISTMAS_START, christmasOpen } from "@/game/christmas";
import { availableSkin } from "@/game/catalog";
import { CREATOR_UID } from "@/game/creator";
import { insigniaCatalog, insigniaGrants, ownerInsignia } from "@/lib/insignias";
import { usePlayerInsignia } from "@/components/Insignia";

export const Route = createFileRoute("/loja")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Loja de personagens — CYBER RAILS" },
      {
        name: "description",
        content:
          "Compre e equipe os personagens do CYBER RAILS com as moedas que você ganha correndo.",
      },
      { property: "og:title", content: "Loja de personagens — CYBER RAILS" },
      {
        property: "og:description",
        content: "Personagens para comprar e equipar com moedas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Shop,
});

const TRAILS = [
  {
    id: "money",
    name: "Money Trail",
    glyph: "$",
    bg: "linear-gradient(135deg, #052e16, #39ff14)",
    fg: "#052e16",
    text: "Rastro verde neon com notas de dólar girando atrás de você. Grátis.",
  },
  {
    id: "natal",
    name: "Trilha de Natal",
    glyph: "❄",
    bg: "linear-gradient(135deg, #991b1b, #e0f2fe)",
    fg: "#ffffff",
    text: "Flocos de neve, estrelas douradas e brilho gelado atrás de você. Grátis.",
  },
  {
    id: "alvinegra",
    name: "Trilha Alvinegra",
    glyph: "★",
    bg: "linear-gradient(135deg, #0b0b0e 50%, #f8fafc 50%)",
    fg: "#9ca3af",
    text: "Rastro preto e branco com bolas de futebol e estrelas atrás de você. Grátis.",
  },
  ...PREMIUM_TRAILS.map((t) => ({ ...t, bg: `linear-gradient(135deg, #101024, ${t.color}99)` })),
];

type Group = "Skins" | "Natal" | "Estrelas" | "Capas" | "Trilhas" | "Insígnias";
type Kind = "skin" | "star" | "cape" | "badge" | "trail" | "exchange";
type Item = {
  id: string;
  name: string;
  kind: Kind;
  icon: string;
  rarity: string;
  detail: string;
  price: number;
  tokens?: boolean;
  exclusive?: boolean;
  achievement?: boolean;
  owned?: boolean;
  equipped?: boolean;
};
const groups: Group[] = ["Skins", "Natal", "Capas", "Estrelas", "Trilhas", "Insígnias"];
const rarityColors: Record<string, string> = {
  Mítica:"text-[#ed488f]",Épica:"text-[#a875ff]",Rara:"text-[#419bff]",Comum:"text-[#aab2bd]",Lendária:"text-[#ffb83d]",Divina:"text-[#f8df82]",
};
const priceLabel = (item: Item) => item.achievement ? "Por conquista" : item.kind==="star" ? "Concessão manual" : item.exclusive ? "Por código" : item.price
  ? `${item.price.toLocaleString("pt-BR")} ${item.tokens ? "❄" : "🪙"}` : "Grátis";

function Shop() {
  const { user, me } = useMe();
  const queryClient = useQueryClient();
  const skinRows = useQuery(skinsQuery).data ?? [];
  const [workshop, setWorkshop] = useState(false);
  const [group, setGroup] = useState<Group>("Skins");
  const [pick, setPick] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [badgeCollection, setBadgeCollection] = useState(false);
  const [captures, setCaptures] = useState<Record<string, boolean>>({});
  const [thumbnailUnavailable, setThumbnailUnavailable] = useState(false);
  const onThumbnail = useCallback((key: string, url: string | null) => {
    if (url) {
      thumbnailCache.set(key, url);
      if (thumbnailCache.size > 128) {
        const oldest = thumbnailCache.keys().next().value;
        if (oldest !== undefined) thumbnailCache.delete(oldest);
      }
    }
    setCaptures(current => ({ ...current, [key]: Boolean(url) }));
  }, []);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const open = christmasOpen(now);
  const profile = me?.profile;
  const uid = user?.id;
  const { data: equippedTitle } = usePlayerInsignia(uid);
  const { data: badges = [] } = useQuery({ queryKey: ["insignia-catalog"], queryFn: insigniaCatalog, enabled: !!uid });
  const { data: grants = [] } = useQuery({
    queryKey: ["insignia-grants", uid],
    queryFn: () => uid ? insigniaGrants(uid) : Promise.resolve([]),
    enabled: !!uid,
  });
  const equippedSkin = availableSkin(profile?.equipped_skin);
  const skins: Item[] = skinRows.filter(row => hybridEnabled || row.id !== "sentinela-da-pista").map(row => {
    const event = CHRISTMAS_SKINS.find(item => item.id === row.id);
    return {
      id: row.id, name: row.name, kind: "skin", icon: "",
      rarity: row.rarity ?? event?.rarity ?? (row.purchasable ? row.price >= 35000 ? "Épica" : row.price ? "Rara" : "Comum" : "Mítica"),
      detail: getSkin(row.id).tagline, price: event?.tokens || row.price, tokens: !!event?.tokens,
      exclusive: !row.purchasable && !event?.tokens,
      achievement: row.id === "sentinela-da-pista",
      owned: row.id === "corredor" || profile?.owned_skins.includes(row.id) === true,
      equipped: equippedSkin === row.id,
    };
  });
  const capes: Item[] = CHRISTMAS_CAPES.map(item => ({
    ...item, kind: "cape", rarity: "Rara", tokens: true, price: item.tokens,
    detail: "Capa natalina para equipar com sua skin.",
    owned: profile?.owned_capes?.includes(item.id) === true,
    equipped: profile?.equipped_cape === item.id,
  }));
  const trails: Item[] = TRAILS.map(trail => ({
    id: trail.id, name: trail.name, kind: "trail", icon: trail.glyph, detail: trail.text,
    rarity: "price" in trail ? "Épica" : "Comum", price: "price" in trail ? trail.price : 0,
    owned: !("price" in trail) || profile?.owned_trails.includes(trail.id) === true,
    equipped: profile?.equipped_trail === trail.id,
  }));
  const natalSkins = skins.filter(item => CHRISTMAS_SKINS.some(skin => skin.id === item.id));
  const badgesWithOwnership: Item[] = [
    ...(uid === CREATOR_UID ? [ownerInsignia] : []),
    ...CHRISTMAS_BADGES,
    ...badges.filter(item => !item.archived && grants.includes(item.id) && !CHRISTMAS_BADGES.some(badge => badge.id === item.id)),
  ].map(item => ({
    id: item.id, name: item.name, kind: "badge", icon: item.icon, rarity: "Rara",
    price: "tokens" in item ? Number(item.tokens) : 0, tokens: "tokens" in item,
    detail: "Equipe um título por vez. Ele aparece acima do personagem na corrida e junto ao nome no Top Global.",
    owned: item.id === "dono" || grants.includes(item.id) || profile?.owned_holiday_badges?.includes(item.id) === true,
    equipped: equippedTitle?.id === item.id,
  }));
  const natalBadges = badgesWithOwnership.filter(item => item.tokens);
  const itemsByGroup: Record<Group, Item[]> = {
    Skins: skins.filter(item => !natalSkins.includes(item) || item.owned),
    Natal: [
      ...[...natalSkins, ...capes, ...natalBadges].filter(item => open || item.owned),
      ...(open ? Object.entries(CHRISTMAS_OFFERS).filter(([id]) =>
        id !== "frost" && id !== "blizzard" || id === "frost" && !profile?.owned_skins.includes(id)
        || id === "blizzard" && !profile?.owned_trails.includes(id),
      ).map(([id, offer]): Item => ({
        id, name: offer.name, kind: "exchange", icon: "❄", rarity: "Rara", tokens: true,
        price: offer.tokens, detail: "Troca disponível durante o Evento de Natal.",
      })) : []),
    ],
    Capas: [...capes.filter(item => item.owned),...Object.entries(newCapes).map(([id,name]):Item=>({
      id, name, kind:"cape", rarity:"Épica", icon:"", exclusive:true, price:0,
      detail: id === IMPERIAL_DRAGON_CAPE
        ? "Dragão dourado e nuvens bordadas em tecido preto, com chamas vermelhas e douradas."
        : "Tecido animado pela velocidade da corrida.",
      owned:ownsCape(profile?.owned_capes??[],id),
      equipped:currentCape(profile?.equipped_cape??"")===id,
    }))],
    Estrelas:Object.entries(stars).map(([id,name]):Item=>({id,name,kind:"star",rarity:"Rara",detail:"Estrelas em órbita • efeito visual independente do ranking.",icon:"",exclusive:true,price:0,owned:profile?.owned_stars?.includes(id)===true,equipped:profile?.equipped_star===id})),
    Trilhas: trails,
    Insígnias: badgesWithOwnership.filter(item => !item.tokens || item.owned),
  };
  const visibleItems = group === "Insígnias" && badgeCollection
    ? itemsByGroup.Insígnias.filter(item => item.owned)
    : itemsByGroup[group];
  const chosen = (pick && visibleItems.find(item => item.id === pick.id && item.kind === pick.kind))
    || (group !== "Insígnias" ? visibleItems.find(item => item.equipped) ?? visibleItems[0] : null);
  const gearFor = (item: Item): PreviewGear => {
    if (item.kind === "skin" || (item.kind === "exchange" && item.id === "frost")) return { skinId: item.id };
    if(item.kind==="star")return {skinId:equippedSkin,star:item.id,cape:profile?.equipped_cape??null,trail:profile?.equipped_trail??null};
    if (item.kind === "cape") return { skinId: equippedSkin, cape: item.id, star: profile?.equipped_star ?? null, trail: profile?.equipped_trail ?? null };
    if (item.kind === "trail" || (item.kind === "exchange" && item.id === "blizzard")) {
      return { skinId: equippedSkin, cape: profile?.equipped_cape ?? null, star: profile?.equipped_star ?? null, trail: item.id };
    }
    return { skinId: equippedSkin, ...(item.kind === "exchange" ? { coins: item.id === "large" ? 5 as const : 3 as const } : {}) };
  };
  const pending = group === "Insígnias" ? undefined : visibleItems.filter(item => item.kind !== "badge").map(gearFor).find(gear => {
    const key = previewKey(gear);
    return captures[key] !== false && !thumbnailCache.has(key);
  });
  const act = async (item: Item) => {
    if (!uid || busy || (!item.owned && item.tokens && !christmasOpen(Date.now()))) return;
    setBusy(true);
    const { error } = await attempt(async () => {
      if (item.kind === "exchange") return purchaseExtra(uid, { exchange: item.id as ChristmasOffer });
      if(item.kind==="star")return hybridRequest<void>("inventory.equip",{kind:"star",id:item.equipped?null:item.id});
      if (!item.owned && item.tokens && item.kind !== "trail") return buyHolidayItem(uid, item.kind, item.id);
      if (item.kind === "skin") return item.owned ? equipSkin(uid, item.id) : buySkin(uid, item.id);
      if (item.kind === "trail") return item.owned
        ? equipTrail(uid, item.equipped ? null : item.id) : purchaseExtra(uid, { trail: item.id });
      if (item.kind === "cape") return equipCape(uid, item.equipped ? null : item.id);
      return equipBadge(uid, item.equipped ? null : item.id);
    });
    if (error) toast.error(error.message);
    else {
      toast.success(item.owned ? "Equipamento atualizado." : "Compra realizada.");
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["insignia", uid] });
      if (item.kind === "exchange") setPick(null);
    }
    setBusy(false);
  };
  const itemAction = chosen && (
    chosen.exclusive && !chosen.owned ? chosen.achievement
      ? <Button asChild variant="secondary"><Link to="/ranqueado">Ver conquistas no Ranqueado</Link></Button>
      : <p className="flex items-center gap-2 text-sm"><Lock className="size-4" /> {chosen.kind==="star"?"Concessão manual":"Exclusiva por Código"}</p>
      : !uid ? <Button asChild variant="hero"><Link to="/auth">Entrar para acessar</Link></Button>
        : <Button variant="hero" className="min-h-11 w-full" disabled={busy || (!chosen.owned && !!chosen.tokens && !open)
          || (chosen.equipped && chosen.kind === "skin")} onClick={() => void act(chosen)}>
          {!chosen.owned && chosen.tokens && !open ? "Compras do evento indisponíveis"
            : chosen.equipped ? chosen.kind === "skin" ? "Equipado" : "Desequipar"
              : chosen.owned ? "Equipar" : chosen.kind === "exchange" ? "Trocar" : "Comprar"}
        </Button>
  );
  const cards = visibleItems.map(item => {
    const key = previewKey(gearFor(item));
    const badge=item.kind==="badge"?badges.find(b=>b.id===item.id):null;
    const url = thumbnailCache.get(key);
    const selected = item.id === chosen?.id && item.kind === chosen.kind;
    return <button key={item.kind + item.id} type="button"
    aria-label={item.name}
    aria-pressed={selected}
    className={group === "Insígnias"
      ? "clear-panel flex min-h-28 flex-col items-start gap-1 rounded-xl border border-cyan-400/20 p-3 text-left transition-transform active:scale-95"
      : `clear-panel flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border ${selected ? "border-cyan-300 ring-1 ring-cyan-300/60" : "border-cyan-400/25"}`}
    onClick={() => setPick(item)}>
    {item.kind === "badge" ? <span className="text-3xl text-azure" aria-hidden="true">{badge?.symbol?<InsigniaIcon item={badge}/>:item.icon}</span>
      : url ? <img src={url} alt="" width={128} height={128} draggable={false} className="size-full object-contain" />
        : <span className="px-1 text-xs text-muted-foreground">{thumbnailUnavailable || captures[key] === false ? "Prévia indisponível" : "Carregando prévia…"}</span>}
    {group === "Insígnias" && <>{!badge?.symbol&&<span className="text-sm font-bold leading-tight">{item.name}</span>}
      <span className={`text-xs ${rarityColors[item.rarity]}`}>{item.rarity}</span>
      <span className="mt-auto text-xs text-gold">{item.equipped ? "Equipado" : item.owned ? "Adquirido" : priceLabel(item)}</span></>}
  </button>;
  });
  return (
    <SiteShell title={group === "Natal" && !showPresets && !workshop ? "Loja de Natal" : "Loja"} wide clean>
      <div className="sticky top-0 z-10 rounded-xl border border-border bg-card p-3 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-xs text-muted-foreground">Saldo da conta</span>
          <span className="flex items-center gap-2 text-gold">
            <CoinIcon className="size-4" /> {profile?.coins.toLocaleString("pt-BR") ?? 0}
            <span className="text-cyan-100">❄ {profile?.christmas_tokens ?? 0}</span>
          </span>
        </div>
        <nav className="flex flex-wrap gap-1" aria-label="Categorias da loja">
          {groups.map(tab => <Button key={tab} size="sm" variant={group === tab ? "hero" : "secondary"}
            aria-pressed={!workshop && !showPresets && group === tab} onClick={() => { setGroup(tab); setPick(null); setShowPresets(false); setWorkshop(false); }}>{tab === "Natal" ? "Loja de Natal" : tab}</Button>)}
          {hybridEnabled && uid && <Button variant={showPresets ? "hero" : "secondary"} size="sm"
            aria-pressed={showPresets && !workshop} onClick={() => { setShowPresets(true); setWorkshop(false); setPick(null); }}>Combinações</Button>}
          <Button size="sm" variant={workshop?"hero":"secondary"} aria-pressed={workshop} onClick={()=>{setWorkshop(true);setPick(null);}}>Oficina</Button>
        </nav>
      </div>
      {workshop ? <StyleWorkshop key={uid ?? "guest"} uid={uid} skin={equippedSkin} /> : showPresets && uid ? <AppearancePresets key={uid} uid={uid} current={{
        skinId: equippedSkin, cape: profile?.equipped_cape ?? null, trail: profile?.equipped_trail ?? null, star: profile?.equipped_star ?? null,
      }} /> : <>
      {group === "Natal" && <section aria-label="Temporada de Natal" className="clear-panel mt-3 p-4">
        {open ? <ChristmasCountdown /> : <p className="font-semibold">{now < CHRISTMAS_START ? "Loja de Natal ainda fechada" : "Vendas de Natal encerradas"}</p>}
        {!open && <p className="mt-1 text-sm text-muted-foreground">
          {visibleItems.length ? "Seus itens adquiridos continuam disponíveis para equipar." : "Nenhum item de Natal adquirido nesta conta."}
        </p>}
      </section>}
      <ShopThumbnails gear={pending} onReady={onThumbnail} onFailure={() => setThumbnailUnavailable(true)} />
      {chosen && group !== "Insígnias" && <section aria-label="Vitrine" className="clear-panel mt-3 overflow-hidden rounded-xl border border-cyan-400/25 sm:grid sm:grid-cols-[3fr_2fr]">
        <div className="shop-preview grid h-48 place-items-center sm:h-64" data-testid="skin-preview">
          {chosen.kind === "badge" ? <span className="text-7xl text-azure" aria-hidden="true">{chosen.icon}</span>
            : <SkinPreview {...gearFor(chosen)} />}
        </div>
        <div className="flex flex-col justify-center gap-2 p-3 sm:p-5">
          <h2 className="font-display text-lg font-semibold">{chosen.name}</h2>
          <p className="text-xs text-muted-foreground">{chosen.detail}</p>
          <div className="text-sm text-gold"><span className={rarityColors[chosen.rarity]}>{chosen.rarity}</span> · {priceLabel(chosen)}</div>
          {itemAction}
        </div>
      </section>}
      {group === "Insígnias" ? <div className="mt-3 grid gap-2">
        {uid && <Button variant={badgeCollection ? "hero" : "secondary"} className="w-fit" size="sm"
          aria-pressed={badgeCollection} onClick={() => { setBadgeCollection(!badgeCollection); setPick(null); }}>
          Minha coleção · {itemsByGroup.Insígnias.filter(item => item.owned).length}
        </Button>}
        {badgeCollection && cards.length === 0 && <p className="text-sm">Nenhuma insígnia na coleção.</p>}
        <div className="grid grid-cols-2 gap-2">{cards}</div>
      </div>
        : cards.length > 0 && <ShopCarousel key={group} label={group}>{cards}</ShopCarousel>}
      {group === "Insígnias" && <Dialog open={!!chosen} onOpenChange={open => { if (!open) setPick(null); }}>
        {chosen && <DialogContent>
          <DialogHeader><DialogTitle>{chosen.name}</DialogTitle><DialogDescription>{chosen.detail}</DialogDescription></DialogHeader>
          <div className="text-sm text-gold"><span className={rarityColors[chosen.rarity]}>{chosen.rarity}</span> · {priceLabel(chosen)}</div>
          {itemAction}
        </DialogContent>}
      </Dialog>}
      </>}
    </SiteShell>
  );
}
