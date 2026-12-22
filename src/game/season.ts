// Prices and exchange rates are also enforced by firestore.rules.
export const PREMIUM_TRAILS = [
  {
    id: "flame",
    name: "Chamas do Asfalto",
    price: 15000,
    glyph: "♨",
    fg: "#ffae42",
    color: "#ff3216",
    text: "Fogo vermelho e faíscas de brasa.",
  },
  {
    id: "blizzard",
    name: "Nevasca Congelante",
    price: 20000,
    glyph: "❄",
    fg: "#e0ffff",
    color: "#48caff",
    text: "Flocos e cristais de gelo. Também por 15 tokens.",
  },
  {
    id: "cyber",
    name: "Neon Cibernético",
    price: 25000,
    glyph: "ϟ",
    fg: "#20ffad",
    color: "#00eaff",
    text: "Pulsos elétricos de verde e ciano.",
  },
  {
    id: "champion",
    name: "Estrelas Campeãs",
    price: 35000,
    glyph: "★",
    fg: "#fff6b0",
    color: "#ffb300",
    text: "Estrelas douradas girando a cada passo.",
  },
  {
    id: "dragon",
    name: "Aura do Dragão",
    price: 45000,
    glyph: "☄",
    fg: "#ffd459",
    color: "#aa48ff",
    text: "Névoa violeta e energia dourada.",
  },
] as const;

export const CHRISTMAS_OFFERS = {
  frost: { name: "Frost", tokens: 25, coins: 0 },
  blizzard: { name: "Nevasca Congelante", tokens: 15, coins: 0 },
  small: { name: "1.500 moedas", tokens: 3, coins: 1500 },
  large: { name: "5.000 moedas", tokens: 8, coins: 5000 },
} as const;
export type ChristmasOffer = keyof typeof CHRISTMAS_OFFERS;
