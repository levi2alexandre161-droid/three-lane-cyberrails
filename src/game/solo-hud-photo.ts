import { clockColors, clockWidthFactor, type HudLayout, type clockReading, type Size } from "./solo-hud-layout";

export async function importClockPhoto(file: File): Promise<string> {
  if (file.size > 8_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolha uma imagem JPEG, PNG ou WebP de até 8 MB.");
  }
  const photo = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 320 / Math.max(photo.width, photo.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a foto.");
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    photo.close();
  }
}

export async function exportClockImage(layout: HudLayout, size: Size, reading: ReturnType<typeof clockReading>) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(size.width * 3);
  canvas.height = Math.round(size.height * 3);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar a imagem.");
  ctx.scale(3, 3);
  const { width, height } = size;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 8);
  ctx.clip();
  ctx.fillStyle = `rgba(5, 10, 19, ${layout.opacity})`;
  ctx.fillRect(0, 0, width, height);
  if (layout.photo) {
    const img = new Image();
    img.src = layout.photo;
    await img.decode();
    const scale = Math.max(width / img.width, height / img.height) * layout.photoZoom;
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.globalAlpha = layout.photoOpacity;
    ctx.drawImage(img, (width - w) * layout.photoX / 100, (height - h) * layout.photoY / 100, w, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(5, 10, 19, .45)";
    ctx.fillRect(0, 0, width, height);
  }
  const fontSize = Math.min(height * 0.7, width * clockWidthFactor(reading.whole));
  const decimals = `700 ${fontSize * 0.66}px monospace`;
  ctx.font = decimals;
  const decimalWidth = ctx.measureText(reading.decimal).width;
  const seconds = `800 ${fontSize}px monospace`;
  ctx.font = seconds;
  const secondsWidth = ctx.measureText(reading.whole).width;
  const x = (width - secondsWidth - decimalWidth) / 2;
  const y = height / 2 + fontSize * 0.32;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#050a13";
  ctx.fillStyle = clockColors[reading.state];
  ctx.strokeText(reading.whole, x, y);
  ctx.fillText(reading.whole, x, y);
  ctx.font = decimals;
  ctx.strokeText(reading.decimal, x + secondsWidth, y);
  ctx.fillText(reading.decimal, x + secondsWidth, y);
  const link = document.createElement("a");
  link.download = "cronometro-cyber-rails.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}
