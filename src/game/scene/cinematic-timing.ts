export const PAINT_START = 1.15;
export const PAINT_END = 3.7;
export const INTRO_END = 4.8;
export const DEFEAT_END = 2.7;
export const PAINT_PANEL = { x: 1.31, y: 1.48, z: -2.02, width: 3.7, height: 0.92 };
export type SceneSound = "spray-start" | "spray-stop" | "step" | "dog";

type Point = readonly [number, number];
type Stroke = readonly Point[];

export function progress(time: number, from: number, to: number) {
  return Math.max(0, Math.min(1, (time - from) / (to - from)));
}

export function smooth(value: number) {
  return value * value * (3 - 2 * value);
}

// Hand-drawn strokes in panel coordinates, in the order the nozzle traces them.
const signature: Stroke[] = [
  [[.104,.23],[.093,.48],[.072,.75],[.106,.78],[.159,.72]],
  [[.164,.60],[.192,.57],[.205,.49],[.188,.44],[.168,.49],[.154,.62],[.169,.72],[.201,.72],[.228,.65]],
  [[.233,.46],[.236,.57],[.249,.71],[.275,.58],[.295,.44]],
  [[.32,.46],[.313,.63],[.325,.69],[.352,.62]], [[.324,.32],[.334,.27]],
  [[.443,.28],[.428,.51],[.417,.77]], [[.426,.31],[.461,.24],[.503,.25],[.539,.37],[.538,.49],[.508,.63],[.457,.73],[.417,.77]],
  [[.552,.61],[.585,.57],[.603,.49],[.589,.43],[.565,.49],[.551,.62],[.565,.72],[.604,.70],[.624,.64]],
  [[.636,.46],[.638,.60],[.653,.71],[.677,.55],[.706,.43]],
  [[.096,.88],[.279,.85],[.454,.86],[.603,.82],[.733,.72],[.738,.66]],
  [[.755,.36],[.787,.20],[.802,.31],[.838,.29]], [[.825,.48],[.857,.39]],
];

type Segment = { from: Point; to: Point; end: number; length: number; ink: boolean };
const segments: Segment[] = [];
let total = 0;
for (const stroke of signature) {
  const previous = segments.at(-1)?.to;
  const first = stroke[0]!;
  if (previous) {
    const length = Math.hypot(first[0] - previous[0], (first[1] - previous[1]) * 0.31) * 0.68;
    total += length;
    segments.push({ from: previous, to: first, length, end: total, ink: false });
  }
  for (let index = 1; index < stroke.length; index++) {
    const from = stroke[index - 1]!;
    const to = stroke[index]!;
    const length = Math.hypot(to[0] - from[0], (to[1] - from[1]) * 0.31);
    total += length;
    segments.push({ from, to, length, end: total, ink: true });
  }
}

export function forEachPaintSegment(value: number, draw: (from: Point, x: number, y: number) => void) {
  const distance = total * value;
  for (const { from, to, end, length, ink } of segments) {
    const along = progress(distance, end - length, end);
    if (along > 0 && ink) draw(from, from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along);
    if (distance <= end) break;
  }
}

export function samplePaint(time: number) {
  const distance = total * progress(time, PAINT_START, PAINT_END);
  const segment = segments.find(item => item.end >= distance) ?? segments[segments.length - 1]!;
  const { from, to, end, length, ink } = segment;
  const along = progress(distance, end - length, end);
  const u = from[0] + (to[0] - from[0]) * along;
  const v = from[1] + (to[1] - from[1]) * along;
  return {
    y: PAINT_PANEL.y + (0.5 - v) * PAINT_PANEL.height,
    z: PAINT_PANEL.z + (u - 0.5) * PAINT_PANEL.width,
    spraying: ink && time >= PAINT_START && time < PAINT_END,
  };
}

export function sprayAngle(y: number) {
  return Math.acos(Math.max(-0.86, Math.min(0.86, (1.38 - y) / 0.53)));
}
