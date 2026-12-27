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
} as const;
export type AnimeKind = keyof typeof ANIME_EVENTS;
export type GlobalAnimeEvent = { kind: AnimeKind; at: string };
export const ANIME_DURATION = 12;

export function isAnimeKind(kind: unknown): kind is AnimeKind {
  return typeof kind === "string" && Object.hasOwn(ANIME_EVENTS, kind);
}
