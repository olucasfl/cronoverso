import type { HeroId } from "./types";

/** Golpe rápido universal (tecla F): rápido e fraco de propósito (dano baixo, recarga curta). Não substitui habilidade nenhuma: fecha inimigo colado ou corta um tiro/recarga. */
export interface MeleeSpec {
  dmg: number; range: number; cd: number; knock: number;
  /** Multiplicador de dano (e queda leve no alvo) quando o golpe sai com o herói no ar. */
  airBonus?: number;
  /** Dano extra garantido em alvo Enredado (a teia estoura). */
  entangledBonus?: number;
}
export const MELEE: Record<HeroId, MeleeSpec> = {
  bastiao: { dmg: 18, range: 3.0, cd: 0.5, knock: 2 },
  estrondo: { dmg: 18, range: 3.0, cd: 0.5, knock: 0 },
  armadura: { dmg: 15, range: 2.8, cd: 0.45, knock: 1 },
  colosso: { dmg: 24, range: 3.2, cd: 0.55, knock: 4 },
  optimus: { dmg: 20, range: 3.0, cd: 0.5, knock: 2 },
  tecelao: { dmg: 14, range: 3.2, cd: 0.4, knock: 0, airBonus: 1.25, entangledBonus: 20 },
};
/** O golpe acerta durante estes segundos (cada alvo uma vez só). */
export const MELEE_WINDOW = 0.15;
/** Meio ângulo do cone frontal (rad, ~52°). */
export const MELEE_HALF = 0.9;
/** Depois do golpe o corpo fica "preso" neste tempo extra: os disparos primários não saem (resposta imediata, sem tiro pela metade). */
export const MELEE_RECOVER = 0.12;
export const MELEE_HITSTOP_MS = 35;

/** Estado do golpe em andamento. */
export interface MeleeState { until: number; dir: { x: number; y: number; z: number }; hit: string[]; n: number }
