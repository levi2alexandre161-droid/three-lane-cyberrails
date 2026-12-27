import { CAPE_DESIGNS, type CapeId } from "../../supabase/functions/_shared/capes";
export { IMPERIAL_DRAGON_CAPE, currentCape, ownsCape, type CapeId } from "../../supabase/functions/_shared/capes";

export type CosmeticId =
  "espectral" | "nove-caudas" | "soberano-eclipse" | "glacial" | "infernal" | "celestial";
export type Quality = "low" | "medium" | "high";
export type StarId = "prisma" | "solar" | "void";
// The catalog uses the IDs below. Keep existing production IDs if already assigned.
export const PROFILES = {
  espectral: { name: "Deus Espectral", color: "#ca52ff", base: "#241030", rarity: "Mítica" },
  "nove-caudas": {
    name: "Imperador das Nove Caudas",
    color: "#ff303d",
    base: "#662128",
    rarity: "Divina",
  },
  "soberano-eclipse": {
    name: "Soberano do Eclipse",
    color: "#b388ff",
    base: "#171326",
    rarity: "Lendária",
  },
  glacial: { name: "Soberano Glacial", color: "#59dfff", base: "#17354d", rarity: "Épica" },
  infernal: { name: "Imperador Infernal", color: "#ee3020", base: "#21191e", rarity: "Mítica" },
  celestial: { name: "Entidade Celestial", color: "#f6cf61", base: "#edf9ff", rarity: "Divina" },
} as const;

export const capes = Object.fromEntries(Object.entries(CAPE_DESIGNS).map(([id, cape]) => [id, cape.name])) as Record<CapeId, string>;
export const stars = { prisma: "Prisma", solar: "Solar", void: "Vazio" };
export const cosmeticId = (id: string) => (Object.hasOwn(PROFILES, id) ? (id as CosmeticId) : null);
