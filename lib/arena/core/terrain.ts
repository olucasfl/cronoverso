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
  for (const b of t.boxes) if (inBox(b, x, z) && b.top <= feetY + STEP && b.top > g && feetY >= b.y0 - STEP) g = b.top;
  for (const r of t.ramps) if (inRamp(r, x, z)) { const h = rampHeight(r, x, z); if (h <= feetY + STEP && h > g) g = h; }
  return g;
}

/** Ponto dentro de algo sólido (para projéteis). */
export function solidAt(t: Terrain, x: number, y: number, z: number): boolean {
  for (const b of t.boxes) if (inBox(b, x, z) && y >= b.y0 && y <= b.top) return true;
  for (const r of t.ramps) if (inRamp(r, x, z) && y <= rampHeight(r, x, z)) return true;
  return false;
}

/** Empurra o corpo (círculo de raio `rad`, pés em feetY, altura `h`) para fora do que o bloqueia. */
export function pushOut(t: Terrain, pos: { x: number; y: number; z: number }, rad: number, h: number): void {
  for (const b of t.boxes) {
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

/** O jump-pad sob o corpo, se houver. */
export function padAt(t: Terrain, x: number, z: number): Pad | undefined {
  return t.pads.find((p) => Math.hypot(x - p.x, z - p.z) <= p.r);
}

/** Linha de visão livre entre dois pontos (amostragem de 0,5 m). */
export function lineClear(t: Terrain, ax: number, ay: number, az: number, bx: number, by: number, bz: number, pillars: { x: number; z: number; r: number; h?: number }[] = []): boolean {
  const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(d / 0.5));
  for (let i = 1; i < n; i++) {
    const k = i / n, x = ax + (bx - ax) * k, y = ay + (by - ay) * k, z = az + (bz - az) * k;
    if (solidAt(t, x, y, z)) return false;
    for (const p of pillars) if (y < (p.h ?? 4.4) && Math.hypot(x - p.x, z - p.z) < p.r) return false;
  }
  return true;
}
