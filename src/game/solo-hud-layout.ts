export type HudPart = "clock" | "keys";
export type HudSelection = HudPart | "both";
export type HudBox = { x: number; y: number; sx: number; sy: number };
export type HudLayout = {
  clock: HudBox;
  keys: HudBox;
  opacity: number;
  photo: string | undefined;
  photoOpacity: number;
  photoX: number;
  photoY: number;
  photoZoom: number;
};
export type Size = { width: number; height: number };
export type Rect = Size & { x: number; y: number };

const storageKey = "cyberrails.solo-hud.v1";
const defaultBox: HudBox = { x: -1, y: -1, sx: 1, sy: 1 };
export const defaultLayout: HudLayout = {
  clock: defaultBox, keys: defaultBox, opacity: 0.86, photo: undefined, photoOpacity: 0.42,
  photoX: 50, photoY: 50, photoZoom: 1,
};
export const clockColors = { ready: "#f8fafc", live: "#86efac", frozen: "#7dd3fc" };
export const hudParts = ["clock", "keys"] as const;

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function clockReading(seconds: number, frozen: boolean) {
  const hundredths = Math.floor(seconds * 100 + 1e-6);
  const totalSeconds = Math.floor(hundredths / 100);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const remainingSeconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  const whole = hours ? `${hours}:${pad(minutes)}:${pad(remainingSeconds)}`
    : minutes ? `${pad(minutes)}:${pad(remainingSeconds)}` : String(remainingSeconds);
  return {
    whole,
    decimal: "." + String(hundredths % 100).padStart(2, "0"),
    state: frozen ? "frozen" as const : seconds > 0 ? "live" as const : "ready" as const,
  };
}

export function clockWidthFactor(whole: string) {
  return Math.min(0.17, 1.25 / (whole.length + 2.3));
}

export function readHudLayout(legacyPhoto?: string): HudLayout {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (!saved) return { ...defaultLayout, photo: legacyPhoto };
    const number = (value: unknown, fallback: number, min: number, max: number) =>
      typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback;
    const box = (part: HudPart): HudBox => ({
      x: number(saved[part]?.x, -1, -1, 1),
      y: number(saved[part]?.y, -1, -1, 1),
      sx: number(saved[part]?.sx, 1, 0.6, 2.5),
      sy: number(saved[part]?.sy, 1, 0.6, 2.5),
    });
    const photo = typeof saved.photo === "string" && saved.photo.length < 200_000 &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(saved.photo) ? saved.photo : undefined;
    return {
      clock: box("clock"), keys: box("keys"), photo,
      opacity: number(saved.opacity, 0.86, 0.55, 1),
      photoOpacity: number(saved.photoOpacity, 0.42, 0, 0.52),
      photoX: number(saved.photoX, 50, 0, 100), photoY: number(saved.photoY, 50, 0, 100),
      photoZoom: number(saved.photoZoom, 1, 1, 3),
    };
  } catch {
    return { ...defaultLayout, photo: legacyPhoto };
  }
}

export function saveHudLayout(layout: HudLayout) {
  localStorage.setItem(storageKey, JSON.stringify(layout));
}

export function hudRect(box: HudBox, base: Size, viewport: Size, defaultY: number): Rect {
  const width = Math.min(viewport.width, base.width * box.sx);
  const height = Math.min(viewport.height, base.height * box.sy);
  return {
    width, height,
    x: box.x < 0 ? 0 : (viewport.width - width) * box.x,
    y: box.y < 0 ? clamp(defaultY, 0, viewport.height - height) : (viewport.height - height) * box.y,
  };
}

export function hudBox(rect: Rect, base: Size, viewport: Size): HudBox {
  const width = Math.min(viewport.width, clamp(rect.width, base.width * 0.6, base.width * 2.5));
  const height = Math.min(viewport.height, clamp(rect.height, base.height * 0.6, base.height * 2.5));
  const freeX = viewport.width - width;
  const freeY = viewport.height - height;
  return {
    x: freeX > 0 ? clamp(rect.x / freeX, 0, 1) : 0,
    y: freeY > 0 ? clamp(rect.y / freeY, 0, 1) : 0,
    sx: Math.max(0.6, width / base.width), sy: Math.max(0.6, height / base.height),
  };
}
