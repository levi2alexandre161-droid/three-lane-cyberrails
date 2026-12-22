export const CHRISTMAS_START = Date.parse("2026-12-22T00:00:00-03:00");
export const CHRISTMAS_END = Date.parse("2026-12-28T00:00:00-03:00");

export const CHRISTMAS_SKINS = [
  { id: "frosty", name: "Frosty", tokens: 60, rarity: "Rara" },
  { id: "elfo", name: "Elfo", tokens: 90, rarity: "Épica" },
  { id: "noel-drip", name: "Noel Drip", tokens: 130, rarity: "Épica" },
  { id: "cyber-noel", name: "Cyber Noel", tokens: 0, rarity: "Mítica" },
  { id: "astro-rei", name: "Astro Rei", tokens: 0, rarity: "Mítica" },
] as const;
export const CHRISTMAS_CAPES = [
  { id: "rena", name: "Manto da Rena", tokens: 35, icon: "🦌", color: "#14392b" },
  { id: "glacial", name: "Capa Glacial", tokens: 55, icon: "❄", color: "#1c4386" },
  { id: "real", name: "Manto Real", tokens: 75, icon: "✦", color: "#a41b34" },
] as const;
export const CHRISTMAS_BADGES = [
  { id: "floco", name: "Floco de Gelo", tokens: 25, icon: "❄", color: "#9eeaff", glow: false },
  { id: "estrela", name: "Estrela de Natal", tokens: 45, icon: "★", color: "#ffd36a", glow: true },
] as const;
export const isChristmasMap = (name: string) => name.toLowerCase() === "natal";
export const christmasOpen = (now: number) => now >= CHRISTMAS_START && now < CHRISTMAS_END;
