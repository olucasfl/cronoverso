import { IDLE_POLICY } from "./idlePolicy";
import type { Combatant, Input } from "../core/kit";
import { GROUP, type Animator } from "./Animator";
import { LOCO, type LocoState } from "./locomotion";
import { proximoDoSaco } from "./lobbySorteio";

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
interface Over { clip: string; from: number; speed: number; recoil?: number; /** "all" = corpo inteiro (pulo de parede, chute giratório); o padrão é só tronco e braços. */ mask?: "upper" | "all" }
/**
 * `from` = ponto de soltura do clipe (medido pelo pico de extensão/velocidade da mão: tools/anims, apex) menos 0,05 s do próprio clipe,
 * para o auge do golpe cair junto com o evento da simulação (o projétil ou o dano sai no mesmo quadro).
 */
export const OVERS: Record<string, Record<string, Over>> = {
  armadura: {
    // `shot`/`salvo` (repulsor da palma) não usam mais o clipe de ataque: ele abria os dois braços e girava o tronco uns 75 graus a cada tiro.
    // Agora só o braço direito sobe (ver `armsUntilR`) e o resto do corpo segue a locomoção; o tremor e o recuo saem do pose() do herói.
    beamCharge: { clip: "ability_beam", from: 0.5, speed: 1.2 }, beamStart: { clip: "ability_beam", from: 1.09, speed: 1.0 },
  },
  // `webshot`/`fieldShot` (teia da mão): sem clipe, só o braço da vez aponta para a mira (ver `armsUntilL/R` e o `pose()` do herói); o clipe `attack_web` levantava o braço acima da cabeça
  tecelao: {
    wallJump: { clip: "wall_jump", from: 0.1, speed: 1.5, mask: "all" }, sling_kick: { clip: "flip_kick", from: 0.55, speed: 2.0, mask: "all" } },
  bastiao: { bastiao_dash: { clip: "attack_shield_bash", from: 0.28, speed: 1.5, mask: "all" }, bastiao_swing: { clip: "attack_shield_bash", from: 0.36, speed: 1.4 }, bastiao_throw: { clip: "ability_throw", from: 0.88, speed: 1.4 } },
  // Optimus: clipes do Eternal War (optimus/*). O golpe do machado escolhe o clipe pelo passo do combo (tratado em `onEvent`)
  optimus: {
    optimus_shot: { clip: "atk_gun", from: 0, speed: 1.7, recoil: 0.03 }, optimus_cannon_start: { clip: "cannon", from: 0, speed: 1.0 },
    optimus_dodge: { clip: "dodge", from: 0, speed: 1.3, mask: "all" }, optimus_slam_start: { clip: "atk_axe0", from: 0, speed: 1.0, mask: "all" },
  },
  estrondo: {
    swing: { clip: "attack_hammer", from: 0.51, speed: 1.4 }, hammerThrow: { clip: "attack_hammer", from: 0.51, speed: 1.4 },
    boltShot: { clip: "ability_lightning", from: 0.93, speed: 1.5, recoil: 0.03 }, ultCast: { clip: "ability_lightning", from: 0.93, speed: 1.2 },
  },
};
/** Golpe rápido (F): soco, chute, soco, chute lateral. `from` põe o auge do golpe ~0,1 s depois do evento, junto com a janela de dano. */
const MELEE_CLIPS = [
  { clip: "melee_punch", from: 0.45, speed: 2.2 }, { clip: "melee_kick", from: 0.25, speed: 2.0 }, { clip: "melee_kick2", from: 0.05, speed: 1.8 },
];
/** Variação leve de velocidade (±7%) em cada ataque: o mesmo clipe nunca sai idêntico duas vezes seguidas. */
const jitter = () => 0.93 + Math.random() * 0.14;
/** Eventos que não são ação do herói (sem janela de braços procedurais). */
const NOT_ACTION = /dodge|zip|hit|stop|bounce|catch|block|parry|expire|end$|projectile|spidersense|predator|telegraph|field|chain|thunder|orb|swap|respawn|death|revive|round|boss|jump|land/i;

/** Algum comando do jogador (andar, pular, atirar, habilidade). Girar a mira não conta. */
export function inputBusy(i: Input | undefined | null): boolean {
  if (!i) return false;
  if (Math.abs(i.move.x) + Math.abs(i.move.z) > 0.01 || i.jump || i.jumpPressed || i.lmb || i.lmbPressed || i.melee) return true;
  for (const k in i.held) if (i.held[k as keyof typeof i.held]) return true;
  for (const k in i.pressed) if (i.pressed[k as keyof typeof i.pressed]) return true;
  return false;
}
/** Parado em combate por tanto tempo (s): só então o herói faz um gesto curto de descanso, uma vez. Antes disso fica na guarda calma. */
/** Parado, o herói só respira; um gesto de descanso aparece raramente (45–80 s de calma) e dura poucos segundos. */
const REST_MIN = IDLE_POLICY.partidaGestoMin, REST_VAR = IDLE_POLICY.partidaGestoVar, REST_MAX_PLAY = 3.5;
/** Gestos de descanso (parte de cima do corpo); o sorteio nunca repete o último e só usa o que o herói tem. */
/** Heróis que ficam na postura relaxada quando parados (o clipe `combat_idle` deles é uma guarda armada). */
const REST_IDLE = new Set(["bastiao", "armadura", "tecelao"]); // armadura: o `combat_idle` dele é uma pose agachada de mago, não de espera
// as variações `_b` e `_c` só existem no Estrondo (martelo no ombro / pronto à frente)
const REST_CLIPS = ["lobby_idle", "victory", "ability_acrobatic", "combat_idle", "lobby_idle_b", "lobby_idle_c", "combat_idle_b", "combat_idle_c"];
/** Paradas longas do corpo todo (~14 s, do Mixamo): tocam inteiras, com fusão lenta; os gestos de cima do corpo acima são cortados em REST_MAX_PLAY. */
const REST_LONG = new Set<string>(); // vazio de propósito: as paradas "com maleta" deixavam os braços colados ao corpo
/** Parado por tanto tempo (s) no jogo, o herói passa para a parada longa em vez de ficar na guarda de combate. */
const LONG_IDLE_AFTER = 3.5;

/** Saltos do Mixamo (arco inteiro, ~0,7 s no ar): começam logo antes de o pé sair do chão, para o pico cair no pico do salto do jogo. */
const JUMPS = new Set(["jump", "jump_stand", "jump_run"]);
const JUMP_FROM: Record<string, number> = { jump_stand: 0.6, jump_run: 0.4 };

export class LocoBrain {
  /** Golpe rápido (F): alterna soco e chutes; o clipe é cortado logo depois da janela de dano. */
  private meleeBag: number[] = []; private meleeLast = -1; private meleeEnd = 0;
  private jumpClip = ""; private longI = Math.floor(Math.random() * 2); private idleName = "combat_idle"; private restBag: number[] = []; private restLast = -1;
  private quietSince = 0; private restGoal = REST_MIN + Math.random() * REST_VAR; private restAt = -1; private restClip = "";
  private cand = ""; private candT = 0; private th = 0; private prevYaw: number | null = null;
  private bank = 0; private offset = 0; private wallFace = 0; private armsUntil = -9; private armsUntilL = -9; private armsUntilR = -9; private axis = 0;
  /** Giro extra do corpo (rad) e inclinação nas curvas (rad), para o chamador aplicar no pivô. */
  yawOffset = 0; roll = 0;
  private rolling = false; private rollFace = 0;

  /**
   * Estados que a simulação trava (`moveLock`) mas em que um clipe do Mixamo manda no corpo: esquiva (`roll`) e balanço (`swing`) do Aranha.
   * Enquanto vale, quem chama trata o herói como não-especial (animador com peso 1) e não aplica giro nem pose procedural de corpo.
   */
  drives(an: Animator, c: Combatant): boolean {
    if (c.hero === "colosso") return c.moveLock; // salto, investida, agarrão, palmada e rugido: os clipes mandam no corpo todo, sem a pose procedural de ação
    if (c.hero !== "tecelao") return false;
    const k = c.kit as { dodgeActive?: boolean; zip?: { active: boolean; swing?: number } | null };
    return (!!k.dodgeActive && an.has("roll")) || (!!k.zip?.active && k.zip.swing !== undefined && an.has("swing"));
  }

  /** Chamar com cada evento da simulação cujo dono é este herói. */
  onEvent(an: Animator, hero: string, kind: string, t: number, data?: Record<string, unknown>) {
    this.quietSince = t; this.cancelRest(an);
    if (kind === "meleeSwing") {
      this.meleeLast = proximoDoSaco(this.meleeBag, MELEE_CLIPS.length, this.meleeLast);
      const c = MELEE_CLIPS[this.meleeLast];
      if (an.has(c.clip)) { an.playOver(c.clip, { speed: c.speed * jitter(), from: c.from, mask: "upper", fadeIn: 0.04, fadeOut: 0.14 }); this.meleeEnd = t + 0.42; this.armsUntil = t + 0.45; }
      return;
    }
    // Golpe Sísmico do Capitão: pulo alto do Mixamo (agacha, salta, cai); o clipe sobe junto com a simulação e solta na batida
    if (hero === "bastiao" && kind === "bastiao_quake" && data?.jump && an.has("quake_jump")) { an.playOver("quake_jump", { from: 0.55, speed: 0.95, mask: "all", fadeIn: 0.08, fadeOut: 0.3 }); return; }
    if (hero === "bastiao" && kind === "bastiao_slam" && an.overName === "quake_jump") { an.cancelOver(0.4); return; }
    // balanço do Aranha: soltar a corda estica o corpo (fim do clipe Swing To Land); o pulo da corda tem o mortal próprio
    if (hero === "tecelao" && kind === "zipEnd" && data?.swing && an.has("sw_rel")) { an.playOver("sw_rel", { mask: "all", speed: 1.1, fadeIn: 0.07, fadeOut: 0.22 }); return; }
    if (hero === "tecelao" && kind === "swingJump" && an.overName === "sw_rel") { an.cancelOver(0.1); return; }
    if (hero === "colosso" && this.colossoEvent(an, kind, data)) return;
    if (hero === "optimus" && kind === "optimus_swing") {
      const step = (data?.step as number) ?? 0, clip = "atk_axe" + step;
      if (an.has(clip)) { an.playOver(clip, { speed: (step === 2 ? 1.0 : 1.3) * jitter(), from: 0, mask: step === 2 ? "all" : "upper", fadeIn: 0.05, fadeOut: 0.2 }); this.armsUntil = -9; }
      return;
    }
    const o = OVERS[hero]?.[kind];
    if (o && an.has(o.clip)) {
      an.playOver(o.clip, { speed: o.speed * jitter(), from: o.from, mask: o.mask ?? "upper" });
      if (o.recoil) an.recoil(o.recoil);
      return;
    }
    if (hero === "tecelao" && (kind === "webshot" || kind === "fieldShot")) {
      // teia da mão: só o braço que atira vai para a frente, o resto do corpo segue a corrida (hand 0 = esquerda)
      if (data?.hand === 0) this.armsUntilL = t + 0.5; else this.armsUntilR = t + 0.5;
      an.recoil(kind === "webshot" ? 0.04 : 0.02);
      return;
    }
    if (hero === "armadura" && (kind === "shot" || kind === "salvo") && data?.tag !== "Q") {
      // tiro da palma: só o braço que atira (as mãos se alternam; a cada 3 tiros saem as duas)
      const side = (data?.side as number | undefined) ?? 1;
      if (data?.double || data?.tag === "salvo") { this.armsUntilL = t + 0.5; this.armsUntilR = t + 0.5; } else if (side < 0) this.armsUntilL = t + 0.5; else this.armsUntilR = t + 0.5;
      return;
    }
    if (hero === "optimus") return; // braços sempre do clipe: não há pose procedural
    if (!NOT_ACTION.test(kind)) this.armsUntil = t + 0.5;
  }

  /**
   * Hulk: cada golpe do combo toca o clipe do 2003 (ou, na Fúria Total, o do Mixamo) com o auge no instante do dano da simulação
   * (`swingHit` em colosso.ts). Salto, investida e agarrão mandam no corpo todo pelo estado do kit (ver `update`).
   */
  private colossoEvent(an: Animator, kind: string, data?: Record<string, unknown>): boolean {
    if (kind === "colosso_swing") {
      const step = (data?.step as number) ?? 0, fury = !!data?.fury;
      const clip = (fury ? "fury" : "atk") + step;
      if (!an.has(clip)) return true;
      // `from` = auge do clipe − instante do golpe na simulação (>0 só quando o clipe bate antes do dano)
      const from = fury ? [0.24, 0.12, 0.2, 0][step] : [0, 0.11, 0.14, 0][step];
      an.playOver(clip, { speed: (fury ? 1.1 : 1.05) * jitter(), from, mask: step >= 2 ? "all" : "upper", fadeIn: 0.05, fadeOut: 0.2 });
      this.armsUntil = -9;
      return true;
    }
    // Palmada: braços sobem, seguram e batem (0,87 s de clipe; o impacto da simulação cai a 0,48 s, no fim do gesto)
    if (kind === "colosso_clap_start" && an.has("clap")) { an.playOver("clap", { speed: 1.15, from: 0, mask: "all", fadeIn: 0.1, fadeOut: 0.3 }); return true; }
    // Agarrão: alcança, ergue acima da cabeça e arremessa num só clipe (contato a 0,38 s, soltura a 1,05 s da simulação)
    if (kind === "colosso_grab_start" && an.has("grab_throw")) { an.playOver("grab_throw", { speed: 1.15, from: 0, mask: "all", fadeIn: 0.08, fadeOut: 0.3 }); return true; }
    if (kind === "colosso_grab_miss") { an.cancelOver(0.2); return true; }
    if (kind === "colosso_throw") return true; // o arremesso já está no clipe do agarrão
    if (kind === "colosso_vslam" && an.has("slam_grab")) { an.playOver("slam_grab", { speed: 1.5, from: 0.9, mask: "all", fadeIn: 0.05, fadeOut: 0.3 }); return true; }
    if (kind === "colosso_roar_start" && an.has("roar")) { an.playOver("roar", { speed: 1.6, from: 0, mask: "all", fadeIn: 0.06, fadeOut: 0.3 }); return true; }
    return false;
  }

  private colossoName = ""; private colossoPrev = "";
  /** Salto Esmagador e Investida de Touro: o corpo todo segue o clipe da fase atual do kit. Devolve false fora deles. */
  private colossoBase(an: Animator, c: Combatant): boolean {
    const k = c.kit as { leap?: { phase: string } | null; charge?: { go: number } | null };
    let n = "";
    if (k.leap) n = k.leap.phase === "rec" ? "smash_land" : "jump_stand";
    else if (k.charge) n = "charge";
    if (n && !an.has(n)) n = "";
    const key = k.leap ? (k.leap.phase === "rec" ? "rec" : "go") : k.charge ? "charge" : "";
    this.colossoRestart = key !== this.colossoPrev && !!key; this.colossoPrev = key;
    this.colossoName = n;
    return !!n;
  }
  private colossoRestart = false;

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

  update(an: Animator, c: Combatant, st: LocoState, dt: number, t: number, special: boolean, aimY: number, busy = false, forceArms = 0) {
    an.setMaster(special ? 0 : 1);
    an.setArms(t < this.armsUntil || t < this.armsUntilL || forceArms > 0.01 ? 1 : 0, t < this.armsUntil || t < this.armsUntilR || forceArms > 0.01 ? 1 : 0);
    an.aimPitch = Math.asin(clamp(aimY, -1, 1)) * 0.8;
    // esquiva do Aranha: o rolamento do Mixamo (só o trecho do giro, acelerado até durar a esquiva) e o corpo vira para o lado da esquiva
    const kk = c.kit as { dodgeActive?: boolean; dodgeDir?: { x: number; z: number } };
    const rollNow = c.hero === "tecelao" && !!kk.dodgeActive && an.has("roll");
    if (rollNow && !this.rolling) an.playOver("roll", { from: 0.5, speed: 2.6, mask: "all", fadeIn: 0.04, fadeOut: 0.12 });
    else if (!rollNow && this.rolling) an.cancelOver(0.12);
    this.rolling = rollNow;
    const rollTarget = rollNow && kk.dodgeDir ? wrap(Math.atan2(-kk.dodgeDir.x, -kk.dodgeDir.z) - c.yaw) : 0;
    this.rollFace += wrap(rollTarget - this.rollFace) * Math.min(1, 25 * dt);
    if (special) { this.prevYaw = c.yaw; this.yawOffset = 0; this.roll = 0; this.bank = 0; return; }

    if (this.meleeEnd > 0 && t > this.meleeEnd) { this.meleeEnd = 0; if (an.overName?.startsWith("melee_")) an.cancelOver(0.14); }
    const sp = Math.hypot(c.vel.x, c.vel.z);
    // inatividade longa: parado, sem comando, sem golpe nem dano. Qualquer coisa disso zera a contagem e corta o gesto em 0,12 s.
    const calm = c.grounded && sp < 0.9 && !busy && c.alive;
    if (!calm) { this.quietSince = t; this.restGoal = REST_MIN + Math.random() * REST_VAR; this.cancelRest(an); this.quietSince = t; }
    else if (this.restAt < 0) {
      if (this.quietSince === Number.POSITIVE_INFINITY) this.quietSince = t;
      const longs = [...REST_LONG].filter((n) => an.has(n));
      if (longs.length && t - this.quietSince >= LONG_IDLE_AFTER && !an.overActive && t - this.quietSince < this.restGoal) {
        const clip = longs[this.longI++ % longs.length];
        this.restClip = clip; this.restAt = t; an.playOver(clip, { mask: "all", speed: 1, fadeIn: 0.6, fadeOut: 0.6 });
      } else if (t - this.quietSince >= this.restGoal && !an.overActive) {
        const pool = REST_CLIPS.filter((n) => an.has(n) && n !== an.base && !(n === "combat_idle" && REST_IDLE.has(c.hero)));
        if (this.restBag.some((i) => i >= pool.length)) this.restBag.length = 0; // a lista muda com o clipe-base: descarta índices velhos
        const pick = pool.length ? proximoDoSaco(this.restBag, pool.length, this.restLast) : -1;
        const clip = pick >= 0 ? pool[pick] : "";
        this.restLast = pick;
        if (clip) { this.restClip = clip; this.restAt = t; an.playOver(clip, REST_LONG.has(clip) ? { mask: "all", speed: 1, fadeIn: 0.6, fadeOut: 0.6 } : { mask: "upper", speed: 1.15, fadeIn: 0.25, fadeOut: 0.35 }); }
        else this.quietSince = t;
      }
    } else if ((t - this.restAt > REST_MAX_PLAY && !REST_LONG.has(this.restClip)) || !an.overActive) {
      // terminou sozinho: volta à guarda e só tenta de novo depois de outro intervalo inteiro
      if (an.overName === this.restClip) an.cancelOver(0.35);
      this.restAt = -1; this.quietSince = t; this.restGoal = REST_MIN + Math.random() * REST_VAR;
    }
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const fwd = c.vel.x * fx + c.vel.z * fz, lat = c.vel.x * fz - c.vel.z * fx; // lat > 0 = para a esquerda do herói
    const want = sp > 1.1 ? Math.atan2(lat, fwd) : 0;
    this.th = wrap(this.th + wrap(want - this.th) * Math.min(1, 10 * dt));

    let name: string, fade: number = ANIM.fade, immediate = false;
    const cling = c.hero === "tecelao" && (c.kit as { cling?: boolean }).cling === true;
    const kz = (c.kit as { zip?: { active: boolean; swing?: number } | null }).zip;
    if (c.grounded) this.jumpClip = "";
    const swinging = c.hero === "tecelao" && !!kz?.active && kz.swing !== undefined && an.has("swing");
    if (swinging && an.has("sw_hang")) {
      // balanço guiado pela física: puxa a teia (sobe, braços para o alto), pendura-se na corda, encolhe os joelhos quando o arco desce; a inclinação do corpo para a âncora vem da pose do herói
      const zt = (kz as { t?: number }).t ?? 0;
      name = zt < 0.4 ? "sw_launch" : c.vel.y < -2.5 ? "sw_sit" : "sw_hang"; immediate = true; fade = name === "sw_launch" ? 0.08 : 0.28;
    } else if (swinging) { name = "swing"; immediate = true; fade = 0.12; } // sem os clipes novos: laço de pêndulo do Mixamo
    else if (cling && an.has("wall_up")) {
      // Aderência: sobe, desce ou fica pendurado na parede (clipes do Mixamo); o corpo vira de frente para ela
      name = c.vel.y > 1 ? "wall_up" : c.vel.y < -2.6 && an.has("wall_down") ? "wall_down" : an.has("fall_idle") ? "fall_idle" : "wall_up"; immediate = true; fade = 0.12;
    } else if (c.hero === "colosso" && this.colossoBase(an, c)) {
      name = this.colossoName; immediate = true; fade = 0.07;
    } else if (!c.grounded) {
      // salto: no instante da decolagem escolhe o clipe pelo ritmo do corpo (parado ou correndo) e o toca até o pouso, sem os braços para o alto do antigo "jump"
      if (st.airT < 0.06 && c.vel.y > 0.6) this.jumpClip = sp > 2 && an.has("jump_run") ? "jump_run" : an.has("jump_stand") ? "jump_stand" : "jump";
      else if (st.airT >= 0.06 && !this.jumpClip && c.vel.y > 0.6 && st.airT < 0.7) this.jumpClip = "jump";
      name = this.jumpClip && st.airT < 1.1 ? this.jumpClip : "fall"; immediate = true; fade = name === "fall" ? 0.15 : 0.06;
    }
    else if (st.landT !== Infinity && st.landPower >= LOCO.hardPower && sp < 6 && an.has("land_hard")) { name = "land_hard"; immediate = true; fade = 0.06; }
    else if (st.landT !== Infinity && st.landPower > 0.5 && sp < 6) { name = "land"; immediate = true; fade = 0.05; }
    else if (sp < 0.9 && REST_IDLE.has(c.hero) && an.has("lobby_idle")) name = "lobby_idle"; // a guarda de boxe do clipe de combate não é pose de descanso
    else if (sp < 0.9) {
      // parado: guarda de combate; calmo há 8 s, relaxa uma vez para a postura de descanso e fica nela (sem ficar trocando de laço)
      this.idleName = calm && an.has("lobby_idle") && t - this.quietSince >= 8 ? "lobby_idle" : "combat_idle";
      // `play_idle`: a guarda de combate do herói já sem ficar virada de lado (a original segue no lobby e no pódio)
      name = an.has(this.idleName) ? (this.idleName === "combat_idle" && an.has("play_idle") ? "play_idle" : this.idleName) : an.has("combat_idle") ? "combat_idle" : "idle";
    }
    else {
      if (an.has(GROUP)) name = GROUP; // 8 direções por mistura contínua: sem trocar de clipe nem girar o corpo
      else {
        const a = Math.abs(this.th), left = this.th > 0;
        if (a < 0.75) name = sp < ANIM.walkMax ? "walk" : sp < ANIM.runMax ? "run" : "sprint";
        else if (a > 2.35) name = sp < 2.6 ? "walk_back" : "run_back";
        else name = sp < ANIM.walkMax ? (left ? "strafe_left_walk" : "strafe_right_walk") : (left ? "strafe_left" : "strafe_right");
      }
    }
    if (!an.has(name)) name = "idle";

    if (name !== this.cand) { this.cand = name; this.candT = 0; } else this.candT += dt;
    if (name !== an.base && (immediate || this.candT >= ANIM.dwell || !an.base)) {
      const loco = (n: string | null) => !!n && (n === GROUP || /walk|run|sprint|strafe/.test(n));
      an.setBase(name, { fade, sync: loco(name) && loco(an.base), speed: name === "sw_hang" || name === "sw_sit" ? 0.5 : name === "jump" ? 1.3 : name === "jump_stand" ? 1.05 : name === "jump_run" ? 1 : name === "land" ? 2.4 : name === "land_hard" ? 2.6 : name === "charge" ? 1.8 : name === "smash_land" ? 1.4 : 1, restart: (JUMPS.has(name) && st.airT < 0.06) || name === "land_hard" || ((name === "jump_stand" || name === "smash_land" || name === "charge") && this.colossoRestart) || (name === "sw_launch" && ((kz as { t?: number } | null)?.t ?? 1) < 0.06), from: c.hero === "colosso" ? (name === "smash_land" ? 0.1 : name === "jump_stand" || name === "jump_run" ? 0.15 : undefined) : JUMP_FROM[name] });
    }
    // passada casada com a velocidade: zero escorregar
    if (name === GROUP) an.setLoco(this.th, sp);
    else if (/walk|run|sprint|strafe/.test(name)) {
      const cs = an.speedOf(name) || 1;
      an.setBaseSpeed(clamp(sp / cs, ANIM.tsMin, c.hero === "colosso" ? 2.4 : ANIM.tsMax));
    }

    // diagonais: o corpo gira o que as pernas não cobrem
    this.axis = /strafe_left/.test(name) ? Math.PI / 2 : /strafe_right/.test(name) ? -Math.PI / 2 : /back/.test(name) ? Math.sign(this.th || 1) * Math.PI : 0;
    const off = c.grounded && sp > 1.1 && name !== GROUP ? clamp(wrap(this.th - this.axis) * 0.5, -0.5, 0.5) : 0;
    this.offset += (off - this.offset) * Math.min(1, 10 * dt);
    this.yawOffset = this.offset;
    // colado na parede o corpo olha para ela; ao soltar, a rotação volta suave
    const wall = c.hero === "tecelao" && (c.kit as { cling?: boolean }).cling === true ? (c.kit as { clingDir: { x: number; z: number } }).clingDir : null;
    this.wallFace += ((wall ? wrap(Math.atan2(-wall.x, -wall.z) - c.yaw) : 0) - this.wallFace) * Math.min(1, 12 * dt);
    if (Math.abs(this.wallFace) > 0.01) this.yawOffset = this.wallFace;
    if (Math.abs(this.rollFace) > 0.01) this.yawOffset = this.rollFace;

    // inclina nas curvas
    const rate = this.prevYaw === null ? 0 : wrap(c.yaw - this.prevYaw) / Math.max(dt, 1e-3);
    this.prevYaw = c.yaw;
    const wantBank = c.grounded ? -clamp(rate * ANIM.bankK, -ANIM.bankMax, ANIM.bankMax) * Math.min(1, sp / 5) : 0;
    this.bank += (wantBank - this.bank) * Math.min(1, 8 * dt);
    this.roll = this.bank;
  }
}
