import type { Combatant, Input } from "../core/kit";
import type { Animator } from "./Animator";
import type { LocoState } from "./locomotion";
import { GAIT, gaitMix, idleWeight, newGait, normalize, stepGait, type GaitTable } from "./gait";

const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Ajustes de sensação da locomoção com clipes (a mistura de passada fica em gait.ts). */
export const ANIM = {
  /** Inclinação nas curvas: rad por rad/s de giro, e o máximo. */
  bankK: 0.035, bankMax: 0.12,
} as const;

/** Sobreposições por herói: evento da simulação -> clipe de tronco/braços (início em s e velocidade) + recuo. */
interface Over { clip: string; from: number; speed: number; recoil?: number }
/**
 * `from` = ponto de soltura do clipe (medido pelo pico de extensão/velocidade da mão: tools/anims, apex) menos 0,05 s do próprio clipe,
 * para o auge do golpe cair junto com o evento da simulação (o projétil ou o dano sai no mesmo quadro).
 */
export const OVERS: Record<string, Record<string, Over>> = {
  armadura: {
    // tiro e mísseis: sem clipe. O repulsor é tiro contínuo; repetir um clipe de lançamento a cada disparo era o "movimento repetido e travado"
    // e abria os dois braços. O braço da palma fica apontado (pose do herói, ver armadura.vfx.ts) e o outro segue o clipe de andar.
    beamCharge: { clip: "ability_beam", from: 0.5, speed: 1.2 }, beamStart: { clip: "ability_beam", from: 1.09, speed: 1.0 },
  },
  tecelao: { webshot: { clip: "attack_web", from: 0.565, speed: 1.7, recoil: 0.04 } },
  bastiao: { bastiao_swing: { clip: "attack_shield_bash", from: 0.36, speed: 1.4 }, bastiao_throw: { clip: "ability_throw", from: 0.88, speed: 1.4 } },
  estrondo: {
    swing: { clip: "attack_hammer", from: 0.51, speed: 1.4 }, hammerThrow: { clip: "attack_hammer", from: 0.51, speed: 1.4 },
    boltShot: { clip: "ability_lightning", from: 0.93, speed: 1.5, recoil: 0.03 }, ultCast: { clip: "ability_lightning", from: 0.93, speed: 1.2 },
  },
};
/** Golpe rápido (F): soco, chute, soco, chute lateral. `from` põe o auge do golpe ~0,1 s depois do evento, junto com a janela de dano. */
const MELEE_CLIPS = [
  { clip: "melee_punch", from: 0.45, speed: 2.2 }, { clip: "melee_kick", from: 0.25, speed: 2.0 },
  { clip: "melee_punch", from: 0.45, speed: 2.2 }, { clip: "melee_kick2", from: 0.05, speed: 1.8 },
];
/** Eventos que não são ação do herói (sem janela de braços procedurais). */
const NOT_ACTION = /hit|stop|bounce|catch|block|parry|expire|end$|projectile|spidersense|predator|telegraph|field|chain|thunder|orb|swap|respawn|death|revive|round|boss|jump|land/i;

/** Algum comando do jogador (andar, pular, atirar, habilidade). Girar a mira não conta. */
export function inputBusy(i: Input | undefined | null): boolean {
  if (!i) return false;
  if (Math.abs(i.move.x) + Math.abs(i.move.z) > 0.01 || i.jump || i.jumpPressed || i.lmb || i.lmbPressed || i.melee) return true;
  for (const k in i.held) if (i.held[k as keyof typeof i.held]) return true;
  for (const k in i.pressed) if (i.pressed[k as keyof typeof i.pressed]) return true;
  return false;
}
/** Parado em combate por tanto tempo (s): só então o herói faz um gesto curto de descanso, uma vez. Antes disso fica na guarda calma. */
const REST_MIN = 14, REST_VAR = 4, REST_MAX_PLAY = 3.5;

const tables = new WeakMap<Animator, GaitTable>();
/** Clipes de passada de cada direção, do mais lento ao mais rápido, com a velocidade e a duração reais já religadas ao herói. */
function tableOf(an: Animator): GaitTable {
  let t = tables.get(an);
  if (!t) {
    const mk = (names: string[]) => names.filter((n) => an.has(n)).map((n) => ({ name: n, speed: an.speedOf(n) || 1, dur: an.durationOf(n) || 1 })).sort((a, b) => a.speed - b.speed);
    t = { fwd: mk(["walk", "run", "sprint"]), left: mk(["strafe_left_walk", "strafe_left"]), right: mk(["strafe_right_walk", "strafe_right"]), back: mk(["walk_back", "run_back"]) };
    for (const k of ["fwd", "left", "right", "back"] as const) if (!t[k].length) t[k] = t.fwd.length ? t.fwd : [{ name: "idle", speed: 1, dur: 1 }];
    tables.set(an, t);
  }
  return t;
}

export class LocoBrain {
  /** Golpe rápido (F): alterna soco e chutes; o clipe é cortado logo depois da janela de dano. */
  private meleeN = 0; private meleeEnd = 0;
  private quietSince = 0; private restGoal = REST_MIN + Math.random() * REST_VAR; private restAt = -1; private restClip = "";
  private gait = newGait(); private air = ""; private prevYaw: number | null = null;
  private bank = 0; private armsUntil = -9; private armsUntilR = -9;
  /** Giro extra do corpo (rad) e inclinação nas curvas (rad), para o chamador aplicar no pivô. */
  yawOffset = 0; roll = 0;

  /** Chamar com cada evento da simulação cujo dono é este herói. */
  onEvent(an: Animator, hero: string, kind: string, t: number, data?: Record<string, unknown>) {
    this.quietSince = t; this.cancelRest(an);
    if (kind === "meleeSwing") {
      const c = MELEE_CLIPS[this.meleeN++ % MELEE_CLIPS.length];
      if (an.has(c.clip)) { an.playOver(c.clip, { speed: c.speed, from: c.from, mask: "upper", fadeIn: 0.04, fadeOut: 0.14 }); this.meleeEnd = t + 0.42; this.armsUntil = t + 0.45; }
      return;
    }
    const o = OVERS[hero]?.[kind];
    if (o && an.has(o.clip)) {
      an.playOver(o.clip, { speed: o.speed, from: o.from, mask: "upper" });
      if (o.recoil) an.recoil(o.recoil);
      return;
    }
    if (!NOT_ACTION.test(kind)) {
      // Homem de Ferro: o tiro básico e os mísseis usam só o braço direito; a rajada (Q) usa os dois
      if (hero === "armadura" && (kind === "shot" || kind === "salvo") && data?.tag !== "Q") this.armsUntilR = t + 0.5;
      else this.armsUntil = t + 0.5;
    }
  }

  private hurtAt = -9;
  /** Dano recebido: reação leve ou pesada por cima da locomoção. Ataque em andamento não é interrompido (só leve) e há um intervalo mínimo. */
  onHurt(an: Animator, frac: number, t: number) {
    this.quietSince = t; this.cancelRest(an);
    if (t - this.hurtAt < 0.5) return;
    const big = frac >= 0.16;
    if (!big && an.overActive) return;
    const clip = big && an.has("hit_react_big") ? "hit_react_big" : "hit_react";
    if (!an.has(clip)) return;
    this.hurtAt = t;
    an.playOver(clip, { mask: "upper", speed: big ? 1.35 : 1.5, from: 0.05, fadeIn: 0.05, fadeOut: 0.2 });
  }
  /** Morte: o corpo todo cai com o clipe `death` e fica no chão. */
  onDeath(an: Animator) {
    an.stopOver(); an.setMaster(1); an.setArms(0); an.setBase("death", { fade: 0.1, speed: 1.1, restart: true });
  }

  private cancelRest(an: Animator) {
    if (this.restAt < 0) return;
    if (an.overName === this.restClip) an.cancelOver(0.12);
    this.restAt = -1; this.quietSince = Number.POSITIVE_INFINITY; // recomeça a contar na próxima parada
  }

  update(an: Animator, c: Combatant, st: LocoState, dt: number, t: number, special: boolean, aimY: number, busy = false) {
    an.setMaster(special ? 0 : 1);
    an.setArms(t < this.armsUntil ? 1 : 0, t < this.armsUntil || t < this.armsUntilR ? 1 : 0);
    an.aimPitch = Math.asin(clamp(aimY, -1, 1)) * 0.8;
    if (special) { this.prevYaw = c.yaw; this.yawOffset = 0; this.roll = 0; this.bank = 0; return; }

    if (this.meleeEnd > 0 && t > this.meleeEnd) { this.meleeEnd = 0; if (an.overName?.startsWith("melee_")) an.cancelOver(0.14); }
    const sp = Math.hypot(c.vel.x, c.vel.z);
    // inatividade longa: parado, sem comando, sem golpe nem dano. Qualquer coisa disso zera a contagem e corta o gesto em 0,12 s.
    const calm = c.grounded && sp < 0.9 && !busy && c.alive;
    if (!calm) { this.quietSince = t; this.restGoal = REST_MIN + Math.random() * REST_VAR; this.cancelRest(an); this.quietSince = t; }
    else if (this.restAt < 0) {
      if (this.quietSince === Number.POSITIVE_INFINITY) this.quietSince = t;
      if (t - this.quietSince >= this.restGoal && !an.overActive) {
        const clip = an.has("lobby_idle") ? "lobby_idle" : an.has("victory") ? "victory" : "";
        if (clip) { this.restClip = clip; this.restAt = t; an.playOver(clip, { mask: "upper", speed: 1.15, fadeIn: 0.25, fadeOut: 0.35 }); }
        else this.quietSince = t;
      }
    } else if (t - this.restAt > REST_MAX_PLAY || !an.overActive) {
      // terminou sozinho: volta à guarda e só tenta de novo depois de outro intervalo inteiro
      if (an.overName === this.restClip) an.cancelOver(0.35);
      this.restAt = -1; this.quietSince = t; this.restGoal = REST_MIN + Math.random() * REST_VAR;
    }
    // locomoção: o corpo olha SEMPRE para a mira (yawOffset 0); o que muda com a direção do movimento são só os pesos dos clipes
    // de passada (frente, lados, ré) e a velocidade do ciclo. Nada troca de repente: cada peso anda no máximo dt/fade por quadro.
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const fwd = c.vel.x * fx + c.vel.z * fz, lat = c.vel.x * fz - c.vel.z * fx; // lat > 0 = para a esquerda do herói
    stepGait(this.gait, fwd, lat, dt);
    const idleName = an.has("play_idle") ? "play_idle" : an.has("combat_idle") ? "combat_idle" : "idle";
    let air = "";
    if (!c.grounded) air = c.vel.y > 0.6 && st.airT < 0.7 ? "jump" : "fall";
    else if (st.landT !== Infinity && st.landPower > 0.5 && sp < 6) air = "land";
    if (air) {
      if (air !== this.air) {
        const fade = air === "jump" ? 0.06 : air === "land" ? 0.05 : 0.15;
        an.setBase(air, { fade, speed: air === "jump" ? 1.3 : air === "land" ? 2.4 : 1, restart: air === "jump" && st.airT < 0.06 });
      }
    } else {
      const table = tableOf(an);
      const iw = idleWeight(sp), g = gaitMix(table, this.gait.theta, sp);
      const targets: Record<string, number> = {};
      if (iw > 0) targets[idleName] = iw;
      for (const k in g.weights) targets[k] = g.weights[k] * (1 - iw);
      an.setMix(normalize(targets), GAIT.fade, g.rate);
    }
    this.air = air;
    this.yawOffset = 0;

    // inclina nas curvas
    const rate = this.prevYaw === null ? 0 : wrap(c.yaw - this.prevYaw) / Math.max(dt, 1e-3);
    this.prevYaw = c.yaw;
    const wantBank = c.grounded ? -clamp(rate * ANIM.bankK, -ANIM.bankMax, ANIM.bankMax) * Math.min(1, sp / 5) : 0;
    this.bank += (wantBank - this.bank) * Math.min(1, 8 * dt);
    this.roll = this.bank;
  }
}
