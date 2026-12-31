/**
 * Terreno da arena: caixas (muretas, lajes, plataformas), rampas e jump-pads, tudo com volume exato.
 * Puro e determinístico: a simulação e a IA usam as mesmas funções, o render só desenha estes dados.
 */
export const STEP = 0.55; // degrau que o corpo sobe andando

/** Caixa alinhada aos eixos, sólida entre y0 e top. Laje elevada = y0 > 0 (dá para passar por baixo). */
export interface Box { x: number; z: number; hx: number; hz: number; y0: number; top: number; /** Só visual: índice da paleta de fachada do cenário (0 terracota, 1 ocre, 2 pedra, 3 tijolo, 4 toldo). */ style?: number }
/** Rampa: sobe de 0 até `top` ao longo do eixo, no sentido `dir` (+1 = aumenta o eixo). */
export interface Ramp { x: number; z: number; hx: number; hz: number; axis: "x" | "z"; dir: 1 | -1; top: number }
/** Jump-pad: lança quem pisa, com velocidade vertical e horizontal. */
export interface Pad { x: number; z: number; r: number; vy: number; vx: number; vz: number }
export interface Terrain { boxes: Box[]; ramps: Ramp[]; pads: Pad[] }

export const emptyTerrain = (): Terrain => ({ boxes: [], ramps: [], pads: [] });

const inBox = (b: Box, x: number, z: number) => Math.abs(x - b.x) <= b.hx && Math.abs(z - b.z) <= b.hz;

/**
 * Índice espacial das caixas (grade uniforme de 2 m, formato CSR). Só nasce em terrenos grandes (mapas gerados de malha, com milhares
 * de caixas); os mapas pequenos continuam na varredura linear de sempre. Os resultados são idênticos aos da varredura: as consultas
 * que dependem da ordem (pushOut) visitam as caixas na mesma ordem do vetor.
 */
const INDEX_MIN_BOXES = 96, CELL = 2;
interface Index { n: number; ox: number; oz: number; nx: number; nz: number; start: Int32Array; items: Int32Array }
const INDEXES = new WeakMap<Terrain, Index>();
function indexOf(t: Terrain): Index | null {
  const n = t.boxes.length;
  if (n < INDEX_MIN_BOXES) return null;
  const hit = INDEXES.get(t);
  if (hit && hit.n === n) return hit;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const b of t.boxes) { x0 = Math.min(x0, b.x - b.hx); x1 = Math.max(x1, b.x + b.hx); z0 = Math.min(z0, b.z - b.hz); z1 = Math.max(z1, b.z + b.hz); }
  const ox = x0 - CELL, oz = z0 - CELL, nx = Math.ceil((x1 - ox) / CELL) + 2, nz = Math.ceil((z1 - oz) / CELL) + 2;
  const counts = new Int32Array(nx * nz + 1);
  const span = (b: Box): [number, number, number, number] => [Math.floor((b.x - b.hx - ox) / CELL), Math.floor((b.x + b.hx - ox) / CELL), Math.floor((b.z - b.hz - oz) / CELL), Math.floor((b.z + b.hz - oz) / CELL)];
  for (const b of t.boxes) { const [a, c, d, e] = span(b); for (let j = d; j <= e; j++) for (let i = a; i <= c; i++) counts[j * nx + i + 1]++; }
  for (let i = 0; i < nx * nz; i++) counts[i + 1] += counts[i];
  const items = new Int32Array(counts[nx * nz]), fill = counts.slice(0, nx * nz);
  t.boxes.forEach((b, k) => { const [a, c, d, e] = span(b); for (let j = d; j <= e; j++) for (let i = a; i <= c; i++) items[fill[j * nx + i]++] = k; });
  const made: Index = { n, ox, oz, nx, nz, start: counts, items };
  INDEXES.set(t, made);
  return made;
}
/** Chama `fn` para cada caixa que pode tocar o retângulo (todas, se o terreno é pequeno e não tem índice). Ordem crescente. */
export function forEachBoxNear(t: Terrain, x0: number, z0: number, x1: number, z1: number, fn: (b: Box) => void): void {
  const ix = indexOf(t);
  if (ix) { for (const k of near(ix, x0, z0, x1, z1).slice()) fn(t.boxes[k]); } else for (const b of t.boxes) fn(b);
}
/** O terreno tem índice espacial (muitas caixas): consultas de projétil e visão usam o teste exato por segmento. */
export const isIndexed = (t: Terrain) => indexOf(t) !== null;
const cellIdx = (ix: Index, x: number, z: number) => { const i = Math.floor((x - ix.ox) / CELL), j = Math.floor((z - ix.oz) / CELL); return i < 0 || j < 0 || i >= ix.nx || j >= ix.nz ? -1 : j * ix.nx + i; };
const SCRATCH: number[] = [];
/** Índices (em ordem crescente, sem repetição) das caixas que tocam o retângulo. */
function near(ix: Index, x0: number, z0: number, x1: number, z1: number): number[] {
  const out = SCRATCH; out.length = 0;
  const a = Math.max(0, Math.floor((x0 - ix.ox) / CELL)), c = Math.min(ix.nx - 1, Math.floor((x1 - ix.ox) / CELL));
  const d = Math.max(0, Math.floor((z0 - ix.oz) / CELL)), e = Math.min(ix.nz - 1, Math.floor((z1 - ix.oz) / CELL));
  for (let j = d; j <= e; j++) for (let i = a; i <= c; i++) { const k = j * ix.nx + i; for (let q = ix.start[k]; q < ix.start[k + 1]; q++) out.push(ix.items[q]); }
  if (out.length > 1) { out.sort((p, q) => p - q); let w = 1; for (let r = 1; r < out.length; r++) if (out[r] !== out[w - 1]) out[w++] = out[r]; out.length = w; }
  return out;
}

/** Altura da rampa no ponto (x,z) (já dentro da pegada). */
export function rampHeight(r: Ramp, x: number, z: number): number {
  const half = r.axis === "x" ? r.hx : r.hz;
  const p = (r.axis === "x" ? x - r.x : z - r.z) * r.dir; // -half..+half
  return Math.max(0, Math.min(1, (p + half) / (2 * half))) * r.top;
}
const inRamp = (r: Ramp, x: number, z: number) => Math.abs(x - r.x) <= r.hx && Math.abs(z - r.z) <= r.hz;

/** Chão sob (x,z) para quem tem os pés em `feetY`: a superfície mais alta que ele alcança (degrau de STEP). */
export function groundAt(t: Terrain, x: number, z: number, feetY: number): number {
  let g = 0;
  const ix = indexOf(t);
  if (ix) { const c = cellIdx(ix, x, z); if (c >= 0) for (let q = ix.start[c]; q < ix.start[c + 1]; q++) { const b = t.boxes[ix.items[q]]; if (inBox(b, x, z) && b.top <= feetY + STEP && b.top > g && feetY >= b.y0 - STEP) g = b.top; } }
  else for (const b of t.boxes) if (inBox(b, x, z) && b.top <= feetY + STEP && b.top > g && feetY >= b.y0 - STEP) g = b.top;
  for (const r of t.ramps) if (inRamp(r, x, z)) { const h = rampHeight(r, x, z); if (h <= feetY + STEP && h > g) g = h; }
  return g;
}

/** Ponto dentro de algo sólido (para projéteis). */
export function solidAt(t: Terrain, x: number, y: number, z: number): boolean {
  const ix = indexOf(t);
  if (ix) { const c = cellIdx(ix, x, z); if (c >= 0) for (let q = ix.start[c]; q < ix.start[c + 1]; q++) { const b = t.boxes[ix.items[q]]; if (inBox(b, x, z) && y >= b.y0 && y <= b.top) return true; } }
  else for (const b of t.boxes) if (inBox(b, x, z) && y >= b.y0 && y <= b.top) return true;
  for (const r of t.ramps) if (inRamp(r, x, z) && y <= rampHeight(r, x, z)) return true;
  return false;
}

/** Empurra o corpo (círculo de raio `rad`, pés em feetY, altura `h`) para fora do que o bloqueia. */
export function pushOut(t: Terrain, pos: { x: number; y: number; z: number }, rad: number, h: number): void {
  const ix = indexOf(t);
  // a margem cobre o quanto uma caixa empurra o corpo e este esbarra na seguinte (quina entre duas caixas)
  const cand = ix ? near(ix, pos.x - rad - 0.6, pos.z - rad - 0.6, pos.x + rad + 0.6, pos.z + rad + 0.6) : null;
  const n = cand ? cand.length : t.boxes.length;
  for (let q = 0; q < n; q++) {
    const b = t.boxes[cand ? cand[q] : q];
    if (pos.y + h <= b.y0 + 0.01 || pos.y >= b.top - STEP) continue; // passa por baixo ou está por cima
    const nx = Math.max(b.x - b.hx, Math.min(pos.x, b.x + b.hx)), nz = Math.max(b.z - b.hz, Math.min(pos.z, b.z + b.hz));
    const dx = pos.x - nx, dz = pos.z - nz, d = Math.hypot(dx, dz);
    if (d >= rad) continue;
    if (d > 1e-6) { pos.x = nx + (dx / d) * rad; pos.z = nz + (dz / d) * rad; }
    else { // centro dentro da caixa: sai pelo lado mais próximo
      const ex = b.hx - Math.abs(pos.x - b.x), ez = b.hz - Math.abs(pos.z - b.z);
      if (ex < ez) pos.x = b.x + Math.sign(pos.x - b.x || 1) * (b.hx + rad); else pos.z = b.z + Math.sign(pos.z - b.z || 1) * (b.hz + rad);
    }
  }
  for (const r of t.ramps) {
    const nx = Math.max(r.x - r.hx, Math.min(pos.x, r.x + r.hx)), nz = Math.max(r.z - r.hz, Math.min(pos.z, r.z + r.hz));
    const dx = pos.x - nx, dz = pos.z - nz, d = Math.hypot(dx, dz);
    if (d >= rad || d < 1e-6) continue; // dentro da pegada = anda na rampa
    const along = r.axis === "x" ? dx : dz;
    const sideways = r.axis === "x" ? dz : dx;
    // pela ponta baixa entra; pelas laterais e pela ponta alta é parede até a altura da rampa
    if (Math.abs(sideways) < 1e-6 && along * r.dir < 0) continue;
    const hgt = rampHeight(r, nx, nz);
    if (pos.y >= hgt - STEP) continue;
    pos.x = nx + (dx / d) * rad; pos.z = nz + (dz / d) * rad;
  }
}

/**
 * Chão sob o corpo todo (círculo de raio `rad`), não só sob o centro: uma caixa cujo topo está a até um degrau dos pés e que o círculo
 * encosta sustenta o corpo. É o que o pushOut já assume (ele deixa passar quem está "por cima" do degrau), então o corpo nunca fica
 * flutuando ao lado de uma mureta sem poder descer nem subir. Só os mapas de malha usam.
 */
export function groundUnder(t: Terrain, x: number, z: number, rad: number, feetY: number): number {
  let g = groundAt(t, x, z, feetY);
  const ix = indexOf(t), r = rad - 0.02;
  const test = (b: Box) => {
    if (b.top <= g || b.top > feetY + STEP || feetY < b.y0 - STEP) return;
    const nx = Math.max(b.x - b.hx, Math.min(x, b.x + b.hx)), nz = Math.max(b.z - b.hz, Math.min(z, b.z + b.hz));
    if (Math.hypot(x - nx, z - nz) < r) g = b.top;
  };
  if (ix) for (const k of near(ix, x - rad, z - rad, x + rad, z + rad)) test(t.boxes[k]); else for (const b of t.boxes) test(b);
  return g;
}

/** O jump-pad sob o corpo, se houver. */
export function padAt(t: Terrain, x: number, z: number): Pad | undefined {
  return t.pads.find((p) => Math.hypot(x - p.x, z - p.z) <= p.r);
}

/**
 * Teto sobre a cabeça: a menor face de baixo (y0) de uma caixa que o corpo, subindo de `headFrom` a `headTo`, atravessaria.
 * `undefined` se o caminho está livre. Sem isto, subir sob uma laje era tratado como parede e jogava o corpo para o lado.
 */
export function ceilingAt(t: Terrain, x: number, z: number, rad: number, headFrom: number, headTo: number): number | undefined {
  let best: number | undefined;
  const ix = indexOf(t);
  const test = (b: Box) => {
    if (b.y0 < headFrom - 0.01 || b.y0 > headTo) return;
    const nx = Math.max(b.x - b.hx, Math.min(x, b.x + b.hx)), nz = Math.max(b.z - b.hz, Math.min(z, b.z + b.hz));
    if (Math.hypot(x - nx, z - nz) >= rad) return;
    if (best === undefined || b.y0 < best) best = b.y0;
  };
  if (ix) for (const k of near(ix, x - rad, z - rad, x + rad, z + rad)) test(t.boxes[k]); else for (const b of t.boxes) test(b);
  return best;
}

/** O corpo (pés em pos.y, altura h) está enterrado em algo sólido? Mesmo critério do pushOut, com tolerância de 2 cm. */
export function bodyBlocked(t: Terrain, pos: { x: number; y: number; z: number }, rad: number, h: number): boolean {
  const ix = indexOf(t);
  const hit = (b: Box) => {
    if (pos.y + h <= b.y0 + 0.01 || pos.y >= b.top - STEP) return false;
    const nx = Math.max(b.x - b.hx, Math.min(pos.x, b.x + b.hx)), nz = Math.max(b.z - b.hz, Math.min(pos.z, b.z + b.hz));
    return Math.hypot(pos.x - nx, pos.z - nz) < rad - 0.02;
  };
  if (ix) { for (const k of near(ix, pos.x - rad, pos.z - rad, pos.x + rad, pos.z + rad)) if (hit(t.boxes[k])) return true; }
  else for (const b of t.boxes) if (hit(b)) return true;
  return false;
}

/** Fração (0..1) em que o segmento (a->b) entra na caixa, pelo método das lajes; Infinity se não entra. */
function segHitsBox(b: Box, ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  let t0 = 0, t1 = 1;
  const slab = (p: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-12) return p >= lo && p <= hi;
    let u = (lo - p) / d, v = (hi - p) / d; if (u > v) { const w = u; u = v; v = w; }
    if (u > t0) t0 = u; if (v < t1) t1 = v;
    return t0 <= t1;
  };
  return slab(ax, bx - ax, b.x - b.hx, b.x + b.hx) && slab(ay, by - ay, b.y0, b.top) && slab(az, bz - az, b.z - b.hz, b.z + b.hz) ? t0 : Infinity;
}

/**
 * O segmento atravessa algo sólido? Exato para terrenos com índice (percorre as células da grade ao longo do segmento, sem
 * saltar paredes finas); nos mapas pequenos mantém a amostragem de sempre.
 */
export function segmentBlocked(t: Terrain, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  return segmentFirstHit(t, ax, ay, az, bx, by, bz) < Infinity;
}

/** Fração (0..1) do segmento a->b em que ele toca o sólido pela primeira vez; Infinity se não toca. */
export function segmentFirstHit(t: Terrain, ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const ix = indexOf(t);
  if (!ix) {
    const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(d / 0.5));
    for (let i = 1; i < n; i++) { const k = i / n; if (solidAt(t, ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k)) return k; }
    return Infinity;
  }
  for (const r of t.ramps) { // rampas (poucas) por amostragem
    const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(d / 0.5));
    for (let i = 1; i < n; i++) { const k = i / n, x = ax + (bx - ax) * k, z = az + (bz - az) * k; if (inRamp(r, x, z) && ay + (by - ay) * k <= rampHeight(r, x, z)) return k; }
  }
  // DDA em 2D sobre a grade (Amanatides e Woo)
  let i = Math.floor((ax - ix.ox) / CELL), j = Math.floor((az - ix.oz) / CELL);
  const ei = Math.floor((bx - ix.ox) / CELL), ej = Math.floor((bz - ix.oz) / CELL);
  const dx = bx - ax, dz = bz - az, si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? CELL / Math.abs(dx) : Infinity, tdz = dz !== 0 ? CELL / Math.abs(dz) : Infinity;
  let tx = dx !== 0 ? ((dx > 0 ? (i + 1) * CELL + ix.ox - ax : ax - (i * CELL + ix.ox)) / Math.abs(dx)) : Infinity;
  let tz = dz !== 0 ? ((dz > 0 ? (j + 1) * CELL + ix.oz - az : az - (j * CELL + ix.oz)) / Math.abs(dz)) : Infinity;
  for (let guard = 0; guard < 4096; guard++) {
    if (i >= 0 && j >= 0 && i < ix.nx && j < ix.nz) {
      const c = j * ix.nx + i;
      let best = Infinity;
      for (let q = ix.start[c]; q < ix.start[c + 1]; q++) { const f = segHitsBox(t.boxes[ix.items[q]], ax, ay, az, bx, by, bz); if (f < best) best = f; }
      if (best < Infinity) return best;
    }
    if (i === ei && j === ej) break;
    if (tx < tz) { i += si; tx += tdx; } else { j += sj; tz += tdz; }
  }
  return Infinity;
}

/** Linha de visão livre entre dois pontos (amostragem de 0,5 m; exata nos terrenos com índice). */
export function lineClear(t: Terrain, ax: number, ay: number, az: number, bx: number, by: number, bz: number, pillars: { x: number; z: number; r: number; h?: number }[] = []): boolean {
  if (isIndexed(t)) {
    if (segmentBlocked(t, ax, ay, az, bx, by, bz)) return false;
    if (!pillars.length) return true;
  }
  const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(d / 0.5));
  for (let i = 1; i < n; i++) {
    const k = i / n, x = ax + (bx - ax) * k, y = ay + (by - ay) * k, z = az + (bz - az) * k;
    if (!isIndexed(t) && solidAt(t, x, y, z)) return false;
    for (const p of pillars) if (y < (p.h ?? 4.4) && Math.hypot(x - p.x, z - p.z) < p.r) return false;
  }
  return true;
}
