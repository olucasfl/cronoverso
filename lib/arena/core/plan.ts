/**
 * Planta em grade: o mapa é descrito por retângulos de células abertas (ruas, salas, pátios) e tudo o que sobra vira
 * massa sólida (prédios, paredões). O compilador funde as células sólidas em poucas caixas. Puro e determinístico.
 */
export interface Rect { c0: number; r0: number; c1: number; r1: number }
export const rect = (c0: number, r0: number, c1: number, r1: number): Rect => ({ c0, r0, c1, r1 });

export interface Plan { cell: number; cols: number; rows: number; x0: number; z0: number; open: boolean[][] }

/** Gira a planta 180 graus (a metade de baixo do mapa é a de cima girada: justo para os dois times). */
export const rot180 = (r: Rect, cols: number, rows: number): Rect => rect(cols - 1 - r.c1, rows - 1 - r.r1, cols - 1 - r.c0, rows - 1 - r.r0);

/** Gira 90 graus no sentido horário, (x,z) -> (-z,x), numa planta quadrada de n x n. */
export const rot90 = (r: Rect, n: number): Rect => rect(n - 1 - r.r1, r.c0, n - 1 - r.r0, r.c1);
/** O mesmo giro para pontos (x,z). */
export const rotXZ = (x: number, z: number, k: number): [number, number] => { let a = x, b = z; for (let i = 0; i < k; i++) [a, b] = [-b, a]; return [a, b]; };

/** Abre os retângulos `open` e fecha os `plugs` (pilares, balcões e quinas que quebram a linha de visão). */
export function makePlan(cols: number, rows: number, cell: number, open: Rect[], plugs: Rect[] = []): Plan {
  const g = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const paint = (r: Rect, v: boolean) => { for (let j = r.r0; j <= r.r1; j++) for (let i = r.c0; i <= r.c1; i++) if (g[j]?.[i] !== undefined) g[j][i] = v; };
  open.forEach((r) => paint(r, true)); plugs.forEach((r) => paint(r, false));
  return { cell, cols, rows, x0: -(cols * cell) / 2, z0: -(rows * cell) / 2, open: g };
}

export const cellX = (p: Plan, i: number) => p.x0 + (i + 0.5) * p.cell;
export const cellZ = (p: Plan, j: number) => p.z0 + (j + 0.5) * p.cell;

export interface SolidBox { x: number; z: number; hx: number; hz: number; c0: number; r0: number; c1: number; r1: number }

/** Funde as células sólidas (dentro do raio + folga) em retângulos: primeiro corridas na horizontal, depois empilha iguais. */
export function solidRects(p: Plan, radius: number): SolidBox[] {
  const reach = (i: number, j: number) => { const x = cellX(p, i), z = cellZ(p, j); return Math.hypot(x, z) <= radius + p.cell * 0.8; };
  const out: SolidBox[] = [];
  let prev: SolidBox[] = [];
  for (let j = 0; j < p.rows; j++) {
    const runs: { c0: number; c1: number }[] = [];
    let s = -1;
    for (let i = 0; i <= p.cols; i++) {
      const solid = i < p.cols && !p.open[j][i] && reach(i, j);
      if (solid && s < 0) s = i; else if (!solid && s >= 0) { runs.push({ c0: s, c1: i - 1 }); s = -1; }
    }
    const cur: SolidBox[] = [];
    for (const r of runs) {
      const up = prev.find((b) => b.c0 === r.c0 && b.c1 === r.c1 && b.r1 === j - 1);
      if (up) { up.r1 = j; cur.push(up); } else { const b = { x: 0, z: 0, hx: 0, hz: 0, c0: r.c0, r0: j, c1: r.c1, r1: j }; cur.push(b); out.push(b); }
    }
    prev = cur;
  }
  for (const b of out) { b.x = p.x0 + ((b.c0 + b.c1 + 1) / 2) * p.cell; b.z = p.z0 + ((b.r0 + b.r1 + 1) / 2) * p.cell; b.hx = ((b.c1 - b.c0 + 1) * p.cell) / 2; b.hz = ((b.r1 - b.r0 + 1) * p.cell) / 2; }
  return out;
}

/** Aberturas voltadas para uma célula aberta: úteis para pendurar letreiros e postes sem sorteio de posição. */
export function frontages(p: Plan): { x: number; z: number; nx: number; nz: number; i: number; j: number }[] {
  const res: { x: number; z: number; nx: number; nz: number; i: number; j: number }[] = [];
  const isOpen = (i: number, j: number) => !!p.open[j]?.[i];
  for (let j = 0; j < p.rows; j++) for (let i = 0; i < p.cols; i++) {
    if (!isOpen(i, j)) continue;
    const x = cellX(p, i), z = cellZ(p, j), h = p.cell / 2;
    if (!isOpen(i - 1, j)) res.push({ x: x - h, z, nx: 1, nz: 0, i, j });
    if (!isOpen(i + 1, j)) res.push({ x: x + h, z, nx: -1, nz: 0, i, j });
    if (!isOpen(i, j - 1)) res.push({ x, z: z - h, nx: 0, nz: 1, i, j });
    if (!isOpen(i, j + 1)) res.push({ x, z: z + h, nx: 0, nz: -1, i, j });
  }
  return res;
}
