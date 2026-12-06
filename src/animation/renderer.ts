import { TOTAL_DURATION_SEC } from './scenes';

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// Deterministic PRNG for particles, brick cracks, smoke, and wet drips
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutCubic(t: number): number {
  const x = clamp(t);
  return 1 - Math.pow(1 - x, 3);
}

let cachedWallCanvas: HTMLCanvasElement | null = null;
let cachedMuralCanvas: HTMLCanvasElement | null = null;
let cachedMuralImgRef: HTMLImageElement | null = null;
let cachedCapTagCanvas: HTMLCanvasElement | null = null;
let cachedCapTagImgRef: HTMLImageElement | null = null;

function extractTagStrokesCanvas(
  tagImg: HTMLImageElement,
  outW: number,
  outH: number,
  rgb: [number, number, number]
): HTMLCanvasElement {
  const tmp = document.createElement('canvas');
  tmp.width = outW;
  tmp.height = outH;
  const tctx = tmp.getContext('2d')!;

  // Crop outer 6.5% left/right and 6% top/bottom to strip any border lines in the source image
  const sx = tagImg.naturalWidth * 0.065;
  const sy = tagImg.naturalHeight * 0.06;
  const sw = tagImg.naturalWidth * 0.87;
  const sh = tagImg.naturalHeight * 0.88;

  const padX = outW * 0.04;
  const padY = outH * 0.05;
  const availW = outW - padX * 2;
  const availH = outH - padY * 2;
  const imgRatio = sw / sh;
  let drawW = availW;
  let drawH = drawW / imgRatio;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * imgRatio;
  }
  const drawX = (outW - drawW) / 2;
  const drawY = (outH - drawH) / 2;

  // Fill background with white first so padding & anti-aliased edges stay transparent (lum=255 -> alpha=0)
  tctx.fillStyle = '#FFFFFF';
  tctx.fillRect(0, 0, outW, outH);
  tctx.drawImage(tagImg, sx, sy, sw, sh, drawX, drawY, drawW, drawH);

  const imgData = tctx.getImageData(0, 0, outW, outH);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const srcAlpha = data[i + 3] / 255;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const alpha = clamp((185 - lum) / 115) * 255 * srcAlpha;
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = Math.round(alpha);
  }
  tctx.putImageData(imgData, 0, 0);
  return tmp;
}

function getCapTagCanvas(tagImg: HTMLImageElement | null): HTMLCanvasElement | null {
  if (!tagImg || !tagImg.complete || tagImg.naturalWidth === 0) return null;
  if (cachedCapTagCanvas && cachedCapTagImgRef === tagImg) return cachedCapTagCanvas;
  cachedCapTagCanvas = extractTagStrokesCanvas(tagImg, 160, 80, [255, 255, 255]);
  cachedCapTagImgRef = tagImg;
  return cachedCapTagCanvas;
}

function getBrickWallCanvas(): HTMLCanvasElement {
  if (cachedWallCanvas) return cachedWallCanvas;
  const c = document.createElement('canvas');
  c.width = 1400;
  c.height = 560;
  const ctx = c.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, c.height);
  bgGrad.addColorStop(0, '#D4DAE3');
  bgGrad.addColorStop(0.5, '#E7EBF1');
  bgGrad.addColorStop(1, '#CBD2DC');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, c.width, c.height);

  const brickW = 92;
  const brickH = 42;
  const mortar = 5;

  for (let row = 0; row < Math.ceil(c.height / brickH); row++) {
    const offset = row % 2 === 0 ? 0 : -brickW / 2;
    for (let col = -1; col < Math.ceil(c.width / brickW) + 1; col++) {
      const x = col * brickW + offset;
      const y = row * brickH;
      const tone = hash01(row * 53 + col * 19);
      const shade = Math.floor(224 + tone * 24);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
      ctx.fillRect(x + mortar / 2, y + mortar / 2, brickW - mortar, brickH - mortar);

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x + mortar / 2, y + mortar / 2, brickW - mortar, 3);
      ctx.fillStyle = 'rgba(15,23,42,0.12)';
      ctx.fillRect(x + mortar / 2, y + brickH - mortar / 2 - 3, brickW - mortar, 3);
    }
  }

  ctx.strokeStyle = 'rgba(71,85,105,0.18)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    const sx = hash01(i * 11.3) * c.width;
    const sy = hash01(i * 29.7) * c.height;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (hash01(i * 3.1) - 0.5) * 40, sy + hash01(i * 7.4) * 36);
    ctx.lineTo(sx + (hash01(i * 9.2) - 0.5) * 55, sy + hash01(i * 13.8) * 65);
    ctx.stroke();
  }

  const grime = ctx.createLinearGradient(0, c.height - 95, 0, c.height);
  grime.addColorStop(0, 'rgba(15,23,42,0)');
  grime.addColorStop(1, 'rgba(15,23,42,0.34)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, c.height - 95, c.width, 95);

  cachedWallCanvas = c;
  return c;
}

function getGraffitiMuralCanvas(tagImg: HTMLImageElement | null): HTMLCanvasElement {
  if (cachedMuralCanvas && cachedMuralImgRef === (tagImg ?? null)) {
    return cachedMuralCanvas;
  }
  const c = document.createElement('canvas');
  c.width = 760;
  c.height = 380;
  const ctx = c.getContext('2d')!;

  if (tagImg && tagImg.complete && tagImg.naturalWidth > 0) {
    const tmp = extractTagStrokesCanvas(tagImg, c.width, c.height, [10, 11, 14]);

    // Subtle soft spray-paint overspray halo behind strokes
    ctx.save();
    ctx.shadowColor = 'rgba(9, 9, 11, 0.45)';
    ctx.shadowBlur = 7;
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();

    // Crisp main black sprayed strokes
    ctx.drawImage(tmp, 0, 0);

    // Authentic subtle spray splatter dots around the tag
    for (let i = 0; i < 42; i++) {
      const px = 85 + hash01(i * 4.7) * 590;
      const py = 45 + hash01(i * 9.3) * 285;
      const r = 1.2 + hash01(i * 15.1) * 3.4;
      ctx.fillStyle = '#09090B';
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2 + 10);
    ctx.font = '900 120px "Bricolage Grotesque", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09090B';
    ctx.fillText('BONE', 0, 0);
    ctx.restore();
  }

  // Wet black paint drips under the strokes
  [185, 295, 445, 580].forEach((dx, i) => {
    const h = 22 + hash01(i * 6.2) * 34;
    ctx.fillStyle = '#09090B';
    ctx.beginPath();
    ctx.roundRect(dx, 240 + (i === 0 ? 55 : 0), 6, h, 3);
    ctx.fill();
  });

  cachedMuralCanvas = c;
  cachedMuralImgRef = tagImg ?? null;
  return c;
}

function drawSilverSprayCan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale = 1,
  paintTipColor = '#18181B'
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const grad = ctx.createLinearGradient(-13, 0, 13, 0);
  grad.addColorStop(0, '#64748B');
  grad.addColorStop(0.35, '#F8FAFC');
  grad.addColorStop(0.75, '#94A3B8');
  grad.addColorStop(1, '#334155');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#09090B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-13, -24, 26, 48, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.roundRect(-14, 20, 28, 6, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(-13, -22);
  ctx.quadraticCurveTo(0, -35, 13, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = paintTipColor;
  ctx.fillRect(-10.5, -10, 21, 14);
  ctx.strokeStyle = '#09090B';
  ctx.lineWidth = 2;
  ctx.strokeRect(-10.5, -10, 21, 14);

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#09090B';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(-4.5, -39, 9, 10, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = paintTipColor;
  ctx.beginPath();
  ctx.arc(3, -34, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSmokingJoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  timeSec: number,
  inhaleIntensity: number // 0 = idle smolder, 1 = glowing bright during drag
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Rolled cone body (filter/tip at -26, lit cherry at +28)
  const paperGrad = ctx.createLinearGradient(0, -6, 0, 6);
  paperGrad.addColorStop(0, '#F5EFE6');
  paperGrad.addColorStop(0.6, '#E7DEC8');
  paperGrad.addColorStop(1, '#CBBFA6');

  ctx.fillStyle = paperGrad;
  ctx.strokeStyle = '#09090B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-26, -3.5);
  ctx.lineTo(24, -6.5);
  ctx.lineTo(26, 6.5);
  ctx.lineTo(-26, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cardboard filter tip lines on left end
  ctx.fillStyle = '#D6C4A3';
  ctx.fillRect(-25, -3, 11, 6);
  ctx.strokeStyle = 'rgba(9,9,11,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-14, -3.5);
  ctx.lineTo(-14, 3.5);
  ctx.stroke();

  // Ash & glowing ember tip
  ctx.fillStyle = '#3F3F46';
  ctx.beginPath();
  ctx.ellipse(25.5, 0, 4.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const pulse = 0.72 + 0.28 * Math.sin(timeSec * (inhaleIntensity > 0.2 ? 16 : 6));
  const glowStrength = clamp(0.45 + inhaleIntensity * 0.55) * pulse;

  // Ambient orange ember halo
  const emberHalo = ctx.createRadialGradient(27, 0, 1, 27, 0, 16 + inhaleIntensity * 22);
  emberHalo.addColorStop(0, `rgba(255, 237, 160, ${0.95 * glowStrength})`);
  emberHalo.addColorStop(0.35, `rgba(249, 115, 22, ${0.82 * glowStrength})`);
  emberHalo.addColorStop(0.75, `rgba(239, 68, 68, ${0.35 * glowStrength})`);
  emberHalo.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = emberHalo;
  ctx.beginPath();
  ctx.arc(27, 0, 18 + inhaleIntensity * 22, 0, Math.PI * 2);
  ctx.fill();

  // Hot ember core
  ctx.fillStyle = inhaleIntensity > 0.2 ? '#FDBA74' : '#EA580C';
  ctx.beginPath();
  ctx.arc(27, 0, 3.2 + inhaleIntensity * 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawJointWisps(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  timeSec: number,
  intensity = 1
): void {
  ctx.save();
  // Continuous curling smoke ribbons rising from the lit tip
  for (let s = 0; s < 14; s++) {
    const phase = (timeSec * 0.55 + hash01(s * 9.1)) % 1;
    const rise = phase * 115;
    const sway = Math.sin(phase * 7 + s * 1.3 + timeSec * 2.2) * (10 + phase * 18);
    const sx = tipX + sway;
    const sy = tipY - rise;
    const radius = 5 + phase * 22;
    const alpha = Math.sin(phase * Math.PI) * 0.26 * intensity;

    const grad = ctx.createRadialGradient(sx, sy, 1, sx, sy, radius);
    grad.addColorStop(0, `rgba(226, 232, 240, ${alpha})`);
    grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPocketLighterWithFlame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  timeSec: number,
  flameOn: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Lighter body
  ctx.fillStyle = '#E11D48';
  ctx.strokeStyle = '#09090B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-7, -11, 14, 22, 3);
  ctx.fill();
  ctx.stroke();

  // Metal wind guard
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.roundRect(-6.5, -18, 13, 8, 2);
  ctx.fill();
  ctx.stroke();

  if (flameOn) {
    const flicker = Math.sin(timeSec * 28) * 2.5;
    const h = 22 + Math.cos(timeSec * 19) * 3;

    const glow = ctx.createRadialGradient(0, -28, 2, 0, -28, 28);
    glow.addColorStop(0, 'rgba(253, 224, 71, 0.75)');
    glow.addColorStop(0.5, 'rgba(249, 115, 22, 0.32)');
    glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -28, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.moveTo(-6, -18);
    ctx.quadraticCurveTo(-8 + flicker * 0.4, -18 - h * 0.6, flicker, -18 - h);
    ctx.quadraticCurveTo(8 + flicker * 0.4, -18 - h * 0.6, 6, -18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.moveTo(-3, -18);
    ctx.quadraticCurveTo(flicker * 0.5, -18 - h * 0.45, flicker * 0.6, -18 - h * 0.68);
    ctx.quadraticCurveTo(3, -18 - h * 0.45, 3, -18);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawShankzz(
  ctx: CanvasRenderingContext2D,
  options: {
    x: number;
    y: number;
    scale: number;
    pose: 'spray' | 'shock' | 'smoke' | 'run';
    phase: number;
    armAngle: number;
    holdingCan: boolean;
    facing: 1 | -1;
    lighterOn?: boolean;
    inhaleIntensity?: number;
    jointInMouth?: boolean;
    capTagCanvas?: HTMLCanvasElement | null;
  }
): void {
  const {
    x,
    y,
    scale,
    pose,
    phase,
    armAngle,
    holdingCan,
    facing,
    lighterOn = false,
    inhaleIntensity = 0,
    jointInMouth = false,
    capTagCanvas = null,
  } = options;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ink = '#09090B';
  const hoodie = '#C8232C';
  const hoodieLight = '#E0343D';
  const hoodieDark = '#8E171D';
  const pants = '#22262E';
  const pantsDark = '#15181E';
  const skinLight = '#F6CEAA';
  const skinBase = '#E8B78B';
  const skinShade = '#D1996A';
  const shoeCream = '#F1EDE3';

  const crouchDrop = pose === 'spray' ? Math.sin(phase * 3.5) * 4 : pose === 'run' ? Math.abs(Math.sin(phase * 14)) * -10 : -8;
  const lean = pose === 'run' ? 0.22 : pose === 'shock' ? -0.09 : 0.05;

  // Keep unused capTagCanvas param compatible
  void capTagCanvas;

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 8, pose === 'run' ? 50 : 62, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, crouchDrop);
  ctx.rotate(lean);

  const runStride = pose === 'run' ? Math.sin(phase * 14) : 0;

  // Tapered ink drip matching image_4f691277.png
  const drawInkDrip = (dx: number, dy: number, len: number, width = 3.2) => {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(dx - width * 0.55, dy);
    ctx.lineTo(dx + width * 0.55, dy);
    ctx.lineTo(dx + width * 0.3, dy + len - width * 0.8);
    ctx.arc(dx, dy + len - width * 0.4, width * 0.72, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  };

  // Helper to draw cel-shaded cartoon hand with thumb
  const drawCartoonHand = (hx: number, hy: number, r: number, thumbAngle = -0.7) => {
    const handGrad = ctx.createRadialGradient(hx - r * 0.3, hy - r * 0.3, r * 0.15, hx, hy, r * 1.1);
    handGrad.addColorStop(0, skinLight);
    handGrad.addColorStop(0.7, skinBase);
    handGrad.addColorStop(1, skinShade);
    ctx.fillStyle = handGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Thumb bump & knuckle line
    ctx.beginPath();
    ctx.ellipse(hx + Math.cos(thumbAngle) * r * 0.72, hy + Math.sin(thumbAngle) * r * 0.72, r * 0.48, r * 0.32, thumbAngle, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(130, 74, 38, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(hx + 1, hy + 1, r * 0.42, 0.2, 1.8);
    ctx.stroke();
  };

  // Helper to draw cream-white Nike-style sneaker
  const drawCreamSneaker = (sx: number, sy: number, w: number, h: number) => {
    const shoeGrad = ctx.createLinearGradient(sx, sy, sx, sy + h);
    shoeGrad.addColorStop(0, '#F7F4EC');
    shoeGrad.addColorStop(0.75, shoeCream);
    shoeGrad.addColorStop(1, '#DCD6C8');
    ctx.fillStyle = shoeGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(sx, sy, w, h, 9);
    ctx.fill();
    ctx.stroke();

    // Toe cap & midsole
    ctx.fillStyle = '#D5CFC1';
    ctx.fillRect(sx + 3, sy + h - 7, w - 6, 4.5);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx + 2, sy + h - 7);
    ctx.lineTo(sx + w - 2, sy + h - 7);
    ctx.stroke();

    // Black swoosh on side
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(sx + 10, sy + h - 10);
    ctx.quadraticCurveTo(sx + w * 0.45, sy + h - 7, sx + w - 11, sy + h - 16);
    ctx.quadraticCurveTo(sx + w * 0.45, sy + h - 11, sx + 10, sy + h - 13);
    ctx.closePath();
    ctx.fill();

    // Crisp laces
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sx + w * 0.50, sy + 2);
    ctx.lineTo(sx + w * 0.63, sy + 5);
    ctx.moveTo(sx + w * 0.59, sy + 4.5);
    ctx.lineTo(sx + w * 0.72, sy + 7.5);
    ctx.moveTo(sx + w * 0.68, sy + 7);
    ctx.lineTo(sx + w * 0.80, sy + 10);
    ctx.stroke();
  };

  // Back leg (dark charcoal cargo pants + cream sneaker)
  ctx.save();
  if (pose === 'run') {
    ctx.translate(-6, -54);
    ctx.rotate(-runStride * 0.75);
    ctx.fillStyle = pantsDark;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-16, 0, 32, 46, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#272B34';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-14, 14, 14, 18, 3);
    ctx.fill();
    ctx.stroke();
    drawCreamSneaker(-16, 40, 46, 20);
  } else {
    ctx.fillStyle = pantsDark;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-24, -68);
    ctx.quadraticCurveTo(-48, -40, -36, -10);
    ctx.lineTo(-10, -10);
    ctx.quadraticCurveTo(-16, -42, -8, -65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#292E38';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-41, -46, 13, 18, 3);
    ctx.fill();
    ctx.stroke();
    drawCreamSneaker(-50, -16, 46, 22);
  }
  ctx.restore();

  // Front leg (dark charcoal cargo pants + cargo pocket + cream sneaker)
  ctx.save();
  if (pose === 'run') {
    ctx.translate(8, -54);
    ctx.rotate(runStride * 0.8);
    ctx.fillStyle = pants;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-17, 0, 34, 48, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2B303B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(2, 14, 15, 19, 3);
    ctx.fill();
    ctx.stroke();
    drawCreamSneaker(-14, 42, 48, 20);
  } else {
    const legGrad = ctx.createLinearGradient(-10, -68, 36, -12);
    legGrad.addColorStop(0, '#2C313C');
    legGrad.addColorStop(0.6, pants);
    legGrad.addColorStop(1, pantsDark);
    ctx.fillStyle = legGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(6, -68);
    ctx.quadraticCurveTo(38, -46, 32, -12);
    ctx.lineTo(4, -12);
    ctx.quadraticCurveTo(10, -40, -4, -64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2D333E';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(14, -48, 15, 20, 3);
    ctx.fill();
    ctx.stroke();
    // Pocket flap line
    ctx.beginPath();
    ctx.moveTo(14, -42);
    ctx.lineTo(29, -42);
    ctx.stroke();
    drawCreamSneaker(2, -18, 52, 24);
  }
  ctx.restore();

  // Red hoodie torso with rich cel-shading
  const torsoGrad = ctx.createLinearGradient(-34, -114, 38, -52);
  torsoGrad.addColorStop(0, hoodieLight);
  torsoGrad.addColorStop(0.55, hoodie);
  torsoGrad.addColorStop(1, hoodieDark);
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-34, -108);
  ctx.quadraticCurveTo(0, -118, 36, -104);
  ctx.quadraticCurveTo(44, -74, 33, -52);
  ctx.lineTo(-33, -52);
  ctx.quadraticCurveTo(-45, -78, -34, -108);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Kangaroo pocket & ribbed hem
  ctx.strokeStyle = 'rgba(9, 9, 11, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-21, -60);
  ctx.lineTo(-16, -73);
  ctx.lineTo(16, -73);
  ctx.lineTo(21, -60);
  ctx.stroke();

  ctx.fillStyle = hoodieDark;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-33, -60, 66, 9, 4);
  ctx.fill();
  ctx.stroke();

  // White chest graphic lettering peeking under the sling bag
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.font = 'italic 700 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Original', 9, -86);

  // Diagonal black crossbody strap & olive-green Nike sling bag across chest
  ctx.strokeStyle = '#1A1C21';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-24, -109);
  ctx.lineTo(28, -64);
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-27, -112);
  ctx.lineTo(25, -67);
  ctx.moveTo(-21, -106);
  ctx.lineTo(31, -61);
  ctx.stroke();

  // Olive green crossbody pouch with shading
  ctx.save();
  ctx.translate(10, -76);
  ctx.rotate(0.56);
  const bagGrad = ctx.createLinearGradient(0, -12, 0, 12);
  bagGrad.addColorStop(0, '#6F7848');
  bagGrad.addColorStop(0.6, '#5C643C');
  bagGrad.addColorStop(1, '#444B2B');
  ctx.fillStyle = bagGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-15, -4);
  ctx.lineTo(15, -4);
  ctx.stroke();
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.moveTo(-6, 3);
  ctx.quadraticCurveTo(2, 5, 9, 0);
  ctx.quadraticCurveTo(1, 2, -6, 1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Two white hoodie drawstrings hanging from collar
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-7, -106);
  ctx.lineTo(-9, -87);
  ctx.moveTo(9, -106);
  ctx.lineTo(10, -87);
  ctx.stroke();
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-7, -106);
  ctx.lineTo(-9, -87);
  ctx.moveTo(9, -106);
  ctx.lineTo(10, -87);
  ctx.stroke();

  // Signature tapered black ink drips from hoodie hem/cuffs
  drawInkDrip(-35, -53, 19, 3.2);
  drawInkDrip(-29, -53, 12, 2.6);
  drawInkDrip(33, -53, 21, 3.2);

  // Back arm (red sleeve + cel-shaded hand + lighter if smoking)
  ctx.save();
  if (pose === 'smoke') {
    ctx.translate(46, -98);
    ctx.rotate(-0.18);
    ctx.fillStyle = hoodie;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-10, -4, 34, 20, 9);
    ctx.fill();
    ctx.stroke();
    // Ribbed cuff
    ctx.fillStyle = hoodieDark;
    ctx.fillRect(18, -4, 6, 20);
    ctx.strokeRect(18, -4, 6, 20);
    drawCartoonHand(29, 6, 9.5, -0.8);
    if (lighterOn) {
      drawPocketLighterWithFlame(ctx, 30, -4, 0.18, phase, true);
    }
  } else {
    ctx.translate(-22, -98);
    const backArmRot = pose === 'run' ? runStride * 0.9 : pose === 'shock' ? -0.9 : -0.35;
    ctx.rotate(backArmRot);
    ctx.fillStyle = hoodie;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-12, 0, 24, 36, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hoodieDark;
    ctx.fillRect(-11, 29, 22, 7);
    ctx.strokeRect(-11, 29, 22, 7);
    drawCartoonHand(0, 41, 10, 0.5);
  }
  ctx.restore();

  // Head with Red Hood Up, Navy "WEST COAST" Beanie, Glasses & Short Beard
  ctx.save();
  const headX = pose === 'shock' ? -4 : 6;
  const headY = -126;
  ctx.translate(headX, headY);
  const headTurn = pose === 'shock' ? -0.14 : 0;
  ctx.rotate(headTurn);

  // Outer red hoodie hood pulled up around head with shading
  const hoodGrad = ctx.createRadialGradient(-8, -28, 8, 0, -10, 56);
  hoodGrad.addColorStop(0, hoodieLight);
  hoodGrad.addColorStop(0.6, hoodie);
  hoodGrad.addColorStop(1, hoodieDark);
  ctx.fillStyle = hoodGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-42, 16);
  ctx.quadraticCurveTo(-48, -48, 0, -56);
  ctx.quadraticCurveTo(46, -48, 40, 16);
  ctx.quadraticCurveTo(0, 30, -42, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tapered paint drips hanging from outer hood edges
  drawInkDrip(-40, 15, 18, 3.0);
  drawInkDrip(-35, 18, 10, 2.2);
  drawInkDrip(38, 14, 16, 3.0);

  // Dark inner hood shadow around face & beanie
  ctx.fillStyle = '#6E1318';
  ctx.beginPath();
  ctx.ellipse(0, -10, 35, 38, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ear & Face with warm cel-shading
  ctx.fillStyle = skinBase;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(-27, -2, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const faceGrad = ctx.createRadialGradient(-4, -12, 4, 2, -2, 34);
  faceGrad.addColorStop(0, skinLight);
  faceGrad.addColorStop(0.7, skinBase);
  faceGrad.addColorStop(1, skinShade);
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(2, -4, 30, 31, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Short dark-brown beard & jawline stubble
  ctx.fillStyle = 'rgba(56, 34, 22, 0.58)';
  ctx.beginPath();
  ctx.moveTo(-25, 2);
  ctx.quadraticCurveTo(-24, 27, 4, 27);
  ctx.quadraticCurveTo(29, 25, 29, 0);
  ctx.quadraticCurveTo(22, 12, 4, 12);
  ctx.quadraticCurveTo(-17, 12, -25, 2);
  ctx.closePath();
  ctx.fill();

  // Mustache stubble above mouth
  ctx.strokeStyle = '#3B2316';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-8, 10);
  ctx.quadraticCurveTo(4, 7, 16, 10);
  ctx.stroke();

  // Mouth (clearly positioned at y = 14 -> world y = -112, below glasses!)
  const hasJointInMouth = pose === 'smoke' || jointInMouth;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  if (hasJointInMouth) {
    ctx.fillStyle = '#271710';
    ctx.beginPath();
    ctx.ellipse(12, 15, 4.5, 3.2, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-3, 15);
    ctx.quadraticCurveTo(7, 17, 16, 13);
    ctx.stroke();
  }

  // Warm brown cartoon eyes
  const lookBack = pose === 'shock';
  const eyeOffsetX = lookBack ? -2 : 5;
  const eyeRadiusY = lookBack ? 9 : 6.8;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(eyeOffsetX - 10, -10, 7.5, eyeRadiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(eyeOffsetX + 12, -10, 7.5, eyeRadiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const pupilShift = lookBack ? -2.2 : 2.0;
  ctx.fillStyle = '#4A2C1A';
  ctx.beginPath();
  ctx.arc(eyeOffsetX - 10 + pupilShift, -10, lookBack ? 4.2 : 4.8, 0, Math.PI * 2);
  ctx.arc(eyeOffsetX + 12 + pupilShift, -10, lookBack ? 4.2 : 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(eyeOffsetX - 10 + pupilShift, -10, 2.4, 0, Math.PI * 2);
  ctx.arc(eyeOffsetX + 12 + pupilShift, -10, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(eyeOffsetX - 11.5 + pupilShift, -12, 1.7, 0, Math.PI * 2);
  ctx.arc(eyeOffsetX + 10.5 + pupilShift, -12, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Nose with subtle bridge highlight
  ctx.strokeStyle = '#B87E4E';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(eyeOffsetX + 1, -7);
  ctx.quadraticCurveTo(eyeOffsetX + 4, 2, eyeOffsetX, 4);
  ctx.stroke();

  // Thin dark-framed glasses (Brille) with subtle glass sheen
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(eyeOffsetX - 20, -18, 19, 16, 4.5);
  ctx.roundRect(eyeOffsetX + 3, -18, 19, 16, 4.5);
  ctx.moveTo(eyeOffsetX - 1, -11);
  ctx.lineTo(eyeOffsetX + 3, -11);
  ctx.moveTo(eyeOffsetX - 20, -12);
  ctx.lineTo(-27, -9);
  ctx.stroke();

  // Eyebrows
  ctx.strokeStyle = '#2B1B12';
  ctx.lineWidth = 4.2;
  if (lookBack) {
    ctx.beginPath();
    ctx.moveTo(eyeOffsetX - 18, -23);
    ctx.quadraticCurveTo(eyeOffsetX - 10, -28, eyeOffsetX - 3, -22);
    ctx.moveTo(eyeOffsetX + 4, -22);
    ctx.quadraticCurveTo(eyeOffsetX + 12, -28, eyeOffsetX + 20, -23);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(eyeOffsetX - 18, -21);
    ctx.quadraticCurveTo(eyeOffsetX - 10, -24, eyeOffsetX - 2, -20);
    ctx.moveTo(eyeOffsetX + 4, -20);
    ctx.quadraticCurveTo(eyeOffsetX + 12, -24, eyeOffsetX + 20, -21);
    ctx.stroke();
  }

  // Dark navy ribbed beanie tucked under the red hood
  ctx.save();
  ctx.translate(0, pose === 'shock' ? -3 : 0);
  const beanieGrad = ctx.createLinearGradient(-30, -49, 30, -18);
  beanieGrad.addColorStop(0, '#263450');
  beanieGrad.addColorStop(1, '#161F33');
  ctx.fillStyle = beanieGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-32, -18);
  ctx.quadraticCurveTo(-30, -50, 2, -49);
  ctx.quadraticCurveTo(32, -48, 32, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Folded ribbed cuff of the navy beanie (NO white border!)
  ctx.fillStyle = '#24314B';
  ctx.beginPath();
  ctx.roundRect(-33, -31, 66, 14, 6);
  ctx.fill();
  ctx.stroke();

  // Subtle vertical rib lines on beanie cuff
  ctx.strokeStyle = 'rgba(9, 9, 11, 0.42)';
  ctx.lineWidth = 1.6;
  [-24, -17, 19, 25].forEach((rx) => {
    ctx.beginPath();
    ctx.moveTo(rx, -29);
    ctx.lineTo(rx, -19);
    ctx.stroke();
  });

  // Tan "WEST COAST" rectangular patch on beanie cuff
  ctx.fillStyle = '#C99A6B';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-13, -34, 28, 16, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#18181B';
  ctx.font = '900 5.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WEST', 1, -27);
  ctx.fillText('COAST', 1, -21.5);

  ctx.restore();
  ctx.restore(); // end head

  if (pose === 'smoke') {
    // Front arm brings joint directly to MOUTH height (y = -110), well below glasses/eyes
    ctx.save();
    ctx.translate(18, -94);
    ctx.rotate(-0.34);
    ctx.fillStyle = hoodie;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-10, -10, 34, 22, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hoodieDark;
    ctx.fillRect(17, -9, 6, 20);
    ctx.strokeRect(17, -9, 6, 20);
    drawCartoonHand(29, 1, 10, -0.7);
    ctx.restore();

    // Lit joint held directly at the mouth (filter at x=20, y=-113; lit tip at x=68, y=-106)
    drawSmokingJoint(ctx, 44, -110, 0.14, 0.9, phase, inhaleIntensity);
  } else {
    ctx.save();
    ctx.translate(18, -96);
    const frontRot = pose === 'run' ? -runStride * 0.95 : armAngle;
    ctx.rotate(frontRot);
    ctx.fillStyle = hoodie;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-12, -4, 48, 24, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hoodieDark;
    ctx.fillRect(28, -3, 7, 22);
    ctx.strokeRect(28, -3, 7, 22);

    drawCartoonHand(41, 8, 10.5, -0.75);

    if (holdingCan) {
      drawSilverSprayCan(ctx, 49, 0, 0.25, 0.72, '#18181B');
    }
    ctx.restore();

    if (jointInMouth) {
      drawSmokingJoint(ctx, 41, -110, 0.14, 0.85, phase, 0.28);
    }
  }

  ctx.restore();
  ctx.restore();
}

function drawPoliceman(
  ctx: CanvasRenderingContext2D,
  options: {
    x: number;
    y: number;
    scale: number;
    pose: 'enter' | 'run' | 'halt';
    phase: number;
    flashlightAngle: number;
    flashlightOn: boolean;
    facing: 1 | -1;
  }
): void {
  const { x, y, scale, pose, phase, flashlightAngle, flashlightOn, facing } = options;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ink = '#09090B';
  const navy = '#1D2940';
  const navyLight = '#293A59';
  const navyDark = '#111929';
  const skinLight = '#F5CCAA';
  const skinBase = '#E4B287';
  const skinShade = '#C99065';

  const stride = pose === 'run' ? Math.sin(phase * 12) : pose === 'enter' ? Math.sin(phase * 5) * 0.35 : 0;
  const bob = pose === 'run' ? Math.abs(Math.sin(phase * 12)) * -8 : 0;

  const drawInkDrip = (dx: number, dy: number, len: number, width = 3.0) => {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(dx - width * 0.55, dy);
    ctx.lineTo(dx + width * 0.55, dy);
    ctx.lineTo(dx + width * 0.3, dy + len - width * 0.75);
    ctx.arc(dx, dy + len - width * 0.4, width * 0.7, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  };

  const drawCombatBoot = (bx: number, by: number, bw: number, bh: number) => {
    const bootGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    bootGrad.addColorStop(0, '#272930');
    bootGrad.addColorStop(0.7, '#15171C');
    bootGrad.addColorStop(1, '#0C0D10');
    ctx.fillStyle = bootGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    // Thick treaded sole
    ctx.fillStyle = '#09090B';
    ctx.fillRect(bx + 2, by + bh - 6, bw - 4, 5);
    // Bootlaces + highlight
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + bw * 0.45, by + 3);
    ctx.lineTo(bx + bw * 0.60, by + 6);
    ctx.moveTo(bx + bw * 0.56, by + 7);
    ctx.lineTo(bx + bw * 0.70, by + 10);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(bx + bw * 0.78, by + bh * 0.46, 5, 2.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 52, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(pose === 'run' ? 0.14 : pose === 'halt' ? -0.06 : 0.03);

  // Back leg (cargo uniform pants + combat boot)
  ctx.save();
  ctx.translate(-8, -60);
  ctx.rotate(-stride * 0.65);
  ctx.fillStyle = navyDark;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-15, 0, 30, 50, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#182438';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-13, 14, 13, 17, 3);
  ctx.fill();
  ctx.stroke();
  drawCombatBoot(-15, 44, 42, 20);
  ctx.restore();

  // Front leg (cargo uniform pants + pocket + combat boot)
  ctx.save();
  ctx.translate(9, -60);
  ctx.rotate(stride * 0.7);
  const legGrad = ctx.createLinearGradient(-15, 0, 15, 50);
  legGrad.addColorStop(0, navyLight);
  legGrad.addColorStop(0.55, navy);
  legGrad.addColorStop(1, navyDark);
  ctx.fillStyle = legGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-16, 0, 32, 51, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#253552';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(1, 14, 14, 18, 3);
  ctx.fill();
  ctx.stroke();
  drawCombatBoot(-14, 45, 44, 20);
  ctx.restore();

  // Back arm (hidden slightly behind torso)
  ctx.save();
  ctx.translate(-22, -108);
  ctx.rotate(pose === 'run' ? stride * 0.75 : -0.25);
  ctx.fillStyle = navyDark;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-11, 0, 22, 34, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#181A20';
  ctx.beginPath();
  ctx.arc(0, 37, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Cel-shaded uniform jacket torso
  const torsoGrad = ctx.createLinearGradient(-32, -118, 34, -52);
  torsoGrad.addColorStop(0, navyLight);
  torsoGrad.addColorStop(0.55, navy);
  torsoGrad.addColorStop(1, navyDark);
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-31, -112);
  ctx.quadraticCurveTo(0, -121, 33, -108);
  ctx.quadraticCurveTo(40, -78, 31, -54);
  ctx.lineTo(-31, -54);
  ctx.quadraticCurveTo(-40, -80, -31, -112);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Center zipper seam, chest pockets & collar
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(4, -114);
  ctx.lineTo(4, -66);
  ctx.stroke();

  ctx.fillStyle = '#243554';
  ctx.beginPath();
  ctx.roundRect(-22, -98, 17, 18, 3);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-22, -92);
  ctx.lineTo(-5, -92);
  ctx.stroke();

  // Gold police shield badge on chest
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(18, -103);
  ctx.lineTo(25, -99);
  ctx.lineTo(23, -89);
  ctx.lineTo(18, -86);
  ctx.lineTo(13, -89);
  ctx.lineTo(11, -99);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tactical duty belt with metallic silver buckle & pouch
  ctx.fillStyle = '#14161B';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-33, -67, 66, 12, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-3, -66, 13, 10);
  ctx.strokeRect(-3, -66, 13, 10);
  ctx.fillStyle = '#27272A';
  ctx.fillRect(-26, -68, 12, 14);
  ctx.strokeRect(-26, -68, 12, 14);

  // Signature tapered black ink drips on jacket hem (same cartoon style as image_4f691277.png)
  drawInkDrip(-32, -54, 17, 3.0);
  drawInkDrip(30, -54, 19, 3.0);

  // Expressive oversized cartoon head matching image_4f691277.png proportions & quality
  ctx.save();
  ctx.translate(4, -142);

  // Ear
  ctx.fillStyle = skinBase;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(-26, 2, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cel-shaded face
  const faceGrad = ctx.createRadialGradient(-4, -8, 4, 2, 2, 34);
  faceGrad.addColorStop(0, skinLight);
  faceGrad.addColorStop(0.7, skinBase);
  faceGrad.addColorStop(1, skinShade);
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(2, 0, 29, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle stubble & determined mouth
  ctx.fillStyle = 'rgba(65, 44, 30, 0.32)';
  ctx.beginPath();
  ctx.moveTo(-22, 8);
  ctx.quadraticCurveTo(-18, 28, 4, 28);
  ctx.quadraticCurveTo(26, 26, 28, 6);
  ctx.quadraticCurveTo(18, 15, 4, 15);
  ctx.quadraticCurveTo(-12, 15, -22, 8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#3B2316';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 11);
  ctx.quadraticCurveTo(10, 9, 19, 11);
  ctx.stroke();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(2, 17);
  ctx.quadraticCurveTo(10, 15, 18, 17);
  ctx.stroke();

  // Large expressive cartoon eyes with iris + pupil + specular dot
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(1, -6, 6.8, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(19, -6, 6.8, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3B4252';
  ctx.beginPath();
  ctx.arc(3, -6, 4.1, 0, Math.PI * 2);
  ctx.arc(21, -6, 4.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(3.5, -6, 2.2, 0, Math.PI * 2);
  ctx.arc(21.5, -6, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(1.8, -8, 1.5, 0, Math.PI * 2);
  ctx.arc(19.8, -8, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Nose
  ctx.strokeStyle = '#B57B4E';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(10, -4);
  ctx.quadraticCurveTo(14, 4, 9, 6);
  ctx.stroke();

  // Heavy stern eyebrows
  ctx.strokeStyle = '#271A12';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-6, -15);
  ctx.lineTo(7, -13);
  ctx.moveTo(13, -13);
  ctx.lineTo(25, -16);
  ctx.stroke();

  // Sculpted peaked police cap (Polizeimütze) with shading & gold crest
  const capGrad = ctx.createLinearGradient(-28, -42, 28, -14);
  capGrad.addColorStop(0, navyLight);
  capGrad.addColorStop(1, navyDark);
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(-29, -14);
  ctx.lineTo(-27, -38);
  ctx.quadraticCurveTo(4, -47, 32, -33);
  ctx.lineTo(28, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cap band & shiny black visor
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-29, -20, 58, 8, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#09090B';
  ctx.beginPath();
  ctx.moveTo(4, -14);
  ctx.quadraticCurveTo(30, -16, 40, -6);
  ctx.lineTo(12, -7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Visor highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(14, -12);
  ctx.quadraticCurveTo(25, -12, 33, -8);
  ctx.stroke();

  // Gold police crest emblem on cap
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(10, -28, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ink drip from back of cap
  drawInkDrip(-28, -13, 12, 2.5);
  ctx.restore();

  // Front arm holding knurled heavy flashlight
  ctx.save();
  ctx.translate(10, -104);
  ctx.rotate(flashlightAngle);
  ctx.fillStyle = navy;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-10, -10, 44, 21, 9.5);
  ctx.fill();
  ctx.stroke();

  // Sleeve cuff + tactical gloved hand
  ctx.fillStyle = navyDark;
  ctx.fillRect(26, -9, 7, 19);
  ctx.strokeRect(26, -9, 7, 19);

  ctx.fillStyle = '#1F2128';
  ctx.beginPath();
  ctx.arc(38, 1, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Knurled tactical flashlight body & lens bezel
  const flashGrad = ctx.createLinearGradient(34, -8, 34, 8);
  flashGrad.addColorStop(0, '#64748B');
  flashGrad.addColorStop(0.5, '#475569');
  flashGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = flashGrad;
  ctx.beginPath();
  ctx.roundRect(34, -7, 26, 14, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(58, -5, 3, 10);

  if (flashlightOn) {
    const beamGrad = ctx.createLinearGradient(58, 0, 560, 0);
    beamGrad.addColorStop(0, 'rgba(255, 248, 214, 0.55)');
    beamGrad.addColorStop(0.45, 'rgba(255, 244, 198, 0.22)');
    beamGrad.addColorStop(1, 'rgba(255, 244, 198, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(58, -5);
    ctx.lineTo(560, -125);
    ctx.lineTo(560, 125);
    ctx.lineTo(58, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

function drawAlleyEnvironment(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  wallCanvas: HTMLCanvasElement,
  muralCanvas: HTMLCanvasElement,
  cameraZoom: number,
  cameraPanX: number,
  cameraPanY: number
): void {
  const w = CANVAS_WIDTH;
  const h = CANVAS_HEIGHT;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#050811');
  sky.addColorStop(0.55, '#0B1120');
  sky.addColorStop(1, '#090D16');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2 + cameraPanX, h / 2 + cameraPanY);
  ctx.scale(cameraZoom, cameraZoom);
  ctx.translate(-w / 2, -h / 2);

  ctx.fillStyle = '#0B0F1A';
  ctx.fillRect(1020, 40, 320, 540);
  ctx.fillStyle = 'rgba(242, 183, 5, 0.16)';
  ctx.fillRect(1140, 120, 32, 46);
  ctx.fillRect(1190, 120, 32, 46);

  ctx.save();
  ctx.beginPath();
  ctx.rect(-120, 60, 1160, 485);
  ctx.clip();
  ctx.drawImage(wallCanvas, -120, 60, 1180, 485);

  const sprayProgress = clamp((timeSec - 2.6) / 3.7);
  if (sprayProgress > 0) {
    ctx.save();
    const revealW = 760 * easeInOutCubic(sprayProgress);
    ctx.beginPath();
    ctx.rect(145, 115, revealW, 380);
    ctx.clip();
    ctx.globalAlpha = 0.94;
    ctx.drawImage(muralCanvas, 145, 115, 760, 380);
    ctx.restore();
  }

  const wallNight = ctx.createLinearGradient(0, 60, 0, 545);
  wallNight.addColorStop(0, 'rgba(6, 10, 20, 0.58)');
  wallNight.addColorStop(0.5, 'rgba(10, 15, 28, 0.28)');
  wallNight.addColorStop(1, 'rgba(6, 10, 20, 0.54)');
  ctx.fillStyle = wallNight;
  ctx.fillRect(-120, 60, 1160, 485);
  ctx.restore();

  ctx.fillStyle = '#1E2430';
  ctx.fillRect(-120, 50, 1168, 16);
  ctx.fillStyle = '#0F131C';
  ctx.fillRect(1036, 50, 16, 495);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(28, -40, 12, 160);
  ctx.beginPath();
  ctx.moveTo(34, 18);
  ctx.quadraticCurveTo(130, 8, 220, 32);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#334155';
  ctx.stroke();

  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.ellipse(216, 36, 16, 7, 0.1, 0, Math.PI * 2);
  ctx.fill();

  const lampCone = ctx.createRadialGradient(216, 40, 12, 260, 340, 440);
  lampCone.addColorStop(0, 'rgba(242, 183, 5, 0.36)');
  lampCone.addColorStop(0.45, 'rgba(242, 183, 5, 0.12)');
  lampCone.addColorStop(1, 'rgba(242, 183, 5, 0)');
  ctx.fillStyle = lampCone;
  ctx.beginPath();
  ctx.moveTo(195, 36);
  ctx.lineTo(660, 580);
  ctx.lineTo(-40, 580);
  ctx.closePath();
  ctx.fill();

  const groundGrad = ctx.createLinearGradient(0, 540, 0, h + 100);
  groundGrad.addColorStop(0, '#161A23');
  groundGrad.addColorStop(0.35, '#0F1219');
  groundGrad.addColorStop(1, '#080A0F');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(-140, 542, w + 320, 260);

  ctx.fillStyle = '#272D3B';
  ctx.fillRect(-140, 540, w + 320, 7);

  ctx.fillStyle = 'rgba(242, 183, 5, 0.08)';
  ctx.beginPath();
  ctx.ellipse(380, 625, 160, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  if (timeSec >= 6.5 && timeSec <= 11.2) {
    const pulse = Math.sin(timeSec * 13);
    const isRed = pulse > 0;
    const intensity = Math.abs(pulse) * clamp((timeSec - 6.5) / 0.6);
    const strobe = ctx.createRadialGradient(1150, 390, 20, 960, 360, 640);
    strobe.addColorStop(
      0,
      isRed ? `rgba(239, 68, 68, ${0.42 * intensity})` : `rgba(59, 130, 246, ${0.42 * intensity})`
    );
    strobe.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = strobe;
    ctx.fillRect(-100, 0, w + 250, h + 100);

    ctx.fillStyle = isRed
      ? `rgba(239, 68, 68, ${0.14 * intensity})`
      : `rgba(59, 130, 246, ${0.14 * intensity})`;
    ctx.beginPath();
    ctx.ellipse(810, 620, 150, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSprayMist(ctx: CanvasRenderingContext2D, x: number, y: number, timeSec: number): void {
  ctx.save();
  const cone = ctx.createRadialGradient(x + 20, y - 6, 4, x + 55, y - 10, 68);
  cone.addColorStop(0, 'rgba(15, 23, 42, 0.72)');
  cone.addColorStop(0.55, 'rgba(30, 41, 59, 0.32)');
  cone.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.arc(x + 35, y - 8, 68, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 16; i++) {
    const life = ((timeSec * 4.5 + hash01(i * 7.1)) % 1);
    const px = x + 12 + life * 58 + (hash01(i * 3.9) - 0.5) * 26 * life;
    const py = y - 10 + (hash01(i * 11.2) - 0.5) * 34 * life - life * 14;
    const r = 2 + (1 - life) * 5;
    ctx.fillStyle = i % 5 === 0 ? '#CBD5E1' : '#09090B';
    ctx.globalAlpha = (1 - life) * 0.7;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShockBurst(ctx: CanvasRenderingContext2D, x: number, y: number, age: number): void {
  const s = easeOutBack(clamp(age / 0.25));
  const alpha = clamp(1 - (age - 0.8) / 0.5);
  if (alpha <= 0) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.globalAlpha = alpha;

  ctx.fillStyle = '#F2B705';
  ctx.strokeStyle = '#09090B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-7, -42, 14, 28, 5);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -4, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#F2B705';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  [-0.7, 0, 0.7].forEach((ang) => {
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(0, -68);
    ctx.stroke();
    ctx.restore();
  });

  ctx.restore();
}

function drawDustPuffs(ctx: CanvasRenderingContext2D, originX: number, originY: number, age: number): void {
  if (age < 0 || age > 1.2) return;
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const p = clamp((age - i * 0.08) / 0.55);
    if (p <= 0 || p >= 1) continue;
    const x = originX + p * (45 + i * 16);
    const y = originY - p * (14 + (i % 3) * 8);
    const r = 7 + p * 18;
    ctx.fillStyle = `rgba(226, 232, 240, ${(1 - p) * 0.38})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

let cachedMaskCanvas: HTMLCanvasElement | null = null;
function getFlashlightMask(
  w: number,
  h: number,
  bx: number,
  by: number,
  radius: number,
  timeSec: number
): HTMLCanvasElement {
  if (!cachedMaskCanvas) {
    cachedMaskCanvas = document.createElement('canvas');
    cachedMaskCanvas.width = w;
    cachedMaskCanvas.height = h;
  }
  const mctx = cachedMaskCanvas.getContext('2d')!;
  mctx.clearRect(0, 0, w, h);

  const grad = mctx.createRadialGradient(bx, by, radius * 0.22, bx, by, radius * 1.35);
  grad.addColorStop(0, 'rgba(255, 250, 224, 0.04)');
  grad.addColorStop(0.45, 'rgba(10, 14, 24, 0.18)');
  grad.addColorStop(0.78, 'rgba(5, 8, 16, 0.72)');
  grad.addColorStop(1, 'rgba(3, 5, 11, 0.92)');

  mctx.fillStyle = grad;
  mctx.fillRect(0, 0, w, h);

  const halo = mctx.createRadialGradient(bx, by, 10, bx, by, radius);
  halo.addColorStop(0, `rgba(255, 246, 200, ${0.14 + Math.sin(timeSec * 12) * 0.01})`);
  halo.addColorStop(1, 'rgba(255, 246, 200, 0)');
  mctx.fillStyle = halo;
  mctx.beginPath();
  mctx.arc(bx, by, radius, 0, Math.PI * 2);
  mctx.fill();

  return cachedMaskCanvas;
}

function drawFirstPersonCopHandWithJoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  holdingJoint: boolean,
  timeSec: number,
  inhaleIntensity: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ink = '#09090B';

  // Cel-shaded uniform sleeve with stitched cuff stripe & subtle comic ink drip
  const sleeveGrad = ctx.createLinearGradient(-42, 42, 50, 260);
  sleeveGrad.addColorStop(0, '#293A59');
  sleeveGrad.addColorStop(0.6, '#1D2940');
  sleeveGrad.addColorStop(1, '#111929');
  ctx.fillStyle = sleeveGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(-42, 42, 92, 220, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(-38, 60, 84, 10);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-38, 60, 84, 10);

  // Tapered ink drip accent on uniform cuff
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(-36, 44, 5, 16, 2.5);
  ctx.fill();

  // Cel-shaded black tactical glove palm / wrist
  const gloveGrad = ctx.createRadialGradient(-8, 6, 8, 2, 16, 56);
  gloveGrad.addColorStop(0, '#2E323D');
  gloveGrad.addColorStop(0.65, '#1B1D24');
  gloveGrad.addColorStop(1, '#101217');
  ctx.fillStyle = gloveGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.roundRect(-34, -24, 72, 78, 24);
  ctx.fill();
  ctx.stroke();

  // Knuckle pad highlight
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.roundRect(-22, 6, 44, 20, 8);
  ctx.fill();

  // Joint pinched between thumb and index finger
  if (holdingJoint) {
    drawSmokingJoint(ctx, -38, -28, -2.65, 2.25, timeSec, inhaleIntensity);
    const tipLocalX = -38 + Math.cos(-2.65) * 60;
    const tipLocalY = -28 + Math.sin(-2.65) * 60;
    ctx.save();
    ctx.translate(tipLocalX, tipLocalY);
    ctx.rotate(-angle);
    drawJointWisps(ctx, 0, 0, timeSec, 0.85);
    ctx.restore();
  }

  // Gloved fingers curled neatly with knuckle lines
  ctx.fillStyle = '#2A2D36';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.roundRect(-24, -10 + i * 19, 54, 18, 8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, -4 + i * 19);
    ctx.lineTo(6, -4 + i * 19);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
  }

  // Pinching index & thumb
  ctx.fillStyle = '#323642';
  ctx.beginPath();
  ctx.roundRect(-34, -30, 48, 17, 8);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(-14, -18, 42, 18, 9);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawDogPoop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  timeSec: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ink = '#09090B';

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 34, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bottom coil
  ctx.fillStyle = '#5C3A21';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, 6, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Middle coil
  ctx.fillStyle = '#6B4427';
  ctx.beginPath();
  ctx.ellipse(-1, -4, 21, 10, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top swirl tip
  ctx.fillStyle = '#784E2D';
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.quadraticCurveTo(-2, -26, 6, -24);
  ctx.quadraticCurveTo(14, -18, 12, -8);
  ctx.quadraticCurveTo(0, -4, -12, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle glossy highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-8, -5, 7, Math.PI * 1.1, Math.PI * 1.65);
  ctx.stroke();

  // Tiny wavy stink lines
  ctx.strokeStyle = 'rgba(163, 230, 53, 0.35)';
  ctx.lineWidth = 2;
  [-10, 8].forEach((sx, idx) => {
    const wave = Math.sin(timeSec * 3.5 + idx * 2) * 3;
    ctx.beginPath();
    ctx.moveTo(sx, -28);
    ctx.quadraticCurveTo(sx + wave, -36, sx - wave, -44);
    ctx.stroke();
  });

  ctx.restore();
}

function drawSyringe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ink = '#09090B';

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 6, 36, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Thin metallic needle extending right
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(44, 0);
  ctx.stroke();

  // Needle hub (orange-red)
  ctx.fillStyle = '#EF4444';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(16, -3.5, 8, 7, 1.5);
  ctx.fill();
  ctx.stroke();

  // Plunger rod extending left
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.rect(-34, -2, 16, 4);
  ctx.fill();
  ctx.stroke();
  // Thumb tab
  ctx.beginPath();
  ctx.roundRect(-37, -7, 4, 14, 1.5);
  ctx.fill();
  ctx.stroke();

  // Translucent plastic barrel
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.beginPath();
  ctx.roundRect(-18, -5.5, 34, 11, 2);
  ctx.fill();
  ctx.stroke();

  // Finger flange
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.roundRect(-20, -9, 4, 18, 1.5);
  ctx.fill();
  ctx.stroke();

  // Residue inside & measurement ticks
  ctx.fillStyle = 'rgba(163, 230, 53, 0.45)';
  ctx.fillRect(0, -3.5, 13, 7);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.3;
  [-11, -5, 1, 7].forEach((tx) => {
    ctx.beginPath();
    ctx.moveTo(tx, -5);
    ctx.lineTo(tx, -1);
    ctx.stroke();
  });

  ctx.restore();
}

function drawAlleyTrash(ctx: CanvasRenderingContext2D, floorTopY: number): void {
  const ink = '#09090B';

  // 1. Crushed red soda can (left-bottom)
  ctx.save();
  ctx.translate(415, floorTopY + 415);
  ctx.rotate(0.42);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 8, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#DC2626';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-22, -11);
  ctx.lineTo(-5, -14);
  ctx.lineTo(6, -8);
  ctx.lineTo(22, -12);
  ctx.lineTo(20, 11);
  ctx.lineTo(2, 13);
  ctx.lineTo(-10, 9);
  ctx.lineTo(-23, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(-23, -10, 4, 21);
  ctx.fillRect(19, -11, 4, 21);
  ctx.restore();

  // 2. Crumpled fast-food paper wrapper (right)
  ctx.save();
  ctx.translate(825, floorTopY + 345);
  ctx.rotate(-0.3);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(3, 10, 32, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#D6D3D1';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-26, -6);
  ctx.lineTo(-10, -22);
  ctx.lineTo(14, -18);
  ctx.lineTo(28, 2);
  ctx.lineTo(12, 18);
  ctx.lineTo(-16, 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Grease & crease lines
  ctx.strokeStyle = 'rgba(87,83,78,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.lineTo(4, 6);
  ctx.lineTo(18, -5);
  ctx.stroke();
  ctx.restore();

  // 3. Smashed takeaway cup & lid (top-right near curb)
  ctx.save();
  ctx.translate(770, floorTopY + 185);
  ctx.rotate(0.75);
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-16, -24);
  ctx.lineTo(16, -24);
  ctx.lineTo(11, 20);
  ctx.lineTo(-11, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(-13, -8, 26, 10);
  ctx.restore();

  // 4. Scattered cigarette butts & dark bottle cap
  [
    { x: 560, y: floorTopY + 255, r: 0.5 },
    { x: 705, y: floorTopY + 465, r: -0.9 },
    { x: 475, y: floorTopY + 495, r: 1.1 },
  ].forEach((b) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.r);
    ctx.fillStyle = '#E7E5E4';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.fillRect(-9, -2.5, 12, 5);
    ctx.strokeRect(-9, -2.5, 12, 5);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(3, -2.5, 7, 5);
    ctx.strokeRect(3, -2.5, 7, 5);
    ctx.restore();
  });
}

function drawExhaleFog(ctx: CanvasRenderingContext2D, timeSec: number): void {
  // Exhale starts at 22.0s -> fills the entire POV space smoothly
  const exhaleAge = timeSec - 22.0;
  if (exhaleAge <= 0) return;

  const progress = clamp(exhaleAge / 3.8);
  const density = easeOutCubic(progress);

  ctx.save();

  for (let i = 0; i < 30; i++) {
    const seed = i * 17.3;
    const delay = hash01(seed) * 0.45;
    const p = clamp((exhaleAge - delay) / 3.4);
    if (p <= 0) continue;

    const e = easeOutCubic(p);
    const spreadX = (hash01(seed + 1) - 0.5) * 1240 * e;
    const riseY = -80 - hash01(seed + 2) * 560 * e;
    const driftX = Math.sin(timeSec * 0.9 + seed) * 28 * e;
    const driftY = Math.cos(timeSec * 0.7 + seed) * 18 * e;

    const cx = CANVAS_WIDTH * 0.5 + spreadX + driftX;
    const cy = CANVAS_HEIGHT * 0.88 + riseY + driftY;
    const radius = lerp(45, 300 + hash01(seed + 3) * 165, e);

    const alpha = clamp(0.48 * (1 - p * 0.2) * density);
    const plume = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
    plume.addColorStop(0, `rgba(226, 232, 240, ${alpha})`);
    plume.addColorStop(0.55, `rgba(203, 213, 225, ${alpha * 0.58})`);
    plume.addColorStop(1, 'rgba(148, 163, 184, 0)');

    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const veilClear = timeSec >= 25.2 ? 1 - 0.72 * easeInOutCubic(clamp((timeSec - 25.2) / 1.4)) : 1;
  const veilAlpha = easeInOutCubic(clamp((exhaleAge - 0.6) / 3.0)) * 0.62 * veilClear;
  const veil = ctx.createRadialGradient(
    CANVAS_WIDTH * 0.5,
    CANVAS_HEIGHT * 0.52,
    80,
    CANVAS_WIDTH * 0.5,
    CANVAS_HEIGHT * 0.5,
    780
  );
  veil.addColorStop(0, `rgba(203, 213, 225, ${veilAlpha * 0.72})`);
  veil.addColorStop(0.6, `rgba(148, 163, 184, ${veilAlpha * 0.65})`);
  veil.addColorStop(1, `rgba(15, 23, 42, ${veilAlpha * 0.85})`);
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.restore();
}

function drawZone7CroppedContent(
  ctx: CanvasRenderingContext2D,
  zone7Img: HTMLImageElement | null,
  rectX: number,
  rectY: number,
  rectW: number,
  rectH: number,
  radius: number,
  expandProgress: number, // 0 = app icon tile, 0.35 = open inside phone, 1 = full 1280x720 screen
  timeSec: number,
  sweepProgress = 0
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rectX, rectY, rectW, rectH, radius);
  ctx.clip();

  // Seamless dark slate base matching image_6bc02c28.png's background tone
  const bg = ctx.createRadialGradient(
    rectX + rectW * 0.5,
    rectY + rectH * 0.5,
    Math.min(rectW, rectH) * 0.08,
    rectX + rectW * 0.5,
    rectY + rectH * 0.5,
    Math.max(rectW, rectH) * 0.75
  );
  bg.addColorStop(0, '#1D2433');
  bg.addColorStop(0.65, '#151B27');
  bg.addColorStop(1, '#0F141E');
  ctx.fillStyle = bg;
  ctx.fillRect(rectX, rectY, rectW, rectH);

  if (zone7Img && zone7Img.complete && zone7Img.naturalWidth > 0) {
    // Smoothly interpolate crop from squircle icon (0) -> full artwork (1) with zero hard snap
    const cropT = clamp(expandProgress);
    const sx = zone7Img.naturalWidth * lerp(0.105, 0.025, cropT);
    const sy = zone7Img.naturalHeight * lerp(0.135, 0.05, cropT);
    const sw = zone7Img.naturalWidth * lerp(0.79, 0.95, cropT);
    const sh = zone7Img.naturalHeight * lerp(0.71, 0.89, cropT);

    const imgAspect = sw / sh;
    // Cover-fit when icon/portrait phone screen, smoothly transitioning to height-fit on widescreen
    const coverW = Math.max(rectW, rectH * imgAspect);
    const coverH = coverW / imgAspect;
    const fitH = rectH;
    const fitW = Math.min(rectW, fitH * imgAspect);
    const fitFinalH = fitW / imgAspect;

    const wideBlend = clamp((rectW / rectH - 0.85) / 0.8);
    const drawW = lerp(coverW, fitW, wideBlend);
    const drawH = lerp(coverH, fitFinalH, wideBlend);
    const drawX = rectX + (rectW - drawW) / 2;
    const drawY = rectY + (rectH - drawH) / 2;

    ctx.drawImage(zone7Img, sx, sy, sw, sh, drawX, drawY, drawW, drawH);

    // Soft side-edge feather when wider than the image so dark slate merges seamlessly
    if (drawW < rectW - 2) {
      const feather = Math.min(54, drawW * 0.14);
      const leftFade = ctx.createLinearGradient(drawX, 0, drawX + feather, 0);
      leftFade.addColorStop(0, '#151B27');
      leftFade.addColorStop(1, 'rgba(21, 27, 39, 0)');
      ctx.fillStyle = leftFade;
      ctx.fillRect(drawX, drawY, feather, drawH);

      const rightFade = ctx.createLinearGradient(drawX + drawW - feather, 0, drawX + drawW, 0);
      rightFade.addColorStop(0, 'rgba(21, 27, 39, 0)');
      rightFade.addColorStop(1, '#151B27');
      ctx.fillStyle = rightFade;
      ctx.fillRect(drawX + drawW - feather, drawY, feather, drawH);
    }

    // Diagonal cyan/purple light sweep during app opening transition
    if (sweepProgress > 0 && sweepProgress < 1) {
      const sweepX = lerp(rectX - rectW * 0.4, rectX + rectW * 1.4, sweepProgress);
      const sweepGrad = ctx.createLinearGradient(sweepX - 70, rectY, sweepX + 70, rectY + rectH);
      sweepGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      sweepGrad.addColorStop(0.5, `rgba(56, 189, 248, ${Math.sin(sweepProgress * Math.PI) * 0.24})`);
      sweepGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = sweepGrad;
      ctx.fillRect(rectX, rectY, rectW, rectH);
    }

    // Subtle breathing neon cyan/purple ambient glow during fullscreen hold
    if (expandProgress > 0.55) {
      const glowStrength = clamp((expandProgress - 0.55) / 0.45);
      const pulse = (0.07 + 0.045 * Math.sin(timeSec * 2.8)) * glowStrength;
      const glow = ctx.createRadialGradient(
        rectX + rectW * 0.5,
        rectY + rectH * 0.48,
        60,
        rectX + rectW * 0.5,
        rectY + rectH * 0.48,
        540
      );
      glow.addColorStop(0, `rgba(56, 189, 248, ${pulse})`);
      glow.addColorStop(0.55, `rgba(168, 85, 247, ${pulse * 0.7})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(rectX, rectY, rectW, rectH);
    }
  } else {
    ctx.fillStyle = '#38BDF8';
    ctx.font = `900 ${Math.round(rectW * 0.22)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ZONE 7', rectX + rectW / 2, rectY + rectH / 2);
  }

  ctx.restore();
}

function drawSmartphoneAndZone7Finale(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  zone7Img: HTMLImageElement | null
): void {
  if (timeSec < 25.4) return;

  const phoneRiseT = easeOutCubic(clamp((timeSec - 25.4) / 1.15));
  const tapMoveT = easeInOutCubic(clamp((timeSec - 26.55) / 1.1));
  const tapPressP = timeSec >= 27.65 && timeSec <= 28.25
    ? Math.sin(clamp((timeSec - 27.65) / 0.6) * Math.PI)
    : 0;

  // Stage 1: App opens smoothly from icon -> inside the smartphone display (28.15s -> 29.0s)
  const appOpenT = easeOutBack(clamp((timeSec - 28.15) / 0.85));
  const appOpenClamped = clamp(appOpenT, 0, 1.04);
  // Stage 2: Open app screen zooms smoothly outward to fill full 1280x720 screen (29.0s -> 31.0s)
  const fullZoomT = easeInOutCubic(clamp((timeSec - 29.0) / 2.0));

  const phoneW = 286;
  const phoneH = 540;
  const phoneTilt = lerp(0.06, 0, phoneRiseT) * (1 - fullZoomT);

  const baseCenterX = CANVAS_WIDTH / 2;
  const baseCenterY = lerp(CANVAS_HEIGHT + 340, CANVAS_HEIGHT / 2 + 12, phoneRiseT);

  // Local phone coordinates around phone center (0, 0)
  const localScreenW = phoneW - 24;
  const localScreenH = phoneH - 24;
  const localScreenX = -localScreenW / 2;
  const localScreenY = -localScreenH / 2;

  const tileSize = 88;
  const colGap = 24;
  const rowGap = 40;
  const gridStartX = -(tileSize * 2 + colGap) / 2;
  const gridStartY = localScreenY + 106;

  const z7LocalX = gridStartX + tileSize + colGap;
  const z7LocalY = gridStartY + tileSize + rowGap;

  // Screen-space coordinates of the open app inside the phone before fullscreen push
  const appScreenX = baseCenterX + localScreenX;
  const appScreenY = baseCenterY + localScreenY;

  // 1. Draw Phone Chassis & Homescreen before Stage 2 fullscreen zoom starts
  if (fullZoomT <= 0.001) {
    ctx.save();
    ctx.translate(baseCenterX, baseCenterY);
    ctx.rotate(phoneTilt);

    // Gloved left police hand holding the bottom-left of the smartphone (cel-shaded cartoon style)
    ctx.save();
    const holdGrad = ctx.createLinearGradient(-phoneW / 2 - 38, 22, -phoneW / 2 + 160, phoneH / 2 + 160);
    holdGrad.addColorStop(0, '#2E323D');
    holdGrad.addColorStop(0.5, '#1D2028');
    holdGrad.addColorStop(1, '#101217');
    ctx.fillStyle = holdGrad;
    ctx.strokeStyle = '#09090B';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-phoneW / 2 - 38, 22, 52, 112, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(-phoneW / 2 - 28, 38, 18, 42, 8);
    ctx.fill();
    ctx.fillStyle = holdGrad;
    ctx.beginPath();
    ctx.roundRect(-phoneW / 2 - 22, phoneH / 2 - 36, 205, 250, 30);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Smartphone drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.beginPath();
    ctx.roundRect(-phoneW / 2 - 4, -phoneH / 2 + 12, phoneW + 8, phoneH + 10, 42);
    ctx.fill();

    // Smartphone titanium outer chassis
    ctx.fillStyle = '#14171F';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-phoneW / 2, -phoneH / 2, phoneW, phoneH, 40);
    ctx.fill();
    ctx.stroke();

    // Screen wallpaper clipped to phone display
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(localScreenX, localScreenY, localScreenW, localScreenH, 30);
    ctx.clip();

    const wallGrad = ctx.createLinearGradient(localScreenX, localScreenY, localScreenX, localScreenY + localScreenH);
    wallGrad.addColorStop(0, '#0B1222');
    wallGrad.addColorStop(0.5, '#111827');
    wallGrad.addColorStop(1, '#090D16');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(localScreenX, localScreenY, localScreenW, localScreenH);

    // Home screen icons subtly scale back & dim as the Zone 7 app launches (iOS-style zoom launch)
    const homeScale = 1 - 0.08 * clamp(appOpenT);
    const homeAlpha = 1 - clamp(appOpenT * 1.15);
    if (homeAlpha > 0.01) {
      ctx.save();
      ctx.scale(homeScale, homeScale);
      ctx.globalAlpha *= homeAlpha;

      const bokeh = ctx.createRadialGradient(50, -70, 10, 50, -70, 165);
      bokeh.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
      bokeh.addColorStop(0.5, 'rgba(139, 92, 246, 0.12)');
      bokeh.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bokeh;
      ctx.fillRect(localScreenX, localScreenY, localScreenW, localScreenH);

      // Status bar
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('03:44', localScreenX + 18, localScreenY + 24);
      ctx.textAlign = 'right';
      ctx.fillText('5G', localScreenX + localScreenW - 42, localScreenY + 24);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(localScreenX + localScreenW - 34, localScreenY + 15, 17, 9.5);
      ctx.fillRect(localScreenX + localScreenW - 32, localScreenY + 17, 11, 5.5);

      const drawAppLabel = (cx: number, y: number, label: string) => {
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 11.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, y);
      };

      // 1. Top-Left App: XNXX
      const ax1 = gridStartX;
      const ay1 = gridStartY;
      ctx.fillStyle = '#090D16';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(ax1, ay1, tileSize, tileSize, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px "Bricolage Grotesque", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('XN', ax1 + tileSize / 2 - 15, ay1 + 52);
      ctx.fillStyle = '#38BDF8';
      ctx.fillText('XX', ax1 + tileSize / 2 + 16, ay1 + 52);
      drawAppLabel(ax1 + tileSize / 2, ay1 + tileSize + 17, 'XNXX');

      // 2. Top-Right App: Brazzers
      const ax2 = gridStartX + tileSize + colGap;
      const ay2 = gridStartY;
      ctx.fillStyle = '#09090B';
      ctx.strokeStyle = '#27272A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(ax2, ay2, tileSize, tileSize, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 13.5px "Bricolage Grotesque", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BRAZZERS', ax2 + tileSize / 2, ay2 + 48);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(ax2 + 14, ay2 + 54, tileSize - 28, 3.5);
      drawAppLabel(ax2 + tileSize / 2, ay2 + tileSize + 17, 'Brazzers');

      // 3. Bottom-Left App: OnlyChat
      const ax3 = gridStartX;
      const ay3 = gridStartY + tileSize + rowGap;
      const ocGrad = ctx.createLinearGradient(ax3, ay3, ax3 + tileSize, ay3 + tileSize);
      ocGrad.addColorStop(0, '#00AFF0');
      ocGrad.addColorStop(1, '#0284C7');
      ctx.fillStyle = ocGrad;
      ctx.beginPath();
      ctx.roundRect(ax3, ay3, tileSize, tileSize, 20);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(ax3 + tileSize / 2, ay3 + 44, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ax3 + tileSize / 2 + 14, ay3 + 59, 4.5, 0, Math.PI * 2);
      ctx.fill();
      drawAppLabel(ax3 + tileSize / 2, ay3 + tileSize + 17, 'OnlyChat');

      // 4. Bottom-Right App: Zone 7 Icon (drawn on homescreen until appOpenT begins)
      const iconScale = 1 - 0.1 * tapPressP;
      const iconW = tileSize * iconScale;
      const iconH = tileSize * iconScale;
      const iconX = z7LocalX + (tileSize - iconW) / 2;
      const iconY = z7LocalY + (tileSize - iconH) / 2;
      if (timeSec < 28.15) {
        drawZone7CroppedContent(ctx, zone7Img, iconX, iconY, iconW, iconH, 20 * iconScale, 0, timeSec);
        ctx.strokeStyle = tapPressP > 0.1 ? 'rgba(56, 189, 248, 0.95)' : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(iconX, iconY, iconW, iconH, 20 * iconScale);
        ctx.stroke();
      }
      drawAppLabel(z7LocalX + tileSize / 2, z7LocalY + tileSize + 17, 'Bone_31');

      // Tap ripple ring on Zone 7 icon when pressed
      if (timeSec >= 27.7 && timeSec <= 28.45) {
        const rp = clamp((timeSec - 27.7) / 0.7);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - rp) * 0.95})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(z7LocalX + tileSize / 2, z7LocalY + tileSize / 2, 16 + rp * 46, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bottom Dock Bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.beginPath();
      ctx.roundRect(localScreenX + 20, localScreenY + localScreenH - 68, localScreenW - 40, 50, 18);
      ctx.fill();
      [0, 1, 2].forEach((idx) => {
        const bx = localScreenX + 50 + idx * 62;
        const by = localScreenY + localScreenH - 56;
        ctx.fillStyle = idx === 0 ? '#22C55E' : idx === 1 ? '#38BDF8' : '#A855F7';
        ctx.beginPath();
        ctx.roundRect(bx, by, 28, 28, 8);
        ctx.fill();
      });

      ctx.restore();
    }

    // Stage 1: App opens & expands inside the phone screen (28.15s -> 29.0s)
    if (timeSec >= 28.15) {
      const openX = lerp(z7LocalX, localScreenX, appOpenClamped);
      const openY = lerp(z7LocalY, localScreenY, appOpenClamped);
      const openW = lerp(tileSize, localScreenW, appOpenClamped);
      const openH = lerp(tileSize, localScreenH, appOpenClamped);
      const openR = lerp(20, 30, clamp(appOpenT));
      const sweep = clamp((timeSec - 28.35) / 0.75);

      drawZone7CroppedContent(
        ctx,
        zone7Img,
        openX,
        openY,
        openW,
        openH,
        openR,
        0.35 * clamp(appOpenT),
        timeSec,
        sweep
      );
    }

    // Dynamic Island notch on top of screen
    ctx.fillStyle = '#050608';
    ctx.beginPath();
    ctx.roundRect(-38, localScreenY + 9, 76, 20, 10);
    ctx.fill();

    ctx.restore(); // end screen clip

    // Gloved police right index finger reaching in & tapping Bone_31 (26.55s -> 28.8s)
    if (timeSec >= 26.55 && timeSec < 28.8) {
      const fingerExitT = clamp((timeSec - 28.2) / 0.45);
      const targetX = z7LocalX + tileSize * 0.55;
      const targetY = z7LocalY + tileSize * 0.58;
      const fx = lerp(380, targetX, tapMoveT) + fingerExitT * 180;
      const fy = lerp(340, targetY, tapMoveT) + tapPressP * 7 + fingerExitT * 160;

      ctx.save();
      ctx.globalAlpha = 1 - fingerExitT;
      ctx.translate(fx, fy);
      ctx.rotate(-0.46);

      const palmGrad = ctx.createLinearGradient(-22, 32, 66, 250);
      palmGrad.addColorStop(0, '#2A2E38');
      palmGrad.addColorStop(1, '#12141A');
      ctx.fillStyle = palmGrad;
      ctx.strokeStyle = '#09090B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-22, 32, 88, 225, 24);
      ctx.fill();
      ctx.stroke();

      const fingerGrad = ctx.createLinearGradient(-13, -13, 15, 55);
      fingerGrad.addColorStop(0, '#323744');
      fingerGrad.addColorStop(1, '#1B1E26');
      ctx.fillStyle = fingerGrad;
      ctx.beginPath();
      ctx.roundRect(-13, -13, 28, 70, 14);
      ctx.fill();
      ctx.stroke();

      // Knuckle crease & fingertip specular
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, 16);
      ctx.lineTo(9, 16);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, -4, 6.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  // Stage 2: Smoothly push open smartphone screen -> full 1280x720 screen (29.0s -> 31.0s), then 5s hold (31.0s -> 36.0s)
  if (fullZoomT > 0.001) {
    const curX = lerp(appScreenX, 0, fullZoomT);
    const curY = lerp(appScreenY, 0, fullZoomT);
    const curW = lerp(localScreenW, CANVAS_WIDTH, fullZoomT);
    const curH = lerp(localScreenH, CANVAS_HEIGHT, fullZoomT);
    const curRadius = lerp(30, 0, fullZoomT);
    const expandProgress = lerp(0.35, 1.0, fullZoomT);

    // Outer titanium bezel expands in lockstep around the screen until it passes off-screen
    if (fullZoomT < 0.92) {
      const bezelScale = curW / localScreenW;
      const bezelPad = 12 * bezelScale;
      const outerR = lerp(40 * bezelScale, 0, fullZoomT);
      ctx.save();
      ctx.globalAlpha = 1 - clamp((fullZoomT - 0.5) / 0.42);
      ctx.fillStyle = '#14171F';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.5 * bezelScale;
      ctx.beginPath();
      ctx.roundRect(curX - bezelPad, curY - bezelPad, curW + bezelPad * 2, curH + bezelPad * 2, outerR);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawZone7CroppedContent(ctx, zone7Img, curX, curY, curW, curH, curRadius, expandProgress, timeSec);

    if (fullZoomT < 0.45) {
      const notchScale = curW / localScreenW;
      ctx.save();
      ctx.globalAlpha = 1 - clamp(fullZoomT / 0.45);
      ctx.fillStyle = '#050608';
      ctx.beginPath();
      ctx.roundRect(
        curX + curW / 2 - 38 * notchScale,
        curY + 9 * notchScale,
        76 * notchScale,
        20 * notchScale,
        10 * notchScale
      );
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * Acts 5, 6 & 7: Policeman First-Person POV (11.4s -> 36.0s)
 * - 11.4s -> 12.0s: Brief wall view
 * - 12.0s -> 14.0s: Looks DOWN (sees dog poop, trash, syringes, untouched spray can & smoking joint)
 * - 14.0s -> 16.6s: Looks BACK UP at the BONE graffiti on the wall
 * - 16.6s -> 17.8s: Looks DOWN A SECOND TIME ("nochmal runter")
 * - 17.8s -> 19.5s: ONLY THEN reaches down & picks up the joint ("hebt ihn erst dann auf")
 * - 19.5s -> 22.0s: Lifts gaze back up to the graffiti & takes a drag
 * - 22.0s -> 25.5s: Exhales thick fog into the space; the graffiti blurs softly
 * - 25.5s -> 31.0s: Opens smartphone (XNXX, Brazzers, OnlyChat, Zone 7), taps Zone 7 -> zooms to full screen
 * - 31.0s -> 36.0s: Zone 7 photo fills the entire screen for 5 seconds
 */
function renderPolicemanPOV(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  wallCanvas: HTMLCanvasElement,
  muralCanvas: HTMLCanvasElement,
  zone7Img: HTMLImageElement | null
): void {
  const w = CANVAS_WIDTH;
  const h = CANVAS_HEIGHT;

  // Pitch: 1 = looking straight ahead at the graffiti wall, 0 = looking down at dirty alley asphalt
  let pitch = 1.0;
  if (timeSec >= 12.0 && timeSec < 13.3) {
    // 1. Looks DOWN first time ("guckt runter")
    pitch = 1 - easeInOutCubic((timeSec - 12.0) / 1.3);
  } else if (timeSec >= 13.3 && timeSec < 14.0) {
    pitch = 0.0;
  } else if (timeSec >= 14.0 && timeSec < 15.2) {
    // 2. Looks BACK UP at the graffiti ("wieder hoch")
    pitch = easeInOutCubic((timeSec - 14.0) / 1.2);
  } else if (timeSec >= 15.2 && timeSec < 16.6) {
    pitch = 1.0;
  } else if (timeSec >= 16.6 && timeSec < 17.8) {
    // 3. Looks DOWN A SECOND TIME ("und denn nochmal runter")
    pitch = 1 - easeInOutCubic((timeSec - 16.6) / 1.2);
  } else if (timeSec >= 17.8 && timeSec < 19.5) {
    // Stays looking down while picking up the joint ("und hebt ihn erst dann auf")
    pitch = 0.0;
  } else if (timeSec >= 19.5 && timeSec < 20.7) {
    // Lifts head back up to look at the graffiti while taking a drag
    pitch = easeInOutCubic((timeSec - 19.5) / 1.2);
  } else if (timeSec >= 25.0 && timeSec < 26.2) {
    // Tilts gaze down onto the dirty alley floor when pulling out and looking at his smartphone
    pitch = 1 - 0.92 * easeInOutCubic((timeSec - 25.0) / 1.2);
  } else if (timeSec >= 26.2) {
    pitch = 0.08;
  }

  // Blur increases as smoke fills the space (22.5s -> 25.0s), then softens to subtle depth-of-field behind the phone
  const blurIn = easeInOutCubic(clamp((timeSec - 22.5) / 2.5));
  const blurOut = timeSec >= 25.1 ? easeInOutCubic(clamp((timeSec - 25.1) / 1.4)) : 0;
  const blurPx = lerp(blurIn * 18, 2.5, blurOut);

  const swayX = Math.sin(timeSec * 1.9) * 5;
  const swayY = Math.cos(timeSec * 2.4) * 4;

  ctx.fillStyle = '#060912';
  ctx.fillRect(0, 0, w, h);

  const worldShiftY = lerp(620, 0, pitch);

  ctx.save();
  ctx.translate(swayX, swayY);

  if (blurPx > 0.15) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }

  // 1. Brick Wall + Graffiti Mural
  const wallTopY = 40 - worldShiftY;
  if (wallTopY + 620 > -40 && wallTopY < h + 40) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-60, wallTopY, w + 120, 620);
    ctx.clip();
    ctx.drawImage(wallCanvas, -60, wallTopY, w + 120, 620);
    ctx.drawImage(muralCanvas, 175, wallTopY + 108, 930, 465);

    const dripSlide = clamp((timeSec - 11.4) / 9.0) * 32;
    const dripXs = [382, 540, 685, 890];
    dripXs.forEach((dx, idx) => {
      const len = 18 + (idx % 3) * 14 + dripSlide * (0.7 + (idx % 2) * 0.45);
      ctx.fillStyle = '#09090B';
      ctx.beginPath();
      ctx.roundRect(dx, wallTopY + 392 + (idx === 0 ? 64 : 0), 8, len, 4);
      ctx.fill();
    });

    ctx.restore();

    ctx.fillStyle = '#181E2B';
    ctx.fillRect(-60, wallTopY - 18, w + 120, 22);
  }

  // 2. Filthy Wet Asphalt Ground (untouched spray can, dog poop, trash, syringes, and smoking joint in between)
  const floorTopY = 660 - worldShiftY;
  const jointPickedUp = timeSec >= 18.75;

  if (floorTopY < h + 80) {
    const floorGrad = ctx.createLinearGradient(0, floorTopY, 0, floorTopY + 820);
    floorGrad.addColorStop(0, '#1B202C');
    floorGrad.addColorStop(0.5, '#11151E');
    floorGrad.addColorStop(1, '#080A0F');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-60, floorTopY, w + 120, 860);

    ctx.fillStyle = '#2B3242';
    ctx.fillRect(-60, floorTopY - 6, w + 120, 14);

    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 42; i++) {
      const px = hash01(i * 5.3) * w;
      const py = floorTopY + 45 + hash01(i * 12.1) * 640;
      ctx.fillRect(px, py, 3 + hash01(i) * 8, 2);
    }

    // Untouched dropped silver spray can near the curb on the left
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.ellipse(335, floorTopY + 235, 48, 12, -0.25, 0, Math.PI * 2);
    ctx.fill();
    drawSilverSprayCan(ctx, 335, floorTopY + 214, -1.28, 1.55, '#18181B');

    // Trash scattered across the alley floor
    drawAlleyTrash(ctx, floorTopY);

    // Dog poop (Hundekacke) piles — clearly visible on both sides of the smartphone too
    drawDogPoop(ctx, 275, floorTopY + 465, 1.05, timeSec);
    drawDogPoop(ctx, 500, floorTopY + 320, 1.15, timeSec);
    drawDogPoop(ctx, 910, floorTopY + 245, 0.95, timeSec);

    // Used syringes (Spritzen) on the asphalt on left, center & right
    drawSyringe(ctx, 255, floorTopY + 355, 0.42, 1.4);
    drawSyringe(ctx, 555, floorTopY + 445, -0.35, 1.45);
    drawSyringe(ctx, 885, floorTopY + 425, 2.55, 1.4);

    // Steaming joint lying RIGHT IN BETWEEN the dog poop, trash & syringes!
    if (!jointPickedUp) {
      const jx = 645;
      const jy = floorTopY + 355;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(jx, jy + 10, 44, 8, -0.18, 0, Math.PI * 2);
      ctx.fill();

      drawSmokingJoint(ctx, jx, jy, -0.22, 1.95, timeSec, 0.14);
      drawJointWisps(ctx, jx + 50, jy - 12, timeSec, 1.25);
    }
  }

  ctx.filter = 'none';

  // 3. Flashlight Beam tracking downward -> upward -> downward -> upward -> wide phone floor view
  const phoneViewT = timeSec >= 25.0 ? easeInOutCubic(clamp((timeSec - 25.0) / 1.3)) : 0;
  const beamX = lerp(635, 645, pitch) + (timeSec >= 15.2 && timeSec < 16.6 ? Math.sin((timeSec - 15.2) * 2.2) * 85 : 0);
  const beamY = lerp(floorTopY + 345, 325, pitch);
  const beamRadius = lerp(lerp(355, 445, pitch), 590, phoneViewT);

  const maskCanvas = getFlashlightMask(w, h, beamX + swayX, beamY + swayY, beamRadius, timeSec);
  ctx.restore();
  ctx.drawImage(maskCanvas, 0, 0);

  const sirenFade = clamp(1 - (timeSec - 11.4) / 6.0);
  if (sirenFade > 0) {
    const strobePhase = Math.sin(timeSec * 8.5);
    const edgeTint = strobePhase > 0
      ? `rgba(239, 68, 68, ${0.08 * sirenFade * Math.abs(strobePhase)})`
      : `rgba(59, 130, 246, ${0.08 * sirenFade * Math.abs(strobePhase)})`;
    ctx.fillStyle = edgeTint;
    ctx.fillRect(0, 0, w, h);
  }

  // 4. First-Person Gloved Hand reaches down ONLY ON SECOND LOOK DOWN (17.8s -> 19.5s)
  if (timeSec >= 17.8 && timeSec < 25.9) {
    const reachT = easeOutCubic(clamp((timeSec - 17.8) / 0.95));
    const liftUpT = easeInOutCubic(clamp((timeSec - 18.75) / 1.45));
    const dragT = easeInOutCubic(clamp((timeSec - 20.5) / 0.75));
    const lowerAfterDragT = easeInOutCubic(clamp((timeSec - 22.0) / 1.1));

    const inhaleIntensity =
      timeSec >= 20.5 && timeSec <= 22.05
        ? Math.sin(clamp((timeSec - 20.5) / 1.55) * Math.PI)
        : 0;

    let handX: number;
    let handY: number;
    let handAngle: number;

    if (!jointPickedUp) {
      handX = lerp(1030, 675, reachT);
      handY = lerp(890, floorTopY + 372, reachT);
      handAngle = lerp(0.55, -0.15, reachT);
    } else if (timeSec < 20.5) {
      handX = lerp(675, 695, liftUpT);
      handY = lerp(floorTopY + 372, 620, liftUpT);
      handAngle = lerp(-0.15, -0.35, liftUpT);
    } else if (timeSec < 22.0) {
      handX = lerp(695, 650, dragT);
      handY = lerp(620, 560, dragT);
      handAngle = lerp(-0.35, -0.52, dragT);
    } else {
      handX = lerp(650, 740, lowerAfterDragT);
      handY = lerp(560, 665, lowerAfterDragT);
      handAngle = lerp(-0.52, -0.15, lowerAfterDragT);
    }

    ctx.save();
    ctx.translate(swayX * 1.3, swayY * 1.3);
    drawFirstPersonCopHandWithJoint(ctx, handX, handY, handAngle, jointPickedUp, timeSec, inhaleIntensity);
    ctx.restore();
  }

  // 5. Dense Exhaled Smoke Fog Filling the Space (22.0s+)
  drawExhaleFog(ctx, timeSec);

  // 6. Smartphone with XNXX, Brazzers, OnlyChat & Zone 7 -> 5s fullscreen finale (25.5s -> 36.0s)
  drawSmartphoneAndZone7Finale(ctx, timeSec, zone7Img);
}

export function renderAnimationFrame(
  ctx: CanvasRenderingContext2D,
  timeSecRaw: number,
  charImg: HTMLImageElement | null,
  zone7Img: HTMLImageElement | null = null
): void {
  const timeSec = clamp(timeSecRaw, 0, TOTAL_DURATION_SEC);
  const wallCanvas = getBrickWallCanvas();
  const muralCanvas = getGraffitiMuralCanvas(charImg);
  const capTagCanvas = getCapTagCanvas(charImg);

  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  if (timeSec < 11.4) {
    let cameraZoom = 1.0;
    let cameraPanX = 0;
    let cameraPanY = 0;

    if (timeSec < 2.4) {
      const t = easeInOutCubic(timeSec / 2.4);
      cameraZoom = lerp(1.08, 1.04, t);
      cameraPanX = lerp(90, 65, t);
      cameraPanY = lerp(8, 2, t);
    } else if (timeSec < 6.5) {
      const t = easeInOutCubic((timeSec - 2.4) / 4.1);
      cameraZoom = lerp(1.04, 1.12, t);
      cameraPanX = lerp(65, -20, t);
      cameraPanY = lerp(2, 12, t);
    } else if (timeSec < 8.1) {
      const t = easeInOutCubic((timeSec - 6.5) / 1.4);
      cameraZoom = lerp(1.12, 1.04, t);
      cameraPanX = lerp(-20, -35, t);
      cameraPanY = lerp(12, 4, t);
    } else {
      const t = easeInOutCubic((timeSec - 8.1) / 2.8);
      cameraZoom = lerp(1.04, 1.08, t);
      cameraPanX = lerp(-35, 20, t);
      cameraPanY = lerp(4, -14, t);
    }

    drawAlleyEnvironment(ctx, timeSec, wallCanvas, muralCanvas, cameraZoom, cameraPanX, cameraPanY);

    ctx.save();
    ctx.translate(CANVAS_WIDTH / 2 + cameraPanX, CANVAS_HEIGHT / 2 + cameraPanY);
    ctx.scale(cameraZoom, cameraZoom);
    ctx.translate(-CANVAS_WIDTH / 2, -CANVAS_HEIGHT / 2);

    // Subtle alley ground clutter visible in front of the wall
    drawDogPoop(ctx, 560, 598, 0.42, timeSec);
    drawSyringe(ctx, 620, 616, -0.3, 0.55);
    drawSyringe(ctx, 710, 588, 2.5, 0.52);

    const canDropStart = 7.75;
    const jointFallStart = 8.32;

    if (timeSec < 2.4) {
      // Act 1: Lights joint FIRST & takes a puff before starting to spray
      const lighterOn = timeSec >= 0.25 && timeSec < 1.45;
      const inhaleIntensity =
        timeSec >= 1.15 && timeSec <= 2.25
          ? Math.sin(clamp((timeSec - 1.15) / 1.1) * Math.PI)
          : 0;

      // Silver spray can rests on the ground right beside him before he starts spraying
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(256, 585, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawSilverSprayCan(ctx, 256, 564, 0.12, 0.85, '#18181B');

      drawShankzz(ctx, {
        x: 190,
        y: 552,
        scale: 1.08,
        pose: 'smoke',
        phase: timeSec,
        armAngle: -0.34,
        holdingCan: false,
        facing: 1,
        lighterOn,
        inhaleIntensity,
        capTagCanvas,
      });

      if (timeSec >= 1.45) {
        drawJointWisps(ctx, 217, 434, timeSec, 1.35);
      }
    } else if (timeSec < 6.5) {
      // Act 2: Sprays the BONE graffiti with the lit smoking joint in his mouth
      const sprayStroke = Math.sin(timeSec * 5.2);
      const sprayX = lerp(235, 560, clamp((timeSec - 2.4) / 3.9));
      const charX = sprayX - 45;
      const armAngle = -0.55 + sprayStroke * 0.25;

      drawShankzz(ctx, {
        x: charX,
        y: 552,
        scale: 1.08,
        pose: 'spray',
        phase: timeSec,
        armAngle,
        holdingCan: true,
        facing: 1,
        jointInMouth: true,
        capTagCanvas,
      });

      drawJointWisps(ctx, charX + 68, 436, timeSec, 0.9);

      if (timeSec >= 2.6 && timeSec <= 6.3) {
        drawSprayMist(ctx, sprayX + 18, 442 + sprayStroke * 18, timeSec);
      }
    } else if (timeSec < canDropStart) {
      // Act 3a: Sees police, shocked with lit joint still in mouth
      drawShankzz(ctx, {
        x: 515,
        y: 552,
        scale: 1.08,
        pose: 'shock',
        phase: timeSec,
        armAngle: -0.4,
        holdingCan: true,
        facing: 1,
        jointInMouth: true,
        capTagCanvas,
      });

      drawJointWisps(ctx, 568, 434, timeSec, 0.85);

      if (timeSec >= 6.6) {
        drawShockBurst(ctx, 510, 352, timeSec - 6.6);
      }
    } else if (timeSec < 8.1) {
      // Act 3b: Drops silver spray can while turning to flee
      const canAge = timeSec - canDropStart;
      const dropP = clamp(canAge / 0.35);
      const canX = lerp(565, 585, dropP);
      const canY = lerp(472, 578, dropP * dropP);
      const canAngle = lerp(0.25, -1.42, dropP);

      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(canX, 586, 20, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawSilverSprayCan(ctx, canX, canY, canAngle, 0.85, '#18181B');

      drawShankzz(ctx, {
        x: 515,
        y: 552,
        scale: 1.08,
        pose: 'shock',
        phase: timeSec,
        armAngle: -0.25,
        holdingCan: false,
        facing: 1,
        jointInMouth: true,
        capTagCanvas,
      });
      drawJointWisps(ctx, 568, 434, timeSec, 0.85);
    } else {
      // Act 4: Runs away left — AS he runs away, the lit joint falls out onto the alley ground
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(585, 586, 20, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawSilverSprayCan(ctx, 585, 578, -1.42, 0.85, '#18181B');

      const runT = clamp((timeSec - 8.1) / 1.95);
      const runnerX = lerp(515, -180, easeInOutCubic(runT));
      const stillHasJointInMouth = timeSec < jointFallStart;

      if (timeSec >= jointFallStart) {
        const jAge = timeSec - jointFallStart;
        const jT = clamp(jAge / 0.48);
        const jx = lerp(470, 648, jT);
        const jy = lerp(440, 602, jT * jT);
        const jAngle = lerp(0.14, 2.92, jT);
        drawSmokingJoint(ctx, jx, jy, jT < 1 ? jAngle : -0.22, 0.85, timeSec, 0.15);
        drawJointWisps(ctx, jx + 18, jy - 6, timeSec, 1.05);
      }

      if (runT < 1) {
        drawDustPuffs(ctx, 480, 560, timeSec - 8.1);
        drawShankzz(ctx, {
          x: runnerX,
          y: 554,
          scale: 1.08,
          pose: 'run',
          phase: timeSec,
          armAngle: 0,
          holdingCan: false,
          facing: -1,
          jointInMouth: stillHasJointInMouth,
          capTagCanvas,
        });
      }
    }

    if (timeSec >= 6.6) {
      let copX = 1140;
      let copPose: 'enter' | 'run' | 'halt' = 'enter';
      let flashAngle = 0.08;

      if (timeSec < 8.2) {
        const enterT = easeOutCubic(clamp((timeSec - 6.6) / 1.25));
        copX = lerp(1140, 960, enterT);
        copPose = 'enter';
        flashAngle = 0.06 + Math.sin(timeSec * 3) * 0.05;
      } else if (timeSec < 10.65) {
        const chaseT = easeInOutCubic(clamp((timeSec - 8.2) / 2.2));
        copX = lerp(960, 725, chaseT);
        copPose = 'run';
        flashAngle = 0.12;
      } else {
        const haltT = easeOutCubic(clamp((timeSec - 10.65) / 0.55));
        copX = lerp(725, 708, haltT);
        copPose = 'halt';
        flashAngle = lerp(0.12, -0.1, haltT);
      }

      drawPoliceman(ctx, {
        x: copX,
        y: 562,
        scale: 1.12,
        pose: copPose,
        phase: timeSec,
        flashlightAngle: flashAngle,
        flashlightOn: true,
        facing: -1,
      });
    }

    ctx.restore();
  } else {
    renderPolicemanPOV(ctx, timeSec, wallCanvas, muralCanvas, zone7Img);
  }

  if (timeSec >= 11.35 && timeSec <= 11.65) {
    const flash = 1 - Math.abs(timeSec - 11.5) / 0.15;
    if (flash > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${flash * 0.85})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
  }

  drawSequenceLoadingBar(ctx, timeSec);
}

const SEQUENCE_LOADING_STAGES = [
  'Lade skoolz_os',
  'Lade Ordner',
  'Baue Joint',
  'Lade Animation',
  'Halte Feuer an die Bong',
];

function drawSequenceLoadingBar(ctx: CanvasRenderingContext2D, timeSec: number): void {
  const progress = clamp(timeSec / TOTAL_DURATION_SEC);
  const stageIdx = Math.min(SEQUENCE_LOADING_STAGES.length - 1, Math.floor(progress * SEQUENCE_LOADING_STAGES.length));
  const stageLabel = SEQUENCE_LOADING_STAGES[stageIdx];
  const dotCount = Math.floor((timeSec * 3) % 4);
  const dots = '.'.repeat(dotCount);
  const pct = Math.round(progress * 100);

  const barW = 540;
  const barH = 38;
  const barX = (CANVAS_WIDTH - barW) / 2;
  const barY = CANVAS_HEIGHT - barH - 18;

  ctx.save();

  // Translucent frosted-glass pill-free bar across the entire sequence
  ctx.fillStyle = 'rgba(8, 12, 20, 0.36)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 9);
  ctx.fill();
  ctx.stroke();

  // Top label row: current stage in exact sequence + percentage
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.font = '600 12.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${stageLabel}${dots}`, barX + 14, barY + 13.5);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${pct}%`, barX + barW - 14, barY + 13.5);

  // Slim translucent progress track with 5-stage markers
  const trackX = barX + 14;
  const trackY = barY + 25;
  const trackW = barW - 28;
  const trackH = 5.5;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(trackX, trackY, trackW, trackH, 3);
  ctx.fill();

  const fillW = Math.max(trackH, trackW * progress);
  const fillGrad = ctx.createLinearGradient(trackX, trackY, trackX + trackW, trackY);
  fillGrad.addColorStop(0, 'rgba(56, 189, 248, 0.82)');
  fillGrad.addColorStop(0.55, 'rgba(99, 102, 241, 0.82)');
  fillGrad.addColorStop(1, 'rgba(168, 85, 247, 0.85)');

  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.roundRect(trackX, trackY, fillW, trackH, 3);
  ctx.fill();

  // Subtle tick dividers for the 5 steps
  ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
  for (let s = 1; s < SEQUENCE_LOADING_STAGES.length; s++) {
    const sx = trackX + (trackW * s) / SEQUENCE_LOADING_STAGES.length;
    ctx.fillRect(sx - 0.75, trackY, 1.5, trackH);
  }

  ctx.restore();
}
