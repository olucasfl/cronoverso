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

/**
 * Carga padronizada da Ultimate (R), em pontos percentuais; vale para os 4 heróis.
 * Meta (plano de gameplay V2): a barra enche em cerca de 100 a 120 s de combate ativo (`balance.test.ts` fixa isso com um perfil nominal).
 * A ultimate é um momento que decide a luta, então ela vale a espera.
 */
export const ULT_CHARGE = {
  /** Passiva no tempo, por segundo. */
  perSecond: 0.28,
  /** Por ponto de dano causado (100 de dano = 2%). */
  perDamage: 0.02,
  /** Por ponto de dano bloqueado com a defesa do botão direito. */
  perBlocked: 0.02,
  /** Por abate. */
  kill: 4,
  /** Por orbe de Ultimate. */
  orb: 10,
} as const;
export const FOV = { base: 65, dash: 78 } as const;

export const STORAGE_KEY = "cronoverso:arena:v1";
