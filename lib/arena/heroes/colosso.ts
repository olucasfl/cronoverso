import { BODY, FOV, GRAVITY, HITSTOP_MS } from "../core/constants.ts";
import { canSpend, cutRecharge, fillCharges, iconCooldown, newCharges, spendCharge, stepCharges, type ChargePool } from "../core/charges.ts";
import type { Combatant, DamageOpts, HeroKit, Input, World } from "../core/kit.ts";
import { add, clamp, dist2D, dot, flat, norm, scale, sub, v, yawDir, yawOf, type V } from "../core/math.ts";
import type { HeroDefinition } from "../core/types";
import type { VisualFactory } from "../render/visual.ts";
import { createColossoVisualImpl } from "./colosso.vfx.ts";

/**
 * Colosso (inspirado no Hulk): tanque corpo a corpo, o único herói sem ataque à distância.
 * Quem joga contra vence de longe; quem chega perto apanha de golpes lentos, bem sinalizados e muito fortes.
 * Animações: "The Hulk 2003: Video Game" (CC-BY 4.0, TurkishDude) e clipes do Mixamo (ver docs/ASSETS-COLOSSO.md).
 */
export const COLOSSO: HeroDefinition = {
  id: "colosso",
  nome: "Hulk",
  codinome: "Fúria Gama",
  funcao: "Tanque brutal corpo a corpo",
  cor: "#3ddc5a",
  glb: "/models/arena/colosso.glb",
  hp: 400,
  velocidade: 7.5,
  velocidadePct: 100,
  basico: { nome: "Punhos de Gamma", dano: 52, texto: "Combo de 4 golpes (52, 58, 68 e 115) em arco de 104° e 4,2 m. O 4º é um esmagão que empurra e acerta em área, mas só sai se os 3 primeiros acertaram. Com a Fúria cheia o combo fica mais rápido." },
  alcanceCorpo: 4.2,
  danoIndice: 5,
  passiva: {
    nome: "Fúria Crescente",
    texto: "Bater e apanhar enche a barra de Fúria (0 a 100%). Quanto mais cheia, mais dano (até +35%), mais velocidade (até +10%) e mais ele cresce. Fora de combate a barra cai.",
  },
  habilidades: [
    { key: "RMB", nome: "Guarda Cruzada", texto: "Segure o botão direito: os braços cruzados à frente barram 50% do dano que vem de frente (de perto ou de longe) e metade do empurrão. O dano barrado enche a Fúria e a Ultimate. Andar fica 40% mais lento.", recarga: 1.5, numeros: "-50% de dano frontal, +Fúria" },
    { key: "Q", nome: "Palmada Sônica", texto: "Bate as palmas e solta uma onda em cone de 10 m: 55 de dano, empurra 16 m/s, atordoa por 0,7 s, derruba quem voa (sem voo por 1,6 s) e destrói os projéteis inimigos no caminho.", recarga: 9, numeros: "55 de dano, 10 m, derruba voadores" },
    { key: "E", nome: "Salto Esmagador", texto: "Duas cargas. Agacha (0,3 s), salta até 34 m e cai esmagando o chão com um tremor: 130 de dano no centro (65 na borda) em 7,5 m, lança os inimigos para o alto e atordoa por 0,8 s. A onda sobe até 8 m: quem voa e é pego perde o voo por 1,5 s. Um círculo no chão mostra onde ele cai, desde o começo do salto.", recarga: 10, numeros: "130 de dano, 7,5 m, 2 cargas" },
    { key: "SHIFT", nome: "Investida de Touro", texto: "Três cargas. Agacha (0,2 s) e investe cerca de 13 m exatamente na direção da mira, inclusive para o alto, imune a controle, jogando para o lado quem encontra (55 de dano); quem voa e é atingido cai e fica sem voar por 1,2 s. Bater numa parede machuca quem estiver perto (40) e deixa o Hulk atordoado por 0,7 s.", recarga: 8, numeros: "55 de dano, 13 m, 3 cargas" },
    { key: "V", nome: "Agarrar e Arremessar", texto: "Agarra o inimigo mais perto na frente (até 4,6 m), ergue acima da cabeça e o arremessa até onde a mira apontar (até 45 m): 60 de dano nele e 45 em quem for atingido no caminho. Mirando quase reto para baixo, bate com ele no chão: 85 de dano em 4,2 m. Dá para esquivar do agarrão; quem tem Imparável ou Intangível não é agarrado.", recarga: 16, numeros: "60 de arremesso, até 45 m, 85 de pancada" },
    { key: "R", nome: "Fúria Total", texto: "Ruge (0,9 s, empurra todos em 9 m sem dano) e entra no modo Fúria por 12 s: Fúria sempre cheia, 20% menos dano recebido, +15% de velocidade, golpes 25% mais rápidos e o Salto Esmagador com 30% mais área. Devolve uma carga do salto.", recarga: 0, numeros: "12 s de Fúria máxima" },
  ],
  dica: "Corra em linha reta para ganhar Embalo (até +30% de velocidade). Feche a distância com a Investida (três cargas, mire para cima contra quem voa) ou o Salto, termine o combo e use a Palmada para se livrar de quem encosta.",
  contraJogo: {
    vantagem: "Vida enorme, dano em área e controle de quem chega perto",
    desvantagem: "Sem ataque à distância: sofre de quem atira e se afasta",
    regras: [
      "O Salto Esmagador mostra no chão onde vai cair desde o início do salto: dá tempo de sair da área.",
      "O agarrão tem preparo de 0,3 s e só pega quem está na frente: esquivar ou ficar de lado anula.",
      "Bater na parede com a Investida deixa o Hulk atordoado por 0,7 s.",
    ],
  },
  rig: {
    hips: "bip001pelvis", spine: ["bip001spine", "bip001spine1", "bip001spine2"], head: "bip001head",
    upperArmL: "bip001lupperarm", foreArmL: "bip001lforearm", handL: "bip001lhand",
    upperArmR: "bip001rupperarm", foreArmR: "bip001rforearm", handR: "bip001rhand",
    thighL: "bip001lthigh", calfL: "bip001lcalf", footL: "bip001lfoot", toeL: "bip001ltoe0",
    thighR: "bip001rthigh", calfR: "bip001rcalf", footR: "bip001rfoot", toeR: "bip001rtoe0",
  },
  materiais: {
    // pele fosca e úmida; a calça roxa (textura única) ganha um pouco mais de aspereza pela cor
    colosso_skin: {
      metalness: 0.02, roughness: 0.74, envMap: 0.5, boost: 1.05,
      zonas: [
        { quando: (h, s, v) => h >= 240 && h <= 300 && s > 0.12 && v < 0.6, metalness: 0.1, roughness: 0.55 },
      ],
    },
  },
};

// ---- combate (kit determinístico, sem three) ----

export interface ColossoState {
  /** Passiva: Fúria 0 a 100, e quando foi a última briga (a barra só cai depois de uns segundos de calma). */
  fury: number; furyT: number;
  /** Fúria Total: fim do modo (0 = fora dele) e o rugido inicial. */
  rageUntil: number;
  roar: { t0: number; go: number; until: number; done: boolean } | null;
  /** Combo do botão esquerdo: passo atual, instante do último golpe e quantos golpes seguidos acertaram. */
  combo: number; comboT: number; chain: number;
  swing: { t0: number; step: number; done: boolean; hit: number } | null;
  guard: boolean; guardT0: number;
  /** Palmada Sônica (Q). */
  clap: { t0: number; hitAt: number; until: number; done: boolean } | null;
  /** Salto Esmagador (E): agacha (`wind`), voa (`air`) e se recupera (`rec`). */
  leap: { phase: "wind" | "air" | "rec"; t0: number; go: number; until: number; from: V; target: V; T: number; hitDone: boolean } | null;
  leaps: ChargePool;
  /** Investida de Touro (Shift). */
  charge: { t0: number; go: number; until: number; dir: V; y: number; hit: string[]; slow: number; walled: boolean; px: number; py: number; pz: number } | null;
  charges: ChargePool;
  /** Agarrar e Arremessar (V): alcança, segura e solta (arremesso ou pancada no chão). */
  grab: { phase: "reach" | "hold" | "rec"; t0: number; at: number; until: number; victim: string | null; slam: boolean; dir: V; pickT: number } | null;
  /** Inimigos no ar depois do arremesso: quem eles atravessam leva dano uma vez. */
  flying: { id: string; until: number; t0: number; hit: string[] }[];
  /** Embalo: 0 a 1, cresce correndo reto e cai ao parar ou virar. */
  embalo: number; heading: V; headingT: number;
  speedMult: number;
}
export const LEAP_CHARGES = { max: 2, regen: 10, gap: 1 };
/** Investida de Touro em cargas (como o Capitão e o Thor): três seguidas, cada uma volta em `regen` s. */
export const CHARGE_CHARGES = { max: 3, regen: 8, gap: 0.6 };

/** Números de balanceamento (valores iniciais; ajuste fino depois de jogar com os bots). */
export const COLOSSO_TUNING = {
  /** Fúria: pontos por ponto de dano causado, recebido e barrado; queda por segundo depois de `furyIdle` s de calma; bônus no máximo. */
  furyDealt: 0.1, furyTaken: 0.16, furyBlocked: 0.2, furyIdle: 4, furyDecay: 7, furyDmg: 0.35, furySpeed: 0.1, furyGrow: 0.08,
  /** Embalo: bônus de velocidade, tempo para encher, queda por segundo e giro que o derruba (cos do ângulo). */
  emBonus: 0.3, emRise: 1.5, emFall: 2.5, emTurnCos: 0.8, emMin: 3,
  /** Combo: duração e instante do golpe de cada passo, dano, alcance, abertura (rad), reinício, avanço do corpo (m/s) e empurrão. */
  swingDur: [0.5, 0.55, 0.62, 0.95], swingHit: [0.2, 0.22, 0.26, 0.5], swingDamage: [52, 58, 68, 115], swingRange: 4.2, swingHalf: 0.9, comboReset: 1.0,
  lunge: [3.5, 3.5, 5, 7], knock: [3, 3, 7, 0], finishRadius: 5, finishKnock: 8, finishUp: 7, finishStun: 0.4, finishNeed: 3,
  /** Guarda: parte barrada, velocidade, ângulo frontal (cos 75°). */
  guardBlock: 0.5, guardSpeed: 0.6, frontCos: 0.259, guardMin: 0.3,
  /** Palmada. */
  clapWind: 0.48, clapEnd: 0.78, clapRange: 10, clapLock: 1.6, clapHalf: 0.75, clapDamage: 55, clapKnock: 16, clapStun: 0.7,
  /** Salto Esmagador: preparo, alcance, tempo de voo base, queda, raio, dano (centro e borda), empurrão e recuperação. */
  leapWind: 0.3, leapMin: 5, leapMax: 34, leapDefault: 18, leapFlight: 0.65, leapPerM: 0.018, leapRec: 0.5,
  leapReach: 8, leapLock: 1.5, leapRadius: 7.5, leapDamage: 130, leapEdge: 0.5, leapKnock: 10, leapUp: 12, leapStun: 0.8, leapShake: 1,
  /** Investida: preparo, velocidade, duração, dano, empurrão lateral, e a batida na parede. */
  chargeWind: 0.2, chargeSpeed: 24, chargeTime: 0.55, chargeUp: 0.87, chargeDown: -0.5, chargeDown2: 1.2, chargeDamage: 55, chargeKnock: 10, chargeProbe: 1.7, wallDamage: 40, wallRadius: 4, wallStun: 0.4, selfStun: 0.7,
  /** Agarrão: preparo, alcance, abertura, tempo segurando, recuperação, arremesso, dano no caminho, pancada no chão. */
  grabReach: 0.38, grabRange: 4.6, grabHalf: 0.8, grabHold: 0.67, grabRec: 0.35, grabMiss: 0.5, grabLift: 0.3, throwMax: 45, throwMin: 6, throwDamage: 60, pathDamage: 45, landDamage: 35, slamAim: -0.45, slamDamage: 85, slamRadius: 4.2,
  /** Fúria Total. */
  roarTime: 0.9, roarAt: 0.4, roarRadius: 9, roarKnock: 8, rageSeconds: 12, rageReduce: 0.2, rageSpeed: 0.15, rageSwing: 0.8, rageRadius: 1.3,
} as const;
const T = COLOSSO_TUNING;
const D = COLOSSO.habilidades;
const cdOf = (k: string) => D.find((h) => h.key === k)!.recarga;

const S = (c: Combatant) => c.kit as unknown as ColossoState;
const chest = (c: Combatant, y = 1.4): V => add(c.pos, v(0, y, 0));
const raging = (s: ColossoState, w: World) => s.rageUntil > w.time;
const dmgMul = (s: ColossoState) => 1 + T.furyDmg * (s.fury / 100);
const wrapA = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

function addFury(self: Combatant, n: number, w: World) {
  const s = S(self);
  if (raging(s, w)) { s.fury = 100; return; }
  s.fury = clamp(s.fury + n, 0, 100); s.furyT = w.time;
}

function cancelActions(self: Combatant, s: ColossoState, w: World) {
  s.swing = null; s.clap = null; s.leap = null; s.charge = null; s.roar = null; s.guard = false;
  if (s.grab?.victim) releaseVictim(self, s, w);
  s.grab = null; self.moveLock = false;
}

function releaseVictim(self: Combatant, s: ColossoState, w: World) {
  const g = s.grab; if (!g?.victim) return;
  const t = w.combatants.find((c) => c.id === g.victim);
  if (t) w.clearStatus(t, "stun");
  g.victim = null;
}

/** Golpe de combo de 1 a 3: arco frontal. O 4º golpe é o esmagão em área. */
function swingHit(self: Combatant, s: ColossoState, step: number, w: World) {
  const dir = yawDir(self.yaw), mul = dmgMul(s);
  if (step < 3) {
    const targets = w.inCone(self, self.pos, dir, T.swingRange, T.swingHalf);
    let n = 0;
    for (const t of targets) {
      const kb = scale(dir, T.knock[step]);
      const dealt = w.damage(t, T.swingDamage[step] * mul, self, { tag: "basic" + step, knockback: v(kb.x, step === 2 ? 3 : 0.5, kb.z), from: self.pos });
      if (dealt > 0) n++;
    }
    if (n > 0 && s.swing) s.swing.hit = n;
    w.fx("colosso_swing_hit", self, { step, n, at: { ...self.pos }, yaw: self.yaw, range: T.swingRange });
    return;
  }
  // esmagão: onde o punho bate, uns 2 m à frente
  const at = add(self.pos, scale(dir, 2.2)), r = T.finishRadius * (raging(s, w) ? 1.1 : 1);
  let n = 0;
  for (const t of w.inCircle(self, at, r)) {
    const away = norm(flat(sub(t.pos, at)));
    const dealt = w.damage(t, T.swingDamage[3] * mul, self, { tag: "basic3", knockback: v(away.x * T.finishKnock, T.finishUp, away.z * T.finishKnock), from: self.pos });
    if (dealt > 0) { n++; w.applyStatus(t, "stun", T.finishStun, 1); }
  }
  if (n > 0 && s.swing) s.swing.hit = n;
  w.fx("colosso_finisher", self, { at, radius: r, n, yaw: self.yaw });
  w.fx("hitstop", self, { ms: HITSTOP_MS * 1.5 });
}

function clapHit(self: Combatant, s: ColossoState, w: World) {
  const dir = yawDir(self.yaw), mul = dmgMul(s);
  let n = 0;
  for (const t of w.inCone(self, self.pos, dir, T.clapRange, T.clapHalf)) {
    const d = norm(flat(sub(t.pos, self.pos)));
    const dealt = w.damage(t, T.clapDamage * mul, self, { tag: "Q", knockback: v(d.x * T.clapKnock, 3, d.z * T.clapKnock), from: self.pos });
    if (dealt > 0) { n++; w.applyStatus(t, "stun", T.clapStun, 1); if (!t.grounded || t.pos.y > 0.5) { w.applyStatus(t, "flightLock", T.clapLock); t.vel.y = Math.min(t.vel.y, -8); } }
  }
  // a onda destrói projéteis inimigos no cone
  for (const p of w.projectiles) {
    if (p.dead || !w.enemiesOf(self).includes(p.owner)) continue;
    const to = sub(p.pos, chest(self));
    if (Math.hypot(to.x, to.z) > T.clapRange) continue;
    if (dot(flat(to), dir) < Math.cos(T.clapHalf)) continue;
    p.dead = true; w.fx("colosso_block", self, { at: { ...p.pos } });
  }
  w.fx("colosso_clap", self, { at: { ...self.pos }, yaw: self.yaw, range: T.clapRange, n });
  w.fx("hitstop", self, { ms: HITSTOP_MS });
}

/** Ponto do chão que a mira indica (ou 14 m à frente), entre 5 e 22 m. */
function leapTarget(self: Combatant, input: Input, w: World): V {
  const eye = add(self.pos, v(0, 1.6 * (self.scale ?? 1), 0));
  const fl = flat(input.aim), dir = Math.hypot(fl.x, fl.z) > 0.01 ? fl : yawDir(self.yaw);
  let d: number = T.leapDefault;
  // assistência de mira: um inimigo perto da linha da mira (até 20°) vira o alvo, com um pouco de antecipação; mira de chão e padrão ficam como estão
  let best: Combatant | null = null, ba = 0.35;
  for (const t of w.enemiesOf(self)) {
    if (!t.alive) continue;
    const to = flat(sub(t.pos, self.pos)), dd = dist2D(t.pos, self.pos);
    if (dd < T.leapMin * 0.8 || dd > T.leapMax + 3) continue;
    const a = Math.acos(clamp(dot(to, dir), -1, 1));
    if (a < ba) { ba = a; best = t; }
  }
  if (best) {
    const lead = T.leapWind + T.leapFlight + T.leapPerM * dist2D(best.pos, self.pos) * 0.8, bx = best.pos.x + best.vel.x * lead - self.pos.x, bz = best.pos.z + best.vel.z * lead - self.pos.z;
    return leapGround(self, w, self.pos.x + bx, self.pos.z + bz, clamp(Math.hypot(bx, bz), T.leapMin, T.leapMax));
  }
  if (input.aim.y < -0.05) d = eye.y / -input.aim.y * Math.hypot(input.aim.x, input.aim.z); // onde a mira encosta no chão
  d = clamp(d, T.leapMin, T.leapMax);
  return leapGround(self, w, self.pos.x + dir.x * d, self.pos.z + dir.z * d, d);
}

/** Ponto de pouso: o alvo limitado a `d` m do Hulk, sobre o chão livre mais perto (nos mapas de malha). */
function leapGround(self: Combatant, w: World, x: number, z: number, d: number): V {
  const k = Math.min(1, d / Math.max(0.01, Math.hypot(x - self.pos.x, z - self.pos.z)));
  const px = self.pos.x + (x - self.pos.x) * k, pz = self.pos.z + (z - self.pos.z) * k;
  const g = w.standAt?.(px, pz);
  return g ? { x: g.x, y: g.y, z: g.z } : v(px, self.pos.y, pz);
}

function leapImpact(self: Combatant, s: ColossoState, w: World) {
  const mul = dmgMul(s), R = T.leapRadius * (raging(s, w) ? T.rageRadius : 1);
  let n = 0;
  // a onda também sobe: quem voa até `leapReach` m acima do chão é pego e perde o voo por um instante
  const hit = new Set(w.inCircle(self, self.pos, R));
  for (const t of w.inCircle(self, add(self.pos, v(0, T.leapReach - 1.5, 0)), R)) hit.add(t);
  for (const t of hit) {
    const dd = dist2D(t.pos, self.pos), k = 1 - (1 - T.leapEdge) * clamp(dd / R, 0, 1);
    const away = norm(flat(sub(t.pos, self.pos))), air = !t.grounded && t.pos.y > self.pos.y + 0.8;
    // quem está no chão é lançado para o alto (mais forte no centro); quem voa é derrubado
    const dealt = w.damage(t, T.leapDamage * k * mul, self, { tag: "E", knockback: v(away.x * T.leapKnock * (0.6 + 0.4 * k), air ? -4 : T.leapUp * (0.7 + 0.3 * k), away.z * T.leapKnock * (0.6 + 0.4 * k)), from: self.pos });
    if (dealt > 0) { n++; w.applyStatus(t, "stun", T.leapStun, 1); if (air) { w.applyStatus(t, "flightLock", T.leapLock); t.vel.y = Math.min(t.vel.y, -8); } }
  }
  w.fx("colosso_slam", self, { at: { ...self.pos }, radius: R, n });
  w.fx("hitstop", self, { ms: HITSTOP_MS * 2.5 });
}

function runLeap(self: Combatant, s: ColossoState, w: World) {
  const l = s.leap!;
  self.moveLock = true;
  const gravity = () => { if (!self.grounded) self.vel.y -= GRAVITY * w.dt; };
  if (l.phase === "wind") {
    self.vel.x = 0; self.vel.z = 0; gravity();
    if (w.time >= l.go) {
      // decola: horizontal constante, vertical para voltar à altura do alvo depois de T s
      const dx = l.target.x - self.pos.x, dz = l.target.z - self.pos.z, dy = l.target.y - self.pos.y;
      self.vel.x = dx / l.T; self.vel.z = dz / l.T;
      self.vel.y = (dy + 0.5 * GRAVITY * l.T * l.T) / l.T; self.grounded = false;
      l.phase = "air"; l.until = w.time + l.T + 0.6;
      w.fx("colosso_leap_go", self, { from: { ...self.pos }, target: { ...l.target }, T: l.T });
    }
    return;
  }
  if (l.phase === "air") {
    gravity();
    if ((self.grounded && w.time > l.go + 0.12) || w.time >= l.until) {
      self.vel.x = 0; self.vel.z = 0;
      leapImpact(self, s, w); l.hitDone = true;
      l.phase = "rec"; l.until = w.time + T.leapRec;
    }
    return;
  }
  self.vel.x *= 0.8; self.vel.z *= 0.8; gravity();
  if (w.time >= l.until) { s.leap = null; self.moveLock = false; }
}

function runCharge(self: Combatant, s: ColossoState, w: World) {
  const c = s.charge!;
  self.moveLock = true;
  const gravity = () => { if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0; };
  if (w.time < c.go) { self.vel.x = 0; self.vel.z = 0; gravity(); c.px = self.pos.x; c.py = self.pos.y; c.pz = self.pos.z; return; }
  // a investida segue a mira em 3D: para cima contra voadores, ou descendo; rente ao chão vale a gravidade normal
  const flatK = Math.sqrt(Math.max(0, 1 - c.y * c.y)), sp = T.chargeSpeed;
  self.vel.x = c.dir.x * sp * flatK; self.vel.z = c.dir.z * sp * flatK;
  if (c.y > 0.05 || (c.y < -0.05 && !self.grounded)) { self.vel.y = sp * c.y; if (c.y > 0.05) self.grounded = false; } else gravity();
  // quem está no caminho vai para o lado, uma vez cada; quem voa cai e perde o voo
  const mul = dmgMul(s), side = v(-c.dir.z, 0, c.dir.x);
  for (const t of w.inCircle(self, add(add(self.pos, v(0, 0.9, 0)), scale(norm(v(c.dir.x * flatK, c.y, c.dir.z * flatK)), 1.0)), T.chargeProbe + (c.y > 0.2 ? 0.8 : 0))) {
    if (c.hit.includes(t.id)) continue;
    c.hit.push(t.id);
    const sg = dot(flat(sub(t.pos, self.pos)), side) >= 0 ? 1 : -1, airborne = !t.grounded && t.pos.y > self.pos.y + 0.6;
    const dealt = w.damage(t, T.chargeDamage * mul, self, { tag: "SHIFT", knockback: v(c.dir.x * 6 + side.x * sg * T.chargeKnock, airborne ? -12 : 3, c.dir.z * 6 + side.z * sg * T.chargeKnock), from: self.pos });
    if (dealt > 0) { if (airborne) w.applyStatus(t, "flightLock", T.chargeDown2); w.fx("colosso_charge_hit", self, { at: chest(t, 1) }); }
  }
  // parede: o corpo andou menos de 35% do esperado neste passo
  const moved = Math.hypot(self.pos.x - c.px, self.pos.y - c.py, self.pos.z - c.pz), want = sp * w.dt;
  c.px = self.pos.x; c.py = self.pos.y; c.pz = self.pos.z;
  c.slow = moved < want * 0.35 && w.time - c.go > 0.12 ? c.slow + 1 : 0;
  if (c.slow >= 3 && !c.walled) {
    c.walled = true;
    w.clearStatus(self, "unstoppable");
    for (const t of w.inCircle(self, self.pos, T.wallRadius)) {
      const dealt = w.damage(t, T.wallDamage * mul, self, { tag: "SHIFT-wall", knockback: scale(flat(sub(t.pos, self.pos)), 6), from: self.pos });
      if (dealt > 0) w.applyStatus(t, "stun", T.wallStun, 1);
    }
    w.applyStatus(self, "stun", T.selfStun, 1);
    w.fx("colosso_wall", self, { at: add(self.pos, scale(c.dir, 1.2)) });
    w.fx("hitstop", self, { ms: HITSTOP_MS * 1.5 });
    s.charge = null; self.moveLock = false; self.vel.x = 0; self.vel.z = 0; if (self.vel.y > 2) self.vel.y = 2; return;
  }
  if (w.time >= c.until) { s.charge = null; self.moveLock = false; self.vel.x = c.dir.x * 9; self.vel.z = c.dir.z * 9; if (self.vel.y > 4) self.vel.y = 4; } // derrapa ao parar
}

/** Onde o arremesso cai: o ponto que a mira encosta (chão ou parede), até `throwMax` m; mirando no horizonte ou no céu, o mais longe possível. */
function throwTarget(self: Combatant, input: Input, w: World): V {
  const sc = self.scale ?? 1, eye = add(self.pos, v(0, 1.6 * sc, 0)), aim = norm(input.aim);
  const fl = flat(input.aim), dir = Math.hypot(fl.x, fl.z) > 0.01 ? norm(fl) : yawDir(self.yaw);
  const ray = w.rayEnd(eye, add(eye, scale(aim, 70)));
  let x = ray.end.x, z = ray.end.z, d = Math.hypot(x - self.pos.x, z - self.pos.z);
  if (aim.y < -0.02) {
    const t = (eye.y - self.pos.y) / -aim.y, gx = eye.x + aim.x * t, gz = eye.z + aim.z * t, gd = Math.hypot(gx - self.pos.x, gz - self.pos.z);
    if (!ray.blocked || gd < d) { x = gx; z = gz; d = gd; }
  } else if (!ray.blocked) { d = T.throwMax; x = self.pos.x + dir.x * d; z = self.pos.z + dir.z * d; }
  else d = Math.max(0, d - 1); // parede: o corpo cai rente a ela, não dentro
  d = clamp(d, T.throwMin, T.throwMax);
  return leapGround(self, w, self.pos.x + (x - self.pos.x) * (d / Math.max(0.01, Math.hypot(x - self.pos.x, z - self.pos.z))), self.pos.z + (z - self.pos.z) * (d / Math.max(0.01, Math.hypot(x - self.pos.x, z - self.pos.z))), d);
}

/** Escolhe quem o agarrão pega: o mais perto na frente, que não seja imparável nem intangível. */
function pickVictim(self: Combatant, dir: V, w: World): Combatant | null {
  let best: Combatant | null = null, bd = Infinity;
  for (const t of w.inCone(self, self.pos, dir, T.grabRange, T.grabHalf)) {
    if (w.hasStatus(t, "unstoppable") || w.hasStatus(t, "intangible")) continue;
    const d = dist2D(t.pos, self.pos);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function runGrab(self: Combatant, s: ColossoState, input: Input, w: World) {
  const g = s.grab!;
  self.moveLock = true; self.vel.x = 0; self.vel.z = 0;
  if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0;
  const mul = dmgMul(s);
  const victim = g.victim ? w.combatants.find((c) => c.id === g.victim) ?? null : null;
  if (g.phase === "reach") {
    if (w.time >= g.at) {
      const t = pickVictim(self, g.dir, w);
      if (!t) { g.phase = "rec"; g.until = w.time + T.grabMiss; w.fx("colosso_grab_miss", self, {}); return; }
      g.victim = t.id; g.phase = "hold"; g.until = w.time + T.grabHold; g.pickT = w.time;
      w.applyStatus(t, "stun", T.grabHold + 0.3, 1);
      w.fx("colosso_grab", self, { victim: t.id });
    }
    return;
  }
  if (g.phase === "hold") {
    if (!victim || !victim.alive) { g.victim = null; g.phase = "rec"; g.until = w.time + 0.2; return; }
    // o inimigo sobe da frente do peito até acima da cabeça (o clipe ergue os braços) e fica lá até o arremesso
    const sc = self.scale ?? 1, lift = clamp((w.time - g.pickT) / T.grabLift, 0, 1), e = lift * lift * (3 - 2 * lift);
    const hold = add(self.pos, add(scale(yawDir(self.yaw), (1.5 - 0.8 * e) * sc), v(0, (0.5 + 2.1 * e) * sc, 0)));
    victim.pos = hold; victim.vel = v(0, 0, 0);
    g.slam = input.aim.y < T.slamAim;
    if (w.time >= g.until) {
      const aimDir = flat(input.aim), dir = Math.hypot(aimDir.x, aimDir.z) > 0.01 ? aimDir : yawDir(self.yaw);
      w.clearStatus(victim, "stun");
      if (g.slam) {
        const at = add(self.pos, scale(dir, 1.8 * (self.scale ?? 1)));
        victim.pos = { x: at.x, y: self.pos.y, z: at.z }; victim.vel = v(0, 0, 0);
        let n = 0;
        for (const t of w.inCircle(self, at, T.slamRadius)) {
          const away = t === victim ? v(0, 0, 0) : norm(flat(sub(t.pos, at)));
          const dealt = w.damage(t, T.slamDamage * mul * (t === victim ? 1 : 0.7), self, { tag: "V-slam", knockback: v(away.x * 7, t === victim ? 2 : 8, away.z * 7), from: self.pos });
          if (dealt > 0) { n++; w.applyStatus(t, "stun", 0.5, 1); }
        }
        w.fx("colosso_vslam", self, { at, radius: T.slamRadius, n });
        w.fx("hitstop", self, { ms: HITSTOP_MS * 1.5 });
      } else {
        // arco até o ponto que a mira indica: o tempo de voo cresce com a distância e a velocidade sai da balística
        const target = throwTarget(self, input, w), from = { ...hold };
        const d = Math.hypot(target.x - from.x, target.z - from.z), Tf = clamp(0.5 + d * 0.022, 0.55, 1.6);
        victim.pos = from;
        w.damage(victim, T.throwDamage * mul, self, { tag: "V-throw", from: self.pos });
        victim.vel = v((target.x - from.x) / Tf, (target.y - from.y + 0.5 * GRAVITY * Tf * Tf) / Tf, (target.z - from.z) / Tf);
        victim.grounded = false;
        w.applyStatus(victim, "flightLock", Tf + 0.2);
        w.applyStatus(victim, "padFlight", Tf + 0.4); // a física solta a velocidade horizontal no ar; este estado faz o corpo seguir o arco inteiro
        s.flying.push({ id: victim.id, t0: w.time, until: w.time + Tf + 0.5, hit: [victim.id] });
        w.fx("colosso_throw", self, { victim: victim.id, dir, target: { ...target }, T: Tf });
        w.fx("hitstop", self, { ms: HITSTOP_MS });
      }
      g.victim = null; g.phase = "rec"; g.until = w.time + T.grabRec;
    }
    return;
  }
  if (w.time >= g.until) { s.grab = null; self.moveLock = false; }
}

/** Os arremessados atravessam quem estiver no caminho (45 de dano, uma vez) e machucam ao cair. */
function stepFlying(self: Combatant, s: ColossoState, w: World) {
  if (!s.flying.length) return;
  const mul = dmgMul(s);
  s.flying = s.flying.filter((f) => {
    const t = w.combatants.find((c) => c.id === f.id);
    if (!t || !t.alive) return false;
    if (w.time > f.t0 + 0.12 && (t.grounded || w.time >= f.until)) {
      w.clearStatus(t, "padFlight");
      t.vel.x = 0; t.vel.z = 0; // pousa onde o arremesso mirou, sem deslizar
      const dealt = w.damage(t, T.landDamage * mul, self, { tag: "V-land", knockback: v(0, 0, 0), from: self.pos });
      if (dealt > 0) w.applyStatus(t, "stun", 0.5, 1);
      w.fx("colosso_throw_land", self, { at: { ...t.pos } });
      return false;
    }
    for (const o of w.inCircle(self, add(t.pos, v(0, 0.8, 0)), 1.4)) {
      if (o === t || f.hit.includes(o.id)) continue;
      f.hit.push(o.id);
      const away = norm(flat(sub(o.pos, t.pos)));
      w.damage(o, T.pathDamage * mul, self, { tag: "V-path", knockback: v(away.x * 6, 4, away.z * 6), from: t.pos });
      w.fx("colosso_charge_hit", self, { at: chest(o, 1) });
    }
    return true;
  });
}

function startRoar(self: Combatant, s: ColossoState, w: World) {
  self.ult = 0; s.guard = false; s.swing = null;
  s.roar = { t0: w.time, go: w.time + T.roarAt, until: w.time + T.roarTime, done: false };
  self.moveLock = true; self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
  w.fx("colosso_roar_start", self, {});
}

function runRoar(self: Combatant, s: ColossoState, w: World) {
  const r = s.roar!; self.moveLock = true; self.vel.x = 0; self.vel.z = 0;
  if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0;
  if (!r.done && w.time >= r.go) {
    r.done = true;
    for (const t of w.inCircle(self, self.pos, T.roarRadius)) {
      const away = norm(flat(sub(t.pos, self.pos)));
      w.damage(t, 1, self, { tag: "R-roar", pierce: true, knockback: v(away.x * T.roarKnock, 3, away.z * T.roarKnock), from: self.pos });
    }
    s.rageUntil = w.time + T.rageSeconds; s.fury = 100; s.furyT = w.time;
    w.applyStatus(self, "dmgReduce", T.rageSeconds, T.rageReduce);
    if (s.leaps.n < s.leaps.max) { s.leaps.n++; s.leaps.t = s.leaps.n < s.leaps.max ? s.leaps.regen : 0; }
    w.fx("colosso_roar", self, { radius: T.roarRadius, seconds: T.rageSeconds });
    w.fx("hitstop", self, { ms: HITSTOP_MS });
  }
  if (w.time >= r.until) { s.roar = null; self.moveLock = false; }
}

export const COLOSSO_KIT: HeroKit = {
  id: "colosso",
  init(self) {
    const st: ColossoState = {
      fury: 0, furyT: -9, rageUntil: 0, roar: null, combo: 0, comboT: -9, chain: 0, swing: null, guard: false, guardT0: -9, clap: null,
      leap: null, leaps: newCharges(LEAP_CHARGES.max, LEAP_CHARGES.regen, LEAP_CHARGES.gap), charge: null, charges: newCharges(CHARGE_CHARGES.max, CHARGE_CHARGES.regen, CHARGE_CHARGES.gap), grab: null, flying: [],
      embalo: 0, heading: v(0, 0, 0), headingT: 0, speedMult: COLOSSO.velocidade / BODY.walk,
    };
    Object.assign(self.kit, st);
  },

  update(self, input, w) {
    const s = S(self);
    const base = COLOSSO.velocidade / BODY.walk, rage = raging(s, w);
    stepCharges(s.leaps, w.dt); self.cd.E = iconCooldown(s.leaps, w.time);
    stepCharges(s.charges, w.dt); self.cd.SHIFT = iconCooldown(s.charges, w.time);
    stepFlying(self, s, w);
    // Fúria: no modo Fúria Total fica cheia; fora dele só cai depois de uns segundos sem brigar
    if (rage) s.fury = 100;
    else {
      if (s.rageUntil) { s.rageUntil = 0; w.fx("colosso_rage_end", self, {}); }
      if (w.time - s.furyT > T.furyIdle && s.fury > 0) s.fury = Math.max(0, s.fury - T.furyDecay * w.dt);
    }
    // Embalo: correr reto enche; parar ou virar muito derruba
    const sp = Math.hypot(self.vel.x, self.vel.z), mv = Math.hypot(input.move.x, input.move.z);
    if (self.grounded && !self.moveLock && mv > 0.5 && sp > T.emMin) {
      // virar bruscamente (o comando de andar longe da direção em que o corpo já vai) derruba o Embalo; correr reto enche
      const align = dot(norm(flat(v(input.move.x, 0, input.move.z))), norm(flat(self.vel)));
      if (align < T.emTurnCos) s.embalo *= Math.exp(-6 * w.dt);
      else s.embalo = Math.min(1, s.embalo + w.dt / T.emRise);
      s.heading = norm(flat(self.vel)); s.headingT = w.time;
    } else { s.embalo = Math.max(0, s.embalo - T.emFall * w.dt); s.headingT = 0; }
    const mult = base * (1 + T.emBonus * s.embalo) * (1 + T.furySpeed * (s.fury / 100)) * (rage ? 1 + T.rageSpeed : 1);
    s.speedMult = mult;
    self.kit.speedMult = mult * (s.guard ? T.guardSpeed : 1);

    if (w.hasStatus(self, "stun")) { cancelActions(self, s, w); s.embalo = 0; return; }
    const ah = Math.hypot(input.aim.x, input.aim.z);
    if (ah > 0.01 && !s.charge && !s.leap && !s.roar) self.yaw = yawOf(input.aim);

    if (s.roar) { runRoar(self, s, w); return; }
    if (s.leap) { runLeap(self, s, w); return; }
    if (s.charge) { runCharge(self, s, w); return; }
    if (s.grab) { runGrab(self, s, input, w); return; }

    // golpe em andamento
    if (s.clap) {
      const c = s.clap;
      self.moveLock = true; self.vel.x *= 0.7; self.vel.z *= 0.7; if (!self.grounded) self.vel.y -= GRAVITY * w.dt;
      if (!c.done && w.time >= c.hitAt) { c.done = true; clapHit(self, s, w); }
      if (w.time >= c.until) { s.clap = null; self.moveLock = false; }
      return;
    }

    // guarda: segurar mantém; soltar encerra depois do mínimo
    if (s.guard) {
      const released = !input.held.RMB && w.time - s.guardT0 >= T.guardMin;
      if (released) { s.guard = false; self.cd.RMB = cdOf("RMB"); self.kit.speedMult = mult; }
    }

    // --- Fúria Total ---
    if (input.pressed.R && self.ult >= 100) { startRoar(self, s, w); return; }
    // --- Investida de Touro (Shift) ---
    if (input.pressed.SHIFT && canSpend(s.charges, w.time)) {
      spendCharge(s.charges, w.time); self.cd.SHIFT = iconCooldown(s.charges, w.time); s.guard = false; s.swing = null;
      const fl = norm(flat(input.aim)), dir = Math.hypot(fl.x, fl.z) > 0.01 ? fl : yawDir(self.yaw);
      const y = clamp(norm(input.aim).y, T.chargeDown, T.chargeUp);
      s.charge = { t0: w.time, go: w.time + T.chargeWind, until: w.time + T.chargeWind + T.chargeTime, dir, y, hit: [], slow: 0, walled: false, px: self.pos.x, py: self.pos.y, pz: self.pos.z };
      w.applyStatus(self, "unstoppable", T.chargeWind + T.chargeTime + 0.05);
      self.moveLock = true; self.yaw = yawOf(dir); self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      w.fx("colosso_charge", self, { dir, y, wind: T.chargeWind });
      return;
    }
    // --- Salto Esmagador (E) ---
    if (input.pressed.E && canSpend(s.leaps, w.time)) {
      spendCharge(s.leaps, w.time); self.cd.E = iconCooldown(s.leaps, w.time); s.guard = false; s.swing = null;
      const target = leapTarget(self, input, w), d = dist2D(target, self.pos), F = T.leapFlight + d * T.leapPerM;
      s.leap = { phase: "wind", t0: w.time, go: w.time + T.leapWind, until: 0, from: { ...self.pos }, target, T: F, hitDone: false };
      self.moveLock = true; self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      self.yaw = yawOf(flat(sub(target, self.pos)));
      w.fx("colosso_leap", self, { from: { ...self.pos }, target: { ...target }, wind: T.leapWind, T: F, radius: T.leapRadius * (rage ? T.rageRadius : 1) });
      return;
    }
    // --- Agarrar e Arremessar (V) ---
    if (input.pressed.V && self.cd.V <= 0) {
      self.cd.V = cdOf("V"); s.guard = false; s.swing = null;
      const fl = flat(input.aim), dir = Math.hypot(fl.x, fl.z) > 0.01 ? fl : yawDir(self.yaw);
      s.grab = { phase: "reach", t0: w.time, at: w.time + T.grabReach, until: 0, victim: null, slam: false, dir, pickT: 0 };
      self.moveLock = true; self.yaw = yawOf(dir); self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      w.fx("colosso_grab_start", self, { dir });
      return;
    }
    // --- Palmada Sônica (Q) ---
    if (input.pressed.Q && self.cd.Q <= 0) {
      self.cd.Q = cdOf("Q"); s.guard = false; s.swing = null;
      s.clap = { t0: w.time, hitAt: w.time + T.clapWind, until: w.time + T.clapEnd, done: false };
      self.moveLock = true; self.vel.x = 0; self.vel.z = 0;
      w.fx("colosso_clap_start", self, { wind: T.clapWind });
      return;
    }
    // --- Guarda Cruzada (botão direito) ---
    if (input.pressed.RMB && self.cd.RMB <= 0 && !s.guard) {
      s.guard = true; s.guardT0 = w.time; s.swing = null;
      self.kit.speedMult = mult * T.guardSpeed;
      w.fx("colosso_guard", self, {});
    }
    // --- Punhos de Gamma ---
    const rate = rage ? T.rageSwing : 1;
    if (s.swing) {
      const sw = s.swing, el = w.time - sw.t0;
      if (!sw.done && el >= T.swingHit[sw.step] * rate) { sw.done = true; swingHit(self, s, sw.step, w); if (sw.hit > 0) s.chain++; }
      if (el >= T.swingDur[sw.step] * rate) s.swing = null;
    } else if (input.lmb && !s.guard) {
      let step = w.time - s.comboT < T.comboReset ? (s.combo + 1) % 4 : 0;
      if (step === 3 && s.chain < T.finishNeed) step = 0; // o esmagão só sai se os 3 primeiros acertaram
      if (step === 0) s.chain = 0;
      s.combo = step; s.comboT = w.time;
      s.swing = { t0: w.time, step, done: false, hit: 0 };
      const dir = yawDir(self.yaw);
      self.vel.x += dir.x * T.lunge[step]; self.vel.z += dir.z * T.lunge[step];
      w.fx("colosso_swing", self, { step, fury: rage ? 1 : 0, rate });
    }
  },

  mitigate(self, amount, source, w, opts: DamageOpts) {
    const s = S(self);
    if (source === self) return amount;
    let final = amount;
    if (s.guard) {
      const from = opts.from ?? source.pos;
      const to = flat(sub(from, self.pos));
      const frontal = Math.hypot(from.x - self.pos.x, from.z - self.pos.z) < 0.01 || dot(to, yawDir(self.yaw)) >= T.frontCos;
      if (frontal) {
        final = amount * (1 - T.guardBlock);
        addFury(self, (amount - final) * T.furyBlocked, w);
        w.fx("colosso_block", self, { at: add(self.pos, add(v(0, 1.5, 0), scale(yawDir(self.yaw), 1))) });
        if (opts.knockback) opts.knockback = scale(opts.knockback, 1 - T.guardBlock);
      }
    }
    addFury(self, final * T.furyTaken, w);
    return final;
  },

  onHit(self, target, amount, w) {
    if (target === self) return;
    addFury(self, amount * T.furyDealt, w);
  },

  cutCd(self, key, seconds) {
    const s = S(self);
    if (key === "E") { cutRecharge(s.leaps, seconds); self.cd.E = s.leaps.n > 0 ? 0 : s.leaps.t; }
    if (key === "SHIFT") { cutRecharge(s.charges, seconds); self.cd.SHIFT = s.charges.n > 0 ? 0 : s.charges.t; }
  },
  refillCd(self) { const s = S(self); fillCharges(s.leaps); fillCharges(s.charges); self.cd.E = 0; self.cd.SHIFT = 0; },

  guarding(self) { return S(self).guard; },

  fov(self) {
    const s = S(self);
    if (s.charge) return FOV.base + (FOV.dash - FOV.base) * 0.5;
    if (s.leap?.phase === "air") return FOV.base + (FOV.dash - FOV.base) * 0.4;
    return FOV.base;
  },

  hud(self) {
    const s = S(self);
    return {
      charges: [{ key: "E", n: s.leaps.n, max: s.leaps.max, t: s.leaps.t }, { key: "SHIFT", n: s.charges.n, max: s.charges.max, t: s.charges.t }],
      resources: [
        { label: "Fúria", value: s.fury, max: 100 },
        { label: "Embalo", value: s.embalo * 100, max: 100 },
      ],
    };
  },
};

export const createColossoVisual: VisualFactory = createColossoVisualImpl;
