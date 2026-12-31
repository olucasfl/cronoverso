import { forEachBoxNear, type Terrain } from "./terrain.ts";

/**
 * Grade de navegação dos inimigos terrestres da Horda. Pura e determinística.
 * Uma busca em largura a partir dos alvos (jogadores) vale para todos os inimigos: cada um desce o gradiente.
 * Só trata o nível do chão; lajes e telhados não entram (quem sobe até lá são os voadores e os heróis).
 */
export interface NavObstacle { x: number; z: number; r: number; h?: number }

const SQRT2 = Math.SQRT2;
const DIRS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQRT2], [-1, 1, SQRT2], [1, -1, SQRT2], [-1, -1, SQRT2]];
const DI = new Int8Array([1, -1, 0, 0, 1, -1, 1, -1]), DJ = new Int8Array([0, 0, 1, -1, 1, 1, -1, -1]), DC = new Float32Array([1, 1, 1, 1, SQRT2, SQRT2, SQRT2, SQRT2]);
/** Fila de prioridade compartilhada: a busca é síncrona, então todas as grades (e as cópias por bot) podem usar a mesma memória. */
let HK = new Float32Array(1 << 15), HV = new Int32Array(1 << 15);
function growHeap() { const k = new Float32Array(HK.length * 2), v = new Int32Array(HV.length * 2); k.set(HK); v.set(HV); HK = k; HV = v; }
/** Um corpo em pé tem ~1,8 m: caixa cujo vão por baixo é menor que isso bloqueia; degrau menor que isto sobe andando. */
const BODY_H = 1.8, STEP = 0.55;

/** Retângulo do mundo (mapas de malha, que não são redondos): a grade cobre exatamente ele. */
export interface NavRegion { minX: number; maxX: number; minZ: number; maxZ: number }

export class NavGrid {
  readonly cell: number; readonly n: number; readonly half: number;
  /** Colunas, linhas e canto (x,z) mínimo da grade: nos mapas redondos é um quadrado centrado em 0. */
  private nx: number; private nz: number; private ox: number; private oz: number;
  private blocked: Uint8Array;
  private dist: Float32Array;

  constructor(terrain: Terrain, obstacles: NavObstacle[], radius: number, bodyRadius = 0.45, cell = 1, region?: NavRegion) {
    this.cell = cell;
    if (region) { this.ox = region.minX; this.oz = region.minZ; this.nx = Math.ceil((region.maxX - region.minX) / cell); this.nz = Math.ceil((region.maxZ - region.minZ) / cell); this.n = Math.max(this.nx, this.nz); this.half = (this.n * cell) / 2; }
    else { this.half = radius + cell; this.n = Math.ceil((this.half * 2) / cell); this.nx = this.nz = this.n; this.ox = this.oz = -this.half; }
    const nx = this.nx, nz = this.nz;
    this.blocked = new Uint8Array(nx * nz); this.dist = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = this.cx(i), z = this.cz(j);
      let b = region ? false : Math.hypot(x, z) > radius - 0.5;
      if (!b) {
        forEachBoxNear(terrain, x - bodyRadius - 0.01, z - bodyRadius - 0.01, x + bodyRadius + 0.01, z + bodyRadius + 0.01, (bx) => {
          if (!b && Math.abs(x - bx.x) <= bx.hx + bodyRadius && Math.abs(z - bx.z) <= bx.hz + bodyRadius && bx.top > STEP && bx.y0 < BODY_H) b = true;
        });
        if (!b) for (const o of obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + bodyRadius && (o.h ?? 4.4) > STEP) { b = true; break; }
      }
      this.blocked[j * nx + i] = b ? 1 : 0;
    }
  }

  /** Grade do mapa: retangular quando o mapa tem limites próprios, redonda no resto. */
  static forMap(map: { terrain: Terrain; obstacles: NavObstacle[]; radius: number; bounds?: NavRegion }, cell = 1): NavGrid {
    return new NavGrid(map.terrain, map.obstacles, map.radius, 0.45, cell, map.bounds);
  }

  /** Cópia que divide o mapa de bloqueios mas tem o próprio campo de distâncias: uma por bot, cada uma com o seu destino. */
  fork(): NavGrid {
    const f = Object.create(NavGrid.prototype) as NavGrid;
    Object.assign(f, { cell: this.cell, n: this.n, half: this.half, nx: this.nx, nz: this.nz, ox: this.ox, oz: this.oz, blocked: this.blocked, dist: new Float32Array(this.nx * this.nz) });
    return f;
  }

  private cx(i: number) { return this.ox + (i + 0.5) * this.cell; }
  private cz(j: number) { return this.oz + (j + 0.5) * this.cell; }
  private ix(x: number) { return Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.ox) / this.cell))); }
  private iz(z: number) { return Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.oz) / this.cell))); }

  isBlocked(x: number, z: number) { return this.blocked[this.iz(z) * this.nx + this.ix(x)] === 1; }

  /** Linha reta livre entre dois pontos (amostragem a cada meia célula). */
  clear(ax: number, az: number, bx: number, bz: number): boolean {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.ceil(d / (this.cell * 0.5));
    for (let s = 1; s < steps; s++) { const t = s / steps; if (this.isBlocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }

  /** Recalcula o campo de distâncias a partir dos alvos. Barato: ~3 mil células. */
  flow(targets: { x: number; z: number }[]) {
    this.dist.fill(Infinity);
    const starts: number[] = [];
    for (const t of targets) {
      let i = this.ix(t.x), j = this.iz(t.z);
      if (this.blocked[j * this.nx + i]) { // alvo em cima de um prédio ou laje: usa a célula livre mais perto
        let best = -1, bd = Infinity;
        for (let dj = -10; dj <= 10; dj++) for (let di = -10; di <= 10; di++) {
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz || this.blocked[jj * this.nx + ii]) continue;
          const d = di * di + dj * dj; if (d < bd) { bd = d; best = jj * this.nx + ii; }
        }
        if (best < 0) continue; i = best % this.nx; j = Math.floor(best / this.nx);
      }
      const k = j * this.nx + i; if (this.dist[k] === 0) continue; this.dist[k] = 0; starts.push(k);
    }
    // Dijkstra de verdade (fila de prioridade): cada célula é fechada uma vez só. A versão antiga (fila FIFO com relaxamento)
    // reabria células muitas vezes e custava 3 a 9 ms por busca, o suficiente para travar um quadro no celular.
    const nx = this.nx, nz = this.nz, dist = this.dist, blocked = this.blocked;
    let hs = 0;
    const push = (k: number, d: number) => {
      if (hs >= HV.length) growHeap();
      let c = hs++;
      while (c > 0) { const p = (c - 1) >> 1; if (HK[p] <= d) break; HK[c] = HK[p]; HV[c] = HV[p]; c = p; }
      HK[c] = d; HV[c] = k;
    };
    for (const k of starts) push(k, 0);
    while (hs > 0) {
      const d = HK[0], k = HV[0];
      hs--;
      if (hs > 0) { // tira a raiz e reacomoda o último elemento
        const ld = HK[hs], lv = HV[hs]; let c = 0;
        for (;;) {
          let ch = 2 * c + 1; if (ch >= hs) break;
          if (ch + 1 < hs && HK[ch + 1] < HK[ch]) ch++;
          if (HK[ch] >= ld) break;
          HK[c] = HK[ch]; HV[c] = HV[ch]; c = ch;
        }
        HK[c] = ld; HV[c] = lv;
      }
      if (d > dist[k]) continue; // entrada velha: a célula já foi fechada por um caminho melhor
      const i = k % nx, j = (k - i) / nx;
      for (let q = 0; q < 8; q++) {
        const ii = i + DI[q], jj = j + DJ[q]; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const kk = jj * nx + ii; if (blocked[kk]) continue;
        if (q >= 4 && (blocked[j * nx + ii] || blocked[jj * nx + i])) continue; // sem cortar quina
        const nd = d + DC[q]; if (nd < dist[kk]) { dist[kk] = nd; push(kk, nd); }
      }
    }
  }

  /** Direção (unitária, no plano) para o vizinho de menor distância; null se estiver sem caminho. */
  dir(x: number, z: number): { x: number; z: number } | null {
    const i = this.ix(x), j = this.iz(z), here = this.dist[j * this.nx + i];
    let bi = -1, bj = -1, bd = here;
    for (const [di, dj] of DIRS) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz) continue;
      const kk = jj * this.nx + ii; if (this.blocked[kk]) continue;
      if (di !== 0 && dj !== 0 && (this.blocked[j * this.nx + ii] || this.blocked[jj * this.nx + i])) continue;
      if (this.dist[kk] < bd) { bd = this.dist[kk]; bi = ii; bj = jj; }
    }
    if (bi < 0) return null;
    const dx = this.cx(bi) - x, dz = this.cz(bj) - z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }

  /** Centro do vizinho de menor distância (o próximo passo do caminho); null sem caminho. */
  private next(x: number, z: number): { x: number; z: number } | null {
    const i = this.ix(x), j = this.iz(z), here = this.dist[j * this.nx + i];
    let bi = -1, bj = -1, bd = here;
    for (let q = 0; q < 8; q++) {
      const ii = i + DI[q], jj = j + DJ[q]; if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz) continue;
      const kk = jj * this.nx + ii; if (this.blocked[kk]) continue;
      if (q >= 4 && (this.blocked[j * this.nx + ii] || this.blocked[jj * this.nx + i])) continue;
      if (this.dist[kk] < bd) { bd = this.dist[kk]; bi = ii; bj = jj; }
    }
    return bi < 0 ? null : { x: this.cx(bi), z: this.cz(bj) };
  }

  /**
   * Rotas diferentes de `start` até `goals`: a mais curta e, depois, outras que fogem dela (cada rota nova não pode passar a menos de
   * `corredor` metros das anteriores, exceto perto da saída e da chegada). Devolve cada rota como poucos pontos de passagem, com linha
   * reta livre entre eles; os últimos metros ficam de fora (ali o inimigo já enxerga o alvo). Rotas mais de `maxRazao` vezes mais
   * longas que a curta, ou que quase repetem outra, não entram. Determinístico.
   */
  routes(start: { x: number; z: number }, goals: { x: number; z: number }[], count = 3, corredor = 5, maxRazao = 1.9): { x: number; z: number }[][] {
    const g = this.fork(); g.blocked = this.blocked.slice();
    const out: { x: number; z: number }[][] = []; let shortest = 0;
    const gate = (x: number, z: number) => Math.hypot(x - start.x, z - start.z) < 16 || goals.some((q) => Math.hypot(x - q.x, z - q.z) < 14);
    for (let r = 0; r < count; r++) {
      g.flow(goals);
      const path: { x: number; z: number }[] = [{ x: start.x, z: start.z }];
      let cur = { x: start.x, z: start.z }, len = 0;
      for (let step = 0; step < 600; step++) {
        const nx = g.next(cur.x, cur.z); if (!nx) break;
        len += Math.hypot(nx.x - cur.x, nx.z - cur.z); path.push(nx); cur = nx;
        if (g.cost(cur.x, cur.z) === 0) break; // chegou na célula do alvo
      }
      if (g.cost(cur.x, cur.z) !== 0) break; // sem caminho
      if (r === 0) shortest = len;
      // fecha o corredor desta rota para a próxima
      const rr = Math.ceil(corredor / this.cell);
      for (const p of path) {
        if (gate(p.x, p.z)) continue;
        const ci = this.ix(p.x), cj = this.iz(p.z);
        for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
          const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz || di * di + dj * dj > rr * rr) continue;
          if (!gate(this.cx(ii), this.cz(jj))) g.blocked[jj * this.nx + ii] = 1;
        }
      }
      if (r > 0 && len > shortest * maxRazao) break;
      // pontos de passagem: o mais longe que ainda se enxerga a partir do anterior
      const wps: { x: number; z: number }[] = [];
      let i = 0;
      const last = path.length - 1;
      while (i < last) {
        let j = last; while (j > i + 1 && !this.clear(path[i].x, path[i].z, path[j].x, path[j].z)) j--;
        wps.push(path[j]); i = j;
      }
      // os últimos 14 m não precisam de ponto: o inimigo já vê o alvo
      while (wps.length && goals.some((q) => Math.hypot(wps[wps.length - 1].x - q.x, wps[wps.length - 1].z - q.z) < 14)) wps.pop();
      out.push(wps);
    }
    return out;
  }

  /** Distância de caminho (em células) da posição até o alvo mais perto. */
  cost(x: number, z: number) { return this.dist[this.iz(z) * this.nx + this.ix(x)]; }
}
