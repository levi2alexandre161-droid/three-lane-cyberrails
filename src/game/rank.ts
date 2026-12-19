// Colours of the TOP 1..TOP 10 ranking tags, shared by the interface and the 3D name tag.
export const RANK_COLORS = [
  "#fbbf24", // gold
  "#cbd5e1", // silver
  "#cd7f32", // bronze
  "#ef4444", // red
  "#3b82f6", // blue
  "#a855f7", // purple
  "#2dd4bf", // turquoise
  "#f97316", // orange
  "#ec4899", // pink
  "#ffffff", // white
] as const;

export const rankColor = (rank: number | null | undefined): string | null =>
  rank && rank >= 1 && rank <= RANK_COLORS.length ? (RANK_COLORS[rank - 1] ?? null) : null;
