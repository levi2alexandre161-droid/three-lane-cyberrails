import { PROFILES } from "./cosmetics";
import { CHRISTMAS_SKINS } from "./christmas";

// Names and prices of the characters. Mirrored in firestore.rules (skinPrices), which is what
// stops a purchase at the wrong price: change both together.
export interface SkinRow {
  id: string;
  name: string;
  price: number;
  sort: number;
  rarity?: "Comum" | "Divina" | "Lendária" | "Rara" | "Épica" | "Mítica";
  icon?: string;
  /** false: never sold for coins, only given by code or by the admin. */
  purchasable: boolean;
}

export const SKIN_CATALOG: SkinRow[] = [
  { id: "sentinela-da-pista", name: "Sentinela da Pista", price: 0, sort: 34, purchasable: false, rarity: "Rara" },
  { id: "corredor", name: "Corredor", price: 0, sort: 1, purchasable: true },
  { id: "kage", name: "KAGE", price: 10000, sort: 3, purchasable: true },
  { id: "enaljack", name: "ENALJACK", price: 25000, sort: 6, purchasable: true },
  { id: "yuri22", name: "YURI 22", price: 30000, sort: 7, purchasable: true },
  { id: "eclipse", name: "ECLIPSE", price: 0, sort: 8, purchasable: false },
  { id: "arlequim", name: "ARLEQUIM", price: 42000, sort: 9, purchasable: true },
  { id: "coringa", name: "CORINGA", price: 48000, sort: 10, purchasable: true },
  { id: "santa", name: "PAPAI NOEL", price: 0, sort: 11, purchasable: false },
  { id: "prime2012", name: "PRIME 2012", price: 0, sort: 12, purchasable: false },
  { id: "dona19", name: "DONA19", price: 50000, sort: 13, purchasable: true },
  { id: "apex07", name: "Apex 07", price: 40000, sort: 14, purchasable: true },
  { id: "frost", name: "Frost", price: 40000, sort: 15, purchasable: true },
  { id: "ryujin", name: "Ryujin", price: 0, sort: 16, purchasable: false },
  { id: "dona19vip", name: "Dona 19", price: 0, sort: 17, purchasable: false },
  ...CHRISTMAS_SKINS.map((skin, i) => ({ id: skin.id, name: skin.name, price: 0, sort: 18 + i, purchasable: false })),
  { id: "tung-tung-sahur", name: "Tung Tung Sahur", price: 75000, sort: 23, purchasable: true, rarity: "Épica", icon: "🪵" },
  { id: "skibidi-toilet", name: "Skibidi Toilet", price: 40000, sort: 24, purchasable: true, rarity: "Épica", icon: "⚪" },
  { id: "baiacu-reef", name: "Baiacu Reef", price: 32000, sort: 25, purchasable: true, rarity: "Rara", icon: "🐡" },
  { id: "chainsaw-man", name: "Chainsaw Man", price: 0, sort: 26, purchasable: false, rarity: "Mítica", icon: "⚙" },
  { id: "ben-10", name: "Ben 10", price: 0, sort: 27, purchasable: false, rarity: "Mítica", icon: "⌚" },
  ...Object.entries(PROFILES).map(([id,p],i)=>({id,name:p.name,sort:28+i,price:0,purchasable:false,rarity:p.rarity})),
];

export const skinRow = (id: string): SkinRow | undefined => SKIN_CATALOG.find((s) => s.id === id);
export const availableSkin = (id?: string | null) => id && skinRow(id) ? id : "corredor";
