export const IMPERIAL_DRAGON_CAPE = "wl-dragao-imperial";

export const CAPE_DESIGNS = {
  "coroa-dourada": { name: "Coroa Dourada", edge: "#ffbf27", base: "#120c08", motif: "crown" },
  "dragao-rubro": { name: "Dragão Rubro", edge: "#ff292e", base: "#170509", motif: "dragon" },
  "chama-violeta": { name: "Chama Violeta", edge: "#a53eff", base: "#10071d", motif: "flame" },
  "estrela-imperial": { name: "Estrela Imperial", edge: "#ffc95a", base: "#100f15", motif: "star" },
  "raio-dourado": { name: "Raio Dourado", edge: "#ffbd1f", base: "#170c04", motif: "bolt" },
  "coroa-glacial": { name: "Coroa Glacial", edge: "#37bcff", base: "#061536", motif: "ice" },
  "nuvens-rubras": { name: "Nuvens Rubras", edge: "#ff3639", base: "#12080e", motif: "cloud" },
  "nebulosa-violeta": {
    name: "Nebulosa Violeta",
    edge: "#a94bff",
    base: "#0d051b",
    motif: "planet",
  },
  "diamante-verde": { name: "Diamante Verde", edge: "#57f425", base: "#061406", motif: "gem" },
  "leao-real": { name: "Leão Real", edge: "#fdb92d", base: "#1b0e07", motif: "lion" },
  "lua-das-montanhas": {
    name: "Lua das Montanhas",
    edge: "#e2e0ee",
    base: "#14151b",
    motif: "moon",
  },
  "espada-imperial": { name: "Espada Imperial", edge: "#ffc64c", base: "#170f09", motif: "sword" },
  [IMPERIAL_DRAGON_CAPE]: {
    name: "WL Dragão Imperial",
    edge: "#ffc350",
    base: "#090609",
    motif: "imperial-dragon",
  },
} as const;
export type CapeId = keyof typeof CAPE_DESIGNS;

const retired: Record<string, CapeId> = {
  aurora: "nebulosa-violeta",
  brasa: "dragao-rubro",
  abismo: "chama-violeta",
};

export function currentCape(id: string) {
  return Object.hasOwn(retired, id) ? retired[id]! : id;
}

export function ownsCape(capes: string[], id: string) {
  return capes.some((cape) => currentCape(cape) === currentCape(id));
}
