import { BODY } from "../core/constants.ts";
import { canSpend, cutRecharge, fillCharges, iconCooldown, newCharges, spendCharge, stepCharges, type ChargePool } from "../core/charges.ts";
import type { Combatant, HeroKit, HudInfo, Input, Projectile, World } from "../core/kit.ts";
import { ARENA_RADIUS } from "../core/world.ts";
import { add, clamp, dist2D, dot, flat, norm, scale, sub, v, yawDir, yawOf, type V } from "../core/math.ts";
import type { HeroDefinition } from "../core/types";
import { createEstrondoVisual as createVisual } from "./estrondo.vfx.ts";
import type { VisualFactory } from "../render/visual.ts";

/** Estrondo (inspirado em Thor): lutador lento de dano em área; o ritmo dele é telegrafar e punir. */
export const ESTRONDO: HeroDefinition = {
  id: "estrondo",
  nome: "Thor",
  codinome: "Senhor das Tempestades",
  funcao: "Lutador de dano em área",
  cor: "#4fd1ff",
  glb: "/models/arena/estrondo.glb",
  hp: 325,
  velocidade: 7.5,
  velocidadePct: 100,
  basico: { nome: "Raio do Mjölnir", dano: 24, texto: "Raio elétrico à distância (até 28 m), 2,6 tiros por segundo. Cada acerto soma 1 pilha de Carga Estática no alvo (até 3, por 4 s). A cada 3 acertos, o raio salta em arco para até 2 inimigos a 6 m." },
  danoIndice: 5,
  passiva: {
    nome: "Condutor de Tempestade",
    texto: "Cada pilha de Carga Estática em inimigos por perto dá a você +3% de velocidade (até +9%) e o Mjölnir brilha e solta faíscas com a energia. Mantenha os inimigos eletrizados: Q, V e a Ultimate detonam as pilhas para causar muito mais dano.",
  },
  habilidades: [
    { key: "RMB", nome: "Barreira de Tempestade", texto: "Segure o botão direito: gira o Mjölnir à frente do corpo por até 2,5 s, bloqueando 65% do dano frontal e queimando quem encostar. Quanto mais dano absorve, maior o raio elétrico e mais forte a onda que sai ao soltar (ou quando o tempo acaba). A recarga começa ao soltar.", recarga: 8, numeros: "-65% de dano frontal; onda de 35 a 90" },
    { key: "Q", nome: "Arremesso do Mjölnir", texto: "Lança o martelo em linha reta com rastro de relâmpagos, atravessa inimigos e volta à mão. Aperte Q de novo para chamá-lo de volta na hora. Detona as pilhas de Carga Estática de quem acertar: +30% de dano por pilha. Guarda 2 cargas (um lançamento de cada vez, o martelo é um só): cada carga volta sozinha em 5 s.", recarga: 5, numeros: "2 cargas, 5 s por carga · 60 de dano na ida + 40 na volta; +30% por pilha" },
    { key: "E", nome: "Campo Eletromagnético", texto: "Aura de tempestade de 6,5 m por 3 s: dano contínuo, repulsão e derruba quem voa (Homem de Ferro e Aranha ficam sem voo). Soma 1 pilha de Carga Estática por segundo em quem estiver dentro.", recarga: 10, numeros: "25 de dano/s + 1 pilha/s; bloqueia o voo" },
    { key: "SHIFT", nome: "Voo do Martelo", texto: "Gira o Mjölnir e arranca em voo longo, em linha quase reta, com rastro elétrico. Quem for atingido leva 45 e ganha 1 pilha; o caminho deixa uma trilha de eletricidade no chão que também soma pilhas. Guarda até 3 cargas: cada voo gasta uma e cada carga volta sozinha em 8 s.", recarga: 8, numeros: "3 cargas, 8 s por carga · arrancada longa + 45 de dano e 1 pilha" },
    { key: "V", nome: "Golpe Trovão", texto: "Invoca um relâmpago vertical que prende no inimigo mais perto da mira (até 6 m da linha de tiro) e cai em cima dele; sem ninguém por perto, cai no ponto mirado. Um círculo no chão avisa 0,6 s antes do impacto. Detona as pilhas de quem estiver dentro: +30% de dano por pilha.", recarga: 8, numeros: "75 de dano em 4 m; +30% por pilha" },
    { key: "R", nome: "Despertar do Trovão", texto: "Ergue o Mjölnir por 0,6 s, salta cercado por raios do céu e desaba como meteoro elétrico. Um círculo no chão avisa 0,6 s antes do impacto. Detona todas as pilhas e atordoa quem estiver no centro; os raios ao redor e a cratera deixam o chão perigoso por 3 s.", recarga: 0, numeros: "200 no centro (+30% por pilha) + 9 raios de 60 + cratera" },

  ],
  dica: "Acumule 3 pilhas com o raio e detone: o Golpe Trovão ou o Arremesso depois de 3 pilhas causam quase o dobro.",
  contraJogo: {
    vantagem: "Dano massivo em área",
    desvantagem: "Só ataca de longe e depende de acumular pilhas para causar dano alto",
    regras: [
      "O Golpe Trovão (V) e a Ultimate (R) mostram um indicador circular no chão por 0,6 s antes do impacto: dá tempo de esquivar ou bloquear.",
      "O Voo do Martelo (Shift) vai em linha quase reta, sem curvas fechadas.",
      "Cada pilha de Carga Estática dura 4 s: quem sai do alcance do Thor ou se esconde perde a carga e a vantagem.",
    ],
  },
  rig: {
    hips: "mixamorighips", spine: ["mixamorigspine", "mixamorigspine1", "mixamorigspine2"], head: "mixamorighead",
    upperArmL: "mixamorigleftarm", foreArmL: "mixamorigleftforearm", handL: "mixamoriglefthand",
    upperArmR: "mixamorigrightarm", foreArmR: "mixamorigrightforearm", handR: "mixamorigrighthand",
    thighL: "mixamorigleftupleg", calfL: "mixamorigleftleg", footL: "mixamorigleftfoot", toeL: "mixamoriglefttoebase",
    thighR: "mixamorigrightupleg", calfR: "mixamorigrightleg", footR: "mixamorigrightfoot", toeR: "mixamorigrighttoebase",
  },
  materiais: {
    // pele fosca, armadura de aço escuro escovado, martelo de metal gasto e capa de tecido pesado, sem brilho
    thor_skin: { metalness: 0, roughness: 0.62, envMap: 0.6 },
    thor_armor: { metalness: 0.55, roughness: 0.42, envMap: 1.0 },
    thor_hammer: { metalness: 0.8, roughness: 0.4, envMap: 1.0 },
    thor_cape: { metalness: 0, roughness: 0.88, envMap: 0.3, trama: "cloth", tramaForca: 1.6 },
  },
};

// ---- Combate (Marco 2) ----
/** Números de balanceamento que não aparecem na ficha (a ficha em ESTRONDO é a fonte do resto). */
export const EST = {
  boltCd: 0.385, boltRange: 28, boltDamage: 24,
  hitsToChain: 3, chainDamage: 30, chainRange: 6, chainJumps: 2,
  /** Carga Estática: pilhas máximas, duração, bônus de dano por pilha ao detonar e velocidade ganha por pilha em inimigos por perto. */
  stackMax: 3, stackFor: 4, stackBonus: 0.3, speedPerStack: 0.03, speedRange: 25,
  rmbMax: 2.5, rmbMin: 0.4, rmbReduce: 0.65, rmbRadius: 2.2, rmbDps: 20, rmbCd: 8,
  qSpeed: 30, qReach: 22, qBackSpeed: 34, qOut: 60, qBack: 40, qRadius: 0.7,
  eDuration: 3, eRadius: 6.5, eDps: 25, eTick: 0.25, ePush: 6, eStackEvery: 1, eLock: 1.2,
  flightSpeed: 30, flightTime: 0.5, flightRamp: 0.2, flightSteer: 0.35, flightDamage: 45, flightRadius: 1.0,
  /** Detonação: raio do clarão visual. */
  detonateRadius: 3,
  /** Barreira: o raio cresce com o dano absorvido; ao fim sai uma onda de 35 a 90 (cheia com `waveFull` de dano absorvido). */
  rmbGrow: 0.025, rmbMaxRadius: 4.5, waveRange: 4.5, waveRangeMax: 7, waveMin: 35, waveMax: 90, waveFull: 150, waveHalf: 0.8,
  /** Trilha do Voo do Martelo no chão: uma pilha por alvo a cada `trailStackEvery` s. */
  trailEvery: 0.08, trailLife: 3, trailRadius: 1.3, trailStackEvery: 0.9,
  /** Cratera da R: dano leve por segundo durante `craterFor`. */
  craterFor: 3, craterDps: 14, craterTick: 0.25,
  telegraph: 0.6, vRadius: 4, vDamage: 75, vRange: 18, vLockR: 6, vFollow: 3,
  rRadius: 4.5, rDamage: 200, rRange: 16, rBolts: 9, rBoltRadius: 2.6, rBoltDamage: 60, rBoltSpread: 9, rStun: 0.8,
} as const;

/** Estado do herói em `self.kit`. Os campos de tempo (`...T`) também servem de relógio de animação para a camada visual. */
export interface EstrondoState {
  hits: number; charged: boolean; attackId: number; countedId: number;
  /** Tempo desde o início do golpe (-1 = parado) e recarga do golpe. */
  swingT: number; swingDone: boolean; lmbCd: number;
  hammerOut: boolean; throwT: number; qProj: Projectile | null;
  fieldT: number; fieldTick: number; fieldStackT: number;
  /** Soma das pilhas de Carga Estática (limitada a 3) nos inimigos por perto: dá velocidade e faz o martelo brilhar. */
  stacksNear: number;
  flightT: number; flightDir: V; flightHit: Set<string>; flightEnd: number;
  castVT: number;
  /** Tempo desde o último raio (-1 = nenhum): a camada visual faz o coice do martelo com ele. */
  boltT: number;
  /** Barreira de Tempestade (botão direito). */
  barrier: boolean; barrierT0: number; absorbed: number;
  /** Trilha elétrica do voo e cratera da Ultimate. */
  trail: { x: number; z: number; until: number }[]; trailAt: number;
  crater: { at: V; until: number; tick: number } | null;
  /** Ultimate: tempo desde a conjuração (-1 = nenhuma), id para cancelar, ponto de impacto e origem do salto. */
  ultT: number; ultId: number; ultFrom: V; ultTo: V; ultLanded: number;
  speedMult: number;
  /** Voo do Martelo em cargas: até 3 voos seguidos, cada carga volta em SHIFT_CHARGES.regen s. */
  shift: ChargePool;
  /** Arremesso do Mjölnir em cargas: 2 lançamentos (um de cada vez, o martelo é um só); cada carga volta em Q_CHARGES.regen s. */
  q: ChargePool;
}
export const SHIFT_CHARGES = { max: 3, regen: 8, gap: 0.4 };
export const Q_CHARGES = { max: 2, regen: 5, gap: 0.25 };
const BASE_SPEED = ESTRONDO.velocidade / BODY.walk;

const cdOf = (k: string) => ESTRONDO.habilidades.find((h) => h.key === k)!.recarga;
const st = (c: Combatant) => c.kit as unknown as EstrondoState;
const center = (c: Combatant) => add(c.pos, v(0, c.height * 0.55, 0));

function groundPoint(self: Combatant, aim: V, range: number, w: World): V {
  const eye = add(self.pos, v(0, 1.6, 0));
  const f = flat(aim);
  let p: V;
  if (aim.y < -0.03) {
    const t = eye.y / -aim.y;
    p = v(eye.x + aim.x * t, 0, eye.z + aim.z * t);
  } else p = add(self.pos, scale(f, range * 0.8));
  const d = dist2D(p, self.pos);
  if (d > range) p = v(self.pos.x + ((p.x - self.pos.x) / d) * range, 0, self.pos.z + ((p.z - self.pos.z) / d) * range);
  if (w.standAt) return w.standAt(p.x, p.z); // mapa de malha: chão livre e dentro dos limites do mundo (o círculo de 32 m é dos mapas antigos)
  const r = Math.hypot(p.x, p.z);
  if (r > ARENA_RADIUS - 1) p = v((p.x / r) * (ARENA_RADIUS - 1), 0, (p.z / r) * (ARENA_RADIUS - 1));
  return p;
}

/** Carga Estática: pilhas (até 3) que duram 4 s e são renovadas a cada acerto. */
function stacksOf(t: Combatant, w: World): number { return Math.round(w.statusValue(t, "charge", 0)); }
function addStack(t: Combatant, w: World, n = 1) { w.applyStatus(t, "charge", EST.stackFor, Math.min(EST.stackMax, stacksOf(t, w) + n)); }
/** Dano que detona as pilhas do alvo: +30% por pilha, e a carga é gasta. Devolve o dano causado. */
function strike(self: Combatant, t: Combatant, w: World, dmg: number, opts: Parameters<World["damage"]>[3]): number {
  const n = stacksOf(t, w);
  if (n > 0) w.clearStatus(t, "charge");
  const dealt = w.damage(t, dmg * (1 + EST.stackBonus * n), self, opts);
  if (n > 0) w.fx("detonate", self, { at: add(t.pos, v(0, t.height * 0.5, 0)), radius: EST.detonateRadius, stacks: n });
  return dealt;
}

/** Passiva: do alvo atingido, o raio salta de inimigo em inimigo próximo (sem repetir). */
function chainLightning(self: Combatant, first: Combatant, w: World) {
  const hit = new Set<string>([first.id]);
  const points: V[] = [center(first)];
  addStack(first, w);
  let cur = first;
  for (let i = 0; i < EST.chainJumps; i++) {
    let best: Combatant | null = null, bd: number = EST.chainRange;
    for (const e of w.enemiesOf(self)) {
      if (hit.has(e.id)) continue;
      const d = dist2D(e.pos, cur.pos);
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) break;
    hit.add(best.id);
    w.damage(best, EST.chainDamage, self, { tag: "chain" });
    addStack(best, w);
    points.push(center(best));
    cur = best;
  }
  w.fx("chain", self, { points });
}

function cancelFlight(self: Combatant, k: EstrondoState) {
  if (k.flightT < 0) return;
  k.flightT = -1; self.moveLock = false; self.gravityScale = 1;
}
function cancelUlt(self: Combatant, k: EstrondoState, w: World) {
  if (k.ultT < 0 || k.ultLanded >= 0) return;
  k.ultId = -1; k.ultT = -1; self.moveLock = false; self.gravityScale = 1;
  w.fx("ultCancel", self, {});
}

/** Relâmpago do botão esquerdo: raio instantâneo na linha da mira, para o primeiro inimigo (até 28 m). */
function fireBolt(self: Combatant, input: Input, k: EstrondoState, w: World) {
  k.attackId++; k.lmbCd = EST.boltCd; k.throwT = -1; k.boltT = 0;
  self.yaw = yawOf(input.aim);
  const aim = norm(input.aim);
  const from = add(self.pos, v(0, 1.45, 0));
  const to = w.rayEnd(from, add(from, scale(aim, EST.boltRange))).end; // parede ou laje corta o raio
  let best: Combatant | null = null, bt = Infinity;
  for (const t of w.inCapsule(self, from, to, 0.25)) {
    const d = dist2D(t.pos, self.pos);
    if (d < bt) { bt = d; best = t; }
  }
  const end = best ? center(best) : to;
  w.fx("boltShot", self, { from, to: end, hit: !!best });
  if (best) { w.damage(best, EST.boltDamage, self, { tag: "basic", knockback: scale(flat(aim), 1.5) }); addStack(best, w); }
}

function castQ(self: Combatant, input: Input, k: EstrondoState, w: World) {
  spendCharge(k.q, w.time); self.cd.Q = iconCooldown(k.q, w.time);
  k.attackId++; k.hammerOut = true; k.throwT = 0;
  const dir = norm(v(input.aim.x, clamp(input.aim.y, -0.4, 0.5), input.aim.z));
  self.yaw = yawOf(input.aim);
  const start = add(self.pos, v(0, 1.3, 0));
  k.qProj = w.spawnProjectile({
    owner: self, tag: "Q", pos: add(start, scale(dir, 0.8)), vel: scale(dir, EST.qSpeed), radius: EST.qRadius, life: 4,
    data: { phase: "out", travelled: 0 },
    onUpdate(p, dt) {
      const d = p.data as { phase: "out" | "back"; travelled: number };
      if (p.pos.y < 0.5 && p.vel.y < 0) { p.vel.y = 0; p.pos.y = 0.5; }
      if (d.phase === "out") {
        d.travelled += Math.hypot(p.vel.x, p.vel.y, p.vel.z) * dt;
        if (d.travelled >= EST.qReach) { d.phase = "back"; p.hit.clear(); w.fx("hammerTurn", self, { at: { ...p.pos } }); }
      } else {
        const to = sub(add(self.pos, v(0, 1.3, 0)), p.pos);
        const dd = Math.hypot(to.x, to.y, to.z);
        if (dd < 1.0) { p.life = 0; return; }
        p.vel = scale(norm(to), EST.qBackSpeed);
      }
    },
    onHit(t, p, ww) {
      const back = (p.data as { phase: string }).phase === "back";
      // na volta o martelo puxa um pouco o alvo na direção do Thor; os dois golpes detonam as pilhas que houver
      strike(self, t, ww, back ? EST.qBack : EST.qOut, { tag: back ? "Q-back" : "Q", knockback: scale(flat(p.vel), back ? 5 : 3) });
      return false;
    },
    onExpire(_p, ww) { k.hammerOut = false; k.qProj = null; ww.fx("hammerCatch", self, {}); },
  });
  w.fx("hammerThrow", self, { dir });
}

function castE(self: Combatant, k: EstrondoState, w: World) {
  self.cd.E = cdOf("E");
  k.attackId++; k.fieldT = EST.eDuration; k.fieldTick = EST.eTick; k.fieldStackT = EST.eStackEvery;
  w.fx("field", self, { duration: EST.eDuration, radius: EST.eRadius });
}
function tickField(self: Combatant, k: EstrondoState, w: World) {
  k.fieldT -= w.dt; k.fieldTick -= w.dt;
  // o campo é uma coluna: pega também quem voa alto (o inCircle só alcança 2 m acima do chão)
  const inside = w.enemiesOf(self).filter((t) => dist2D(t.pos, self.pos) <= EST.eRadius + t.radius && t.pos.y - self.pos.y < 14);
  for (const t of inside) {
    // Empurrão que enfraquece até a borda: o alvo é afastado, mas fica no campo e continua levando dano.
    const dx = t.pos.x - self.pos.x, dz = t.pos.z - self.pos.z, d = Math.hypot(dx, dz) || 0.01;
    const s = EST.ePush * clamp(1 - d / EST.eRadius, 0.05, 1);
    t.vel.x = (dx / d) * s; t.vel.z = (dz / d) * s;
    // derruba quem voa: sem voo enquanto estiver no campo, e puxado para o chão
    w.applyStatus(t, "flightLock", EST.eLock);
    if (t.pos.y > 0.4 && t.vel.y > -9) t.vel.y = -9;
  }
  k.fieldStackT -= w.dt;
  if (k.fieldStackT <= 0) { k.fieldStackT += EST.eStackEvery; for (const t of inside) addStack(t, w); }
  if (k.fieldTick <= 0) {
    k.fieldTick += EST.eTick;
    for (const t of inside) w.damage(t, EST.eDps * EST.eTick, self, { tag: "E" });
    w.fx("fieldPulse", self, {});
  }
  if (k.fieldT <= 0) { k.fieldT = 0; w.fx("fieldEnd", self, {}); }
}

function tickTrail(self: Combatant, k: EstrondoState, w: World) {
  if (!k.trail.length) return;
  k.trail = k.trail.filter((p) => p.until > w.time);
  for (const t of w.enemiesOf(self)) {
    if (t.pos.y > 1.2) continue; // quem voa por cima não toca no chão
    if (w.hasStatus(t, "trailTick")) continue;
    for (const p of k.trail) if (Math.hypot(t.pos.x - p.x, t.pos.z - p.z) <= EST.trailRadius + t.radius) { addStack(t, w); w.applyStatus(t, "trailTick", EST.trailStackEvery); break; }
  }
}

function castShift(self: Combatant, input: Input, k: EstrondoState, w: World) {
  spendCharge(k.shift, w.time); self.cd.SHIFT = iconCooldown(k.shift, w.time);
  k.attackId++; k.swingT = -1;
  const dir = norm(v(input.aim.x, clamp(input.aim.y, -0.4, 0.6), input.aim.z));
  k.flightT = 0; k.flightDir = dir; k.flightHit = new Set();
  self.yaw = yawOf(dir); self.moveLock = true; self.gravityScale = 0; self.grounded = false;
  self.vel = scale(dir, EST.flightSpeed * 0.4);               // sai pesado e ganha velocidade (inércia do martelo)
  w.fx("flight", self, { dir, duration: EST.flightTime });
}
function tickFlight(self: Combatant, input: Input, k: EstrondoState, w: World) {
  k.flightT += w.dt;
  // trilha de eletricidade no chão: um ponto a cada `trailEvery` s, que Eletriza quem tocar
  k.trailAt -= w.dt;
  if (k.trailAt <= 0) { k.trailAt = EST.trailEvery; k.trail.push({ x: self.pos.x, z: self.pos.z, until: w.time + EST.trailLife }); if (k.trail.length > 60) k.trail.shift(); w.fx("trailPoint", self, { at: { x: self.pos.x, y: Math.max(0, self.pos.y - 0.9), z: self.pos.z } }); }
  // o martelo puxa o corpo: curva devagar para onde você mira (no máximo 1,5 rad/s) e acelera em 0,2 s
  const want = norm(v(input.aim.x, clamp(input.aim.y, -0.4, 0.6), input.aim.z));
  const cross = k.flightDir.x * want.z - k.flightDir.z * want.x, dotp = k.flightDir.x * want.x + k.flightDir.z * want.z;
  const ang = Math.atan2(cross, dotp), turn = clamp(ang, -EST.flightSteer * w.dt, EST.flightSteer * w.dt), cs = Math.cos(turn), sn = Math.sin(turn);
  k.flightDir = norm(v(k.flightDir.x * cs - k.flightDir.z * sn, k.flightDir.y + (want.y - k.flightDir.y) * Math.min(1, 3 * w.dt), k.flightDir.x * sn + k.flightDir.z * cs));
  self.yaw = yawOf(k.flightDir);
  self.vel = scale(k.flightDir, EST.flightSpeed * Math.min(1, 0.4 + 0.6 * (k.flightT / EST.flightRamp)));
  const a = add(self.pos, v(0, 0.9, 0));
  for (const t of w.inCapsule(self, a, add(a, scale(k.flightDir, 1.5)), EST.flightRadius)) {
    if (k.flightHit.has(t.id)) continue;
    k.flightHit.add(t.id);
    w.damage(t, EST.flightDamage, self, { tag: "Shift", knockback: add(scale(flat(k.flightDir), 9), v(0, 2, 0)) });
    addStack(t, w);
  }
  if (k.flightT >= EST.flightTime) {
    const d = k.flightDir;
    k.flightT = -1; self.moveLock = false; self.gravityScale = 1;
    self.vel = v(d.x * 13, Math.min(d.y * 8, 3), d.z * 13); // continua deslizando um pouco ao largar o voo
    k.flightEnd = w.time;
    w.fx("flightEnd", self, {});
  }
}

/** Golpe Trovão: o círculo avisa agora, o dano só entra 0,6 s depois e só em quem ainda estiver dentro. */
/**
 * Alvo do Golpe Trovão: o inimigo vivo mais perto da linha da mira (até `vLockR` m de distância da linha e dentro do alcance).
 * Sem ninguém por perto devolve null e o raio cai no ponto mirado.
 */
export function vTarget(self: Combatant, aim: V, w: World): Combatant | null {
  const eye = add(self.pos, v(0, 1.6, 0));
  // distância até onde a mira "termina" (chão mirado ou o alcance): entre dois inimigos na linha, vale o que está mais perto desse ponto
  const aimEnd = aim.y < -0.03 ? Math.min(EST.vRange, eye.y / -aim.y) : EST.vRange * 0.8;
  let best: Combatant | null = null, bestS = Infinity;
  for (const e of w.enemiesOf(self)) {
    if (!e.alive || e.cls === "tower") continue;
    const to = sub(add(e.pos, v(0, e.height * 0.5, 0)), eye);
    const along = to.x * aim.x + to.y * aim.y + to.z * aim.z;
    if (along < 0.5 || along > EST.vRange + EST.vLockR) continue;
    const px = to.x - aim.x * along, py = to.y - aim.y * along, pz = to.z - aim.z * along;
    const d = Math.hypot(px, py, pz) - e.radius * 0.5;
    if (d > EST.vLockR) continue;
    const sc = d + 0.25 * Math.abs(along - aimEnd);
    if (sc < bestS) { bestS = sc; best = e; }
  }
  return best;
}

function castV(self: Combatant, input: Input, k: EstrondoState, w: World) {
  self.cd.V = cdOf("V");
  k.attackId++; k.castVT = 0;
  // prende no inimigo mais perto da mira: o aviso abre debaixo dele e o raio acompanha de leve (até vFollow m) enquanto o aviso corre
  const lock = vTarget(self, input.aim, w);
  const at0 = lock ? v(lock.pos.x, w.standAt ? w.standAt(lock.pos.x, lock.pos.z).y : 0, lock.pos.z) : groundPoint(self, input.aim, EST.vRange, w);
  self.yaw = yawOf(lock ? sub(lock.pos, self.pos) : input.aim);
  w.fx("telegraph", self, { center: at0, radius: EST.vRadius, duration: EST.telegraph, kind: "V", lock: lock?.id });
  w.schedule(EST.telegraph, (ww) => {
    if (!self.alive) return;
    let at = at0;
    if (lock && lock.alive && dist2D(lock.pos, at0) <= EST.vFollow) at = v(lock.pos.x, at0.y, lock.pos.z);
    ww.fx("thunder", self, { center: at, radius: EST.vRadius });
    for (const t of ww.inCircle(self, at, EST.vRadius)) {
      strike(self, t, ww, EST.vDamage, { tag: "V", knockback: scale(norm(sub(t.pos, at)), 3) });
    }
  });
}

function castR(self: Combatant, input: Input, k: EstrondoState, w: World) {
  self.ult = 0;
  k.attackId++; k.swingT = -1;
  if (k.hammerOut && k.qProj) { k.qProj.dead = true; k.hammerOut = false; k.qProj = null; w.fx("hammerCatch", self, {}); }
  // Preso (root): salta no lugar e cai sobre si mesmo.
  const rooted = w.hasStatus(self, "root");
  const at = rooted ? v(self.pos.x, w.standAt ? self.pos.y : 0, self.pos.z) : groundPoint(self, input.aim, EST.rRange, w);
  const id = ++k.ultId;
  k.ultT = 0; k.ultLanded = -1; k.ultFrom = { ...self.pos }; k.ultTo = at;
  const lead = sub(at, self.pos);
  self.yaw = yawOf(lead.x || lead.z ? lead : input.aim);
  self.moveLock = true; self.gravityScale = 0; self.grounded = false;
  w.fx("telegraph", self, { center: at, radius: EST.rRadius, duration: EST.telegraph, kind: "R" });
  w.fx("ultCast", self, { center: at, duration: EST.telegraph });
  // Raios do céu: pontos sorteados agora, cada um com o seu aviso, para ninguém ser surpreendido.
  const bolts: V[] = [];
  for (let i = 0; i < EST.rBolts; i++) {
    const a = w.rng() * Math.PI * 2, r = EST.rRadius + 0.5 + w.rng() * (EST.rBoltSpread - EST.rRadius);
    const bx = at.x + Math.cos(a) * r, bz = at.z + Math.sin(a) * r;
    bolts.push(w.standAt ? w.standAt(bx, bz) : v(clamp(bx, -ARENA_RADIUS, ARENA_RADIUS), 0, clamp(bz, -ARENA_RADIUS, ARENA_RADIUS)));
  }
  bolts.forEach((b, i) => w.fx("telegraph", self, { center: b, radius: EST.rBoltRadius, duration: EST.telegraph + 0.12 * (i + 1), kind: "R-bolt" }));
  w.schedule(EST.telegraph, (ww) => {
    if (k.ultId !== id) return;
    self.pos = v(at.x, at.y, at.z); self.vel = v();
    self.moveLock = false; self.gravityScale = 1; self.grounded = true;
    k.ultLanded = 0;
    ww.fx("ultImpact", self, { center: at, radius: EST.rRadius, bolts });
    k.crater = { at: v(at.x, 0, at.z), until: ww.time + EST.craterFor, tick: EST.craterTick };
    ww.fx("crater", self, { center: at, radius: EST.rRadius, duration: EST.craterFor });
    for (const t of ww.inCircle(self, at, EST.rRadius)) {
      strike(self, t, ww, EST.rDamage, { tag: "R", knockback: scale(norm(sub(t.pos, at)), 6) });
      ww.applyStatus(t, "stun", EST.rStun);
    }
    bolts.forEach((b, i) => ww.schedule(0.12 * (i + 1), (w3) => {
      w3.fx("bolt", self, { center: b });
      for (const t of w3.inCircle(self, b, EST.rBoltRadius)) { w3.damage(t, EST.rBoltDamage, self, { tag: "R-bolt" }); addStack(t, w3); }
    }));
  });
}
function tickCrater(self: Combatant, k: EstrondoState, w: World) {
  const c = k.crater;
  if (!c) return;
  if (w.time >= c.until) { k.crater = null; return; }
  c.tick -= w.dt;
  if (c.tick > 0) return;
  c.tick += EST.craterTick;
  for (const t of w.inCircle(self, c.at, EST.rRadius)) { w.damage(t, EST.craterDps * EST.craterTick, self, { tag: "crater" }); addStack(t, w); }
}
function tickUlt(self: Combatant, k: EstrondoState, w: World) {
  k.ultT += w.dt;
  if (k.ultLanded >= 0) {
    k.ultLanded += w.dt;
    if (k.ultLanded > 0.9) { k.ultT = -1; k.ultLanded = -1; }
    return;
  }
  // Arco do salto: sobe rápido, cai como meteoro, tudo dentro dos 0,6 s do aviso.
  const nx = clamp((k.ultT + w.dt) / EST.telegraph, 0, 1);
  const at = (p: number): V => v(
    k.ultFrom.x + (k.ultTo.x - k.ultFrom.x) * p, k.ultFrom.y + (k.ultTo.y - k.ultFrom.y) * p + 7.5 * 4 * p * (1 - p), k.ultFrom.z + (k.ultTo.z - k.ultFrom.z) * p);
  const want = at(nx);
  self.vel = scale(sub(want, self.pos), 1 / w.dt);
}

export const ESTRONDO_KIT: HeroKit = {
  id: "estrondo",
  init(self) {
    const k = self.kit as unknown as EstrondoState;
    Object.assign(k, {
      hits: 0, charged: false, attackId: 0, countedId: 0, swingT: -1, swingDone: false, lmbCd: 0, boltT: -1, stacksNear: 0, fieldStackT: 0,
      hammerOut: false, throwT: -1, qProj: null, fieldT: 0, fieldTick: 0,
      flightT: -1, flightDir: v(0, 0, -1), flightHit: new Set<string>(), flightEnd: -9, castVT: -1, barrier: false, barrierT0: 0, absorbed: 0, trail: [], trailAt: 0, crater: null,
      ultT: -1, ultId: 0, ultFrom: v(), ultTo: v(), ultLanded: -1,
      speedMult: BASE_SPEED, shift: newCharges(SHIFT_CHARGES.max, SHIFT_CHARGES.regen, SHIFT_CHARGES.gap), q: newCharges(Q_CHARGES.max, Q_CHARGES.regen, Q_CHARGES.gap),
    });
  },
  // bônus de recarga de fora (Treino, coleta, Sobrecarga, abates): chegam às cargas do voo
  cutCd(self, key, seconds) {
    const k = st(self), pool = key === "SHIFT" ? k.shift : key === "Q" ? k.q : null;
    if (!pool) return;
    cutRecharge(pool, seconds); self.cd[key] = pool.n > 0 ? 0 : pool.t; // o próximo quadro refaz o ícone
  },
  refillCd(self) { const k = st(self); fillCharges(k.shift); fillCharges(k.q); self.cd.SHIFT = 0; self.cd.Q = 0; },
  update(self, input, w) {
    const k = st(self);
    const dt = w.dt;
    k.lmbCd = Math.max(0, k.lmbCd - dt);
    stepCharges(k.q, dt); self.cd.Q = iconCooldown(k.q, w.time);
    stepCharges(k.shift, dt); self.cd.SHIFT = iconCooldown(k.shift, w.time); // o ícone mostra o tempo até a próxima carga (ou a espera entre dois voos)
    if (k.throwT >= 0) { k.throwT += dt; if (k.throwT > 0.5) k.throwT = -1; }
    if (k.castVT >= 0) { k.castVT += dt; if (k.castVT > 0.6) k.castVT = -1; }
    if (k.boltT >= 0) { k.boltT += dt; if (k.boltT > 0.6) k.boltT = -1; }
    // passiva Condutor de Tempestade: pilhas em inimigos por perto dão velocidade
    { let n = 0; for (const e of w.enemiesOf(self)) if (dist2D(e.pos, self.pos) <= EST.speedRange) n += stacksOf(e, w); k.stacksNear = Math.min(EST.stackMax, n); k.speedMult = BASE_SPEED * (1 + EST.speedPerStack * k.stacksNear); }

    // stun bloqueia tudo e interrompe o que estava em curso.
    if (w.hasStatus(self, "stun")) {
      cancelFlight(self, k); cancelUlt(self, k, w); k.fieldT = 0;
      if (k.barrier) { k.barrier = false; self.cd.RMB = EST.rmbCd; }
      return;
    }
    // flightLock cancela e impede o que é voo (Shift e o salto da R).
    const noFlight = w.hasStatus(self, "flightLock");
    if (noFlight) { cancelFlight(self, k); cancelUlt(self, k, w); }

    tickTrail(self, k, w); tickCrater(self, k, w);
    if (k.flightT >= 0) tickFlight(self, input, k, w);
    if (k.ultT >= 0) tickUlt(self, k, w);
    if (k.fieldT > 0) tickField(self, k, w);

    if (k.flightT >= 0 || (k.ultT >= 0 && k.ultLanded < 0)) return; // comprometido no voo/queda
    const rooted = w.hasStatus(self, "root");

    if (input.pressed.R && self.ult >= 100 && !noFlight) { castR(self, input, k, w); return; }
    if (input.pressed.SHIFT && canSpend(k.shift, w.time) && !noFlight && !rooted && !k.hammerOut) { castShift(self, input, k, w); return; }
    if (input.pressed.Q && canSpend(k.q, w.time) && !k.hammerOut) castQ(self, input, k, w);
    else if (input.pressed.Q && k.hammerOut && k.qProj && !k.qProj.dead && (k.qProj.data as { phase: string }).phase === "out") {
      // Retorno sob comando: chama o martelo de volta na hora
      (k.qProj.data as { phase: string }).phase = "back"; k.qProj.hit.clear();
      w.fx("hammerTurn", self, { at: { ...k.qProj.pos }, recalled: true });
    }
    if (input.pressed.E && self.cd.E <= 0) castE(self, k, w);
    if (input.pressed.V && self.cd.V <= 0) castV(self, input, k, w);
    // Barreira de Tempestade (botão direito): bloqueia à frente e queima quem encosta; a recarga conta a partir do fim.
    if (k.barrier) {
      const over = w.time - k.barrierT0 >= EST.rmbMax;
      const released = !input.held.RMB && w.time - k.barrierT0 >= EST.rmbMin;
      if (over || released) {
        k.barrier = false; self.cd.RMB = EST.rmbCd;
        w.fx("barrierEnd", self, { absorbed: k.absorbed });
        {
          const f = clamp(k.absorbed / EST.waveFull, 0, 1), dmg = EST.waveMin + (EST.waveMax - EST.waveMin) * f, range = EST.waveRange + (EST.waveRangeMax - EST.waveRange) * f;
          const dir = flat(input.aim); let n = 0;
          for (const t of w.inCone(self, self.pos, dir, range, EST.waveHalf)) { w.damage(t, dmg, self, { tag: "wave", knockback: scale(norm(sub(t.pos, self.pos)), 5) }); addStack(t, w); n++; }
          w.fx("barrierWave", self, { dir, range, n, power: f });
        }
        k.absorbed = 0;
      } else {
        // o raio elétrico cresce com o dano que a barreira já absorveu
        const r = Math.min(EST.rmbMaxRadius, EST.rmbRadius + k.absorbed * EST.rmbGrow);
        for (const t of w.inCircle(self, self.pos, r)) w.damage(t, EST.rmbDps * w.dt, self, { tag: "RMB" });
        self.yaw = yawOf(input.aim);
      }
    } else if (input.pressed.RMB && self.cd.RMB <= 0 && !k.hammerOut) {
      k.barrier = true; k.barrierT0 = w.time; k.attackId++; k.absorbed = 0;
      w.fx("barrier", self, { duration: EST.rmbMax });
    }
    if (!k.barrier && (input.lmb || input.lmbPressed) && k.lmbCd <= 0 && !k.hammerOut) fireBolt(self, input, k, w);
  },
  onHit(self, target, _amount, w, opts) {
    const k = st(self);
    if (opts.tag !== "basic") return; // só o raio conta; o arco e as habilidades não carregam a cadeia
    if (++k.hits >= EST.hitsToChain) { k.hits = 0; chainLightning(self, target, w); }
    k.charged = k.hits >= EST.hitsToChain - 1;
  },
  guarding(self) { return st(self).barrier; },
  mitigate(self, amount, source, _w, opts) {
    const k = st(self);
    if (!k.barrier || source === self) return amount;
    const from = opts.from ?? source.pos;
    const to = flat(sub(from, self.pos));
    const aim = yawDir(self.yaw);
    if (dot(to, aim) >= 0.34 || Math.hypot(to.x, to.z) < 0.01) { k.absorbed += amount * EST.rmbReduce; return amount * (1 - EST.rmbReduce); }
    return amount;
  },
  fov(self) {
    const k = st(self);
    if (k.flightT >= 0) return 76;
    if (k.ultT >= 0 && k.ultLanded < 0) return 71;
    return 65;
  },
  hud(self): HudInfo {
    const k = st(self);
    return { charges: [{ key: "Q", n: k.q.n, max: k.q.max, t: k.q.t }, { key: "SHIFT", n: k.shift.n, max: k.shift.max, t: k.shift.t }], resources: [
      { label: "Tempestade", value: k.stacksNear, max: EST.stackMax },
      { label: "Mjölnir", value: k.hammerOut ? 0 : 1, max: 1 },
    ] };
  },
};

export const createEstrondoVisual: VisualFactory = createVisual;
