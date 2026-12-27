// Independent visual clock: never consumes the obstacle generator's random state.
export type EventKind = "drones" | "express" | "weather";
export type MapClimate = "city" | "snow" | "desert";
export const EVENT_LABELS: Record<EventKind, string> = {
  drones: "🛸 PATRULHA DE DRONES E ROBÔS",
  express: "🚨 EXPRESSO LATERAL",
  weather: "⚡ SOBRECARGA NEON",
};
export function mapClimate(name: string): MapClimate {
  return /natal|xmas|christmas|noel/i.test(name) ? "snow"
    : /deserto|egito|piramide|pirâmide|areia/i.test(name) ? "desert" : "city";
}
export function eventLabel(kind: EventKind, climate: MapClimate) {
  return kind !== "weather" ? EVENT_LABELS[kind] : climate === "snow"
    ? "❄️ NEVASCA BRILHANTE" : climate === "desert" ? "✨ POEIRA DOURADA" : EVENT_LABELS.weather;
}
export function createEventClock(seed: number) {
  return { seed: seed >>> 0, next: 0, start: 0, duration: 0, kind: null as EventKind | null, intensity: 0 };
}
export type EventClock = ReturnType<typeof createEventClock>;
function random(clock: EventClock) {
  clock.seed = (Math.imul(clock.seed, 1664525) + 1013904223) >>> 0;
  return clock.seed / 4294967296;
}
export function advanceEvents(clock: EventClock, time: number) {
  if (!clock.next) clock.next = 35 + random(clock) * 10;
  if (time >= clock.next) {
    clock.start = time;
    clock.duration = 12 + random(clock) * 3;
    clock.kind = (["drones", "express", "weather"] as const)[Math.floor(random(clock) * 3)] ?? "drones";
    clock.next = time + 35 + random(clock) * 10;
  }
  const age = time - clock.start;
  if (clock.kind && age >= clock.duration) clock.kind = null;
  clock.intensity = clock.kind ? Math.max(0, Math.min(1, age, clock.duration - age)) : 0;
}
