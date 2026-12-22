import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CoinIcon } from "@/components/Badges";
import { SiteShell } from "@/components/SiteShell";
import SkinPreview from "@/components/SkinPreview";
import { Button } from "@/components/ui/button";
import { getSkin } from "@/game/skins";
import { CHRISTMAS_OFFERS, PREMIUM_TRAILS, type ChristmasOffer } from "@/game/season";
import { purchaseExtra, buySkin, equipSkin, equipTrail, attempt } from "@/lib/api";
import { skinsQuery, useMe } from "@/lib/data";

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

function rarity(id: string) {
  if (["ryujin", "dona19vip", "eclipse", "papai_noel", "prime2012"].includes(id)) return "👑 MÍTICA - CÓDIGO";
  if (id === "apex07" || id === "frost") return "ÉPICA";
  return id === "volt" ? "COMUM" : "RARA";
}

function Shop() {
  const { user, me } = useMe();
  const queryClient = useQueryClient();
  const skins = useQuery(skinsQuery).data ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const selectedId = picked ?? me?.profile.equipped_skin ?? "volt";
  const selected = skins.find((s) => s.id === selectedId);
  const owned = me ? me.ownedSkins.includes(selectedId) : selectedId === "volt";
  const equipped = (me?.profile.equipped_skin ?? "volt") === selectedId;
  const coins = me?.profile.coins ?? 0;
  const exclusive = selected?.purchasable === false;

  const act = async (kind: "buy" | "equip") => {
    if (!user) return;
    setBusy(true);
    const fn = kind === "buy" ? buySkin : equipSkin;
    const { error } = await attempt(async () => {
      await fn(user.id, selectedId);
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(kind === "buy" ? "Personagem comprado e equipado!" : "Personagem equipado!");
    await queryClient.invalidateQueries({ queryKey: ["me"] });
  };

  const [trailPreview, setTrailPreview] = useState<string | null>(null);
  const equippedTrail = me?.profile.equipped_trail ?? null;
  const tokens = me?.profile.christmas_tokens ?? 0;
  const purchase = async (item: Parameters<typeof purchaseExtra>[1]) => {
    if (!user || busy) return;
    setBusy(true);
    const { error } = await attempt(() => purchaseExtra(user.id, item));
    if (error) toast.error(error.message);
    else {
      toast.success("trail" in item ? "Trilha comprada e equipada!" : "Troca realizada!");
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    }
    setBusy(false);
  };
  const toggleTrail = async (id: string, name: string) => {
    if (!user) return;
    const on = equippedTrail === id;
    setBusy(true);
    const { error } = await attempt(() => equipTrail(user.id, on ? null : id));
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(on ? "Trilha desequipada." : `${name} equipada!`);
    await queryClient.invalidateQueries({ queryKey: ["me"] });
  };

  return (
    <SiteShell
      title="Loja"
      subtitle="Ganhe moedas sobrevivendo e troque tokens no Especial de Natal."
      wide
      clean
    >
      <div className="christmas-wallet mb-5 flex items-center justify-between gap-3 rounded-2xl p-4">
        <span className="font-display font-semibold">❄ Temporada de Natal <span className="block text-xs font-normal text-muted-foreground">Seus tokens para trocas especiais</span></span>
        <span className="token-counter shrink-0" aria-label={`${tokens} tokens de Natal`}>❄ {tokens}</span>
      </div>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div data-rarity={exclusive ? "mythic" : selectedId === "apex07" || selectedId === "frost" ? "epic" : selectedId === "volt" ? "common" : "rare"} className="skin-showcase rarity-card clear-panel overflow-hidden md:sticky md:top-32 md:self-start">
          <div
            className="h-72 bg-linear-to-b from-accent/60 to-transparent sm:h-96"
            data-testid="skin-preview"
          >
            <SkinPreview skinId={selectedId} trail={trailPreview} />
          </div>
          <div className="border-t border-border p-4">
            <h2 className="text-2xl font-bold">{selected?.name ?? "..."}</h2>
            <span className="rarity-label text-xs font-bold">{exclusive ? "👑 MÍTICA - CÓDIGO" : rarity(selectedId)}</span>
            <p className="text-sm text-muted-foreground">{getSkin(selectedId).tagline}</p>
            <div className="mt-4">
              {exclusive && !owned ? (
                <div className="grid gap-3">
                  <p className="text-sm text-muted-foreground">
                    <span className="font-semibold text-gold">Exclusivo.</span>{" "}
                    {selectedId === "eclipse"
                      ? "Disponível por código ou passe VIP."
                      : "Disponível só por código."}
                  </p>
                  <Button asChild variant="hero" size="lg" className="w-full">
                    <Link to="/codigos">Resgatar código</Link>
                  </Button>
                </div>
              ) : !user ? (
                <p className="text-sm text-muted-foreground">
                  Entre na sua conta para comprar e equipar personagens.
                </p>
              ) : equipped ? (
                <Button variant="secondary" size="lg" className="w-full" disabled>
                  <Check /> Equipado
                </Button>
              ) : owned ? (
                <Button
                  variant="hero"
                  size="lg"
                  className="w-full"
                  disabled={busy}
                  onClick={() => void act("equip")}
                >
                  Equipar
                </Button>
              ) : (
                <Button
                  variant="gold"
                  size="lg"
                  className="w-full"
                  disabled={busy || !selected || coins < selected.price}
                  onClick={() => void act("buy")}
                >
                  <CoinIcon className="size-4" />
                  {selected && coins < selected.price
                    ? `Faltam ${selected.price - coins} moedas`
                    : `Comprar por ${selected?.price ?? 0}`}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="grid content-start gap-5">
          <section className="christmas-section clear-panel grid gap-3 p-4">
            <h2 className="flex flex-wrap items-center justify-between gap-2 font-display text-xl font-semibold">
              Especial de Natal <span className="token-counter text-sm">❄ {tokens} tokens</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Pegue presentes dourados na corrida solo online. Cada um vale um token e 8 s de
              escudo.
            </p>
            {(Object.keys(CHRISTMAS_OFFERS) as ChristmasOffer[]).map((exchange) => {
              const offer = CHRISTMAS_OFFERS[exchange];
              const has =
                exchange === "frost"
                  ? me?.ownedSkins.includes(exchange)
                  : exchange === "blizzard" && me?.profile.owned_trails.includes(exchange);
              return (
                <div
                  key={exchange}
                  className="christmas-offer grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm"
                >
                  {offer.name}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || !user || has || tokens < offer.tokens}
                    onClick={() => void purchase({ exchange })}
                  >
                    {has ? "Adquirido" : `Trocar por ${offer.tokens} ❄`}
                  </Button>
                </div>
              );
            })}
          </section>
          <ul className="grid gap-2">
            {skins.map((s) => {
              const def = getSkin(s.id);
              const has = me ? me.ownedSkins.includes(s.id) : s.id === "volt";
              const isEquipped = (me?.profile.equipped_skin ?? "volt") === s.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(s.id)}
                    aria-pressed={s.id === selectedId}
                    data-rarity={!s.purchasable ? "mythic" : s.id === "apex07" || s.id === "frost" ? "epic" : s.id === "volt" ? "common" : "rare"}
                    className={`rarity-card clear-panel grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3 text-left transition-colors hover:border-primary ${s.id === selectedId ? "border-primary shadow-glow" : ""}`}
                  >
                    <span
                      className="size-12 shrink-0 rounded-xl border border-border"
                      style={{ background: `linear-gradient(135deg, ${def.body}, ${def.accent})` }}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-display text-lg font-semibold">
                        {s.name}
                      </span>
                      <span className="rarity-label block text-[10px] font-semibold">
                        {!s.purchasable ? "👑 MÍTICA - CÓDIGO" : rarity(s.id)}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {def.tagline}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold">
                      {isEquipped ? (
                        <span className="text-azure">Equipado</span>
                      ) : has ? (
                        <span className="text-muted-foreground">Comprado</span>
                      ) : !s.purchasable ? (
                        <span className="text-gold">Exclusivo</span>
                      ) : (
                        <span className="flex items-center gap-1 text-gold">
                          <Lock className="size-3.5" /> {s.price}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <section className="grid gap-2">
            <h2 className="font-display text-xl font-semibold">Trilhas</h2>
            {TRAILS.map((t) => {
              const on = equippedTrail === t.id;
              const price = "price" in t && !me?.profile.owned_trails.includes(t.id) ? t.price : 0;
              const previewing = trailPreview === t.id;
              return (
                <div
                  key={t.id}
                  data-rarity={"price" in t ? "epic" : "common"}
                  className="rarity-card clear-panel grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 p-3"
                >
                  <span
                    aria-hidden
                    className="grid size-12 shrink-0 place-items-center rounded-xl border border-border font-display text-2xl font-bold"
                    style={{ background: t.bg, color: t.fg }}
                  >
                    {t.glyph}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-display text-lg font-semibold">
                      {t.name}
                      {on && <span className="ml-2 text-sm text-azure">Equipada</span>}
                    </span>
                    <span className="block text-xs text-muted-foreground">{t.text}</span>
                    <span className="rarity-label block text-[10px] font-semibold">{"price" in t ? "ÉPICA" : "COMUM"}</span>
                  </span>
                  <div className="col-span-2 grid grid-cols-2 items-center gap-2">
                    <Button
                      variant="outline"
                      aria-pressed={previewing}
                      onClick={() => setTrailPreview(previewing ? null : t.id)}
                    >
                      {previewing ? "Fechar prévia" : "Ver prévia"}
                    </Button>
                    {user ? (
                      <Button
                        aria-label={price ? `Comprar ${t.name} por ${price} moedas` : undefined}
                        variant={on ? "secondary" : "hero"}
                        disabled={busy || !me || price > coins}
                        onClick={() =>
                          void (price ? purchase({ trail: t.id }) : toggleTrail(t.id, t.name))
                        }
                      >
                        {price ? (
                          <>
                            <CoinIcon className="size-4" /> {price.toLocaleString("pt-BR")}
                          </>
                        ) : on ? (
                          "Desequipar"
                        ) : (
                          "Equipar"
                        )}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {price ? price.toLocaleString("pt-BR") + " moedas. " : ""}Entre para
                        equipar.
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      </div>
    </SiteShell>
  );
}
