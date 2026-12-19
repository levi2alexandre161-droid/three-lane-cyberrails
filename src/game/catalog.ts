// Names and prices of the characters. Mirrored in firestore.rules (skinPrices), which is what
// stops a purchase at the wrong price: change both together.
export interface SkinRow {
  id: string;
  name: string;
  price: number;
  sort: number;
  /** false: never sold for coins, only given by code or by the admin. */
  purchasable: boolean;
}

export const SKIN_CATALOG: SkinRow[] = [
  { id: "volt", name: "VOLT", price: 0, sort: 1, purchasable: true },
  { id: "byte", name: "BYTE", price: 250, sort: 2, purchasable: true },
  { id: "kage", name: "KAGE", price: 600, sort: 3, purchasable: true },
  { id: "nova", name: "NOVA", price: 1000, sort: 4, purchasable: true },
  { id: "rex", name: "REX", price: 2000, sort: 5, purchasable: true },
  { id: "enaljack", name: "ENALJACK", price: 3000, sort: 6, purchasable: true },
  { id: "yuri22", name: "YURI 22", price: 3500, sort: 7, purchasable: true },
  { id: "eclipse", name: "ECLIPSE", price: 0, sort: 8, purchasable: false },
  { id: "arlequim", name: "ARLEQUIM", price: 4000, sort: 9, purchasable: true },
  { id: "coringa", name: "CORINGA", price: 4500, sort: 10, purchasable: true },
  { id: "santa", name: "PAPAI NOEL", price: 0, sort: 11, purchasable: false },
  { id: "prime2012", name: "PRIME 2012", price: 0, sort: 12, purchasable: false },
  { id: "dona19", name: "DONA19", price: 5000, sort: 13, purchasable: true },
];

export const skinRow = (id: string): SkinRow | undefined => SKIN_CATALOG.find((s) => s.id === id);
