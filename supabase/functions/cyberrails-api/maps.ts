// Free, built-in scenarios. IDs are stable because profiles persist equipped_map.
export const FEATURE_MAPS = [
  { id: "7c5d36bc-85bf-4db4-bc90-060a309d3181", name: "Metrô Subterrâneo", sky_color: "#080d1c", fog_color: "#10182b", ground_color: "#202536", accent_color: "#33e8e4", train_color: "#277ca6", speed_mul: 1, is_free: true, published: true, created_at: "2026-12-27T00:00:01.000Z" },
  { id: "df4ab890-a646-47b4-b0c7-fc9ff8ef98da", name: "Cidade Futurista", sky_color: "#090c29", fog_color: "#172152", ground_color: "#171936", accent_color: "#32c7ff", train_color: "#5853d9", speed_mul: 1, is_free: true, published: true, created_at: "2026-12-27T00:00:02.000Z" },
  { id: "29125d34-a651-4f88-9655-4a15350089b0", name: "Deserto com Tempestade", sky_color: "#aa6934", fog_color: "#c98b4e", ground_color: "#b98943", accent_color: "#f6c570", train_color: "#9e5b35", speed_mul: 1, is_free: true, published: true, created_at: "2026-12-27T00:00:03.000Z" },
] as const;

export const isFeatureMap = (id: string): boolean => FEATURE_MAPS.some((map) => map.id === id);
