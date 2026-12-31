/**
 * Para onde o corpo "olha" em cada clipe do Mixamo.
 *
 * Os clipes de locomoção do pacote não são neutros: o sprint carrega uns 22 graus de giro na pelve e 38 no peito, as passadas
 * laterais têm a pelve virada ~78 graus para o lado do movimento e as esperas de combate ficam de lado (45 a 67 graus). Como o
 * corpo do herói já olha para a mira, isso aparecia como "andar de lado" e, ao trocar de clipe, como um tranco de dezenas de graus.
 * Aqui só mora a decisão (sem three, testável): dado o quanto o clipe gira o corpo, quanto precisa girar de volta.
 * Ângulos em rad, + = virado para a esquerda do herói (o corpo olha para +z, a esquerda dele é +x).
 */
export interface Facing { pel: number; chest: number }

/** Correção a aplicar: gira a pelve (e tudo acima dela) `pel` e o peito mais `chest` (repartido pela coluna). */
export interface FacingFix { pel: number; chest: number }

/** Quanto a pelve acompanha a direção do movimento nas passadas laterais (o resto do giro fica na coluna, o peito segue a mira). */
export const PEL_LEAD = 0.3;
/** Fração da inclinação medida que a espera de combate mantém (0,2: uns 11 a 13 graus de guarda) (postura de guarda sem ficar de lado). */
export const IDLE_KEEP = 0.2;

/** Nomes dos clipes de ciclo de passada (a locomoção mistura estes entre si). */
export const GAIT_CLIPS = ["walk", "run", "sprint", "strafe_left_walk", "strafe_left", "strafe_right_walk", "strafe_right", "walk_back", "run_back"] as const;
export const isGaitClip = (name: string) => (GAIT_CLIPS as readonly string[]).includes(name);

/**
 * Janela (s do clipe) em que se mede para onde o corpo olha nos golpes e tiros: o auge, quando a simulação solta o projétil ou o dano.
 * Fica de olho em `from` de `OVERS` e `MELEE_CLIPS` (locoBrain.ts): o auge cai ~0,05 s depois dele.
 */
export const OVER_WINDOW: Record<string, [number, number]> = {
  attack_repulsor: [0.8, 1.2], ability_beam: [0.5, 1.6], attack_web: [0.5, 0.9], attack_shield_bash: [0.3, 0.7], ability_throw: [0.8, 1.2],
  attack_hammer: [0.45, 0.85], ability_lightning: [0.9, 1.5], melee_punch: [0.4, 0.8], melee_kick: [0.2, 0.6], melee_kick2: [0.02, 0.4],
};
const ATTACK = new Set(Object.keys(OVER_WINDOW));
/** Reação a dano: mantém uma parte do giro do clipe (é um tranco, não precisa ficar centrada). */
export const HIT_KEEP = 0.4;

/** Alvo de cada clipe de jogo, ou null se o clipe fica como veio (lobby, pódio, reações, golpes). */
export function facingTarget(name: string, m: Facing): Facing | null {
  if (name === "walk" || name === "run" || name === "sprint" || name === "walk_back" || name === "run_back") return { pel: 0, chest: 0 };
  if (name.startsWith("strafe_left")) return { pel: PEL_LEAD * (Math.PI / 2), chest: 0 };
  if (name.startsWith("strafe_right")) return { pel: -PEL_LEAD * (Math.PI / 2), chest: 0 };
  if (name === "play_idle") return { pel: m.pel * IDLE_KEEP, chest: m.chest * IDLE_KEEP };
  if (name === "jump" || name === "fall" || name === "land" || ATTACK.has(name)) return { pel: 0, chest: 0 };
  if (name === "hit_react" || name === "hit_react_big") return { pel: m.pel * HIT_KEEP, chest: m.chest * HIT_KEEP };
  return null;
}

/** Para onde pelve e peito olham (rad) nos quadros amostrados de um clipe (`frames`, crescente). */
export interface Heading { frames: number[]; pel: number[]; chest: number[] }

/**
 * Quanto da oscilação do clipe em torno da média é desfeita (0 = só desloca tudo pela média; 1 = deixa o corpo cravado no alvo).
 * A espera de combate do Homem de Ferro, por exemplo, gira o corpo uns 85 graus de um lado para o outro ao longo do ciclo.
 */
export function flattenOf(name: string): number {
  if (name === "play_idle") return 0.85;
  if (isGaitClip(name) || name === "jump" || name === "fall" || name === "land") return 0.5;
  return 0;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Valor amostrado interpolado no quadro `f` (pelo caminho curto entre ângulos; fora da faixa vale a ponta). */
export function headingAt(vals: number[], frames: number[], f: number): number {
  const n = vals.length;
  if (n === 0) return 0;
  if (f <= frames[0]) return vals[0];
  if (f >= frames[n - 1]) return vals[n - 1];
  let i = 0; while (i < n - 2 && f > frames[i + 1]) i++;
  const t = (f - frames[i]) / Math.max(1e-9, frames[i + 1] - frames[i]);
  return vals[i] + wrap(vals[i + 1] - vals[i]) * t;
}

/** Correção do quadro `f`: leva a medida ao alvo e, conforme `flattenOf`, também desfaz parte da oscilação do clipe. */
export function facingFix(name: string, m: Facing, hs?: Heading, f = 0): FacingFix | null {
  const t = facingTarget(name, m);
  if (!t) return null;
  const rho = hs ? flattenOf(name) : 0;
  const dp = rho ? wrap(headingAt(hs!.pel, hs!.frames, f) - m.pel) : 0, dc = rho ? wrap(headingAt(hs!.chest, hs!.frames, f) - m.chest) : 0;
  const pel = (t.pel - m.pel) - rho * dp;
  return { pel, chest: ((t.chest - m.chest) - rho * dc) - pel };
}

/** Média circular de ângulos (rad). */
export function circMean(a: ArrayLike<number>): number {
  let s = 0, c = 0;
  for (let i = 0; i < a.length; i++) { s += Math.sin(a[i]); c += Math.cos(a[i]); }
  return Math.atan2(s, c);
}

/** Fase (0..1) do menor valor de uma série de alturas de um ciclo; no empate, a média circular das fases dentro de `tol`. */
export function lowestPhase(h: ArrayLike<number>, tol = 0.004): number {
  const n = h.length; if (n === 0) return 0;
  let m = Infinity; for (let i = 0; i < n; i++) m = Math.min(m, h[i]);
  const ph: number[] = [];
  for (let i = 0; i < n; i++) if (h[i] - m <= tol) ph.push((i / n) * Math.PI * 2);
  const a = circMean(ph);
  return ((a / (Math.PI * 2)) % 1 + 1) % 1;
}
