export type SkinStyle =
  | "runner"
  | "robot"
  | "ninja"
  | "astro"
  | "king"
  | "blocky"
  | "mage"
  | "street"
  | "jester"
  | "gamer"
  | "santa"
  | "baller"
  | "streamer"
  | "seasonal";

export interface SkinDef {
  id: string;
  style: SkinStyle;
  tagline: string;
  body: string;
  limbs: string;
  head: string;
  accent: string;
  shoes: string;
  /** Name shown floating above the character. */
  label?: string;
  /** Outline colour of that name; red when omitted. */
  labelColor?: string;
}

// The characters. Names and prices live in the database (table skins).
export const SKINS: Record<string, SkinDef> = {
  volt: {
    id: "volt",
    style: "runner",
    tagline: "Corredor de rua com boné e mochila",
    body: "#7c3aed",
    limbs: "#1e1b4b",
    head: "#f2c9a0",
    accent: "#38bdf8",
    shoes: "#f8fafc",
  },
  byte: {
    id: "byte",
    style: "robot",
    tagline: "Robô de manutenção com antena",
    body: "#3b82f6",
    limbs: "#94a3b8",
    head: "#cbd5e1",
    accent: "#22d3ee",
    shoes: "#1e293b",
  },
  kage: {
    id: "kage",
    style: "ninja",
    tagline: "Ninja das sombras com katana",
    body: "#15121f",
    limbs: "#221c33",
    head: "#15121f",
    accent: "#a855f7",
    shoes: "#0a0a12",
  },
  nova: {
    id: "nova",
    style: "astro",
    tagline: "Astronauta com capacete dourado",
    body: "#e2e8f0",
    limbs: "#cbd5e1",
    head: "#f1f5f9",
    accent: "#fbbf24",
    shoes: "#2563eb",
  },
  rex: {
    id: "rex",
    style: "king",
    tagline: "Rei dos trilhos com coroa e capa",
    body: "#fbbf24",
    limbs: "#7c2d12",
    head: "#e8b88a",
    accent: "#e11d48",
    shoes: "#fbbf24",
  },
  enaljack: {
    id: "enaljack",
    style: "blocky",
    tagline: "Moletom vermelho, faixa na testa e cabelo espetado",
    body: "#e01414",
    limbs: "#0d0d11",
    head: "#f2c9a0",
    accent: "#0d0d11",
    shoes: "#e01414",
    label: "ENALJACK",
  },
  yuri22: {
    id: "yuri22",
    style: "street",
    tagline: "Óculos escuros, correntes, tatuagens e calça cargo",
    body: "#0b0b0e",
    limbs: "#0e0e12",
    head: "#e2ad84",
    accent: "#d1d5db",
    shoes: "#0b0b0e",
    label: "YURI 22",
    labelColor: "#6b7280",
  },
  eclipse: {
    id: "eclipse",
    style: "mage",
    tagline: "Feiticeiro encapuzado com máscara dourada e runas",
    body: "#2a1250",
    limbs: "#0e0b1a",
    head: "#d9a521",
    accent: "#a855f7",
    shoes: "#141021",
  },
  arlequim: {
    id: "arlequim",
    style: "jester",
    tagline: "Bobo da corte roxo e verde, máscara de porcelana e guizos dourados",
    body: "#6d28d9",
    limbs: "#15803d",
    head: "#f5f1e8",
    accent: "#fbbf24",
    shoes: "#0b0b0e",
    label: "ARLEQUIM",
    labelColor: "#7c3aed",
  },
  coringa: {
    id: "coringa",
    style: "gamer",
    tagline: "Boné preto virado, camisa preta com verde neon e corrente prata",
    body: "#0c0c10",
    limbs: "#0c0c10",
    head: "#f0b98d",
    accent: "#39ff14",
    shoes: "#0b0b0e",
    label: "CORINGA",
    labelColor: "#16a34a",
  },
  santa: {
    id: "santa",
    style: "santa",
    tagline: "Roupa vermelha, barba branca, gorro com pompom e cinto dourado",
    body: "#c81e1e",
    limbs: "#c81e1e",
    head: "#f2c9a0",
    accent: "#f8fafc",
    shoes: "#0b0b0e",
    label: "PAPAI NOEL",
    labelColor: "#b91c1c",
  },
  prime2012: {
    id: "prime2012",
    style: "baller",
    tagline: "Craque de 2012: cabelo espetado, uniforme branco e camisa 11",
    body: "#f4f4f8",
    limbs: "#0b0b0e",
    head: "#e0a36b",
    accent: "#1f2937",
    shoes: "#f8fafc",
    label: "PRIME 2012",
    labelColor: "#111827",
  },
  apex07: {
    id: "apex07",
    style: "seasonal",
    tagline: "Jaqueta de corrida, lentes rubi e o número 07",
    body: "#ab1023",
    limbs: "#181720",
    head: "#e8a270",
    accent: "#fff8ec",
    shoes: "#c21a29",
  },
  frost: {
    id: "frost",
    style: "seasonal",
    tagline: "Colete de neve e mochila polar com um pequeno companheiro",
    body: "#62b0ef",
    limbs: "#3264a4",
    head: "#de9666",
    accent: "#f5fbff",
    shoes: "#438fdb",
  },
  ryujin: {
    id: "ryujin",
    style: "seasonal",
    tagline: "O dragão dourado surge entre nuvens de ametista",
    body: "#1d112e",
    limbs: "#14111f",
    head: "#ebb27f",
    accent: "#f5be53",
    shoes: "#5a2582",
  },
  dona19vip: {
    id: "dona19vip",
    style: "seasonal",
    tagline: "Camisa listrada 19, escudo dourado e headset com microfone",
    body: "#132963",
    limbs: "#14151a",
    head: "#dc976a",
    accent: "#edb954",
    shoes: "#101018",
  },
  dona19: {
    id: "dona19",
    style: "streamer",
    tagline: "Fone, óculos brancos, corrente dourada e camisa azul-marinho 19",
    body: "#16224f",
    limbs: "#0b0b0e",
    head: "#f0b98d",
    accent: "#d4a72c",
    shoes: "#0b0b0e",
    label: "DONA19",
    labelColor: "#a16207",
  },
};

export const SKIN_IDS = Object.keys(SKINS);
export const getSkin = (id: string | null | undefined): SkinDef =>
  SKINS[id ?? "volt"] ?? SKINS["volt"]!;
