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
  { id: "byte", name: "BYTE", price: 5000, sort: 2, purchasable: true },
  { id: "kage", name: "KAGE", price: 8000, sort: 3, purchasable: true },
  { id: "nova", name: "NOVA", price: 12000, sort: 4, purchasable: true },
  { id: "rex", name: "REX", price: 16000, sort: 5, purchasable: true },
  { id: "enaljack", name: "ENALJACK", price: 21000, sort: 6, purchasable: true },
  { id: "yuri22", name: "YURI 22", price: 26000, sort: 7, purchasable: true },
  { id: "eclipse", name: "ECLIPSE", price: 0, sort: 8, purchasable: false },
  { id: "arlequim", name: "ARLEQUIM", price: 32000, sort: 9, purchasable: true },
  { id: "coringa", name: "CORINGA", price: 42000, sort: 10, purchasable: true },
  { id: "santa", name: "PAPAI NOEL", price: 0, sort: 11, purchasable: false },
  { id: "prime2012", name: "PRIME 2012", price: 0, sort: 12, purchasable: false },
  { id: "dona19", name: "DONA19", price: 50000, sort: 13, purchasable: true },
  { id: "apex07", name: "Apex 07", price: 35000, sort: 14, purchasable: true },
  { id: "frost", name: "Frost", price: 35000, sort: 15, purchasable: true },
  { id: "ryujin", name: "Ryujin", price: 0, sort: 16, purchasable: false },
  { id: "dona19vip", name: "Dona 19", price: 0, sort: 17, purchasable: false },
];

export const skinRow = (id: string): SkinRow | undefined => SKIN_CATALOG.find((s) => s.id === id);
