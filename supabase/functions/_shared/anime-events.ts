export const ANIME_EVENTS = {
  dragon: {
    title: "Dragon Ball · Convergência de Energia",
    sky: "#442050",
    color: "#ffbf41",
    accent: "#ffd877",
    count: 7,
  },
  breathing: {
    title: "Respiração da Água",
    sky: "#092f56",
    color: "#5de7ff",
    accent: "#a9dfff",
    count: 5,
  },
  rift: { title: "Fenda Astral", sky: "#30114b", color: "#be72ff", accent: "#eed3ff", count: 6 },
  meteors: { title: "Atenção · Chuva de Meteoros", sky: "#33192c", color: "#ff813e", accent: "#ffd1a2", count: 7 },
  electric: { title: "Tempestade Elétrica", sky: "#151d48", color: "#86a7ff", accent: "#f0eeff", count: 7 },
  festival: { title: "Festival das Lanternas", sky: "#2c1540", color: "#ffbc62", accent: "#ff92be", count: 7 },
  aurora: { title: "Aurora da Meia-Noite", sky: "#102844", color: "#54f6ae", accent: "#9c89ff", count: 7 },
} as const;
export type AnimeKind = keyof typeof ANIME_EVENTS;
export type GlobalAnimeEvent = { kind: AnimeKind; at: string };
export const ANIME_DURATION = 12;

export function isAnimeKind(kind: unknown): kind is AnimeKind {
  return typeof kind === "string" && Object.hasOwn(ANIME_EVENTS, kind);
}
