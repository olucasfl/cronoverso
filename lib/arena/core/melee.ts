import type { HeroId } from "./types";

/** Golpe rápido universal (tecla F): não substitui habilidade nenhuma, só fecha inimigo colado ou corta um tiro/recarga. */
export interface MeleeSpec { dmg: number; range: number; cd: number; knock: number }
export const MELEE: Record<HeroId, MeleeSpec> = {
  bastiao: { dmg: 45, range: 3.0, cd: 1.1, knock: 5 },
  estrondo: { dmg: 45, range: 3.0, cd: 1.1, knock: 0 },
  armadura: { dmg: 40, range: 2.8, cd: 1.0, knock: 2 },
  tecelao: { dmg: 38, range: 3.2, cd: 0.9, knock: 0 },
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
