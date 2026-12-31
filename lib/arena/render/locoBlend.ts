/**
 * Locomoção em 8 direções por mistura de clipes (puro, sem three: roda no `node --test`).
 * Em vez de escolher UM clipe por faixa de ângulo (o que trocava de clipe e girava o corpo na diagonal), todos os clipes de
 * andar/correr tocam juntos, com pesos que variam contínuos com a direção e com a velocidade, e com as passadas alinhadas.
 */
export interface Dir4 { f: number; b: number; l: number; r: number }

/** Pesos frente/trás/esquerda/direita para um ângulo de movimento relativo à mira (rad; 0 = frente, + = esquerda, ±PI = trás). Somam 1. */
export function dirWeights(theta: number): Dir4 {
  const c = Math.cos(theta), s = Math.sin(theta);
  const f = Math.max(0, c), b = Math.max(0, -c), l = Math.max(0, s), r = Math.max(0, -s);
  const sum = f + b + l + r || 1;
  return { f: f / sum, b: b / sum, l: l / sum, r: r / sum };
}

/** Faixas de velocidade (m/s) em que o andar vira correr e o correr vira corrida forte (só para frente). */
export const LOCO_SPEED = { runFrom: 2.2, runTo: 4.2, sprintFrom: 5.2, sprintTo: 6.6 } as const;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Quanto de andar, correr e correr forte a velocidade pede (somam 1). */
export function speedWeights(sp: number): { walk: number; run: number; sprint: number } {
  const run = smooth(LOCO_SPEED.runFrom, LOCO_SPEED.runTo, sp);
  return { walk: 1 - run, run: run * (1 - smooth(LOCO_SPEED.sprintFrom, LOCO_SPEED.sprintTo, sp)), sprint: run * smooth(LOCO_SPEED.sprintFrom, LOCO_SPEED.sprintTo, sp) };
}

/** Nome dos clipes que entram na mistura, na ordem usada por `memberWeights`. */
export const LOCO_MEMBERS = [
  "mv_walk_f", "mv_walk_b", "mv_walk_l", "mv_walk_r",
  "mv_run_f", "mv_run_b", "mv_run_l", "mv_run_r",
  "mv_sprint_f",
] as const;

/**
 * Peso de cada clipe da mistura. Para frente, a corrida forte substitui a corrida comum; para os lados e para trás só existe corrida comum.
 * A soma é sempre 1.
 */
export function memberWeights(d: Dir4, sp: number): number[] {
  const s = speedWeights(sp);
  return [
    d.f * s.walk, d.b * s.walk, d.l * s.walk, d.r * s.walk,
    d.f * s.run, d.b * (s.run + s.sprint), d.l * (s.run + s.sprint), d.r * (s.run + s.sprint),
    d.f * s.sprint,
  ];
}

/**
 * Deslocamento de fase (0..1) que alinha o clipe B ao A comparando a pose das pernas: com `p` a fase de A, B fica na fase `(p + d) % 1`.
 * `a` e `b` são quaternions por quadro e por osso (`n * K * 4`); `bones` são os índices dos ossos de perna dentro dos `K`.
 */
export function alignPhase(a: ArrayLike<number>, na: number, b: ArrayLike<number>, nb: number, K: number, bones: number[], steps = 48, samples = 24): number {
  let best = 0, bestErr = Infinity;
  for (let k = 0; k < steps; k++) {
    const d = k / steps; let err = 0;
    for (let s = 0; s < samples; s++) {
      const p = s / samples;
      const fa = Math.floor(p * na) % na, fb = Math.floor(((p + d) % 1) * nb) % nb;
      for (const bi of bones) {
        const ia = (fa * K + bi) * 4, ib = (fb * K + bi) * 4;
        const dot = Math.abs(a[ia] * b[ib] + a[ia + 1] * b[ib + 1] + a[ia + 2] * b[ib + 2] + a[ia + 3] * b[ib + 3]);
        err += 1 - Math.min(1, dot);
      }
    }
    if (err < bestErr - 1e-12) { bestErr = err; best = d; }
  }
  return best;
}
