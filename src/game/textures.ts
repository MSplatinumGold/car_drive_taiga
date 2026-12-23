import * as THREE from 'three';

export interface ProceduralTextureSet {
  size: number;
  snowAlbedo: THREE.CanvasTexture;
  snowNormal: THREE.CanvasTexture;
  snowRoughness: THREE.CanvasTexture;
  iceAlbedo: THREE.CanvasTexture;
  iceNormal: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  metalAlbedo: THREE.CanvasTexture;
  tireAlbedo: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  tireTrack: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  snowflake: THREE.CanvasTexture;
  puff: THREE.CanvasTexture;
  lightCone: THREE.CanvasTexture;
  speedGauge: THREE.CanvasTexture;
  rpmGauge: THREE.CanvasTexture;
  auxGauge: THREE.CanvasTexture;
  fuelGauge: THREE.CanvasTexture;
  tempGauge: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function pseudo(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (k: number) => ((k % freq) + freq) % freq;
  const h = (a: number, b: number) =>
    pseudo(wrap(a) * 57.0 + wrap(b) * 113.0 + seed * 19.37);
  const v00 = h(ix, iy);
  const v10 = h(ix + 1, iy);
  const v01 = h(ix, iy + 1);
  const v11 = h(ix + 1, iy + 1);
  return v00 + (v10 - v00) * sx + (v01 - v00) * sy + (v00 - v10 - v01 + v11) * sx * sy;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalFromHeight(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const sample = (x: number, y: number) =>
    height[((y % size) + size) % size * size + ((x % size) + size) % size];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function createSnowTextures(size: number, anisotropy: number) {
  const [albC, albCtx] = makeCanvas(size, size);
  const [rghC, rghCtx] = makeCanvas(size, size);
  const albImg = albCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Subtle wind-swept snow ripples (sastrugi)
      const n1 = tileableNoise(u, v, 4, 1);
      const n2 = tileableNoise(u + n1 * 0.08, v, 9, 2);
      const n3 = tileableNoise(u, v, 21, 3);
      const drift = 0.55 * n1 + 0.3 * n2 + 0.15 * n3;
      const grain = (pseudo(x * 13.7 + y * 91.3) - 0.5) * 0.06;
      const h = Math.max(0, Math.min(1, drift + grain));
      heights[y * size + x] = h;

      // Calibrated snow albedo (0.76..0.88 so ACES sunlight never clips flat white!)
      const idx = (y * size + x) * 4;
      const base = 196 + Math.round(h * 28);
      albImg.data[idx] = Math.min(228, base - 4);
      albImg.data[idx + 1] = Math.min(232, base);
      albImg.data[idx + 2] = Math.min(240, base + 8);
      albImg.data[idx + 3] = 255;

      const rough = Math.round(175 + (1 - h) * 65);
      rghImg.data[idx] = rough;
      rghImg.data[idx + 1] = rough;
      rghImg.data[idx + 2] = rough;
      rghImg.data[idx + 3] = 255;
    }
  }
  albCtx.putImageData(albImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);
  // Gentler normal strength prevents distant mip/specular shimmering as camera moves
  const normC = buildNormalFromHeight(heights, size, 2.35);

  return {
    snowAlbedo: finalizeTex(albC, true, anisotropy, 32),
    snowNormal: finalizeTex(normC, false, anisotropy, 32),
    snowRoughness: finalizeTex(rghC, false, anisotropy, 32),
  };
}

function createIceTextures(size: number, anisotropy: number) {
  const [albC, albCtx] = makeCanvas(size, size);
  const heights = new Float32Array(size * size);

  const grad = albCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#5a829c');
  grad.addColorStop(0.5, '#6e9bb8');
  grad.addColorStop(1, '#4f7690');
  albCtx.fillStyle = grad;
  albCtx.fillRect(0, 0, size, size);

  // Soft snow patches swept across the lake ice
  for (let i = 0; i < 42; i++) {
    const px = pseudo(i * 17.1) * size;
    const py = pseudo(i * 31.7) * size;
    const rad = size * (0.06 + pseudo(i * 7.3) * 0.14);
    const rg = albCtx.createRadialGradient(px, py, 0, px, py, rad);
    rg.addColorStop(0, 'rgba(205, 224, 240, 0.28)');
    rg.addColorStop(1, 'rgba(205, 224, 240, 0)');
    albCtx.fillStyle = rg;
    albCtx.beginPath();
    albCtx.arc(px, py, rad, 0, Math.PI * 2);
    albCtx.fill();
  }

  // Crisp fracture cracks
  albCtx.strokeStyle = 'rgba(225, 242, 255, 0.55)';
  albCtx.lineWidth = Math.max(1, size / 256);
  for (let i = 0; i < 18; i++) {
    let x = pseudo(i * 9.3 + 2) * size;
    let y = pseudo(i * 14.9 + 5) * size;
    let ang = pseudo(i * 22.1) * Math.PI * 2;
    albCtx.beginPath();
    albCtx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      ang += (pseudo(i * 100 + s * 13) - 0.5) * 0.9;
      x += Math.cos(ang) * (size * 0.08);
      y += Math.sin(ang) * (size * 0.08);
      albCtx.lineTo(x, y);
    }
    albCtx.stroke();
  }

  const data = albCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    heights[i] = data[i * 4] / 255;
  }
  const normC = buildNormalFromHeight(heights, size, 3.0);

  return {
    iceAlbedo: finalizeTex(albC, true, anisotropy, 6),
    iceNormal: finalizeTex(normC, false, anisotropy, 6),
  };
}

function createBarkTexture(size: number, anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#3b2d23';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = pseudo(i * 11.7) * size;
    const w = 2 + pseudo(i * 5.3) * (size * 0.04);
    const shade = 36 + Math.round(pseudo(i * 19.1) * 42);
    ctx.fillStyle = `rgb(${shade + 12}, ${shade + 2}, ${shade - 8})`;
    ctx.fillRect(x, 0, w, size);
  }
  // Subtle frost flecks on bark
  ctx.fillStyle = 'rgba(210, 224, 236, 0.22)';
  for (let i = 0; i < 65; i++) {
    const x = pseudo(i * 41.3) * size;
    const y = pseudo(i * 23.9) * size;
    ctx.fillRect(x, y, 2 + pseudo(i) * 5, 3 + pseudo(i * 2) * 8);
  }
  return finalizeTex(c, true, anisotropy, 1);
}

function createWoodTexture(size: number, anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#5f4632';
  ctx.fillRect(0, 0, size, size);
  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const base = 76 + Math.round(pseudo(p * 17.7) * 32);
    ctx.fillStyle = `rgb(${base + 24}, ${base + 2}, ${base - 18})`;
    ctx.fillRect(0, y, size, ph - 2);
    ctx.fillStyle = 'rgba(22, 16, 12, 0.55)';
    ctx.fillRect(0, y + ph - 2, size, 2);
    for (let g = 0; g < 16; g++) {
      const gy = y + pseudo(p * 30 + g * 7) * (ph - 4);
      ctx.fillStyle = 'rgba(40, 26, 16, 0.16)';
      ctx.fillRect(0, gy, size, 1.5);
    }
  }
  return finalizeTex(c, true, anisotropy, 2);
}

function createMetalTexture(size: number, anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#6c7785';
  ctx.fillRect(0, 0, size, size);
  const ribs = 16;
  const rw = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rw;
    const grad = ctx.createLinearGradient(x, 0, x + rw, 0);
    grad.addColorStop(0, '#4f5866');
    grad.addColorStop(0.45, '#8a95a3');
    grad.addColorStop(1, '#444c59');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, rw, size);
  }
  // Light snow dusting streaks
  ctx.fillStyle = 'rgba(218, 228, 240, 0.2)';
  for (let i = 0; i < 32; i++) {
    ctx.fillRect(
      pseudo(i * 19.3) * size,
      pseudo(i * 13.1) * size,
      size * 0.14,
      size * 0.04
    );
  }
  return finalizeTex(c, true, anisotropy, 2);
}

function createTireTextures(size: number, anisotropy: number) {
  const [albC, albCtx] = makeCanvas(size, size);
  const [bmpC, bmpCtx] = makeCanvas(size, size);

  albCtx.fillStyle = '#1b1d22';
  albCtx.fillRect(0, 0, size, size);
  bmpCtx.fillStyle = '#303030';
  bmpCtx.fillRect(0, 0, size, size);

  const rows = 14;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    // Deep winter chevron tread blocks
    bmpCtx.fillStyle = '#e5e5e5';
    albCtx.fillStyle = '#2d3138';
    const drawLug = (x: number, w: number, skew: number) => {
      bmpCtx.beginPath();
      bmpCtx.moveTo(x, y + 2);
      bmpCtx.lineTo(x + w, y + 2 + skew);
      bmpCtx.lineTo(x + w, y + rh * 0.72 + skew);
      bmpCtx.lineTo(x, y + rh * 0.72);
      bmpCtx.closePath();
      bmpCtx.fill();

      albCtx.beginPath();
      albCtx.moveTo(x, y + 2);
      albCtx.lineTo(x + w, y + 2 + skew);
      albCtx.lineTo(x + w, y + rh * 0.72 + skew);
      albCtx.lineTo(x, y + rh * 0.72);
      albCtx.closePath();
      albCtx.fill();
    };
    drawLug(size * 0.06, size * 0.36, size * 0.04);
    drawLug(size * 0.58, size * 0.36, -size * 0.04);
  }

  // Packed snow bits inside sipes
  albCtx.fillStyle = 'rgba(205, 218, 232, 0.32)';
  for (let i = 0; i < 60; i++) {
    albCtx.fillRect(
      pseudo(i * 7.7) * size,
      pseudo(i * 23.1) * size,
      size * 0.06,
      size * 0.015
    );
  }

  return {
    tireAlbedo: finalizeTex(albC, true, anisotropy, 1),
    tireBump: finalizeTex(bmpC, false, anisotropy, 1),
  };
}

function createTireTrackTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.clearRect(0, 0, 128, 256);

  // Soft recessed cool-blue trough in the center
  const baseGrad = ctx.createLinearGradient(0, 0, 128, 0);
  baseGrad.addColorStop(0.0, 'rgba(180, 200, 224, 0.0)');
  baseGrad.addColorStop(0.14, 'rgba(205, 222, 242, 0.42)'); // raised soft outer berm
  baseGrad.addColorStop(0.24, 'rgba(42, 62, 92, 0.72)');
  baseGrad.addColorStop(0.5, 'rgba(34, 52, 82, 0.84)');
  baseGrad.addColorStop(0.76, 'rgba(42, 62, 92, 0.72)');
  baseGrad.addColorStop(0.86, 'rgba(205, 222, 242, 0.42)'); // raised soft outer berm
  baseGrad.addColorStop(1.0, 'rgba(180, 200, 224, 0.0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 128, 256);

  // Crisp chevron winter tread impressions pressed into snow
  ctx.fillStyle = 'rgba(24, 38, 62, 0.62)';
  const rows = 9;
  const step = 256 / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * step + 4;
    ctx.beginPath();
    ctx.moveTo(28, y + 4);
    ctx.lineTo(60, y + 14);
    ctx.lineTo(60, y + 23);
    ctx.lineTo(28, y + 13);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(100, y + 4);
    ctx.lineTo(68, y + 14);
    ctx.lineTo(68, y + 23);
    ctx.lineTo(100, y + 13);
    ctx.closePath();
    ctx.fill();
  }

  // Smooth fade at front/back ends so adjacent segments blend invisibly
  ctx.globalCompositeOperation = 'destination-in';
  const vFade = ctx.createLinearGradient(0, 0, 0, 256);
  vFade.addColorStop(0, 'rgba(255,255,255,0)');
  vFade.addColorStop(0.16, 'rgba(255,255,255,1)');
  vFade.addColorStop(0.84, 'rgba(255,255,255,1)');
  vFade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vFade;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRadialTexture(
  size: number,
  stops: Array<[number, string]>
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLightConeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255, 240, 200, 0.42)');
  g.addColorStop(0.35, 'rgba(255, 234, 185, 0.16)');
  g.addColorStop(1, 'rgba(255, 234, 185, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  // Fade horizontal edges smoothly
  ctx.globalCompositeOperation = 'destination-in';
  const hg = ctx.createLinearGradient(0, 0, 128, 0);
  hg.addColorStop(0, 'rgba(255,255,255,0)');
  hg.addColorStop(0.28, 'rgba(255,255,255,1)');
  hg.addColorStop(0.72, 'rgba(255,255,255,1)');
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGaugeDial(
  label: string,
  maxVal: number,
  step: number,
  redFrom?: number
): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;

  // Dark vintage Soviet dial face
  ctx.fillStyle = '#0e131b';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#6c7a8d';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  const startA = Math.PI * 0.75;
  const sweepA = Math.PI * 1.5;

  // Redline arc if tachometer
  if (redFrom !== undefined) {
    const f = redFrom / maxVal;
    ctx.strokeStyle = '#e04236';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.88, startA + sweepA * f, startA + sweepA);
    ctx.stroke();
  }

  // Ticks
  const majorCount = Math.round(maxVal / step);
  for (let i = 0; i <= majorCount * 2; i++) {
    const isMajor = i % 2 === 0;
    const val = (i / 2) * step;
    const a = startA + (val / maxVal) * sweepA;
    const inner = isMajor ? r * 0.74 : r * 0.82;
    const outer = r * 0.92;
    ctx.strokeStyle = redFrom !== undefined && val >= redFrom ? '#ef4444' : '#e2e8f0';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();

    if (isMajor) {
      const tr = r * 0.56;
      ctx.fillStyle = redFrom !== undefined && val >= redFrom ? '#f87171' : '#f1f5f9';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(val), cx + Math.cos(a) * tr, cy + Math.sin(a) * tr);
    }
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.42);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSmallGaugeDial(
  label: string,
  ticks: [string, string, string],
  accentColor: string
): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.43;

  ctx.fillStyle = '#0e131b';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#6c7a8d';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.455, 0, Math.PI * 2);
  ctx.stroke();

  const startA = Math.PI * 0.85;
  const sweepA = Math.PI * 1.3;

  for (let i = 0; i <= 8; i++) {
    const a = startA + (i / 8) * sweepA;
    const major = i % 4 === 0;
    const inner = major ? r * 0.7 : r * 0.8;
    const outer = r * 0.92;
    ctx.strokeStyle = i >= 7 ? '#ef4444' : '#e2e8f0';
    ctx.lineWidth = major ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ticks[0], cx - r * 0.46, cy + r * 0.36);
  ctx.fillText(ticks[1], cx, cy - r * 0.44);
  ctx.fillText(ticks[2], cx + r * 0.46, cy + r * 0.36);

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(label, cx, cy + r * 0.56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(
  size: 256 | 512 | 1024,
  anisotropy: number
): ProceduralTextureSet {
  const snow = createSnowTextures(size, anisotropy);
  const ice = createIceTextures(size, anisotropy);
  const barkAlbedo = createBarkTexture(Math.min(512, size), anisotropy);
  const woodAlbedo = createWoodTexture(Math.min(512, size), anisotropy);
  const metalAlbedo = createMetalTexture(Math.min(512, size), anisotropy);
  const tire = createTireTextures(Math.min(512, size), anisotropy);
  const tireTrack = createTireTrackTexture();
  const contactShadow = createRadialTexture(128, [
    [0, 'rgba(6, 12, 24, 0.72)'],
    [0.55, 'rgba(8, 16, 30, 0.35)'],
    [1, 'rgba(8, 16, 30, 0)'],
  ]);
  const snowflake = createRadialTexture(64, [
    [0, 'rgba(255, 255, 255, 0.95)'],
    [0.45, 'rgba(225, 238, 252, 0.65)'],
    [1, 'rgba(210, 228, 248, 0)'],
  ]);
  const puff = createRadialTexture(128, [
    [0, 'rgba(225, 235, 248, 0.58)'],
    [0.5, 'rgba(205, 218, 235, 0.28)'],
    [1, 'rgba(195, 210, 230, 0)'],
  ]);
  const lightCone = createLightConeTexture();
  const speedGauge = createGaugeDial('КМ/Ч', 160, 20);
  const rpmGauge = createGaugeDial('ОБ/МИН', 7, 1, 5.5);
  const fuelGauge = createSmallGaugeDial('БАК', ['0', '½', '1'], '#f59e0b');
  const tempGauge = createSmallGaugeDial('°C', ['50', '90', '130'], '#38bdf8');

  const all: THREE.Texture[] = [
    snow.snowAlbedo,
    snow.snowNormal,
    snow.snowRoughness,
    ice.iceAlbedo,
    ice.iceNormal,
    barkAlbedo,
    woodAlbedo,
    metalAlbedo,
    tire.tireAlbedo,
    tire.tireBump,
    tireTrack,
    contactShadow,
    snowflake,
    puff,
    lightCone,
    speedGauge,
    rpmGauge,
    fuelGauge,
    tempGauge,
  ];

  return {
    size,
    ...snow,
    ...ice,
    barkAlbedo,
    woodAlbedo,
    metalAlbedo,
    ...tire,
    tireTrack,
    contactShadow,
    snowflake,
    puff,
    lightCone,
    speedGauge,
    rpmGauge,
    auxGauge: fuelGauge,
    fuelGauge,
    tempGauge,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
