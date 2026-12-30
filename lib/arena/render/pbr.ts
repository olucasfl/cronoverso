import * as THREE from "three";

/** Texturas procedurais de relevo (bump) e mapa de zonas de material, geradas uma vez no cliente. */
export type TramaKind = "weave" | "hex" | "brushed" | "cloth";
/** Uma zona do atlas de cor: `quando` recebe matiz (0–360), saturação e valor (0–1) do texel. */
/** `cor` (hex) repinta a zona mantendo o sombreado do atlas. */
export interface Zona { quando: (h: number, s: number, v: number) => boolean; metalness: number; roughness: number; cor?: string }

const cache = new Map<TramaKind, THREE.CanvasTexture>();
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

/** Altura (0–1) de cada tipo de trama; as de trama repetem sem emenda. */
function trama(kind: TramaKind): THREE.CanvasTexture {
  const hit = cache.get(kind); if (hit) return hit;
  const W = kind === "hex" ? 256 : 256, H = kind === "hex" ? 222 : 256;
  const c = canvas(W, H), g = c.getContext("2d")!, img = g.createImageData(W, H);
  const hexW = 32, hexH = hexW * 1.7321;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let h = 0.5;
    if (kind === "weave" || kind === "cloth") {
      const cell = kind === "weave" ? 4 : 8;
      const over = ((Math.floor(x / cell) + Math.floor(y / cell)) & 1) === 1;
      const u = (x % cell) / cell, v = (y % cell) / cell;
      h = over ? 0.5 + 0.5 * Math.sin(u * Math.PI) : 0.5 + 0.5 * Math.sin(v * Math.PI);
      h = 0.25 + 0.6 * h + 0.15 * hash(x * 0.37 + y * 91.3);
    } else if (kind === "hex") {
      // distância à borda do hexágono mais próximo: arestas em relevo (teias do traje)
      const px = x / hexW, py = y / hexH;
      let best = 9, bd2 = 9;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const row = Math.floor(py) + oy, col = Math.floor(px - (row & 1 ? 0.5 : 0)) + ox;
        const cx = col + (row & 1 ? 0.5 : 0) + 0.5, cy = row + 0.5;
        const dx = (px - cx) * hexW, dy = (py - cy) * hexH;
        const d = Math.hypot(dx, dy);
        if (d < best) { bd2 = best; best = d; } else if (d < bd2) bd2 = d;
      }
      const edge = Math.min(1, (bd2 - best) / 3.2);
      h = 0.25 + 0.65 * edge + 0.1 * hash(x * 0.9 + y * 17.1);
    } else {
      // escovado radial: anéis concêntricos finos com ruído por anel e estrela central em relevo
      const dx = x / W - 0.5, dy = y / H - 0.5, r = Math.hypot(dx, dy), th = Math.atan2(dy, dx) - Math.PI / 2;
      const ring = Math.floor(r * 160);
      h = 0.5 + 0.18 * Math.sin(r * 620) + 0.22 * (hash(ring) - 0.5) + 0.08 * (hash(x * 3.1 + y * 5.7) - 0.5);
      const star = 0.07 + 0.17 * Math.pow(Math.abs(Math.cos(2.5 * th)), 2.6);
      if (r < star) h += 0.3;
    }
    const k = (y * W + x) * 4, b = Math.max(0, Math.min(255, Math.round(h * 255)));
    img.data[k] = img.data[k + 1] = img.data[k + 2] = b; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  cache.set(kind, t);
  return t;
}

/** Relevo de trama já com a repetição certa para cobrir um atlas de corpo inteiro. */
export function bumpDe(kind: TramaKind): THREE.Texture {
  const t = trama(kind);
  if (kind === "brushed") { t.repeat.set(1, 1); return t; }
  const r = kind === "hex" ? 12 : kind === "cloth" ? 10 : 20;
  t.repeat.set(r, r);
  return t;
}

function rgb2hsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx === 0 ? 0 : d / mx, mx];
}

/**
 * Mapa metal/rugosidade por zona, lido da própria cor do atlas (G = rugosidade, B = metal; leitura do three).
 * Assim o vermelho tintado, o ouro e o couro de um mesmo material ganham acabamentos diferentes.
 */
export function mapaDeZonas(map: THREE.Texture, zonas: Zona[], base: { metalness: number; roughness: number }): { orm: THREE.CanvasTexture; albedo: THREE.CanvasTexture | null } | null {
  const img = map.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || !img.width) return null;
  const S = Math.min(512, img.width), c = canvas(S, S), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S);
  const pinta = zonas.some((z) => z.cor);
  const cores = zonas.map((z) => { if (!z.cor) return null; const c = new THREE.Color(z.cor); return [c.r * 255, c.g * 255, c.b * 255] as const; });
  const alb = pinta ? new Uint8ClampedArray(d.data) : null;
  for (let i = 0; i < d.data.length; i += 4) {
    const [h, s, v] = rgb2hsv(d.data[i] / 255, d.data[i + 1] / 255, d.data[i + 2] / 255);
    let m = base.metalness, r = base.roughness;
    for (let zi = 0; zi < zonas.length; zi++) {
      const z = zonas[zi];
      if (!z.quando(h, s, v)) continue;
      m = z.metalness; r = z.roughness;
      const cor = cores[zi];
      if (cor && alb) { const l = (0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2]) / 255, f = Math.max(0.6, Math.min(1.15, l / 0.8)); alb[i] = cor[0] * f; alb[i + 1] = cor[1] * f; alb[i + 2] = cor[2] * f; }
      break;
    }
    d.data[i] = 0; d.data[i + 1] = Math.round(r * 255); d.data[i + 2] = Math.round(m * 255); d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY; t.channel = map.channel; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.colorSpace = THREE.NoColorSpace; t.anisotropy = map.anisotropy;
  let albedo: THREE.CanvasTexture | null = null;
  if (alb) {
    const c2 = canvas(S, S), g2 = c2.getContext("2d")!, d2 = g2.createImageData(S, S); d2.data.set(alb); g2.putImageData(d2, 0, 0);
    albedo = new THREE.CanvasTexture(c2); albedo.flipY = map.flipY; albedo.channel = map.channel; albedo.wrapS = map.wrapS; albedo.wrapT = map.wrapT; albedo.colorSpace = THREE.SRGBColorSpace; albedo.anisotropy = map.anisotropy;
  }
  return { orm: t, albedo };
}

/** Mapa de emissão: copia a cor do atlas só onde o teste casa (reator, palmas, olhos) e deixa o resto preto. */
export function mapaEmissivo(map: THREE.Texture, quando: (h: number, s: number, v: number) => boolean): THREE.CanvasTexture | null {
  const img = map.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || !img.width) return null;
  const S = Math.min(512, img.width), c = canvas(S, S), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S);
  for (let i = 0; i < d.data.length; i += 4) {
    const [h, s, v] = rgb2hsv(d.data[i] / 255, d.data[i + 1] / 255, d.data[i + 2] / 255);
    if (!quando(h, s, v)) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 0; }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY; t.channel = map.channel; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = map.anisotropy;
  return t;
}
