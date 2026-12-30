/**
 * Velocidade por direção do movimento em relação à mira: andar de frente é o mais rápido, de lado um pouco menos e de ré o menos.
 * É uma elipse sobre o vetor de entrada (já limitado a tamanho 1): a diagonal nunca ganha bônus.
 */
export const DIR_SPEED = { forward: 1, strafe: 0.92, back: 0.85 } as const;

/** Fator (0..1) a multiplicar na velocidade. `mx/mz` = entrada de movimento; `ax/az` = direção horizontal da mira. */
export function dirSpeedFactor(mx: number, mz: number, ax: number, az: number): number {
  const al = Math.hypot(ax, az), ml = Math.hypot(mx, mz);
  if (al < 1e-4 || ml < 1e-4) return 1;
  const fx = ax / al, fz = az / al;
  const f = (mx * fx + mz * fz) / ml;        // + frente, - ré
  const l = (mx * fz - mz * fx) / ml;        // lateral (sinal não importa)
  return Math.hypot(f * (f >= 0 ? DIR_SPEED.forward : DIR_SPEED.back), l * DIR_SPEED.strafe);
}
