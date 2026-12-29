/** Parâmetros globais da Arena. A cápsula é a mesma para os 4 heróis (justiça de hitbox). */
export const TICK_HZ = 60;
export const DT = 1 / TICK_HZ;
export const GRAVITY = 24;

export const BODY = {
  height: 1.8,
  radius: 0.42,
  walk: 7.5, // 100% = Armadura; os outros heróis usam a porcentagem da tabela
  accel: 38,
  decel: 30,
  jump: 8.4,
} as const;

export const HITSTOP_MS = 40;

/** Carga padronizada da Ultimate (R), em pontos percentuais; vale para os 4 heróis. */
export const ULT_CHARGE = {
  /** Passiva no tempo, por segundo. */
  perSecond: 1.2,
  /** Por ponto de dano causado (100 de dano = 35%). */
  perDamage: 0.35,
  /** Por ponto de dano bloqueado com a defesa do botão direito. */
  perBlocked: 0.2,
  /** Por abate. */
  kill: 15,
  /** Por orbe de Ultimate. */
  orb: 25,
} as const;
export const FOV = { base: 65, dash: 78 } as const;

export const STORAGE_KEY = "cronoverso:arena:v1";
