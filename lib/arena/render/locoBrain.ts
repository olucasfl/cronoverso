import type { Combatant } from "../core/kit";
import type { Animator } from "./Animator";
import type { LocoState } from "./locomotion";

const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Ajustes de sensação da locomoção com clipes. */
export const ANIM = {
  /** Limites (m/s) entre andar, correr e correr forte. */
  walkMax: 3.3, runMax: 6.6,
  /** Faixa do `timeScale` que casa a passada com a velocidade real. */
  tsMin: 0.55, tsMax: 1.8,
  /** Tempo mínimo (s) que um estado novo precisa durar antes de trocar (evita tremida na borda). */
  dwell: 0.1,
  fade: 0.18,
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
    shot: { clip: "attack_repulsor", from: 0.87, speed: 1.6, recoil: 0.05 }, salvo: { clip: "attack_repulsor", from: 0.87, speed: 1.6, recoil: 0.05 },
    beamCharge: { clip: "ability_beam", from: 0.5, speed: 1.2 }, beamStart: { clip: "ability_beam", from: 1.09, speed: 1.0 },
  },
  tecelao: { webshot: { clip: "attack_web", from: 0.565, speed: 1.7, recoil: 0.04 } },
  bastiao: { bastiao_swing: { clip: "attack_shield_bash", from: 0.36, speed: 1.4 }, bastiao_throw: { clip: "ability_throw", from: 0.88, speed: 1.4 } },
  estrondo: {
    swing: { clip: "attack_hammer", from: 0.51, speed: 1.4 }, hammerThrow: { clip: "attack_hammer", from: 0.51, speed: 1.4 },
    boltShot: { clip: "ability_lightning", from: 0.93, speed: 1.5, recoil: 0.03 }, ultCast: { clip: "ability_lightning", from: 0.93, speed: 1.2 },
  },
};
/** Eventos que não são ação do herói (sem janela de braços procedurais). */
const NOT_ACTION = /hit|stop|bounce|catch|block|parry|expire|end$|projectile|spidersense|predator|telegraph|field|chain|thunder|orb|swap|respawn|death|revive|round|boss|jump|land/i;

export class LocoBrain {
  private cand = ""; private candT = 0; private th = 0; private prevYaw: number | null = null;
  private bank = 0; private offset = 0; private armsUntil = -9; private axis = 0;
  /** Giro extra do corpo (rad) e inclinação nas curvas (rad), para o chamador aplicar no pivô. */
  yawOffset = 0; roll = 0;

  /** Chamar com cada evento da simulação cujo dono é este herói. */
  onEvent(an: Animator, hero: string, kind: string, t: number) {
    const o = OVERS[hero]?.[kind];
    if (o && an.has(o.clip)) {
      an.playOver(o.clip, { speed: o.speed, from: o.from, mask: "upper" });
      if (o.recoil) an.recoil(o.recoil);
      return;
    }
    if (!NOT_ACTION.test(kind)) this.armsUntil = t + 0.5;
  }

  private hurtAt = -9;
  /** Dano recebido: reação leve ou pesada por cima da locomoção. Ataque em andamento não é interrompido (só leve) e há um intervalo mínimo. */
  onHurt(an: Animator, frac: number, t: number) {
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

  update(an: Animator, c: Combatant, st: LocoState, dt: number, t: number, special: boolean, aimY: number) {
    an.setMaster(special ? 0 : 1);
    an.setArms(t < this.armsUntil ? 1 : 0);
    an.aimPitch = Math.asin(clamp(aimY, -1, 1)) * 0.8;
    if (special) { this.prevYaw = c.yaw; this.yawOffset = 0; this.roll = 0; this.bank = 0; return; }

    const sp = Math.hypot(c.vel.x, c.vel.z);
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const fwd = c.vel.x * fx + c.vel.z * fz, lat = c.vel.x * fz - c.vel.z * fx; // lat > 0 = para a esquerda do herói
    const want = sp > 1.1 ? Math.atan2(lat, fwd) : 0;
    this.th = wrap(this.th + wrap(want - this.th) * Math.min(1, 10 * dt));

    let name: string, fade: number = ANIM.fade, immediate = false;
    if (!c.grounded) { name = c.vel.y > 0.6 && st.airT < 0.7 ? "jump" : "fall"; immediate = true; fade = name === "jump" ? 0.06 : 0.15; }
    else if (st.landT !== Infinity && st.landPower > 0.5 && sp < 6) { name = "land"; immediate = true; fade = 0.05; }
    else if (sp < 0.9) name = an.has("combat_idle") ? "combat_idle" : "idle";
    else {
      const a = Math.abs(this.th), left = this.th > 0;
      if (a < 0.75) name = sp < ANIM.walkMax ? "walk" : sp < ANIM.runMax ? "run" : "sprint";
      else if (a > 2.35) name = sp < 2.6 ? "walk_back" : "run_back";
      else name = sp < ANIM.walkMax ? (left ? "strafe_left_walk" : "strafe_right_walk") : (left ? "strafe_left" : "strafe_right");
    }
    if (!an.has(name)) name = "idle";

    if (name !== this.cand) { this.cand = name; this.candT = 0; } else this.candT += dt;
    if (name !== an.base && (immediate || this.candT >= ANIM.dwell || !an.base)) {
      const loco = (n: string | null) => !!n && /walk|run|sprint|strafe/.test(n);
      an.setBase(name, { fade, sync: loco(name) && loco(an.base), speed: name === "jump" ? 1.3 : name === "land" ? 2.4 : 1, restart: name === "jump" && st.airT < 0.06 });
    }
    // passada casada com a velocidade: zero escorregar
    if (/walk|run|sprint|strafe/.test(name)) {
      const cs = an.speedOf(name) || 1;
      an.setBaseSpeed(clamp(sp / cs, ANIM.tsMin, ANIM.tsMax));
    }

    // diagonais: o corpo gira o que as pernas não cobrem
    this.axis = /strafe_left/.test(name) ? Math.PI / 2 : /strafe_right/.test(name) ? -Math.PI / 2 : /back/.test(name) ? Math.sign(this.th || 1) * Math.PI : 0;
    const off = c.grounded && sp > 1.1 ? clamp(wrap(this.th - this.axis) * 0.5, -0.5, 0.5) : 0;
    this.offset += (off - this.offset) * Math.min(1, 10 * dt);
    this.yawOffset = this.offset;

    // inclina nas curvas
    const rate = this.prevYaw === null ? 0 : wrap(c.yaw - this.prevYaw) / Math.max(dt, 1e-3);
    this.prevYaw = c.yaw;
    const wantBank = c.grounded ? -clamp(rate * ANIM.bankK, -ANIM.bankMax, ANIM.bankMax) * Math.min(1, sp / 5) : 0;
    this.bank += (wantBank - this.bank) * Math.min(1, 8 * dt);
    this.roll = this.bank;
  }
}
