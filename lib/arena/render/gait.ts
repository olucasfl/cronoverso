/**
 * Mistura contínua da locomoção (sem three, testável).
 *
 * Em vez de escolher UM clipe por faixa de ângulo (e trocar de repente na borda), o ângulo do movimento em relação à mira e a
 * velocidade viram pesos suaves sobre os clipes de passada (frente, esquerda, direita, ré; cada um em andar e correr). Todos
 * andam na mesma fase (o pé esquerdo toca o chão em fase 0 em todos), então misturar não faz o pé escorregar nem travar, e a
 * velocidade do ciclo vem da distância que a mistura percorre por passada.
 */
import { clamp } from "../core/math.ts";

export const wrapAngle = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export interface GaitSpec { name: string; /** m/s que o clipe cobre no chão */ speed: number; /** s do ciclo */ dur: number }
export interface GaitTable { fwd: GaitSpec[]; left: GaitSpec[]; right: GaitSpec[]; back: GaitSpec[] }

/** Ajustes: mexa aqui para sentir melhor o jogo. */
export const GAIT = {
  /** Abaixo disto o herói está parado (só a espera); acima de `runFull` só valem os clipes de passada. */
  idleBelow: 0.45, idleFull: 1.7,
  /** Limites do `timeScale` do ciclo (relativo ao ritmo natural do clipe misturado). */
  tsMin: 0.55, tsMax: 2.0,
  /** Rapidez com que o ângulo suavizado acompanha o movimento (1/s): rápido quando devagar (a pose é quase toda espera), calmo correndo. */
  followSlow: 28, followFast: 11,
  /** Tempo (s) para um peso ir de 0 a 1 (e vice-versa): limita o salto por quadro a dt / fade. */
  fade: 0.12,
} as const;

/** Pesos de direção para um ângulo (rad, 0 = frente, + = esquerda, ±PI = ré): frente, lado, ré; o lado é `theta > 0 ? esquerda : direita`. */
export function dirWeights(theta: number): { f: number; s: number; b: number } {
  const a = Math.abs(wrapAngle(theta)), q = Math.PI / 2;
  if (a <= q) return { f: 1 - a / q, s: a / q, b: 0 };
  const s = (Math.PI - a) / q;
  return { f: 0, s, b: 1 - s };
}

/** Mistura de velocidade dentro de uma direção: interpola entre os clipes vizinhos pela velocidade que cada um cobre. */
export function speedBlend(list: GaitSpec[], s: number): { name: string; w: number }[] {
  if (list.length === 1 || s <= list[0].speed) return [{ name: list[0].name, w: 1 }];
  const last = list[list.length - 1];
  if (s >= last.speed) return [{ name: last.name, w: 1 }];
  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i], b = list[i + 1];
    if (s <= b.speed) { const t = (s - a.speed) / (b.speed - a.speed); return [{ name: a.name, w: 1 - t }, { name: b.name, w: t }]; }
  }
  return [{ name: last.name, w: 1 }];
}

export interface GaitMix { weights: Record<string, number>; /** ciclos por segundo da mistura */ rate: number }

/** Pesos (somam 1) sobre os clipes de passada, e quantos ciclos por segundo para casar a passada com a velocidade `s` (m/s). */
export function gaitMix(table: GaitTable, theta: number, s: number): GaitMix {
  const d = dirWeights(theta), side = theta > 0 ? table.left : table.right;
  const weights: Record<string, number> = {};
  const add = (list: GaitSpec[], k: number) => { if (k <= 0) return; for (const e of speedBlend(list, s)) weights[e.name] = (weights[e.name] ?? 0) + e.w * k; };
  add(table.fwd, d.f); add(side, d.s); add(table.back, d.b);
  const spec = new Map<string, GaitSpec>();
  for (const l of [table.fwd, table.left, table.right, table.back]) for (const e of l) spec.set(e.name, e);
  let stride = 0, r0 = 0;
  for (const [n, w] of Object.entries(weights)) { const e = spec.get(n)!; stride += w * e.speed * e.dur; r0 += w / e.dur; }
  const natural = s / Math.max(stride, 1e-3);
  const rate = clamp(natural, r0 * GAIT.tsMin, r0 * GAIT.tsMax);
  return { weights, rate };
}

/** Peso da espera: 1 parado, 0 correndo. */
export const idleWeight = (s: number) => 1 - smooth(GAIT.idleBelow, GAIT.idleFull, s);

export interface GaitState { theta: number; speed: number }
export const newGait = (): GaitState => ({ theta: 0, speed: 0 });

/** Ângulo do movimento no referencial do herói: fwd = componente para a frente, lat = para a esquerda (m/s). */
export function stepGait(st: GaitState, fwd: number, lat: number, dt: number): GaitState {
  const s = Math.hypot(fwd, lat);
  st.speed = s;
  if (s > 0.35) {
    const want = Math.atan2(lat, fwd);
    const k = GAIT.followSlow + (GAIT.followFast - GAIT.followSlow) * smooth(1.5, 4, s);
    st.theta = wrapAngle(st.theta + wrapAngle(want - st.theta) * Math.min(1, k * dt));
  }
  return st;
}

/** Normaliza para somar 1 (descarta o que for desprezível). */
export function normalize(w: Record<string, number>): Record<string, number> {
  let sum = 0; for (const k in w) sum += w[k];
  if (sum <= 1e-9) return w;
  const out: Record<string, number> = {};
  for (const k in w) { const v = w[k] / sum; if (v > 1e-4) out[k] = v; }
  return out;
}

/**
 * Leva os pesos atuais aos alvos em linha reta: todos andam a mesma fração do caminho, de modo que o maior deles muda no máximo
 * `dt / fade` por quadro (nunca há salto) e a soma continua 1 (se os alvos somam 1). Começando vazio, assume o alvo na hora.
 * Altera e devolve `cur`.
 */
export function rampWeights(cur: Map<string, number>, target: Record<string, number>, dt: number, fade: number): Map<string, number> {
  if (cur.size === 0) { for (const k in target) if (target[k] > 0) cur.set(k, target[k]); return cur; }
  const step = dt / Math.max(fade, 1e-3);
  for (const k in target) if (!cur.has(k)) cur.set(k, 0);
  let maxd = 0;
  for (const [k, w] of cur) maxd = Math.max(maxd, Math.abs((target[k] ?? 0) - w));
  const f = maxd <= step ? 1 : step / maxd;
  for (const [k, w] of cur) {
    const t = target[k] ?? 0, nw = w + (t - w) * f;
    if (nw <= 1e-4 && t === 0) cur.delete(k); else cur.set(k, nw);
  }
  return cur;
}
