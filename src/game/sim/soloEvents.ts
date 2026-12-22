// Independent of the obstacle generator and of the ambient (weather/drone) clock.
export const SOLO_EVENTS = {
  turbo: "Modo Turbo · Velocidade e pontos 2×",
  slow: "Câmera lenta",
  double: "Pulo duplo",
  shield: "Escudo polar",
  magnet: "Ímã de presentes",
  spring: "Superpulo",
} as const;
type Kind = keyof typeof SOLO_EVENTS;
const kinds = Object.keys(SOLO_EVENTS) as Kind[];

export function createSoloEvents(seed: number) {
  const clock = { seed: (seed ^ 0x5ed107) >>> 0, kind: null as Kind | null, next: 0, end: 0 };
  clock.next = random(clock) * 26;
  return clock;
}

type Clock = ReturnType<typeof createSoloEvents>;
function random(clock: Clock) {
  clock.seed = (Math.imul(clock.seed, 1664525) + 1013904223) >>> 0;
  return clock.seed / 4294967296;
}

export function updateSoloEvents(clock: Clock, time: number) {
  if (time >= clock.end) clock.kind = null;
  if (time < clock.next) return;
  clock.kind = kinds[Math.floor(random(clock) * kinds.length)]!;
  clock.end = time + 6 + random(clock) * 4;
  // A zero gap lets two events run back to back.
  clock.next = clock.end + (random(clock) < 0.14 ? 0 : random(clock) * 32);
}
