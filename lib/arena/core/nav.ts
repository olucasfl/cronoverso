import type { Terrain } from "./terrain.ts";

/**
 * Grade de navegação dos inimigos terrestres da Horda. Pura e determinística.
 * Uma busca em largura a partir dos alvos (jogadores) vale para todos os inimigos: cada um desce o gradiente.
 * Só trata o nível do chão; lajes e telhados não entram (quem sobe até lá são os voadores e os heróis).
 */
export interface NavObstacle { x: number; z: number; r: number; h?: number }

const SQRT2 = Math.SQRT2;
const DIRS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQRT2], [-1, 1, SQRT2], [1, -1, SQRT2], [-1, -1, SQRT2]];
/** Um corpo em pé tem ~1,8 m: caixa cujo vão por baixo é menor que isso bloqueia; degrau menor que isto sobe andando. */
const BODY_H = 1.8, STEP = 0.55;

export class NavGrid {
  readonly cell: number; readonly n: number; readonly half: number;
  private blocked: Uint8Array;
  private dist: Float32Array;
  private queue: Int32Array;

  constructor(terrain: Terrain, obstacles: NavObstacle[], radius: number, bodyRadius = 0.45, cell = 1) {
    this.cell = cell; this.half = radius + cell; this.n = Math.ceil((this.half * 2) / cell);
    this.blocked = new Uint8Array(this.n * this.n); this.dist = new Float32Array(this.n * this.n); this.queue = new Int32Array(this.n * this.n);
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      const x = this.cx(i), z = this.cz(j);
      let b = Math.hypot(x, z) > radius - 0.5;
      if (!b) {
        for (const bx of terrain.boxes) {
          if (Math.abs(x - bx.x) <= bx.hx + bodyRadius && Math.abs(z - bx.z) <= bx.hz + bodyRadius && bx.top > STEP && bx.y0 < BODY_H) { b = true; break; }
        }
        if (!b) for (const o of obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + bodyRadius && (o.h ?? 4.4) > STEP) { b = true; break; }
      }
      this.blocked[j * this.n + i] = b ? 1 : 0;
    }
  }

  /** Cópia que divide o mapa de bloqueios mas tem o próprio campo de distâncias: uma por bot, cada uma com o seu destino. */
  fork(): NavGrid {
    const f = Object.create(NavGrid.prototype) as NavGrid;
    Object.assign(f, { cell: this.cell, n: this.n, half: this.half, blocked: this.blocked, dist: new Float32Array(this.n * this.n), queue: new Int32Array(this.n * this.n) });
    return f;
  }

  private cx(i: number) { return -this.half + (i + 0.5) * this.cell; }
  private cz(j: number) { return -this.half + (j + 0.5) * this.cell; }
  private ix(x: number) { return Math.min(this.n - 1, Math.max(0, Math.floor((x + this.half) / this.cell))); }
  private iz(z: number) { return Math.min(this.n - 1, Math.max(0, Math.floor((z + this.half) / this.cell))); }

  isBlocked(x: number, z: number) { return this.blocked[this.iz(z) * this.n + this.ix(x)] === 1; }

  /** Linha reta livre entre dois pontos (amostragem a cada meia célula). */
  clear(ax: number, az: number, bx: number, bz: number): boolean {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.ceil(d / (this.cell * 0.5));
    for (let s = 1; s < steps; s++) { const t = s / steps; if (this.isBlocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }

  /** Recalcula o campo de distâncias a partir dos alvos. Barato: ~3 mil células. */
  flow(targets: { x: number; z: number }[]) {
    this.dist.fill(Infinity);
    let head = 0, tail = 0;
    for (const t of targets) {
      let i = this.ix(t.x), j = this.iz(t.z);
      if (this.blocked[j * this.n + i]) { // alvo em cima de um prédio ou laje: usa a célula livre mais perto
        let best = -1, bd = Infinity;
        for (let dj = -10; dj <= 10; dj++) for (let di = -10; di <= 10; di++) {
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= this.n || jj >= this.n || this.blocked[jj * this.n + ii]) continue;
          const d = di * di + dj * dj; if (d < bd) { bd = d; best = jj * this.n + ii; }
        }
        if (best < 0) continue; i = best % this.n; j = Math.floor(best / this.n);
      }
      const k = j * this.n + i; if (this.dist[k] === 0) continue; this.dist[k] = 0; this.queue[tail++] = k;
    }
    // Dijkstra simplificado: fila FIFO com relaxamento (custos 1 e raiz de 2 convergem em poucas passadas)
    while (head < tail) {
      const k = this.queue[head++], i = k % this.n, j = (k - i) / this.n, dk = this.dist[k];
      for (const [di, dj, c] of DIRS) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= this.n || jj >= this.n) continue;
        const kk = jj * this.n + ii; if (this.blocked[kk]) continue;
        if (di !== 0 && dj !== 0 && (this.blocked[j * this.n + ii] || this.blocked[jj * this.n + i])) continue; // sem cortar quina
        const nd = dk + c; if (nd < this.dist[kk]) { this.dist[kk] = nd; if (tail < this.queue.length) this.queue[tail++] = kk; }
      }
      if (tail >= this.queue.length - 8) { this.queue.copyWithin(0, head, tail); tail -= head; head = 0; }
    }
  }

  /** Direção (unitária, no plano) para o vizinho de menor distância; null se estiver sem caminho. */
  dir(x: number, z: number): { x: number; z: number } | null {
    const i = this.ix(x), j = this.iz(z), here = this.dist[j * this.n + i];
    let bi = -1, bj = -1, bd = here;
    for (const [di, dj] of DIRS) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= this.n || jj >= this.n) continue;
      const kk = jj * this.n + ii; if (this.blocked[kk]) continue;
      if (di !== 0 && dj !== 0 && (this.blocked[j * this.n + ii] || this.blocked[jj * this.n + i])) continue;
      if (this.dist[kk] < bd) { bd = this.dist[kk]; bi = ii; bj = jj; }
    }
    if (bi < 0) return null;
    const dx = this.cx(bi) - x, dz = this.cz(bj) - z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }

  /** Distância de caminho (em células) da posição até o alvo mais perto. */
  cost(x: number, z: number) { return this.dist[this.iz(z) * this.n + this.ix(x)]; }
}
