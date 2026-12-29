import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from "three";
import { rankColor } from "../rank";

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  return [c, ctx];
}

function finish(c: HTMLCanvasElement, srgb = true): CanvasTexture {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// One 8 m x 4 m tile of track bed: gravel, three ballast strips and sleepers.
export function trackTexture(ground: string): CanvasTexture {
  const [c, g] = canvas(512, 256);
  g.fillStyle = ground;
  g.fillRect(0, 0, 512, 256);
  let seed = 41;
  const noise = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    const v = noise();
    g.fillStyle = v > 0.5 ? `rgba(255,255,255,${0.03 + v * 0.05})` : `rgba(0,0,0,${0.1 + v * 0.2})`;
    g.fillRect(
      Math.floor(noise() * 128) * 4,
      Math.floor(noise() * 64) * 4,
      2 + Math.floor(noise() * 4),
      2 + Math.floor(noise() * 4),
    );
  }
  const laneW = (2.3 / 8) * 512;
  for (let l = 0; l < 3; l++) {
    const cx = 256 + (l - 1) * laneW;
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fillRect(cx - 62, 0, 124, 256);
    for (let s = 0; s < 4; s++) {
      g.fillStyle = "#2a2440";
      g.fillRect(cx - 56, s * 64 + 20, 112, 22);
      g.fillStyle = "rgba(255,255,255,0.07)";
      g.fillRect(cx - 56, s * 64 + 20, 112, 3);
      g.fillStyle = "#9b998a";
      for (const x of [cx - 37, cx + 32]) g.fillRect(x, s * 64 + 23, 5, 12);
    }
  }
  return pixelTexture(c);
}

function pixelTexture(c: HTMLCanvasElement): CanvasTexture {
  const texture = finish(c);
  texture.magFilter = NearestFilter;
  return texture;
}

export function hoverboardDeckTexture(deck = "#0c2439", trim = "#ff8346", glow = "#81fff0", insignia = "CR") {
  const [c, g] = canvas(64, 128);
  g.fillStyle = deck;
  g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 4) {
    g.fillStyle = "#31576c";
    g.fillRect(y % 8 === 0 ? 0 : 2, y, 62, 1);
  }
  for (const x of [5, 55]) {
    g.fillStyle = trim;
    g.fillRect(x, 0, 4, 128);
    g.fillStyle = glow;
    g.fillRect(x + 1, 16, 2, 96);
  }
  g.fillStyle = glow;
  for (const y of [14, 30, 96, 112]) {
    g.beginPath();
    g.moveTo(14, y + 8);
    g.lineTo(32, y);
    g.lineTo(50, y + 8);
    g.lineTo(50, y + 12);
    g.lineTo(32, y + 5);
    g.lineTo(14, y + 12);
    g.fill();
  }
  g.fillStyle = "#ffd891";
  g.font = "bold 23px monospace";
  g.textAlign = "center";
  g.fillText(insignia, 32, 74);
  const texture = pixelTexture(c);
  texture.repeat.set(1 / 0.92, 1 / 2.12);
  texture.offset.set(0.5, 0.51);
  return texture;
}

export function masonryTexture(style: "brick" | "stone" | "tile" | "paving") {
  const [c, g] = canvas(64, 64);
  const tile = style === "tile";
  const paving = style === "paving";
  const width = tile || paving ? 16 : 32;
  const height = style === "brick" ? 8 : 16;
  g.fillStyle = tile ? "#788996" : "#737373";
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += height) {
    for (let x = -width; x < 64; x += width) {
      const left = x + (!tile && y % (height * 2) ? width / 2 : 0);
      const shade = 172 + (Math.abs((x * 11 + y * 13) ^ (x + y * 7)) % 53);
      g.fillStyle = `rgb(${shade},${shade},${shade})`;
      g.fillRect(left + 1, y + 1, width - 1, height - 1);
      g.fillStyle = "#ffffff38";
      g.fillRect(left + 1, y + 1, width - 1, 1);
      g.fillStyle = "#00000024";
      g.fillRect(left + 2, y + height - 1, width - 2, 1);
      if (!tile) g.fillRect(left + 4, y + 4, 3, 2);
    }
  }
  return pixelTexture(c);
}

export function facadeTextures(kind: "tower" | "shop", silver = false) {
  const [color, g] = canvas(64, 128);
  const [light, e] = canvas(64, 128);
  const tower = kind === "tower";
  g.fillStyle = silver ? "#dbe7ed" : tower ? "#8598ae" : "#e3d8ca";
  g.fillRect(0, 0, 64, 128);
  e.fillStyle = "#000";
  e.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 16) {
    g.fillStyle = silver ? "#acbfd0" : "#343d4c";
    g.fillRect(0, y + 14, 64, 2);
    for (let x = 0; x < 64; x += 16) {
      g.fillStyle = silver ? "#2c4e73" : "#212f42";
      g.fillRect(x + 2, y + 2, 12, 11);
      g.fillStyle = silver ? "#e2eff5" : "#819bb4";
      g.fillRect(x + 3, y + 3, 10, 1);
      g.fillRect(x + 3, y + 3, 1, 8);
      g.fillStyle = "#0f1929";
      g.fillRect(x + 8, y + 4, 1, 9);
      const index = (x * 3 + y * 17) / 16;
      if (index % 7 >= 2 && index % 9 !== 1) {
        e.fillStyle = silver ? ["#8bd7f5", "#8fedcf", "#d998eb"][index % 3]!
          : index % 3 === 0 ? "#ffc271" : tower ? "#53b6f6" : "#ffe6a1";
        e.fillRect(x + 4, y + 5, 4, 6);
        e.fillRect(x + 9, y + 5, 3, 6);
      }
    }
  }
  return [pixelTexture(color), pixelTexture(light)] as const;
}

export function scenerySign(text: string, ink: string, background = "#15263c") {
  const [c, g] = canvas(128, 32);
  g.fillStyle = background;
  g.fillRect(0, 0, 128, 32);
  g.fillStyle = ink;
  g.fillRect(0, 0, 128, 2);
  g.fillRect(0, 30, 128, 2);
  g.fillRect(5, 12, 8, 8);
  g.font = "bold 15px monospace";
  g.textAlign = "center";
  g.fillText(text, 70, 21, 103);
  return pixelTexture(c);
}

// Windows, recessed doors and paint breaks share one pixel atlas per livery.
export function trainSideTextures(natal: boolean, variant: number): [CanvasTexture, CanvasTexture] {
  const [c, g] = canvas(256, 64);
  const [e, eg] = canvas(256, 64);
  g.fillStyle = "#d7dce4";
  g.fillRect(0, 0, 256, 64);
  eg.fillStyle = "#000";
  eg.fillRect(0, 0, 256, 64);
  g.fillStyle = "#757d91";
  g.fillRect(0, 51, 256, 13);
  g.fillStyle = "#f9f5ed";
  g.fillRect(0, 4, 256, 3);
  g.fillRect(0, 44, 256, 4);
  eg.fillStyle = natal ? "#fdc981" : "#4ea9b8";
  eg.fillRect(0, 45, 256, 2);
  for (let x = 0; x < 256; x += 64) {
    g.fillStyle = "#555e70";
    g.fillRect(x + 45, 11, 15, 42);
    g.fillStyle = "#a6afbf";
    g.fillRect(x + 46, 12, 6, 39);
    g.fillRect(x + 53, 12, 6, 39);
    g.fillStyle = "#132238";
    g.fillRect(x + 47, 15, 4, 15);
    g.fillRect(x + 54, 15, 4, 15);
    // Locomotive has an equipment grille where passenger stock has a window.
    if (variant === 1 && x >= 64 && x <= 128) {
      g.fillStyle = "#283544";
      g.fillRect(x + 8, 14, 31, 24);
      g.fillStyle = "#838fa2";
      for (let y = 17; y < 37; y += 4) g.fillRect(x + 10, y, 27, 1);
    } else {
      g.fillRect(x + 5, 13, 34, 25);
      g.fillStyle = "#8294ab";
      g.fillRect(x + 7, 15, 30, 1);
      g.fillRect(x + 21, 15, 2, 22);
      eg.fillStyle = x % 128 === 0 ? "#c58e52" : "#4684a3";
      eg.fillRect(x + 8, 18, 12, 16);
      eg.fillRect(x + 24, 18, 12, 16);
    }
    g.fillStyle = "#e2e7f0";
    g.fillRect(x + 4, 56, 2, 2);
    g.fillRect(x + 38, 56, 2, 2);
    if (natal) for (let i = 0; i < 6; i++) {
      eg.fillStyle = ["#f94e59", "#ffd388", "#6bffc2"][i % 3]!;
      eg.fillRect(x + 6 + i * 9, 5 + (i % 2) * 2, 2, 2);
    }
  }
  return [pixelTexture(c), pixelTexture(e)];
}

export function trainEndTextures(natal: boolean, variant: number, rear = false): [CanvasTexture, CanvasTexture] {
  const [c, g] = canvas(64, 80);
  const [e, eg] = canvas(64, 80);
  g.fillStyle = "#d4dbe4";
  g.fillRect(0, 0, 64, 80);
  eg.fillStyle = "#000";
  eg.fillRect(0, 0, 64, 80);
  g.fillStyle = "#252e40";
  g.fillRect(0, 63, 64, 17);
  g.fillStyle = "#a3abb9";
  g.fillRect(0, 7, 64, 3);
  if (rear) {
    g.fillStyle = "#39445a";
    g.fillRect(20, 12, 24, 47);
    g.fillStyle = "#a8b6ca";
    g.fillRect(23, 15, 18, 40);
    g.fillStyle = "#172438";
    g.fillRect(26, 20, 12, 19);
    eg.fillStyle = "#376278";
    eg.fillRect(28, 22, 8, 14);
  } else if (variant === 1) {
    g.fillStyle = "#1a3248";
    g.fillRect(7, 17, 50, 24);
    g.fillRect(11, 13, 42, 29);
    g.fillStyle = "#87a9c0";
    g.fillRect(12, 16, 40, 2);
    eg.fillStyle = "#47879d";
    eg.fillRect(11, 20, 42, 15);
    eg.fillStyle = "#87fff1";
    eg.fillRect(4, 43, 56, 2);
  } else if (variant === 2) {
    g.fillStyle = "#243148";
    for (const x of [7, 34]) {
      g.fillRect(x, 17, 23, 23);
      g.fillRect(x + 2, 14, 19, 28);
      eg.fillStyle = "#528398";
      eg.fillRect(x + 3, 20, 17, 11);
    }
    g.fillStyle = "#657184";
    g.fillRect(20, 45, 24, 13);
    g.fillStyle = "#222e40";
    for (let y = 47; y < 57; y += 3) g.fillRect(23, y, 18, 1);
  } else {
    g.fillStyle = "#132039";
    g.fillRect(6, 16, 52, 28);
    g.fillRect(10, 13, 44, 34);
    g.fillStyle = "#64839d";
    g.fillRect(10, 18, 44, 2);
    g.fillRect(31, 19, 2, 24);
    g.fillStyle = "#263c53";
    g.fillRect(11, 35, 18, 4);
    g.fillRect(35, 35, 18, 4);
    eg.fillStyle = "#315c81";
    eg.fillRect(11, 20, 17, 16);
    eg.fillRect(36, 20, 17, 16);
  }
  g.fillStyle = "#172233";
  g.fillRect(19, 3, 26, 7);
  eg.fillStyle = natal ? "#f8cd73" : "#9cdbdf";
  for (let x = 22; x < 42; x += 4) eg.fillRect(x, 5, 2, 3);
  for (const x of [7, 49]) {
    g.fillStyle = "#121d2d";
    g.fillRect(x - 2, 49, 12, 10);
    eg.fillStyle = rear ? "#ec3838" : "#ffe2aa";
    eg.fillRect(x, 51, 8, 5);
  }
  for (let x = 12; x < 53; x += 5) {
    g.fillStyle = x % 2 ? "#536577" : "#798894";
    g.fillRect(x, 67, 3, 7);
  }
  return [pixelTexture(c), pixelTexture(e)];
}

// A baked contact shadow keeps the train grounded without a shadow-map pass.
export function trainContactTexture(): CanvasTexture {
  const [c, g] = canvas(32, 64);
  const image = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const side = Math.abs((x + 0.5) * 2 / c.width - 1);
      const end = Math.abs((y + 0.5) * 2 / c.height - 1);
      const fade = Math.min((1 - side) * 3.4, (1 - end) * 4.6, 1);
      const index = (y * c.width + x) * 4;
      image.data[index] = 255;
      image.data[index + 1] = 255;
      image.data[index + 2] = 255;
      image.data[index + 3] = Math.round(fade * fade * 255);
    }
  }
  g.putImageData(image, 0, 0);
  return new CanvasTexture(c);
}

export function trainRoofTexture(natal: boolean) {
  const [c, g] = canvas(64, 128);
  g.fillStyle = natal ? "#e1effa" : "#8a98a8";
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = natal ? "#abbcd0" : "#4a596c";
  for (const x of [2, 60]) g.fillRect(x, 0, 2, 128);
  for (let y = 0; y < 128; y += 32) {
    g.fillStyle = "#4a596c";
    g.fillRect(17, y + 3, 30, 15);
    g.fillStyle = "#a4b0bc";
    for (let x = 19; x < 46; x += 4) g.fillRect(x, y + 5, 2, 11);
    g.fillStyle = "#435467";
    g.fillRect(5, y + 29, 54, 1);
  }
  return pixelTexture(c);
}

export function hazardTexture(): CanvasTexture {
  const [c, g] = canvas(128, 32);
  g.fillStyle = "#fbbf24";
  g.fillRect(0, 0, 128, 32);
  g.fillStyle = "#17142e";
  for (let i = -1; i < 6; i++) {
    g.beginPath();
    g.moveTo(i * 32, 32);
    g.lineTo(i * 32 + 16, 32);
    g.lineTo(i * 32 + 48, 0);
    g.lineTo(i * 32 + 32, 0);
    g.fill();
  }
  return finish(c);
}

function plain(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Head wrap for the blocky skin (cylinder UV): face centred on u = 0.5 (front), hair on the back half.
export function blockyFaceTexture(skinTone: string, hair: string, smirk = false): CanvasTexture {
  const [c, g] = canvas(1024, 296);
  g.fillStyle = skinTone;
  g.fillRect(0, 0, 1024, 296);
  g.fillStyle = hair;
  g.fillRect(0, 0, 250, 296);
  g.fillRect(774, 0, 250, 296);
  g.fillRect(250, 0, 60, 150);
  g.fillRect(714, 0, 60, 150);
  g.fillRect(0, 0, 1024, 40);
  const ink = "#16110f";
  g.lineCap = "round";
  g.lineJoin = "round";
  // angry brows
  g.strokeStyle = ink;
  g.lineWidth = 15;
  for (const d of [-1, 1]) {
    g.beginPath();
    g.moveTo(512 + d * 96, 104);
    g.lineTo(512 + d * 26, 132);
    g.stroke();
  }
  // eyes
  for (const d of [-1, 1]) {
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(512 + d * 56, 160, 15, 21, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(512 + d * 56 - 5, 152, 5, 0, Math.PI * 2);
    g.fill();
  }
  if (smirk) {
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(462, 222);
    g.quadraticCurveTo(530, 252, 590, 200);
    g.stroke();
    return plain(c);
  }
  // confident grin with teeth
  g.beginPath();
  g.moveTo(440, 208);
  g.quadraticCurveTo(520, 232, 596, 196);
  g.quadraticCurveTo(580, 262, 500, 262);
  g.quadraticCurveTo(452, 256, 440, 208);
  g.closePath();
  g.fillStyle = "#fff";
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = ink;
  g.stroke();
  g.lineWidth = 4;
  for (const x of [476, 508, 540, 568]) {
    g.beginPath();
    g.moveTo(x, 218);
    g.lineTo(x - 3, 258);
    g.stroke();
  }
  return plain(c);
}

// Round badge with a slanted "E" and a lightning cut, on a transparent background.
export function blockyLogoTexture(color: string): CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 20;
  g.beginPath();
  g.arc(128, 128, 104, -0.55, Math.PI * 1.72);
  g.stroke();
  g.save();
  g.translate(128, 128);
  g.transform(1, 0, -0.32, 1, 0, 0);
  g.fillRect(-42, -66, 104, 28);
  g.fillRect(-42, -14, 84, 26);
  g.fillRect(-42, 40, 104, 28);
  g.fillRect(-48, -66, 34, 134);
  g.restore();
  // lightning tail that breaks out of the ring
  g.beginPath();
  g.moveTo(20, 150);
  g.lineTo(104, 104);
  g.lineTo(92, 138);
  g.lineTo(150, 118);
  g.lineTo(40, 196);
  g.lineTo(70, 150);
  g.closePath();
  g.fill();
  return plain(c);
}

// Floating name above a character: white slanted letters with a coloured outline.
export function nameTagTexture(text: string, outline = "#e01414"): CanvasTexture {
  const [c, g] = canvas(512, 128);
  g.font = "italic 900 84px 'Arial Black', Impact, system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const fit = Math.min(1, 470 / g.measureText(text).width);
  g.translate(256, 66);
  g.scale(fit, 1);
  g.lineWidth = 22;
  g.strokeStyle = outline;
  g.strokeText(text, 0, 0);
  g.lineWidth = 12;
  g.strokeStyle = "#0b0b0f";
  g.strokeText(text, 0, 0);
  g.fillStyle = "#fff";
  g.fillText(text, 0, 0);
  return plain(c);
}

// Head wrap for the street skin (cylinder UV, front at u = 0.5): bare face with a dark fade on the sides and back.
export function streetFaceTexture(skinTone: string, fade: string): CanvasTexture {
  const [c, g] = canvas(1024, 296);
  g.fillStyle = skinTone;
  g.fillRect(0, 0, 1024, 296);
  const grad = g.createLinearGradient(0, 0, 0, 230);
  grad.addColorStop(0, fade);
  grad.addColorStop(0.6, fade);
  grad.addColorStop(1, "rgba(46,35,30,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 300, 230);
  g.fillRect(724, 0, 300, 230);
  g.fillStyle = fade;
  g.fillRect(0, 0, 1024, 46);
  return plain(c);
}

// Skin covered in abstract dark ink, for tattooed arms and neck.
export function tattooTexture(skinTone: string): CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = skinTone;
  g.fillRect(0, 0, 256, 256);
  g.lineCap = "round";
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const a = 0.45 + Math.random() * 0.45;
    g.strokeStyle = `rgba(28,20,16,${a})`;
    g.fillStyle = `rgba(28,20,16,${a * 0.7})`;
    g.lineWidth = 3 + Math.random() * 9;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(
      x + (Math.random() - 0.5) * 120,
      y + (Math.random() - 0.5) * 120,
      x + (Math.random() - 0.5) * 120,
      y + (Math.random() - 0.5) * 120,
      x + (Math.random() - 0.5) * 140,
      y + (Math.random() - 0.5) * 140,
    );
    g.stroke();
    if (i % 3 === 0) {
      g.beginPath();
      g.ellipse(x, y, 8 + Math.random() * 22, 6 + Math.random() * 16, Math.random() * 3, 0, 7);
      g.fill();
    }
  }
  // bare skin at the wrist end and a soft edge near the sleeve
  g.fillStyle = skinTone;
  g.fillRect(0, 232, 256, 24);
  return plain(c);
}

// Head wrap for the jester skin: porcelain mask with a gold diamond eye, a teardrop and a thin smile.
export function jesterFaceTexture(
  mask: string,
  left: string,
  right: string,
  gold: string,
): CanvasTexture {
  const [c, g] = canvas(1024, 296);
  g.fillStyle = mask;
  g.fillRect(0, 0, 1024, 296);
  g.fillStyle = left;
  g.fillRect(0, 0, 280, 296);
  g.fillStyle = right;
  g.fillRect(744, 0, 280, 296);
  const ink = "#16110f";
  g.fillStyle = gold;
  g.beginPath();
  g.moveTo(456, 96);
  g.lineTo(496, 160);
  g.lineTo(456, 224);
  g.lineTo(416, 160);
  g.closePath();
  g.fill();
  for (const d of [-1, 1]) {
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(512 + d * 56, 160, 20, 11, d * 0.25, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = left;
  g.beginPath();
  g.moveTo(568, 180);
  g.quadraticCurveTo(588, 214, 568, 222);
  g.quadraticCurveTo(548, 214, 568, 180);
  g.fill();
  g.strokeStyle = ink;
  g.lineWidth = 7;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(462, 238);
  g.quadraticCurveTo(512, 266, 562, 238);
  g.stroke();
  return plain(c);
}

// Signature print for shirts: a small crown over slanted lettering, on a transparent background.
export function crownNameTexture(text: string, accent: string): CanvasTexture {
  const [c, g] = canvas(512, 256);
  g.fillStyle = accent;
  g.beginPath();
  g.moveTo(206, 92);
  g.lineTo(196, 34);
  g.lineTo(230, 62);
  g.lineTo(256, 22);
  g.lineTo(282, 62);
  g.lineTo(316, 34);
  g.lineTo(306, 92);
  g.closePath();
  g.fill();
  g.font = "italic 900 92px 'Arial Black', Impact, system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const fit = Math.min(1, 480 / g.measureText(text).width);
  g.save();
  g.translate(256, 158);
  g.scale(fit, 1);
  g.fillStyle = "#f8fafc";
  g.fillText(text, 0, 0);
  g.restore();
  g.strokeStyle = accent;
  g.lineWidth = 12;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(96, 228);
  g.lineTo(420, 212);
  g.stroke();
  return plain(c);
}

// A stylised green banknote with a "$" in the middle (not a copy of real currency).
export function billTexture(): CanvasTexture {
  const [c, g] = canvas(128, 64);
  g.fillStyle = "#2f8f4e";
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = "#d9f99d";
  g.lineWidth = 3;
  g.strokeRect(5, 5, 118, 54);
  g.fillStyle = "#86efac";
  g.beginPath();
  g.ellipse(64, 32, 20, 22, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#14532d";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 34px 'Arial Black', system-ui, sans-serif";
  g.fillText("$", 64, 34);
  g.font = "900 13px 'Arial Black', system-ui, sans-serif";
  g.fillStyle = "#d9f99d";
  g.fillText("100", 24, 17);
  g.fillText("100", 104, 48);
  return plain(c);
}

// Neon green strip that fades away from the runner.
export function trailTexture(rgb = "57,255,20"): CanvasTexture {
  const [c, g] = canvas(32, 128);
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, `rgba(${rgb},0.95)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(4, 0, 24, 128);
  return plain(c);
}

// Shirt number printed on the back of a jersey.
export function jerseyNumberTexture(text: string, color = "#0b0b0e", name?: string): CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (name) {
    g.font = "900 46px 'Arial Black', system-ui, sans-serif";
    g.fillText(name, 128, 44, 236);
  }
  g.font = `900 ${name ? 168 : 208}px 'Arial Black', system-ui, sans-serif`;
  g.fillText(text, 128, name ? 160 : 140);
  return plain(c);
}

// Snowflake for the Christmas trail.
export function snowTexture(): CanvasTexture {
  const [c, g] = canvas(64, 64);
  g.strokeStyle = "#f0f9ff";
  g.lineCap = "round";
  g.translate(32, 32);
  for (let i = 0; i < 6; i++) {
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -27);
    g.stroke();
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -16);
    g.lineTo(8, -24);
    g.moveTo(0, -16);
    g.lineTo(-8, -24);
    g.stroke();
    g.rotate(Math.PI / 3);
  }
  return plain(c);
}

// Face with white wrap-around sunglasses and an open smile (cylinder UV, front at u = 0.5).
export function shadesFaceTexture(skinTone: string, hair: string): CanvasTexture {
  const [c, g] = canvas(1024, 296);
  g.fillStyle = skinTone;
  g.fillRect(0, 0, 1024, 296);
  g.fillStyle = hair;
  g.fillRect(0, 0, 250, 296);
  g.fillRect(774, 0, 250, 296);
  g.fillRect(250, 0, 60, 130);
  g.fillRect(714, 0, 60, 130);
  g.fillRect(0, 0, 1024, 44);
  g.fillStyle = "#f1f5f9";
  g.fillRect(300, 112, 424, 20);
  g.beginPath();
  g.roundRect(396, 92, 232, 78, 34);
  g.fill();
  g.fillStyle = "#0b0b0e";
  for (const d of [-1, 1]) {
    g.beginPath();
    g.ellipse(512 + d * 56, 132, 46, 25, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#3b0d0d";
  g.beginPath();
  g.moveTo(458, 204);
  g.quadraticCurveTo(512, 192, 566, 204);
  g.quadraticCurveTo(560, 266, 512, 266);
  g.quadraticCurveTo(464, 266, 458, 204);
  g.fill();
  g.fillStyle = "#fff";
  g.fillRect(474, 204, 76, 13);
  g.fillStyle = "#f472b6";
  g.beginPath();
  g.ellipse(512, 252, 28, 11, 0, 0, Math.PI * 2);
  g.fill();
  return plain(c);
}

// Glowing "TOP n" pill shown above a top-10 player.
export function rankTagTexture(rank: number): CanvasTexture {
  const [c, g] = canvas(256, 80);
  const color = rankColor(rank) ?? "#ffffff";
  g.shadowColor = color;
  g.shadowBlur = rank === 1 ? 18 : 12;
  g.fillStyle = "rgba(10,8,24,0.92)";
  g.strokeStyle = color;
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(16, 14, 224, 52, 26);
  g.fill();
  g.stroke();
  g.shadowBlur = rank === 1 ? 10 : 4;
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 34px 'Arial Black', system-ui, sans-serif";
  g.fillText(`TOP ${rank}`, 128, 42);
  return plain(c);
}

function starPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const d = i % 2 === 0 ? r : r * 0.45;
    g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
  }
  g.closePath();
}

export function starGlowTexture(): CanvasTexture {
  const [c, g] = canvas(64, 64);
  const halo = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  halo.addColorStop(0, "#fff8a5");
  halo.addColorStop(0.45, "#ffba1780");
  halo.addColorStop(1, "#ff9d0000");
  g.fillStyle = halo;
  g.fillRect(0, 0, 64, 64);
  return plain(c);
}

// White star with a black outline, for the black-and-white trail.
export function starTexture(): CanvasTexture {
  const [c, g] = canvas(64, 64);
  starPath(g, 32, 34, 27);
  g.fillStyle = "#ffffff";
  g.fill();
  g.lineWidth = 5;
  g.lineJoin = "round";
  g.strokeStyle = "#0b0b0e";
  g.stroke();
  return plain(c);
}

// Classic black-and-white football, for the black-and-white trail.
export function ballTexture(): CanvasTexture {
  const [c, g] = canvas(64, 64);
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fillStyle = "#ffffff";
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = "#0b0b0e";
  const penta = (cx: number, cy: number, r: number) => {
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  };
  penta(32, 32, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    penta(32 + Math.cos(a) * 27, 32 + Math.sin(a) * 27, 9);
  }
  g.restore();
  g.lineWidth = 4;
  g.strokeStyle = "#0b0b0e";
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.stroke();
  return plain(c);
}

// One shared strip. The top of the canvas points toward the roof.
export function rampTexture(natal = false, blue = false): CanvasTexture {
  const [c, g] = canvas(128, 512);
  g.fillStyle = blue ? "#114fa6" : natal ? "#600e22" : "#101930";
  g.fillRect(0, 0, 128, 512);
  g.fillStyle = blue ? "#4d93e6" : natal ? "#b12030" : "#233458";
  for (let y = 0; y < 512; y += 16) g.fillRect(8, y, 112, 2);
  g.shadowColor = natal ? "#ff4314" : "#00deff";
  g.shadowBlur = 12;
  g.fillStyle = natal ? "#ffdc48" : "#66faff";
  for (const x of [3, 120]) g.fillRect(x, 0, 5, 512);
  for (let y = 18; y < 512; y += 84) {
    g.beginPath();
    g.moveTo(22, y + 30);
    g.lineTo(64, y);
    g.lineTo(106, y + 30);
    g.lineTo(106, y + 49);
    g.lineTo(64, y + 19);
    g.lineTo(22, y + 49);
    g.fill();
  }
  return finish(c);
}

export function holidayTextures() {
  const [candy, g] = canvas(128, 128);
  g.fillStyle = "#fffaf4";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#e41132";
  g.lineWidth = 20;
  for (let i = -128; i <= 128; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
  }
  const [gift, box] = canvas(256, 128);
  box.fillStyle = "#eb103d";
  box.fillRect(0, 0, 256, 128);
  box.fillStyle = "#008553";
  box.fillRect(0, 0, 256, 24);
  box.fillStyle = "#ffcd38";
  box.fillRect(0, 56, 256, 16);
  box.fillRect(114, 0, 28, 128);
  for (const x of [40, 216]) {
    starPath(box, x, 95, 14); box.fill();
  }
  const [bow, ribbon] = canvas(256, 96);
  ribbon.strokeStyle = "#ffcb24";
  ribbon.lineWidth = 18;
  for (const side of [-1, 1]) {
    ribbon.beginPath();
    ribbon.ellipse(128 + side * 52, 49, 55, 25, -side * 0.43, 0, Math.PI * 2);
    ribbon.stroke();
  }
  ribbon.fillStyle = "#fff095";
  ribbon.fillRect(109, 48, 38, 46);
  return { candy: finish(candy), gift: finish(gift), bow: finish(bow) };
}

export function energyTexture(kind: string) {
  const [c, g] = canvas(64, 64);
  g.fillStyle = "#fff";
  if (kind === "dragon") {
    const mist = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    mist.addColorStop(0, "#ffffffcb");
    mist.addColorStop(1, "#ffffff00");
    g.fillStyle = mist;
    g.fillRect(0, 0, 64, 64);
  } else {
    g.fill(
      new Path2D(
        kind === "cyber"
          ? "M36 1 L10 36 H29 L23 63 L53 24 H34 Z"
          : "M38 1 Q8 24 17 37 L10 30 C4 70 60 72 55 30 L46 39 Q47 24 38 1",
      ),
    );
  }
  return finish(c);
}

// Small procedural shirt prints. The mesh always uses the standard block torso.
export function jacketTexture(id: string, back: boolean) {
  const [c, g] = canvas(256, 256);
  const gold = "#ffd67e";
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const path = (color: string, d: string, width = 0) => {
    const p = new Path2D(d);
    if (width) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke(p);
    } else {
      g.fillStyle = color;
      g.fill(p);
    }
  };
  function number(n: string, ink: string) {
    g.font = "900 162px sans-serif";
    g.textAlign = "center";
    g.lineWidth = 9;
    g.strokeStyle = "#170f20";
    g.strokeText(n, 128, 199);
    g.fillStyle = ink;
    g.fillText(n, 128, 199);
  }
  if (id === "dona19vip") {
    rect("#090e1b", 0, 0, 256, 256);
    for (let i = 0; i < 4; i++) rect("#163270", i * 64 + 16, 0, 32, 256);
    path(gold, "M0 35 L85 0 Q128 45 171 0 L256 35 M15 60 L15 230 M241 60 L241 230", 4);
    if (back) number("19", gold);
    else {
      // Original rail crest with gold tracks and a red pennant.
      path(gold, "M166 54 H224 V98 Q220 117 195 122 Q170 117 166 98Z");
      path("#a70e36", "M171 60 H219 V80 H171Z");
      path("#123576", "M171 84 H219 V97 Q195 133 171 97Z");
      path(gold, "M190 84 L182 107 M200 84 L208 107 M182 98 H208 M185 91 H205", 4);
      rect("#fff", 182, 61, 6, 18);
      rect("#fff", 173, 67, 23, 6);
    }
  } else if (id === "apex07") {
    rect("#a41124", 0, 0, 256, 256);
    rect("#1a1420", 0, 39, 256, 163);
    rect("#fff5e0", 0, 39, 256, 6);
    rect("#fff5e0", 0, 202, 256, 6);
    if (back) number("07", "#fff7df");
    else {
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 2; j++) if ((i + j) % 2) rect("#fff", i * 16, 112 + j * 16, 16, 16);
      rect("#1b131a", 87, 0, 82, 256);
      for (const x of [85, 167]) rect("#ccc", x, 0, 4, 256);
    }
    g.save();
    g.translate(back ? 128 : 209, back ? 39 : 79);
    if (!back) g.scale(0.61, 0.61);
    for (const d of [-1, 1])
      for (let i = 0; i < 3; i++) rect("#f4f2ed", d * 20, -14 + i * 10, d * (48 - i * 10), 6);
    path("#fafafa", "M-19 0 A19 19 0 1 0 19 0 A19 19 0 1 0 -19 0 M0 -18 V18 M-18 0 H18", 5);
    g.restore();
  } else if (id === "frost") {
    rect("#489ae6", 0, 0, 256, 256);
    path("#def8ff", "M0 176 L85 113 L114 135 L150 90 L256 173 V207 H0Z");
    path("#39669f", "M52 183 L84 139 L109 169 L149 120 L216 182Z");
    for (let i = 0; i < 6; i++) {
      g.save();
      g.translate(128, 77);
      g.rotate((i * Math.PI) / 3);
      path("#eaffff", "M0 0 V-27 M-7 -22 L0 -15 L7 -22", 4);
      g.restore();
    }
    for (const x of [65, 187]) rect("#e2f6ff", x, 0, 5, 256);
  } else {
    rect("#170f24", 0, 0, 256, 256);
    if (back) {
      for (const y of [55, 132, 197]) {
        for (const x of [30, 190]) {
          g.save();
          g.translate(x, y);
          path("#693689", "M-28 5 Q-29 -8 -15 -10 Q0 -41 14 -12 Q32 -13 33 5Z");
          path("#bb75de", "M-28 5 Q-29 -8 -15 -10 Q0 -41 14 -12 Q32 -13 33 5", 3);
          g.restore();
        }
      }
      // S-shaped dragon, contrasting scales, horns and whiskers.
      const spine = "M92 59 C223 -32 257 105 129 111 C-7 124 38 226 163 175 Q212 156 198 207";
      path("#b66d1c", spine, 32);
      path(gold, spine, 20);
      g.setLineDash([3, 11]);
      path("#bb742d", spine, 18);
      g.setLineDash([]);
      path(gold, "M28 73 L53 44 L90 36 L115 17 L104 45 L140 54 L104 67 L87 89 L63 72 L38 84Z");
      path("#37162d", "M55 55 L82 48 L69 59Z");
      path(gold, "M44 69 Q1 55 18 100 M104 49 L130 27 L156 31 M168 117 L204 135 L227 119", 4);
    } else {
      path("#782cad", "M32 0 L67 0 L88 220 H56 Z M224 0 H189 L168 220 H200Z");
      path(gold, "M65 0 L88 220 M191 0 L168 220", 6);
      path("#bc77ff", "M128 42 L146 66 L128 101 L110 66Z");
    }
    rect("#7730a4", 0, 216, 256, 40);
    path(gold, "M0 220 H256 M0 250 H256 M6 0 V214 M250 0 V214", 4);
  }
  const shade = g.createLinearGradient(0, 0, 256, 0);
  shade.addColorStop(0, "#08031465");
  shade.addColorStop(0.46, "#ffffff05");
  shade.addColorStop(1, "#08031465");
  g.fillStyle = shade;
  g.fillRect(0, 0, 256, 256);
  return finish(c);
}
