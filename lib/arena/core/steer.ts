import { v, type V } from "./math.ts";

/**
 * Direção e movimento de multidão. Tudo puro e determinístico (nada de Math.random): o mesmo estado dá o mesmo passo no
 * navegador, no servidor e nos testes. Ideias dos comportamentos de direção clássicos (separação, chegada, inércia), sem dependência.
 */

/** Ruído suave e repetível por agente (valor entre -1 e 1): troca o seno igual para todos por um balanço que não se repete. */
export function smoothNoise(t: number, seed: number): number {
  const h = (n: number) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return ((x >>> 0) / 4294967296) * 2 - 1; };
  const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f);
  return h(i * 7919 + seed) * (1 - s) + h((i + 1) * 7919 + seed) * s;
}

export interface Neighbor { x: number; z: number; r: number }

/**
 * Afasta de quem está perto: soma de empurrões inversamente proporcionais à folga. Devolve um vetor no plano (comprimento até 1).
 * `margin` é o espaço extra que cada um quer ao redor.
 */
export function separation(px: number, pz: number, pr: number, others: Neighbor[], margin = 0.6): V {
  let sx = 0, sz = 0;
  for (const o of others) {
    let dx = px - o.x, dz = pz - o.z;
    const d = Math.hypot(dx, dz), want = pr + o.r + margin;
    if (d >= want) continue;
    if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
    const k = (want - d) / want; // 0 na borda, 1 colado
    sx += dx * k; sz += dz * k;
  }
  const l = Math.hypot(sx, sz);
  return l > 1 ? v(sx / l, 0, sz / l) : v(sx, 0, sz);
}

/** Fator de velocidade ao chegar: 1 longe, cai até `floor` dentro do raio de frenagem (ninguém "bate" no ponto). */
export function arriveFactor(dist: number, brake: number, floor = 0.15): number {
  if (dist >= brake) return 1;
  return Math.max(floor, dist / brake);
}

/** Gira o vetor `cur` em direção a `want` no máximo `maxTurn` rad (no plano); mantém o módulo de `want`. Inércia: nada de meia-volta em 1 quadro. */
export function turnToward(cur: V, want: V, maxTurn: number): V {
  const lw = Math.hypot(want.x, want.z);
  if (lw < 1e-4) return v(cur.x * 0.85, 0, cur.z * 0.85); // sem querer andar: freia, não trava
  const lc = Math.hypot(cur.x, cur.z);
  if (lc < 1e-4) return v(want.x, 0, want.z);
  const a0 = Math.atan2(cur.x, cur.z), a1 = Math.atan2(want.x, want.z);
  let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const a = a0 + Math.max(-maxTurn, Math.min(maxTurn, da));
  // o módulo acompanha de leve (acelera e freia sem salto)
  const l = lc + (lw - lc) * 0.35;
  return v(Math.sin(a) * l, 0, Math.cos(a) * l);
}

/** Ponto do anel de cerco: `angle` em rad ao redor do alvo, `radius` metros. */
export function ringPoint(cx: number, cz: number, angle: number, radius: number): V {
  return v(cx + Math.sin(angle) * radius, 0, cz + Math.cos(angle) * radius);
}

/** Ângulo (rad) do alvo até o ponto, no mesmo referencial de `ringPoint`. */
export function angleAround(cx: number, cz: number, x: number, z: number): number {
  return Math.atan2(x - cx, z - cz);
}

/** Diferença angular com sinal, em (-PI, PI]. */
export function angDiff(a: number, b: number): number {
  let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI; return d;
}

/**
 * Fichas de ataque: no máximo `max` dos que pedem podem atacar de perto ao mesmo tempo, por alvo. Ficam com a ficha os mais perto;
 * quem já está com ela segura por `hold` segundos (para não trocar a cada quadro) e depois descansa `rest` segundos SE há outros
 * esperando, para a vez rodar (ataca, recua, o próximo entra). Determinístico pelo tempo e pelas distâncias.
 */
export class AttackTokens {
  private held = new Map<string, { target: string; until: number }>();
  private cool = new Map<string, number>();
  private max: number; private hold: number; private rest: number;
  constructor(max = 3, hold = 1.2, rest = 2) { this.max = max; this.hold = hold; this.rest = rest; }
  /** Chamar uma vez por quadro por candidato, em qualquer ordem. */
  request(id: string, target: string, dist: number, now: number, others: { id: string; target: string; dist: number }[]): boolean {
    const mine = this.held.get(id);
    if (mine && mine.target === target && now < mine.until) return true;
    if (mine) { // a posse acabou agora: se tem gente esperando, descansa para dar a vez
      this.held.delete(id);
      if (others.some((o) => o.id !== id && o.target === target && !this.has(o.id, target, now) && now >= (this.cool.get(o.id) ?? 0))) this.cool.set(id, now + this.rest);
    }
    if (now < (this.cool.get(id) ?? 0)) return false;
    let used = 0;
    for (const [oid, h] of this.held) if (oid !== id && h.target === target && now < h.until) used++;
    if (used >= this.max) return false;
    // só pega se estiver entre os mais perto dos que ainda pedem (e não estão descansando)
    const closer = others.filter((o) => o.id !== id && o.target === target && o.dist < dist && !this.has(o.id, target, now) && now >= (this.cool.get(o.id) ?? 0)).length;
    if (closer >= this.max - used) return false;
    this.held.set(id, { target, until: now + this.hold });
    return true;
  }
  private has(id: string, target: string, now: number) { const h = this.held.get(id); return !!h && h.target === target && now < h.until; }
  release(id: string) { this.held.delete(id); this.cool.delete(id); }
  inUse(target: string, now: number): number { let n = 0; for (const h of this.held.values()) if (h.target === target && now < h.until) n++; return n; }
}
