import {PROFILES} from "./cosmetics";
export type SkinStyle =
  | "cosmic"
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
  | "seasonal" | "christmas" | "viral";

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
  "sentinela-da-pista": { id: "sentinela-da-pista", style: "robot", tagline: "Desbloqueie ao percorrer 2.000 m em disputas ranqueadas competitivas.", body: "#18322b", limbs: "#364942", head: "#a7b6a1", accent: "#d4ff53", shoes: "#1d241f" },
  ...Object.fromEntries(Object.entries(PROFILES).map(([id,p])=>[id,{id,style:"cosmic",body:p.base,limbs:id==="nove-caudas"?"#243957":p.base,head:id==="nove-caudas"?"#be7756":p.base,accent:p.color,shoes:p.color,tagline:p.name+" · "+p.rarity} satisfies SkinDef])),
  "tung-tung-sahur": { id: "tung-tung-sahur", style: "viral", tagline: "Madeira esculpida, olhos expressivos e taco na mão direita.", body: "#a86536", limbs: "#94542d", head: "#bd804d", accent: "#674025", shoes: "#704326" },
  "skibidi-toilet": { id: "skibidi-toilet", style: "viral", tagline: "Mecha de porcelana brilhante com juntas metálicas.", body: "#fffefa", limbs: "#cbd5df", head: "#dfa772", accent: "#778ca3", shoes: "#f8fafc" },
  "baiacu-reef": { id: "baiacu-reef", style: "viral", tagline: "Mergulhador de nadadeiras com uma água-viva no tanque.", body: "#f9c33c", limbs: "#2657a6", head: "#44b6e6", accent: "#fc9229", shoes: "#f98719" },
  "chainsaw-man": { id: "chainsaw-man", style: "viral", tagline: "Capacete mecânico laranja, gravata e lâminas dentadas.", body: "#f1f0e9", limbs: "#191a22", head: "#e66528", accent: "#c6cdd6", shoes: "#b91e39" },
  "ben-10": { id: "ben-10", style: "viral", tagline: "Traje branco e verde com relógio de energia no pulso esquerdo.", body: "#f3f4f1", limbs: "#566436", head: "#e5ac78", accent: "#85f543", shoes: "#1b1d22" },
  corredor: {
    id: "corredor",
    style: "runner",
    tagline: "Corredor de rua com boné e mochila",
    body: "#18649e",
    limbs: "#161b30",
    head: "#f2c9a0",
    accent: "#38bdf8",
    shoes: "#f8fafc",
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
  frosty: { id: "frosty", style: "christmas", tagline: "Cartola, cachecol de tricô e trenó de madeira.", body: "#f4f0ea", limbs: "#e2ded8", head: "#fffaf3", accent: "#a92534", shoes: "#46302a" },
  elfo: { id: "elfo", style: "christmas", tagline: "Gorro com guizo e mochila de brinquedos.", body: "#29522f", limbs: "#23442b", head: "#e8a971", accent: "#d9a954", shoes: "#26381e" },
  "noel-drip": { id: "noel-drip", style: "christmas", tagline: "Jaqueta de veludo, corrente dourada e saco de presentes.", body: "#961728", limbs: "#18151d", head: "#c68853", accent: "#fff5dc", shoes: "#a51f2b" },
  "cyber-noel": { id: "cyber-noel", style: "christmas", tagline: "Visor de equalizador e árvore de Natal neon.", body: "#23203a", limbs: "#161329", head: "#dca778", accent: "#11f9ed", shoes: "#11f9ed" },
  "astro-rei": { id: "astro-rei", style: "christmas", tagline: "Terno de gala, coroa de estrelas e bordados dourados.", body: "#faf0dd", limbs: "#eee4d1", head: "#9f653c", accent: "#f9c357", shoes: "#b87b20" },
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
  SKINS[id ?? "corredor"] ?? SKINS["corredor"]!;
