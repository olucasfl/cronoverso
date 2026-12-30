import { BODY } from "../core/constants.ts";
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
  basico: { nome: "Relâmpagos do Mjölnir", dano: 35, texto: "Raio elétrico à distância (até 28 m). Com o alvo colado (menos de 3 m), vira um golpe pesado de martelo em arco, com 48 de dano." },
  danoIndice: 5,
  passiva: {
    nome: "Condutor de Tempestade e Sobrecarga Elétrica",
    texto: "Cada golpe corpo a corpo ou habilidade carrega o Mjölnir com energia estática. A cada 3 acertos, o próximo ataque dispara arcos elétricos em cadeia (30 de dano) entre até 2 inimigos próximos, e quem leva o arco fica Eletrizado por 3 s. Acertar um Eletrizado com o martelo ou com o Golpe Trovão detona a carga: +20 de dano elétrico em área e +15 de escudo para você.",
  },
  habilidades: [
    { key: "RMB", nome: "Barreira de Tempestade", texto: "Segure o botão direito: gira o Mjölnir à frente do corpo por até 2,5 s, bloqueando 65% do dano frontal e queimando quem encostar. Quanto mais dano absorve, maior fica o raio elétrico. Soltar antes do fim dispara uma onda elétrica curta à frente (4,5 m). A recarga começa ao soltar.", recarga: 8, numeros: "-65% de dano frontal; onda de 35 ao soltar" },
    { key: "Q", nome: "Arremesso do Mjölnir", texto: "Lança o martelo em linha reta com rastro de relâmpagos, atravessa inimigos e volta à mão. Aperte Q de novo a qualquer momento para chamá-lo de volta na hora: na volta ele causa 40 e puxa levemente quem acertar na sua direção.", recarga: 7, numeros: "60 de dano na ida + 40 na volta" },
    { key: "E", nome: "Campo Eletromagnético", texto: "Aura de tempestade por 3 s: dano contínuo a quem chega perto e repulsão dos inimigos.", recarga: 9, numeros: "25 de dano/s + empurrão em área" },
    { key: "SHIFT", nome: "Voo do Martelo", texto: "Gira o Mjölnir e arranca em voo direcional rápido, com rastro elétrico. O caminho deixa uma trilha de eletricidade no chão que Eletriza (3 s) quem tocar.", recarga: 7, numeros: "Arrancada longa + 45 de dano no caminho" },
    { key: "V", nome: "Golpe Trovão", texto: "Invoca um relâmpago vertical no ponto mirado. Um círculo no chão avisa 0,6 s antes do impacto.", recarga: 8, numeros: "75 de dano em área no alvo" },
    { key: "R", nome: "Despertar do Trovão", texto: "Ergue o Mjölnir por 0,6 s, salta alto cercado por raios do céu e desaba como meteoro elétrico. Um círculo no chão avisa 0,6 s antes do impacto. O impacto deixa uma cratera luminosa com runas, eletrificada por 3 s: quem ficar dentro leva dano contínuo leve.", recarga: 0, numeros: "200 de dano no centro + raios em área + cratera 3 s" },
  ],
  dica: "Três golpes seguidos carregam o martelo: o quarto ataque salta de inimigo em inimigo.",
  contraJogo: {
    vantagem: "Dano massivo em área",
    desvantagem: "Golpes lentos, telegrafados e hitbox maior",
    regras: [
      "O Golpe Trovão (V) e a Ultimate (R) mostram um indicador circular no chão por 0,6 s antes do impacto: dá tempo de esquivar ou bloquear.",
      "O Voo do Martelo (Shift) vai em linha reta, sem curvas fechadas.",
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
    // o corpo é um atlas só: aço escuro escovado, pele e couro saem da cor; a capa é tecido pesado fosco, sem brilho
    thor_body: {
      metalness: 0.25, roughness: 0.5, envMap: 1.0,
      zonas: [
        { quando: (h, sat, val) => h >= 5 && h <= 40 && sat > 0.22 && sat < 0.75 && val > 0.3, metalness: 0, roughness: 0.65 }, // pele
        { quando: (_h, sat, val) => val < 0.4 || sat < 0.18, metalness: 0.85, roughness: 0.3 }, // aço escuro e prata
      ],
    },
    thor_cape: { metalness: 0, roughness: 0.88, envMap: 0.3, trama: "cloth", tramaForca: 1.6 },
  },
};

// ---- Combate (Marco 2) ----
/** Números de balanceamento que não aparecem na ficha (a ficha em ESTRONDO é a fonte do resto). */
export const EST = {
  swingWindup: 0.24, swingTotal: 0.55, swingCd: 0.9, swingRange: 3.4, swingHalfAngle: 1.05, swingKnock: 4,
  hitsToCharge: 3, chainDamage: 30, chainRange: 8, chainJumps: 2,
  boltCd: 0.38, boltRange: 28, boltDamage: 35, meleeRange: 3, meleeDamage: 48,
  rmbMax: 2.5, rmbMin: 0.4, rmbReduce: 0.65, rmbRadius: 2.2, rmbDps: 20, rmbCd: 8,
  qSpeed: 30, qReach: 22, qBackSpeed: 34, qOut: 60, qBack: 40, qRadius: 0.7,
  eDuration: 3, eRadius: 5.5, eDps: 25, eTick: 0.25, ePush: 6,
  flightSpeed: 30, flightTime: 0.5, flightRamp: 0.2, flightSteer: 1.5, flightDamage: 45, flightRadius: 1.0,
  /** Eletrizado: duração; detonação: dano em área, raio e escudo devolvido. */
  electrifiedFor: 3, detonateDmg: 20, detonateRadius: 3, detonateShield: 15,
  /** Barreira: o raio cresce com o dano absorvido; soltar antes do fim dispara a onda. */
  rmbGrow: 0.025, rmbMaxRadius: 4.5, waveRange: 4.5, waveDmg: 35, waveHalf: 0.8,
  /** Trilha do Voo do Martelo no chão. */
  trailEvery: 0.08, trailLife: 3, trailRadius: 1.3,
  /** Cratera da R: dano leve por segundo durante `craterFor`. */
  craterFor: 3, craterDps: 14, craterTick: 0.25,
  telegraph: 0.6, vRadius: 3, vDamage: 75, vRange: 18,
  rRadius: 4.5, rDamage: 200, rRange: 16, rBolts: 9, rBoltRadius: 2.6, rBoltDamage: 60, rBoltSpread: 9,
} as const;

/** Estado do herói em `self.kit`. Os campos de tempo (`...T`) também servem de relógio de animação para a camada visual. */
export interface EstrondoState {
  hits: number; charged: boolean; attackId: number; countedId: number;
  /** Tempo desde o início do golpe (-1 = parado) e recarga do golpe. */
  swingT: number; swingDone: boolean; lmbCd: number;
  hammerOut: boolean; throwT: number; qProj: Projectile | null;
  fieldT: number; fieldTick: number;
  flightT: number; flightDir: V; flightHit: Set<string>; flightEnd: number;
  castVT: number;
  /** Barreira de Tempestade (botão direito). */
  barrier: boolean; barrierT0: number; absorbed: number;
  /** Trilha elétrica do voo e cratera da Ultimate. */
  trail: { x: number; z: number; until: number }[]; trailAt: number;
  crater: { at: V; until: number; tick: number } | null;
  /** Ultimate: tempo desde a conjuração (-1 = nenhuma), id para cancelar, ponto de impacto e origem do salto. */
  ultT: number; ultId: number; ultFrom: V; ultTo: V; ultLanded: number;
  speedMult: number;
}

const cdOf = (k: string) => ESTRONDO.habilidades.find((h) => h.key === k)!.recarga;
const st = (c: Combatant) => c.kit as unknown as EstrondoState;
const center = (c: Combatant) => add(c.pos, v(0, c.height * 0.55, 0));

function groundPoint(self: Combatant, aim: V, range: number): V {
  const eye = add(self.pos, v(0, 1.6, 0));
  const f = flat(aim);
  let p: V;
  if (aim.y < -0.03) {
    const t = eye.y / -aim.y;
    p = v(eye.x + aim.x * t, 0, eye.z + aim.z * t);
  } else p = add(self.pos, scale(f, range * 0.8));
  const d = dist2D(p, self.pos);
  if (d > range) p = v(self.pos.x + ((p.x - self.pos.x) / d) * range, 0, self.pos.z + ((p.z - self.pos.z) / d) * range);
  const r = Math.hypot(p.x, p.z);
  if (r > ARENA_RADIUS - 1) p = v((p.x / r) * (ARENA_RADIUS - 1), 0, (p.z / r) * (ARENA_RADIUS - 1));
  return p;
}

/** Eletrizado: marca por `electrifiedFor` s; o próximo golpe de martelo ou Golpe Trovão detona a carga. */
function electrify(t: Combatant, w: World) { w.applyStatus(t, "electrified", EST.electrifiedFor); }
function detonate(self: Combatant, t: Combatant, w: World) {
  if (!w.hasStatus(t, "electrified")) return;
  w.clearStatus(t, "electrified");
  const at = t.pos;
  for (const o of w.inCircle(self, at, EST.detonateRadius)) w.damage(o, EST.detonateDmg, self, { tag: "detonate" });
  // devolve escudo (vida extra temporária) ao Thor
  const cur = w.statusValue(self, "tempHp", 0);
  w.applyStatus(self, "tempHp", 6, cur + EST.detonateShield);
  w.fx("detonate", self, { at: add(at, v(0, t.height * 0.5, 0)), radius: EST.detonateRadius });
}

/** Passiva: do alvo atingido, o raio salta de inimigo em inimigo próximo (sem repetir). */
function chainLightning(self: Combatant, first: Combatant, w: World) {
  const hit = new Set<string>([first.id]);
  const points: V[] = [center(first)];
  electrify(first, w);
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
    electrify(best, w);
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

function startSwing(self: Combatant, input: Input, k: EstrondoState, w: World) {
  k.attackId++; k.swingT = 0; k.swingDone = false; k.lmbCd = EST.swingCd;
  self.yaw = yawOf(input.aim);
  w.fx("swing", self, { dir: flat(input.aim) });
}
function resolveSwing(self: Combatant, input: Input, k: EstrondoState, w: World) {
  const dir = flat(input.aim);
  w.fx("swingHit", self, { dir, at: add(self.pos, scale(dir, 1.6)) });
  for (const t of w.inCone(self, self.pos, dir, EST.swingRange, EST.swingHalfAngle)) {
    const boom = w.hasStatus(t, "electrified");
    w.damage(t, EST.meleeDamage, self, { tag: "basic", knockback: scale(norm(sub(t.pos, self.pos)), EST.swingKnock) });
    if (boom) detonate(self, t, w);
  }
}

/** Relâmpago do botão esquerdo: raio instantâneo na linha da mira, para o primeiro inimigo (até 28 m). */
function fireBolt(self: Combatant, input: Input, k: EstrondoState, w: World) {
  k.attackId++; k.lmbCd = EST.boltCd; k.throwT = -1;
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
  if (best) w.damage(best, EST.boltDamage, self, { tag: "basic", knockback: scale(flat(aim), 1.5) });
}

function castQ(self: Combatant, input: Input, k: EstrondoState, w: World) {
  self.cd.Q = cdOf("Q");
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
      const boom = ww.hasStatus(t, "electrified");
      // na volta o martelo puxa um pouco o alvo na direção do Thor
      ww.damage(t, back ? EST.qBack : EST.qOut, self, { tag: back ? "Q-back" : "Q", knockback: scale(flat(p.vel), back ? 5 : 3) });
      if (boom) detonate(self, t, ww);
      return false;
    },
    onExpire(_p, ww) { k.hammerOut = false; k.qProj = null; ww.fx("hammerCatch", self, {}); },
  });
  w.fx("hammerThrow", self, { dir });
}

function castE(self: Combatant, k: EstrondoState, w: World) {
  self.cd.E = cdOf("E");
  k.attackId++; k.fieldT = EST.eDuration; k.fieldTick = EST.eTick;
  w.fx("field", self, { duration: EST.eDuration, radius: EST.eRadius });
}
function tickField(self: Combatant, k: EstrondoState, w: World) {
  k.fieldT -= w.dt; k.fieldTick -= w.dt;
  const inside = w.inCircle(self, self.pos, EST.eRadius);
  for (const t of inside) {
    // Empurrão que enfraquece até a borda: o alvo é afastado, mas fica no campo e continua levando dano.
    const dx = t.pos.x - self.pos.x, dz = t.pos.z - self.pos.z, d = Math.hypot(dx, dz) || 0.01;
    const s = EST.ePush * clamp(1 - d / EST.eRadius, 0.05, 1);
    t.vel.x = (dx / d) * s; t.vel.z = (dz / d) * s;
  }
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
    for (const p of k.trail) if (Math.hypot(t.pos.x - p.x, t.pos.z - p.z) <= EST.trailRadius + t.radius) { electrify(t, w); break; }
  }
}

function castShift(self: Combatant, input: Input, k: EstrondoState, w: World) {
  self.cd.SHIFT = cdOf("SHIFT");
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
    const boom = w.hasStatus(t, "electrified");
    w.damage(t, EST.flightDamage, self, { tag: "Shift", knockback: add(scale(flat(k.flightDir), 9), v(0, 2, 0)) });
    if (boom) detonate(self, t, w);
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
function castV(self: Combatant, input: Input, k: EstrondoState, w: World) {
  self.cd.V = cdOf("V");
  k.attackId++; k.castVT = 0;
  const at = groundPoint(self, input.aim, EST.vRange);
  self.yaw = yawOf(input.aim);
  w.fx("telegraph", self, { center: at, radius: EST.vRadius, duration: EST.telegraph, kind: "V" });
  w.schedule(EST.telegraph, (ww) => {
    if (!self.alive) return;
    ww.fx("thunder", self, { center: at, radius: EST.vRadius });
    for (const t of ww.inCircle(self, at, EST.vRadius)) {
      const boom = ww.hasStatus(t, "electrified");
      ww.damage(t, EST.vDamage, self, { tag: "V", knockback: scale(norm(sub(t.pos, at)), 3) });
      if (boom) detonate(self, t, ww);
    }
  });
}

function castR(self: Combatant, input: Input, k: EstrondoState, w: World) {
  self.ult = 0;
  k.attackId++; k.swingT = -1;
  if (k.hammerOut && k.qProj) { k.qProj.dead = true; k.hammerOut = false; k.qProj = null; w.fx("hammerCatch", self, {}); }
  // Preso (root): salta no lugar e cai sobre si mesmo.
  const rooted = w.hasStatus(self, "root");
  const at = rooted ? v(self.pos.x, 0, self.pos.z) : groundPoint(self, input.aim, EST.rRange);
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
    bolts.push(v(clamp(at.x + Math.cos(a) * r, -ARENA_RADIUS, ARENA_RADIUS), 0, clamp(at.z + Math.sin(a) * r, -ARENA_RADIUS, ARENA_RADIUS)));
  }
  bolts.forEach((b, i) => w.fx("telegraph", self, { center: b, radius: EST.rBoltRadius, duration: EST.telegraph + 0.12 * (i + 1), kind: "R-bolt" }));
  w.schedule(EST.telegraph, (ww) => {
    if (k.ultId !== id) return;
    self.pos = v(at.x, 0, at.z); self.vel = v();
    self.moveLock = false; self.gravityScale = 1; self.grounded = true;
    k.ultLanded = 0;
    ww.fx("ultImpact", self, { center: at, radius: EST.rRadius, bolts });
    k.crater = { at: v(at.x, 0, at.z), until: ww.time + EST.craterFor, tick: EST.craterTick };
    ww.fx("crater", self, { center: at, radius: EST.rRadius, duration: EST.craterFor });
    for (const t of ww.inCircle(self, at, EST.rRadius)) ww.damage(t, EST.rDamage, self, { tag: "R", knockback: scale(norm(sub(t.pos, at)), 6) });
    bolts.forEach((b, i) => ww.schedule(0.12 * (i + 1), (w3) => {
      w3.fx("bolt", self, { center: b });
      for (const t of w3.inCircle(self, b, EST.rBoltRadius)) w3.damage(t, EST.rBoltDamage, self, { tag: "R-bolt" });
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
  for (const t of w.inCircle(self, c.at, EST.rRadius)) { w.damage(t, EST.craterDps * EST.craterTick, self, { tag: "crater" }); electrify(t, w); }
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
    k.ultFrom.x + (k.ultTo.x - k.ultFrom.x) * p, 7.5 * 4 * p * (1 - p), k.ultFrom.z + (k.ultTo.z - k.ultFrom.z) * p);
  const want = at(nx);
  self.vel = scale(sub(want, self.pos), 1 / w.dt);
}

export const ESTRONDO_KIT: HeroKit = {
  id: "estrondo",
  init(self) {
    const k = self.kit as unknown as EstrondoState;
    Object.assign(k, {
      hits: 0, charged: false, attackId: 0, countedId: 0, swingT: -1, swingDone: false, lmbCd: 0,
      hammerOut: false, throwT: -1, qProj: null, fieldT: 0, fieldTick: 0,
      flightT: -1, flightDir: v(0, 0, -1), flightHit: new Set<string>(), flightEnd: -9, castVT: -1, barrier: false, barrierT0: 0, absorbed: 0, trail: [], trailAt: 0, crater: null,
      ultT: -1, ultId: 0, ultFrom: v(), ultTo: v(), ultLanded: -1,
      speedMult: ESTRONDO.velocidade / BODY.walk,
    });
  },
  update(self, input, w) {
    const k = st(self);
    const dt = w.dt;
    k.lmbCd = Math.max(0, k.lmbCd - dt);
    if (k.throwT >= 0) { k.throwT += dt; if (k.throwT > 0.5) k.throwT = -1; }
    if (k.castVT >= 0) { k.castVT += dt; if (k.castVT > 0.6) k.castVT = -1; }
    if (k.swingT >= 0) { k.swingT += dt; if (k.swingT > EST.swingTotal) k.swingT = -1; }

    // stun bloqueia tudo e interrompe o que estava em curso.
    if (w.hasStatus(self, "stun")) {
      cancelFlight(self, k); cancelUlt(self, k, w); k.swingT = -1; k.fieldT = 0;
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
    if (k.swingT >= 0 && !k.swingDone && k.swingT >= EST.swingWindup) { k.swingDone = true; resolveSwing(self, input, k, w); }

    if (k.flightT >= 0 || (k.ultT >= 0 && k.ultLanded < 0)) return; // comprometido no voo/queda
    const rooted = w.hasStatus(self, "root");

    if (input.pressed.R && self.ult >= 100 && !noFlight) { castR(self, input, k, w); return; }
    if (input.pressed.SHIFT && self.cd.SHIFT <= 0 && !noFlight && !rooted && !k.hammerOut) { castShift(self, input, k, w); return; }
    if (input.pressed.Q && self.cd.Q <= 0 && !k.hammerOut) castQ(self, input, k, w);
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
        if (released && !over) {
          // soltou antes do fim: onda elétrica curta à frente
          const dir = flat(input.aim); let n = 0;
          for (const t of w.inCone(self, self.pos, dir, EST.waveRange, EST.waveHalf)) { w.damage(t, EST.waveDmg, self, { tag: "wave", knockback: scale(norm(sub(t.pos, self.pos)), 5) }); n++; }
          w.fx("barrierWave", self, { dir, range: EST.waveRange, n });
        }
        k.absorbed = 0;
      } else {
        // o raio elétrico cresce com o dano que a barreira já absorveu
        const r = Math.min(EST.rmbMaxRadius, EST.rmbRadius + k.absorbed * EST.rmbGrow);
        for (const t of w.inCircle(self, self.pos, r)) w.damage(t, EST.rmbDps * w.dt, self, { tag: "RMB" });
        self.yaw = yawOf(input.aim);
      }
    } else if (input.pressed.RMB && self.cd.RMB <= 0 && !k.hammerOut && k.swingT < 0) {
      k.barrier = true; k.barrierT0 = w.time; k.attackId++; k.absorbed = 0;
      w.fx("barrier", self, { duration: EST.rmbMax });
    }
    if (!k.barrier && (input.lmb || input.lmbPressed) && k.lmbCd <= 0 && k.swingT < 0 && !k.hammerOut) {
      // colado: martelada pesada; de longe: relâmpago
      const close = w.enemiesOf(self).some((e) => dist2D(e.pos, self.pos) < EST.meleeRange + e.radius);
      if (close) startSwing(self, input, k, w); else fireBolt(self, input, k, w);
    }
  },
  onHit(self, target, _amount, w, opts) {
    const k = st(self);
    if (opts.tag === "chain") return; // o arco não carrega a si mesmo
    if (k.attackId === k.countedId) return; // um ataque conta uma vez, não por alvo
    k.countedId = k.attackId;
    if (k.charged) {
      k.charged = false; k.hits = 0;
      chainLightning(self, target, w);
    } else if (++k.hits >= EST.hitsToCharge) {
      k.hits = EST.hitsToCharge; k.charged = true;
      w.fx("charged", self, {});
    }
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
    return { resources: [
      { label: k.charged ? "Tempestade (carregada)" : "Tempestade", value: k.hits, max: EST.hitsToCharge },
      { label: "Mjölnir", value: k.hammerOut ? 0 : 1, max: 1 },
    ] };
  },
};

export const createEstrondoVisual: VisualFactory = createVisual;
