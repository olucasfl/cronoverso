import { BODY, FOV, GRAVITY, HITSTOP_MS } from "../core/constants.ts";
import { canSpend, cutRecharge, fillCharges, iconCooldown, newCharges, spendCharge, stepCharges, type ChargePool } from "../core/charges.ts";
import type { Combatant, HeroKit, Input, World } from "../core/kit.ts";
import { add, flat, norm, scale, sub, v, yawDir, yawOf, type V } from "../core/math.ts";
import type { HeroDefinition } from "../core/types";
import type { VisualFactory } from "../render/visual.ts";
import { createOptimusVisualImpl } from "./optimus.vfx.ts";

/**
 * Optimus Prime (Bayformers 2007): líder versátil que alterna entre canhão de íons (à distância) e machado de energon (corpo a corpo)
 * e vira caminhão para atropelar, lançando os inimigos para o alto. Modelo e transformação do "Optimus Prime Style 2007 Bayformers";
 * animações do "Transformers Eternal War Optimus Prime" (CC-BY 4.0, OrangeSauceu). Ver docs/ASSETS-OPTIMUS.md.
 */
export const OPTIMUS: HeroDefinition = {
  id: "optimus",
  nome: "Optimus Prime",
  codinome: "Líder Autobot",
  funcao: "Duelista versátil: canhão, machado e atropelo",
  cor: "#e8392f",
  glb: "/models/arena/optimus.glb",
  hp: 330,
  velocidade: 7.5,
  velocidadePct: 100,
  basico: { nome: "Canhão de Íons / Machado de Energon", dano: 22, texto: "Com o canhão, tiros rápidos de 22 de dano (até 3,5 por segundo). Com o machado, combo de 3 golpes (30, 34 e 55) em arco de 103° e 3,4 m, com avanço do corpo. O botão direito troca de arma em 0,35 s." },
  alcanceCorpo: 3.4,
  danoIndice: 4,
  passiva: {
    nome: "Motor Autobot",
    texto: "Atropelar e a Ultimate deixam o Optimus imune a controle enquanto ele é caminhão. Cada inimigo atropelado enche 6% da Ultimate.",
  },
  habilidades: [
    { key: "RMB", nome: "Trocar Arma", texto: "Alterna entre o canhão de íons e o machado de energon em 0,35 s. Habilidades que pedem uma arma trocam sozinhas.", recarga: 0.5, numeros: "0,35 s para trocar" },
    { key: "Q", nome: "Canhão Carregado", texto: "Carrega 0,5 s e dispara um projétil pesado: 60 de dano no alvo, 30 em quem estiver a 3 m da explosão, com empurrão. Troca para o canhão se estiver com o machado.", recarga: 8, numeros: "60 de dano, 3 m de explosão" },
    { key: "E", nome: "Atropelar", texto: "Duas cargas. Vira caminhão (0,35 s) e avança uns 18 m na direção da mira, imune a controle: cada inimigo no caminho leva 25 de dano e é lançado para o alto. Bater numa parede encerra a investida.", recarga: 10, numeros: "25 de dano, 18 m, 2 cargas" },
    { key: "SHIFT", nome: "Rolamento", texto: "Duas cargas. Rola 6 m na direção do movimento e fica intangível por 0,4 s.", recarga: 7, numeros: "6 m, 0,4 s intangível, 2 cargas" },
    { key: "V", nome: "Machado no Chão", texto: "Troca para o machado, avança e crava no chão 2 m à frente: 60 de dano em 5 m, lança para o alto e atordoa por 0,8 s.", recarga: 13, numeros: "60 de dano, 5 m, 0,8 s de atordoamento" },
    { key: "R", nome: "Comboio Supremo", texto: "Transforma em caminhão por 6 s: 90% mais rápido, 30% menos dano recebido, imune a controle. Quem ele atropela leva 22 de dano por passada (a cada 0,6 s por alvo) e é lançado para o alto. Aperte R de novo depois de 1,5 s para voltar antes.", recarga: 0, numeros: "6 s de caminhão, 22 de dano por passada" },
  ],
  dica: "Dispare de longe com o canhão, troque para o machado quando o inimigo encostar e feche distância com o Atropelar. Contra voadores, o Canhão Carregado. O Rolamento serve para sair de golpes e virar o ataque.",
  contraJogo: {
    vantagem: "Troca de arma cobre todas as distâncias; o Atropelar lança e reposiciona",
    desvantagem: "Sem voo e sem defesa: o caminhão vai em linha reta e dá para sair do caminho",
    regras: [
      "O Atropelar vai em linha reta: uma esquiva lateral ou um salto no momento da transformação desvia.",
      "O Canhão Carregado tem preparo de 0,5 s e mostra o feixe: dá para se proteger ou sair da frente.",
      "Enquanto troca de arma (0,35 s) ele não ataca.",
    ],
  },
  rig: {
    hips: "bnpelvis01", spine: ["bnchest01"], head: "bnhead01",
    upperArmL: "bnlupperarm01", foreArmL: "bnlforearm01", handL: "bnlwrist01",
    upperArmR: "bnrupperarm01", foreArmR: "bnrforearm01", handR: "bnrwrist01",
    thighL: "bnlthigh01", calfL: "bnlknee01", footL: "bnlfoot01", toeL: "bnlfoot01",
    thighR: "bnrthigh01", calfR: "bnrknee01", footR: "bnrfoot01", toeR: "bnrfoot01",
  },
  materiais: {
    // a tinta vermelha e azul tem brilho metálico de carro; o resto mantém a textura
    optimus_body: { metalness: 0.55, roughness: 0.38, envMap: 0.9, boost: 1.05 },
    optimus_gun: { metalness: 0.6, roughness: 0.4, envMap: 0.8, boost: 1 },
    optimus_axe: { metalness: 0.6, roughness: 0.4, envMap: 0.8, boost: 1.1 },
  },
};

// ---- combate (kit determinístico, sem three) ----

export interface OptimusState {
  weapon: "gun" | "axe"; switchUntil: number;
  nextShot: number; shotN: number;
  combo: number; comboT: number;
  swing: { t0: number; step: number; done: boolean; hit: number } | null;
  /** Canhão Carregado (Q): preparo e disparo. */
  cannon: { t0: number; go: number; until: number; done: boolean; dir: V } | null;
  /** Atropelar (E): transforma (`wind`), avança (`run`) e volta a robô (`rec`). */
  ram: { phase: "wind" | "run" | "rec"; t0: number; go: number; until: number; dir: V; hit: string[]; slow: number; px: number; pz: number } | null;
  rams: ChargePool;
  /** Rolamento (Shift). */
  roll: { t0: number; until: number; dir: V } | null;
  rolls: ChargePool;
  /** Machado no Chão (V). */
  slam: { t0: number; hitAt: number; until: number; done: boolean } | null;
  /** Comboio Supremo (R): transforma (`wind`) e vira caminhão até `until`, golpeando por passada. */
  ult: { phase: "wind" | "truck" | "rec"; t0: number; go: number; until: number; hitAt: Record<string, number>; canEnd: number } | null;
  /** Forma de caminhão agora (vale para o visual e o laço de motor). */
  truck: boolean;
  speedMult: number;
}

export const RAM_CHARGES = { max: 2, regen: 10, gap: 0.6 };
export const ROLL_CHARGES = { max: 2, regen: 7, gap: 0.4 };

/** Números de balanceamento (valores iniciais; ajuste fino depois de jogar com os bots). */
export const OPTIMUS_TUNING = {
  /** Canhão: dano, intervalo, velocidade, raio e vida do tiro. */
  gunDmg: 22, gunInterval: 0.28, gunSpeed: 58, gunRadius: 0.22, gunLife: 1.1,
  /** Machado: duração e instante do golpe de cada passo, dano, alcance, abertura (rad), reinício, avanço e empurrão. */
  swingDur: [0.5, 0.55, 0.78], swingHit: [0.2, 0.22, 0.38], swingDmg: [30, 34, 55], swingRange: 3.4, swingHalf: 0.9, comboReset: 1.0, lunge: [2.5, 2.5, 4.5], knock: [2, 2, 6],
  switchTime: 0.35,
  /** Canhão Carregado. */
  cannonWind: 0.5, cannonEnd: 0.75, cannonDmg: 60, cannonSplash: 30, cannonRadius: 3, cannonSpeed: 46, cannonKnock: 9,
  /** Atropelar: preparo, velocidade, duração, raio do corpo, dano, lançamento, empurrão, recuperação e parede. */
  ramWind: 0.35, ramSpeed: 26, ramTime: 0.7, ramRadius: 2.0, ramDmg: 25, ramUp: 9, ramPush: 5, ramRec: 0.5, ultPerHit: 6,
  /** Rolamento. */
  rollTime: 0.45, rollSpeed: 14, rollIntangible: 0.4,
  /** Machado no Chão. */
  slamWind: 0.55, slamEnd: 0.95, slamReach: 2, slamRadius: 5, slamDmg: 60, slamUp: 6, slamStun: 0.8,
  /** Comboio Supremo. */
  ultWind: 0.8, ultSeconds: 6, ultSpeed: 1.9, ultReduce: 0.3, ultRadius: 2.2, ultDmg: 22, ultUp: 8, ultGap: 0.6, ultMinHold: 1.5, ultRec: 0.6,
} as const;
const T = OPTIMUS_TUNING;
const D = OPTIMUS.habilidades;
const cdOf = (k: string) => D.find((h) => h.key === k)!.recarga;

const S = (c: Combatant) => c.kit as unknown as OptimusState;
const chest = (c: Combatant, y = 1.4): V => add(c.pos, v(0, y * (c.scale ?? 1), 0));

function cancelActions(self: Combatant, s: OptimusState) {
  s.swing = null; s.cannon = null; s.ram = null; s.roll = null; s.slam = null; s.ult = null; s.truck = false; self.moveLock = false;
}

/** Boca do canhão: do lado direito do corpo, um pouco à frente. */
function muzzle(self: Combatant, aim: V): V {
  const right = v(Math.cos(self.yaw), 0, -Math.sin(self.yaw));
  return add(chest(self, 1.3), add(scale(right, 0.4), scale(aim, 0.9)));
}
/** O tiro sai do canhão e termina onde a câmera aponta (a 40 m). */
function toward(self: Combatant, aim: V, from: V): V {
  return norm(sub(add(chest(self, 1.5), scale(aim, 40)), from));
}

function fireGun(self: Combatant, s: OptimusState, aim: V, w: World) {
  s.shotN++;
  const o = muzzle(self, aim);
  w.spawnProjectile({
    owner: self, tag: "basic", pos: o, vel: scale(toward(self, aim, o), T.gunSpeed), radius: T.gunRadius, life: T.gunLife,
    onHit: (t, p, ww) => { ww.damage(t, T.gunDmg, self, { tag: "basic", from: p.pos }); ww.fx("optimus_shot_hit", self, { at: { ...p.pos } }); return true; },
  });
  w.fx("optimus_shot", self, { n: s.shotN });
}

function fireCannon(self: Combatant, s: OptimusState, aim: V, w: World) {
  const o = muzzle(self, aim), dir = toward(self, aim, o);
  w.spawnProjectile({
    owner: self, tag: "Q", pos: o, vel: scale(dir, T.cannonSpeed), radius: 0.5, life: 1.6,
    onHit: (t, p, ww) => {
      ww.damage(t, T.cannonDmg, self, { tag: "Q", from: p.pos, knockback: v(dir.x * T.cannonKnock, 2, dir.z * T.cannonKnock) });
      for (const o2 of ww.inCircle(self, p.pos, T.cannonRadius)) if (o2 !== t) ww.damage(o2, T.cannonSplash, self, { tag: "Q-splash", from: p.pos, knockback: v(0, 3, 0) });
      ww.fx("optimus_cannon_hit", self, { at: { ...p.pos }, radius: T.cannonRadius }); ww.fx("hitstop", self, { ms: HITSTOP_MS });
      return true;
    },
    onExpire: (p, ww) => { ww.fx("optimus_cannon_hit", self, { at: { ...p.pos }, radius: 0 }); },
  });
  w.fx("optimus_cannon", self, { dir });
}

function swingHit(self: Combatant, s: OptimusState, step: number, w: World) {
  const dir = yawDir(self.yaw);
  let n = 0;
  for (const t of w.inCone(self, self.pos, dir, T.swingRange, T.swingHalf)) {
    const kb = scale(dir, T.knock[step]);
    if (w.damage(t, T.swingDmg[step], self, { tag: "basic" + step, knockback: v(kb.x, step === 2 ? 4 : 0.5, kb.z), from: self.pos }) > 0) n++;
  }
  if (n > 0 && s.swing) s.swing.hit = n;
  w.fx("optimus_axe_hit", self, { step, n, yaw: self.yaw, range: T.swingRange, at: add(self.pos, scale(dir, 1.6)) });
  if (step === 2 && n > 0) w.fx("hitstop", self, { ms: HITSTOP_MS });
}

function slamHit(self: Combatant, w: World) {
  const at = add(self.pos, scale(yawDir(self.yaw), T.slamReach));
  let n = 0;
  for (const t of w.inCircle(self, at, T.slamRadius)) {
    const away = norm(flat(sub(t.pos, at)));
    if (w.damage(t, T.slamDmg, self, { tag: "V", from: self.pos, knockback: v(away.x * 4, T.slamUp, away.z * 4) }) > 0) { n++; w.applyStatus(t, "stun", T.slamStun, 1); }
  }
  w.fx("optimus_slam", self, { at, radius: T.slamRadius, n });
  w.fx("hitstop", self, { ms: HITSTOP_MS * 2 });
}

/** Atingidos pelo corpo do caminhão: dano pequeno e lançados para o alto. `hitAt` limita a repetição do mesmo alvo (Ultimate). */
function truckHit(self: Combatant, s: OptimusState, at: V, radius: number, dmg: number, dir: V, w: World, seen: (id: string) => boolean): number {
  let n = 0;
  for (const t of w.inCircle(self, at, radius)) {
    if (seen(t.id)) continue;
    const side = norm(flat(sub(t.pos, self.pos)));
    const dealt = w.damage(t, dmg, self, { tag: s.ult ? "R" : "E", from: self.pos, knockback: v(dir.x * T.ramPush + side.x * 2, s.ult ? T.ultUp : T.ramUp, dir.z * T.ramPush + side.z * 2) });
    if (dealt > 0) { n++; self.ult = Math.min(100, self.ult + T.ultPerHit); w.fx("optimus_ram_hit", self, { at: chest(t, 1) }); }
  }
  return n;
}

function runRam(self: Combatant, s: OptimusState, w: World) {
  const r = s.ram!;
  self.moveLock = true;
  const gravity = () => { if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0; };
  if (r.phase === "wind") {
    self.vel.x = 0; self.vel.z = 0; gravity();
    if (w.time >= r.go) {
      r.phase = "run"; r.until = w.time + T.ramTime; r.px = self.pos.x; r.pz = self.pos.z;
      w.applyStatus(self, "unstoppable", T.ramTime + 0.05);
    }
    return;
  }
  if (r.phase === "run") {
    self.vel.x = r.dir.x * T.ramSpeed; self.vel.z = r.dir.z * T.ramSpeed; gravity();
    truckHit(self, s, add(self.pos, add(v(0, 0.9, 0), scale(r.dir, 1.2))), T.ramRadius, T.ramDmg, r.dir, w, (id) => (r.hit.includes(id) ? true : (r.hit.push(id), false)));
    // parede: o corpo andou menos de 35% do esperado neste passo
    const moved = Math.hypot(self.pos.x - r.px, self.pos.z - r.pz), want = T.ramSpeed * w.dt;
    r.px = self.pos.x; r.pz = self.pos.z;
    r.slow = moved < want * 0.35 && w.time > r.until - T.ramTime + 0.12 ? r.slow + 1 : 0;
    if (r.slow >= 3 || w.time >= r.until) {
      if (r.slow >= 3) { w.fx("optimus_wall", self, { at: add(self.pos, scale(r.dir, 1.2)) }); w.fx("hitstop", self, { ms: HITSTOP_MS }); }
      w.clearStatus(self, "unstoppable");
      self.vel.x = r.dir.x * 8; self.vel.z = r.dir.z * 8; // derrapa ao parar
      r.phase = "rec"; r.until = w.time + T.ramRec; s.truck = false;
      w.fx("optimus_truck_off", self, {}); w.fx("optimus_untransform", self, {});
    }
    return;
  }
  self.vel.x *= 0.8; self.vel.z *= 0.8; gravity();
  if (w.time >= r.until) { s.ram = null; self.moveLock = false; }
}

function runUlt(self: Combatant, s: OptimusState, input: Input, w: World) {
  const u = s.ult!;
  const gravity = () => { if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else if (self.vel.y < 0) self.vel.y = 0; };
  if (u.phase === "wind") {
    self.moveLock = true; self.vel.x = 0; self.vel.z = 0; gravity();
    if (w.time >= u.go) {
      u.phase = "truck"; u.until = w.time + T.ultSeconds; u.canEnd = w.time + T.ultMinHold; self.moveLock = false; s.truck = true;
      w.applyStatus(self, "unstoppable", T.ultSeconds); w.applyStatus(self, "dmgReduce", T.ultSeconds, T.ultReduce);
      w.fx("optimus_truck_on", self, {});
    }
    return;
  }
  if (u.phase === "truck") {
    // o jogador dirige: a simulação anda o corpo (speedMult alto) e o caminhão olha para onde a mira aponta
    if (w.time >= u.until || (input.pressed.R && w.time >= u.canEnd)) {
      u.phase = "rec"; u.until = w.time + T.ultRec; s.truck = false; self.moveLock = true;
      w.clearStatus(self, "unstoppable"); w.clearStatus(self, "dmgReduce");
      w.fx("optimus_truck_off", self, {}); w.fx("optimus_untransform", self, {});
      return;
    }
    const fwd = yawDir(self.yaw);
    truckHit(self, s, add(self.pos, add(v(0, 0.9, 0), scale(fwd, 0.8))), T.ultRadius, T.ultDmg, fwd, w, (id) => {
      if ((u.hitAt[id] ?? -9) > w.time) return true;
      u.hitAt[id] = w.time + T.ultGap; return false;
    });
    return;
  }
  self.vel.x *= 0.8; self.vel.z *= 0.8; gravity();
  if (w.time >= u.until) { s.ult = null; self.moveLock = false; }
}

export const OPTIMUS_KIT: HeroKit = {
  id: "optimus",
  init(self) {
    const st: OptimusState = {
      weapon: "gun", switchUntil: 0, nextShot: 0, shotN: 0, combo: 0, comboT: -9, swing: null, cannon: null,
      ram: null, rams: newCharges(RAM_CHARGES.max, RAM_CHARGES.regen, RAM_CHARGES.gap), roll: null, rolls: newCharges(ROLL_CHARGES.max, ROLL_CHARGES.regen, ROLL_CHARGES.gap),
      slam: null, ult: null, truck: false, speedMult: OPTIMUS.velocidade / BODY.walk,
    };
    Object.assign(self.kit, st);
  },

  update(self, input, w) {
    const s = S(self);
    const base = OPTIMUS.velocidade / BODY.walk;
    stepCharges(s.rams, w.dt); self.cd.E = iconCooldown(s.rams, w.time);
    stepCharges(s.rolls, w.dt); self.cd.SHIFT = iconCooldown(s.rolls, w.time);
    s.speedMult = base * (s.ult?.phase === "truck" ? T.ultSpeed : 1);
    self.kit.speedMult = s.speedMult;

    if (w.hasStatus(self, "stun")) { if (s.truck) w.fx("optimus_truck_off", self, {}); cancelActions(self, s); return; }
    const ah = Math.hypot(input.aim.x, input.aim.z);
    if (ah > 0.01 && !s.ram && !s.roll && s.ult?.phase !== "rec") self.yaw = yawOf(input.aim);

    if (s.ult) { runUlt(self, s, input, w); if (s.ult) return; }
    if (s.ram) { runRam(self, s, w); return; }

    // rolamento: anda na direção pedida, intangível no começo
    if (s.roll) {
      const r = s.roll; self.moveLock = true;
      self.vel.x = r.dir.x * T.rollSpeed; self.vel.z = r.dir.z * T.rollSpeed; if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0;
      if (w.time >= r.until) { s.roll = null; self.moveLock = false; self.vel.x *= 0.4; self.vel.z *= 0.4; }
      return;
    }
    if (s.cannon) {
      const c = s.cannon;
      self.moveLock = true; self.vel.x *= 0.6; self.vel.z *= 0.6; if (!self.grounded) self.vel.y -= GRAVITY * w.dt;
      if (!c.done && w.time >= c.go) { c.done = true; fireCannon(self, s, input.aim, w); }
      if (w.time >= c.until) { s.cannon = null; self.moveLock = false; }
      return;
    }
    if (s.slam) {
      const m = s.slam;
      self.moveLock = true; self.vel.x *= 0.7; self.vel.z *= 0.7; if (!self.grounded) self.vel.y -= GRAVITY * w.dt;
      if (!m.done && w.time >= m.hitAt) { m.done = true; slamHit(self, w); }
      if (w.time >= m.until) { s.slam = null; self.moveLock = false; }
      return;
    }

    // --- Comboio Supremo (R) ---
    if (input.pressed.R && self.ult >= 100) {
      self.ult = 0; s.swing = null; self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      s.ult = { phase: "wind", t0: w.time, go: w.time + T.ultWind, until: 0, hitAt: {}, canEnd: 0 };
      self.moveLock = true; w.applyStatus(self, "dmgReduce", T.ultWind + 0.1, 0.5);
      w.fx("optimus_ult", self, { wind: T.ultWind, seconds: T.ultSeconds });
      return;
    }
    // --- Rolamento (Shift) ---
    if (input.pressed.SHIFT && canSpend(s.rolls, w.time)) {
      spendCharge(s.rolls, w.time); self.cd.SHIFT = iconCooldown(s.rolls, w.time); s.swing = null;
      const mv = Math.hypot(input.move.x, input.move.z), dir = mv > 0.1 ? norm(v(input.move.x, 0, input.move.z)) : yawDir(self.yaw);
      s.roll = { t0: w.time, until: w.time + T.rollTime, dir };
      w.applyStatus(self, "intangible", T.rollIntangible);
      self.moveLock = true;
      w.fx("optimus_dodge", self, { dir, dur: T.rollTime });
      return;
    }
    // --- Atropelar (E) ---
    if (input.pressed.E && canSpend(s.rams, w.time)) {
      spendCharge(s.rams, w.time); self.cd.E = iconCooldown(s.rams, w.time); s.swing = null;
      const fl = flat(input.aim), dir = Math.hypot(fl.x, fl.z) > 0.01 ? fl : yawDir(self.yaw);
      s.ram = { phase: "wind", t0: w.time, go: w.time + T.ramWind, until: 0, dir, hit: [], slow: 0, px: self.pos.x, pz: self.pos.z };
      s.truck = true; self.yaw = yawOf(dir); self.moveLock = true; self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      w.fx("optimus_ram", self, { dir, wind: T.ramWind, dist: T.ramSpeed * T.ramTime }); w.fx("optimus_truck_on", self, {});
      return;
    }
    // --- Machado no Chão (V) ---
    if (input.pressed.V && self.cd.V <= 0) {
      self.cd.V = cdOf("V"); s.swing = null;
      if (s.weapon !== "axe") { s.weapon = "axe"; w.fx("optimus_switch", self, { weapon: "axe" }); }
      s.slam = { t0: w.time, hitAt: w.time + T.slamWind, until: w.time + T.slamEnd, done: false };
      const dir = yawDir(self.yaw); self.vel.x += dir.x * 3; self.vel.z += dir.z * 3; self.moveLock = true;
      w.fx("optimus_slam_start", self, { wind: T.slamWind });
      return;
    }
    // --- Canhão Carregado (Q) ---
    if (input.pressed.Q && self.cd.Q <= 0) {
      self.cd.Q = cdOf("Q"); s.swing = null;
      if (s.weapon !== "gun") { s.weapon = "gun"; w.fx("optimus_switch", self, { weapon: "gun" }); }
      s.cannon = { t0: w.time, go: w.time + T.cannonWind, until: w.time + T.cannonEnd, done: false, dir: norm(input.aim) };
      self.moveLock = true;
      w.fx("optimus_cannon_start", self, { wind: T.cannonWind });
      return;
    }
    // --- Trocar Arma (botão direito) ---
    if (input.pressed.RMB && self.cd.RMB <= 0 && !s.swing) {
      self.cd.RMB = cdOf("RMB"); s.weapon = s.weapon === "gun" ? "axe" : "gun"; s.switchUntil = w.time + T.switchTime;
      w.fx("optimus_switch", self, { weapon: s.weapon });
    }
    if (w.time < s.switchUntil) return;

    // --- ataque comum: canhão ou machado ---
    if (s.weapon === "gun") {
      if (input.lmb && w.time >= s.nextShot) { s.nextShot = w.time + T.gunInterval; fireGun(self, s, input.aim, w); }
      return;
    }
    if (s.swing) {
      const sw = s.swing, el = w.time - sw.t0;
      if (!sw.done && el >= T.swingHit[sw.step]) { sw.done = true; swingHit(self, s, sw.step, w); }
      if (el >= T.swingDur[sw.step]) s.swing = null;
    } else if (input.lmb) {
      const step = w.time - s.comboT < T.comboReset ? (s.combo + 1) % 3 : 0;
      s.combo = step; s.comboT = w.time;
      s.swing = { t0: w.time, step, done: false, hit: 0 };
      const dir = yawDir(self.yaw);
      self.vel.x += dir.x * T.lunge[step]; self.vel.z += dir.z * T.lunge[step];
      w.fx("optimus_swing", self, { step });
    }
  },

  cutCd(self, key, seconds) {
    const s = S(self);
    if (key === "E") { cutRecharge(s.rams, seconds); self.cd.E = s.rams.n > 0 ? 0 : s.rams.t; }
    if (key === "SHIFT") { cutRecharge(s.rolls, seconds); self.cd.SHIFT = s.rolls.n > 0 ? 0 : s.rolls.t; }
  },
  refillCd(self) { const s = S(self); fillCharges(s.rams); fillCharges(s.rolls); self.cd.E = 0; self.cd.SHIFT = 0; },

  fov(self) {
    const s = S(self);
    if (s.ram?.phase === "run" || s.ult?.phase === "truck") return FOV.base + (FOV.dash - FOV.base) * 0.5;
    return FOV.base;
  },

  hud(self) {
    const s = S(self);
    return {
      charges: [{ key: "E", n: s.rams.n, max: s.rams.max, t: s.rams.t }, { key: "SHIFT", n: s.rolls.n, max: s.rolls.max, t: s.rolls.t }],
      resources: [{ label: s.truck ? "Caminhão" : s.weapon === "gun" ? "Canhão de Íons" : "Machado de Energon", value: 1, max: 1 }] // só o rótulo: mostra a arma em uso,
    };
  },
};

export const createOptimusVisual: VisualFactory = createOptimusVisualImpl;
