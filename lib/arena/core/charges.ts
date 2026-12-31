/**
 * Cargas de habilidade (puro, sem three): uma habilidade que guarda até `max` usos, devolve um uso a cada `regen` s e pode exigir
 * `gap` s entre dois usos seguidos. Vive dentro do estado do kit, então a rede já o replica (o kit inteiro vai em JSON).
 */
export interface ChargePool { max: number; n: number; regen: number; /** Segundos até a próxima carga voltar (0 = cheio). */ t: number; gap: number; /** Instante (tempo da simulação) a partir do qual outro uso é permitido. */ nextAt: number }

export function newCharges(max: number, regen: number, gap = 0, n = max): ChargePool {
  const c = Math.max(0, Math.min(max, n));
  return { max, n: c, regen, t: c < max ? regen : 0, gap, nextAt: 0 };
}

/** Avança a recarga. `rate` > 1 recarrega mais rápido (passivas que encurtam recarga, modo de treino). */
export function stepCharges(p: ChargePool, dt: number, rate = 1): void {
  if (p.n >= p.max) { p.n = p.max; p.t = 0; return; }
  if (p.t <= 0) p.t = p.regen;
  p.t -= dt * rate;
  while (p.t <= 0 && p.n < p.max) { p.n++; p.t = p.n < p.max ? p.t + p.regen : 0; }
}

/** Dá para usar agora? (tem carga e passou o intervalo entre usos) */
export function canSpend(p: ChargePool, now: number): boolean { return p.n > 0 && now >= p.nextAt; }

/** Gasta uma carga. Devolve false (sem mudar nada) se não puder. Começa a contar a recarga se estava cheio. */
export function spendCharge(p: ChargePool, now: number): boolean {
  if (!canSpend(p, now)) return false;
  if (p.n === p.max) p.t = p.regen;
  p.n--; p.nextAt = now + p.gap;
  return true;
}

/** Devolve `k` cargas de uma vez (abate, coleta). */
export function refundCharge(p: ChargePool, k = 1): void { p.n = Math.min(p.max, p.n + k); if (p.n >= p.max) p.t = 0; }

/**
 * Encurta a espera em `s` segundos. Se o corte passa do que faltava para a próxima carga, essa carga volta e o resto
 * abate a seguinte (antes o tempo zerava e a recarga recomeçava do total, então a carga nunca voltava).
 */
export function cutRecharge(p: ChargePool, s: number): void {
  let left = s;
  while (left > 0 && p.n < p.max) {
    if (p.t > left) { p.t -= left; return; }
    left -= p.t; p.n++; p.t = p.n < p.max ? p.regen : 0;
  }
}

/** Enche todas as cargas de uma vez (recomeço, Treino sem recarga). */
export function fillCharges(p: ChargePool): void { p.n = p.max; p.t = 0; p.nextAt = 0; }

/** Segundos para o ícone da habilidade: espera entre usos se ainda há carga; senão, o tempo até a próxima carga. */
export function iconCooldown(p: ChargePool, now: number): number { return p.n > 0 ? Math.max(0, p.nextAt - now) : Math.max(0, p.t); }
