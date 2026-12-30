import { clamp } from "../core/math.ts";
import type { Combatant } from "../core/kit.ts";

/**
 * Camada de locomoção, só visual (a simulação continua mirando para onde a câmera aponta):
 *  - diagonal e lateral: o corpo vira um pouco para o lado do movimento e as pernas passam a balançar
 *    na direção real do deslocamento, em vez de deslizar;
 *  - pulo: impulso, subida, ápice, queda e pouso com amortecimento proporcional à velocidade de queda.
 * Roda depois da pose de qualquer herói (cada um tem a sua cópia do ciclo de pernas).
 */
export type V3 = [number, number, number];
export type Spec = Partial<Record<string, V3 | number>>;

export interface LocoState {
  /** Ângulo suavizado do movimento em relação à mira (rad, + = para a esquerda do herói). */
  theta: number;
  wasGrounded: boolean; lastVy: number;
  /** Segundos desde que saiu do chão (Infinity no chão) e desde que pousou (Infinity sem pouso recente). */
  airT: number; landT: number; landPower: number;
}
export const newLoco = (): LocoState => ({ theta: 0, wasGrounded: true, lastVy: 0, airT: Infinity, landT: Infinity, landPower: 0 });

/** Valores de ajuste: mexa aqui para sentir melhor o jogo. */
export const LOCO = {
  /** Fração da inclinação do movimento que vira giro do corpo (o resto fica nas pernas). */
  bodyTurn: 0.55,
  /** Velocidade mínima (m/s) para considerar que está andando em alguma direção. */
  minSpeed: 1.2,
  /** Suavização do ângulo (maior = mais rápido). */
  follow: 10,
  launch: 0.14,
  landTime: 0.32,
  /** Pouso forte (queda de mais de ~7 m): o clipe `land_hard` toca por mais tempo, junto com o agachamento. */
  hardLandTime: 0.85, hardPower: 0.85,
  /** Queda (m/s) que gera o pouso máximo. */
  hardLanding: 14,
} as const;

/** Ângulo (rad, -PI/2..PI/2) do movimento relativo à frente do herói; ré vira o mesmo eixo (as pernas só invertem a fase). */
export function moveAngle(vx: number, vz: number, yaw: number): number {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const lx = fz, lz = -fx;
  let th = Math.atan2(vx * lx + vz * lz, vx * fx + vz * fz);
  if (th > Math.PI / 2) th -= Math.PI; else if (th < -Math.PI / 2) th += Math.PI;
  return th;
}

function rotY(v: V3, a: number): V3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}

export interface LocoOut { yawOffset: number }

/** Heróis em estado especial (voo, investida, teia) mandam na própria pose: a camada fica de fora. */
export const isSpecial = (c: Combatant) => c.moveLock || c.gravityScale !== 1;

/** Avança o estado; devolve o giro extra do corpo (rad). */
export function stepLoco(st: LocoState, c: Combatant, dt: number): LocoOut {
  const sp = Math.hypot(c.vel.x, c.vel.z);
  // pouso / decolagem
  if (c.grounded && !st.wasGrounded) { st.landT = 0; st.landPower = clamp(-st.lastVy / LOCO.hardLanding, 0.15, 1); st.airT = Infinity; }
  if (!c.grounded && st.wasGrounded) { st.airT = 0; st.landT = Infinity; }
  if (!c.grounded) st.airT += dt;
  if (st.landT !== Infinity) { st.landT += dt; if (st.landT > (st.landPower >= LOCO.hardPower ? LOCO.hardLandTime : LOCO.landTime)) st.landT = Infinity; }
  st.wasGrounded = c.grounded; st.lastVy = c.vel.y;

  const want = c.grounded && sp > LOCO.minSpeed && !isSpecial(c) ? moveAngle(c.vel.x, c.vel.z, c.yaw) : 0;
  st.theta += (want - st.theta) * Math.min(1, LOCO.follow * dt);
  return { yawOffset: st.theta * LOCO.bodyTurn };
}

const LEGS = ["thighL", "calfL", "footL", "thighR", "calfR", "footR"] as const;
const ARMS = ["upperArmL", "foreArmL", "upperArmR", "foreArmR"] as const;
const REST: V3 = [0, -1, 0];

/** Mistura de pose: devolve `base` empurrada para `to` com peso `w` (0..1). */
function mixKey(spec: Spec, key: string, to: V3, w: number) {
  const b = (spec[key] as V3 | undefined) ?? REST;
  const m: V3 = [b[0] + (to[0] - b[0]) * w, b[1] + (to[1] - b[1]) * w, b[2] + (to[2] - b[2]) * w];
  const l = Math.hypot(m[0], m[1], m[2]) || 1;
  spec[key] = [m[0] / l, m[1] / l, m[2] / l];
}

/** Aplica a camada sobre a pose já montada pelo herói (altera `spec`). */
/**
 * `clipDriven`: o corpo é animado por clipes em 8 direções (locoBlend.ts) e fica de frente para a mira, sem giro extra; então as
 * pernas e os braços procedurais não levam mais a rotação de diagonal (era ela que desencontrava mão, escudo e martelo).
 */
export function applyLoco(spec: Spec, st: LocoState, c: Combatant, clipDriven = false) {
  if (isSpecial(c)) return;
  if (c.grounded) {
    // pernas na direção real do movimento; braços ficam apontando para a mira
    const psi = clipDriven ? 0 : st.theta * LOCO.bodyTurn, legs = clipDriven ? 0 : st.theta - psi;
    if (!clipDriven && Math.abs(st.theta) > 0.02) {
      for (const k of LEGS) { const v = spec[k] as V3 | undefined; if (v) spec[k] = rotY(v, legs); }
      for (const k of ARMS) { const v = spec[k] as V3 | undefined; if (v) spec[k] = rotY(v, -psi); }
    }
  }
  // pouso: agacha amortecendo, mais fundo quanto mais rápida a queda
  if (c.grounded && st.landT !== Infinity) {
    const p = Math.max(0, Math.sin(Math.min(1, st.landT / LOCO.landTime) * Math.PI)) * st.landPower; // pouso forte dura mais (clipe), mas o agachamento procedural é só o primeiro trecho
    mixKey(spec, "thighL", [0.12, -0.45, 0.9], p); mixKey(spec, "calfL", [0.05, -0.55, -0.85], p);
    mixKey(spec, "thighR", [-0.12, -0.45, 0.9], p); mixKey(spec, "calfR", [-0.05, -0.55, -0.85], p);
    mixKey(spec, "upperArmL", [0.55, -0.55, 0.6], p * 0.8); mixKey(spec, "upperArmR", [-0.55, -0.55, 0.6], p * 0.8);
    spec.lift = ((spec.lift as number | undefined) ?? 0) - 0.12 * p;
    return;
  }
  if (c.grounded) return;
  // no ar
  const vy = c.vel.y, a = st.airT;
  if (a < 0.07) {
    // antecipação (agachar): só visual, os primeiros quadros do pulo mostram o corpo carregado antes de esticar
    const q = (1 - a / 0.07) * 0.75;
    mixKey(spec, "thighL", [0.12, -0.45, 0.9], q); mixKey(spec, "calfL", [0.05, -0.55, -0.85], q);
    mixKey(spec, "thighR", [-0.12, -0.45, 0.9], q); mixKey(spec, "calfR", [-0.05, -0.55, -0.85], q);
    mixKey(spec, "upperArmL", [0.55, -0.55, 0.6], q * 0.6); mixKey(spec, "upperArmR", [-0.55, -0.55, 0.6], q * 0.6);
    spec.lift = ((spec.lift as number | undefined) ?? 0) - 0.1 * q;
  } else if (a < LOCO.launch) {
    // impulso: pernas esticam para baixo, braços sobem
    const w = Math.sin((a / LOCO.launch) * Math.PI * 0.5);
    mixKey(spec, "thighL", [0.05, -1, -0.15], w); mixKey(spec, "calfL", [0.02, -1, -0.1], w);
    mixKey(spec, "thighR", [-0.05, -1, -0.15], w); mixKey(spec, "calfR", [-0.02, -1, -0.1], w);
    mixKey(spec, "upperArmL", [0.35, -0.3, 0.9], w * 0.9); mixKey(spec, "upperArmR", [-0.35, -0.3, 0.9], w * 0.9);
  } else if (vy > 1.5) {
    // subida: joelhos recolhidos
    mixKey(spec, "thighL", [0.1, -0.7, 0.7], 0.9); mixKey(spec, "calfL", [0.05, -0.8, -0.6], 0.9);
    mixKey(spec, "thighR", [-0.1, -0.95, 0.25], 0.9); mixKey(spec, "calfR", [-0.05, -0.85, -0.5], 0.9);
    mixKey(spec, "upperArmL", [0.45, -0.5, 0.75], 0.7); mixKey(spec, "upperArmR", [-0.45, -0.5, 0.75], 0.7);
  } else if (vy > -2.5) {
    // ápice: braços abertos, pernas soltas
    mixKey(spec, "thighL", [0.2, -1, 0.15], 0.9); mixKey(spec, "calfL", [0.05, -0.9, -0.4], 0.9);
    mixKey(spec, "thighR", [-0.2, -1, 0.05], 0.9); mixKey(spec, "calfR", [-0.05, -0.9, -0.3], 0.9);
    mixKey(spec, "upperArmL", [0.85, -0.2, 0.15], 0.85); mixKey(spec, "upperArmR", [-0.85, -0.2, 0.15], 0.85);
  } else {
    // queda: pernas esticadas se preparando, braços para cima e para fora freando
    const f = clamp((-vy - 2.5) / 8, 0, 1);
    mixKey(spec, "thighL", [0.14, -1, 0.1], 0.9); mixKey(spec, "calfL", [0.05, -1, -0.05], 0.9);
    mixKey(spec, "thighR", [-0.14, -1, 0.05], 0.9); mixKey(spec, "calfR", [-0.05, -1, -0.05], 0.9);
    mixKey(spec, "upperArmL", [0.7, 0.1, 0.35], 0.5 + 0.4 * f); mixKey(spec, "upperArmR", [-0.7, 0.1, 0.35], 0.5 + 0.4 * f);
    mixKey(spec, "foreArmL", [0.5, 0.35, 0.4], 0.6 * f); mixKey(spec, "foreArmR", [-0.5, 0.35, 0.4], 0.6 * f);
  }
}
