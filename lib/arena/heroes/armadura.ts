import { FOV, GRAVITY } from "../core/constants.ts";
import type { Combatant, HeroKit, Input, World } from "../core/kit.ts";
import { add, clamp, flat, norm, scale, sub, v, type V } from "../core/math.ts";
import type { AbilityKey, HeroDefinition } from "../core/types";
import { createArmaduraVisual as createVisual } from "./armadura.vfx.ts";

/** Armadura (inspirado em Homem de Ferro). O comportamento de combate entra no Marco 2. */
export const ARMADURA: HeroDefinition = {
  id: "armadura",
  nome: "Homem de Ferro",
  codinome: "Tecnologia de Combate",
  funcao: "Atirador aéreo",
  cor: "#e5b654",
  glb: "/models/arena/armadura.glb",
  hp: 250,
  velocidade: 7.5,
  velocidadePct: 100,
  basico: { nome: "Tiros Repulsores", dano: 28, texto: "Disparos de plasma de longo alcance." },
  danoIndice: 4,
  passiva: {
    nome: "Propulsão Tática",
    texto: "Toque duplo no pulo, no ar, faz um air-dash com rastro de plasma. No ar os poderes recarregam 35% mais rápido. Cada habilidade que acerta acumula Sobrecarga do Reator: +8% de dano por carga, até 3, por 4 s.",
  },
  habilidades: [
    { key: "Q", nome: "Rajada Repulsora", texto: "Disparo rápido de plasma ciano das palmas, com faíscas no impacto e um empurrão leve.", recarga: 5, numeros: "55 de dano + empurrão leve" },
    { key: "RMB", nome: "Escudo de Energia", texto: "Segure o botão direito: cúpula holográfica hexagonal ao redor do corpo, que reduz 50% do dano enquanto durar (até 3 s). A recarga começa quando você solta.", recarga: 9, numeros: "-50% de dano, até 3 s" },
    { key: "E", nome: "Pulso Repulsor", texto: "Onda de choque circular ao redor da armadura: dano e empurrão em quem estiver colado.", recarga: 8, numeros: "40 de dano em 5 m + repulsão" },
    { key: "SHIFT", nome: "Voo Supersônico", texto: "Arrancada aérea em alta velocidade, com trilhas nos propulsores. Combustível de 3,0 s; ao zerar, os propulsores superaquecem e o herói cai por 5 s. Recarrega devagar no chão.", recarga: 10, numeros: "45 de energia" },
    { key: "V", nome: "Salva de Micro-Mísseis", texto: "Quatro mini-mísseis teleguiados dos ombros, com explosão em área.", recarga: 12, numeros: "4 x 20 de dano (80)" },
    { key: "R", nome: "Unibeam Máximo", texto: "Carrega o reator por 0,7 s e dispara um feixe contínuo e largo que atravessa a arena.", recarga: 0, numeros: "180 de dano contínuo" },
  ],
  dica: "Fique no ar: é lá que seus poderes voltam mais rápido e o Unibeam fica mais difícil de ser interrompido.",
  contraJogo: {
    vantagem: "Voo e alcance",
    desvantagem: "Alvo exposto, sem cobertura, com combustível limitado",
    regras: [
      "O voo (Shift) tem 3,0 s de combustível. Ao zerar, os propulsores superaquecem: você cai e fica 5 s sem voar. No chão o combustível recarrega devagar.",
      "Derrubada aérea: levar o Arremesso de Escudo do Capitão América ou o Disparo de Teia do Homem-Aranha no ar interrompe o voo por 1,5 s.",
    ],
  },
  rig: {
    hips: "pelvis", spine: ["spine01", "spine02", "spine03", "spine04", "spine05"], head: "head",
    upperArmL: "upperarml", foreArmL: "lowerarml", handL: "handl",
    upperArmR: "upperarmr", foreArmR: "lowerarmr", handR: "handr",
    thighL: "thighl", calfL: "calfl", footL: "footl", toeL: "balll",
    thighR: "thighr", calfR: "calfr", footR: "footr", toeR: "ballr",
  },
  materiais: {
    armor_body: { metalness: 0.75, roughness: 0.32, emissive: "#6fd8ff", emissiveIntensity: 1.6, envMap: 1.2 },
    armor_face: { metalness: 0.7, roughness: 0.3, emissive: "#9fe6ff", emissiveIntensity: 2.2, envMap: 1.2 },
  },
};

// ---- Marco 2: combate (a camada visual fica em armadura.vfx.ts) ----

const ab = (k: AbilityKey) => ARMADURA.habilidades.find((h) => h.key === k)!;

/** Números do kit. hp, dano básico e recargas vêm da tabela ARMADURA; o resto é ajuste fino deste herói. */
export const ARMADURA_TUNING = {
  basic: { dmg: ARMADURA.basico.dano, interval: 0.3, speed: 70, radius: 0.12, life: 1.1 },
  q: { dmg: 55, cd: ab("Q").recarga, speed: 90, radius: 0.3, life: 1 },
  rmb: { cd: ab("RMB").recarga, seconds: 3, reduce: 0.5, minHold: 0.6 },
  e: { cd: ab("E").recarga, radius: 5, dmg: 40, push: 11 },
  /** Voo: 3 s de combustível; zerar = superaquecimento (cai e fica sem voo). No chão recarrega devagar, depois de uma pausa. */
  shift: { cd: ab("SHIFT").recarga, fuel: 3, speed: 19, lock: 1.5, minHold: 0.25, regen: 0.6, regenDelay: 1, minFuel: 0.9, overheat: 5 },
  v: { cd: ab("V").recarga, count: 4, dmg: 20, gap: 0.1, splash: 1.8, speed: 30, turn: 4, life: 3 },
  r: { charge: 0.7, duration: 1.8, tickEvery: 0.1, total: 180, length: 40, width: 0.45 },
  dash: { speed: 20, seconds: 0.22, cooldown: 1.2 },
  /** No ar as habilidades recarregam 35% mais rápido. */
  airRecharge: 1.35,
  /** Sobrecarga do Reator: +8% de dano por carga (máx. 3); cada carga some 4 s depois da última que ganhou. */
  overcharge: { perStack: 0.08, max: 3, decay: 4 },
} as const;
const T = ARMADURA_TUNING;
const KEYS: AbilityKey[] = ["Q", "E", "SHIFT", "V", "R"];
/** Habilidades (não o tiro básico) que acumulam Sobrecarga. */
const CHARGE_TAGS = new Set(["Q", "E", "V", "R"]);

/** Estado privado do kit em `self.kit`. A camada visual também lê isto para saber o que animar. */
export interface ArmaduraState {
  fuel: number; flying: boolean; flightT: number;
  /** Superaquecimento: sem voo até `heatUntil`. `groundT` conta o tempo no chão para a recarga. */
  heatUntil: number; groundT: number; hot: boolean; heatLeft: number;
  dashing: boolean; dashUntil: number; dashDir: V; dashUsed: boolean; dashReadyAt: number; dashQueuedAt: number;
  nextShot: number;
  over: number; overUntil: number;
  castId: number; castOf: Record<string, number>; chargedOf: Record<string, number>;
  /** 0 nada, 1 carregando o reator, 2 feixe aceso. */
  beam: 0 | 1 | 2; beamT: number; beamTicks: number; beamMult: number; beamLen: number; beamHit: number; beamDur: number;
  ax: number; ay: number; az: number;
  shieldUntil: number; shielding: boolean; shieldT0: number;
  lastShotT: number; lastQT: number; lastVT: number; lastET: number;
}

const fresh = (): ArmaduraState => ({
  fuel: T.shift.fuel, flying: false, flightT: 0, heatUntil: 0, groundT: 0, hot: false, heatLeft: 0,
  dashing: false, dashUntil: 0, dashDir: v(0, 0, -1), dashUsed: false, dashReadyAt: 0, dashQueuedAt: -1,
  nextShot: 0, over: 0, overUntil: 0,
  castId: 0, castOf: {}, chargedOf: {},
  beam: 0, beamT: 0, beamTicks: 0, beamMult: 1, beamLen: T.r.length, beamHit: T.r.length, beamDur: T.r.duration,
  ax: 0, ay: 0, az: -1, shieldUntil: 0, shielding: false, shieldT0: 0,
  lastShotT: -9, lastQT: -9, lastVT: -9, lastET: -9,
});

export const armaduraState = (c: Combatant) => c.kit as unknown as ArmaduraState;

const aimOf = (k: ArmaduraState): V => norm(v(k.ax, k.ay, k.az));
const rightOf = (a: V): V => { const f = flat(a); return v(-f.z, 0, f.x); };
const mult = (k: ArmaduraState) => 1 + T.overcharge.perStack * k.over;

/** Origem aproximada dos disparos (palma direita); a camada visual corrige para o osso real nos primeiros quadros. */
function muzzle(self: Combatant, k: ArmaduraState, side = 1): V {
  const a = aimOf(k);
  return add(add(self.pos, v(0, 1.3, 0)), add(scale(rightOf(a), 0.32 * side), scale(a, 0.7)));
}
/** Mira convergente: o tiro sai da mão, mas termina onde a câmera aponta (a 40 m). */
function toward(self: Combatant, k: ArmaduraState, from: V): V {
  const eye = add(self.pos, v(0, 1.5, 0));
  return norm(sub(add(eye, scale(aimOf(k), 40)), from));
}

function settle(self: Combatant, k: ArmaduraState) {
  const lock = k.flying || k.dashing || k.beam > 0;
  self.moveLock = lock;
  self.gravityScale = lock ? 0 : 1;
}

function endFlight(self: Combatant, k: ArmaduraState, w: World) {
  if (!k.flying) return;
  k.flying = false;
  self.vel = scale(self.vel, 0.45);
  w.fx("flightEnd", self, { fuel: k.fuel });
}
function endShield(self: Combatant, k: ArmaduraState, w: World) {
  if (!k.shielding) return;
  k.shielding = false; k.shieldUntil = w.time;
  self.cd.RMB = T.rmb.cd;
  w.clearStatus(self, "dmgReduce");
  w.fx("shieldEnd", self);
}
function endDash(self: Combatant, k: ArmaduraState) {
  if (!k.dashing) return;
  k.dashing = false;
  self.vel = scale(self.vel, 0.4);
}
function endBeam(self: Combatant, k: ArmaduraState, w: World) {
  if (k.beam === 0) return;
  k.beam = 0; k.beamT = 0;
  self.ult = 0;
  if (self.vel.y > 0) self.vel.y = 0;
  w.fx("beamEnd", self);
}

function tryDash(self: Combatant, k: ArmaduraState, input: Input, w: World) {
  if (k.flying || k.dashUsed || self.grounded || w.time < k.dashReadyAt) return;
  if (w.hasStatus(self, "flightLock") || w.hasStatus(self, "root")) return;
  const mv = Math.hypot(input.move.x, input.move.z);
  const a = aimOf(k);
  const d = mv > 0.1 ? norm(v(input.move.x, 0.08, input.move.z)) : norm(v(flat(a).x, clamp(a.y, -0.2, 0.4), flat(a).z));
  k.dashing = true; k.dashUsed = true; k.dashUntil = w.time + T.dash.seconds; k.dashReadyAt = w.time + T.dash.cooldown; k.dashDir = d;
  self.vel = scale(d, T.dash.speed);
  w.fx("dash", self, { dir: { ...d } });
}

function fireBolt(self: Combatant, k: ArmaduraState, w: World) {
  const o = muzzle(self, k);
  const m = mult(k);
  w.spawnProjectile({
    owner: self, tag: "basic", pos: o, vel: scale(toward(self, k, o), T.basic.speed), radius: T.basic.radius, life: T.basic.life,
    onHit: (t, p, ww) => { ww.damage(t, T.basic.dmg * m, self, { tag: "basic", from: p.pos }); return true; },
  });
  w.fx("shot", self, { tag: "basic" });
}

function fireQ(self: Combatant, k: ArmaduraState, w: World) {
  const o = add(add(self.pos, v(0, 1.3, 0)), scale(aimOf(k), 0.8));
  const m = mult(k);
  self.cd.Q = T.q.cd; k.lastQT = w.time; k.castId++; k.castOf.Q = k.castId;
  w.spawnProjectile({
    owner: self, tag: "Q", pos: o, vel: scale(toward(self, k, o), T.q.speed), radius: T.q.radius, life: T.q.life,
    onHit: (t, p, ww) => { const d = flat(p.vel); ww.damage(t, T.q.dmg * m, self, { tag: "Q", from: p.pos, knockback: v(d.x * 0.06, 0, d.z * 0.06) }); return true; },
  });
  w.fx("shot", self, { tag: "Q" });
}

function explodeMissile(self: Combatant, p: { pos: V }, direct: Combatant | null, m: number, w: World) {
  if (direct) w.damage(direct, T.v.dmg * m, self, { tag: "V", from: p.pos });
  for (const t of w.inCircle(self, p.pos, T.v.splash)) if (t !== direct) w.damage(t, T.v.dmg * m, self, { tag: "V", from: p.pos });
  w.fx("boom", self, { at: { ...p.pos }, r: T.v.splash });
}

function spawnMissile(self: Combatant, k: ArmaduraState, w: World, i: number) {
  const a = aimOf(k); const r = rightOf(a);
  const side = i % 2 === 0 ? -1 : 1;
  const o = add(add(self.pos, v(0, 1.55, 0)), scale(r, 0.4 * side));
  const j = () => (w.rng() - 0.5) * 0.25;
  const vel = add(add(scale(a, 9), v(0, 7 + j() * 4, 0)), scale(r, side * (5 + j() * 3)));
  const m = mult(k);
  const aimPoint = add(add(self.pos, v(0, 1.5, 0)), scale(a, 45));
  w.spawnProjectile({
    owner: self, tag: "V", pos: o, vel, radius: 0.22, life: T.v.life,
    data: { age: 0, side, target: null as Combatant | null, dir: { ...a }, aimPoint },
    onUpdate: (p, dt, ww) => {
      const d = p.data as { age: number; target: Combatant | null; dir: V; aimPoint: V };
      d.age += dt;
      if (p.pos.y < 0.1 && d.age > 0.15) { p.dead = true; p.life = 0; explodeMissile(self, p, null, m, ww); return; }
      if (d.age < 0.12) return;
      // trava no inimigo mais perto da linha de mira (cone de ~37°); sem alvo, segue o ponto mirado
      if (!d.target || !d.target.alive) {
        let best = 0.8; d.target = null;
        for (const t of ww.enemiesOf(self)) {
          const to = sub(add(t.pos, v(0, t.height / 2, 0)), p.pos);
          const dd = Math.hypot(to.x, to.y, to.z);
          if (dd > 60 || dd < 0.5) continue;
          const c = (to.x * d.dir.x + to.y * d.dir.y + to.z * d.dir.z) / dd;
          if (c > best) { best = c; d.target = t; }
        }
      }
      const tp = d.target ? add(d.target.pos, v(0, d.target.height / 2, 0)) : d.aimPoint;
      const cur = norm(p.vel); const want = norm(sub(tp, p.pos));
      const nd = norm(add(cur, scale(sub(want, cur), Math.min(1, T.v.turn * dt * (d.target ? 2.2 : 1)))));
      p.vel = scale(nd, Math.min(T.v.speed, 12 + d.age * 55));
    },
    onHit: (t, p, ww) => { if (p.dead) return false; explodeMissile(self, p, t, m, ww); return true; },
    onExpire: (p, ww) => { explodeMissile(self, p, null, m, ww); },
  });
}

function startBeam(self: Combatant, k: ArmaduraState, w: World) {
  k.flying = false; k.dashing = false;
  k.beam = 1; k.beamT = T.r.charge; k.beamTicks = 0; k.beamLen = T.r.length; k.beamHit = T.r.length; k.beamDur = T.r.duration;
  k.castId++; k.castOf.R = k.castId;
  self.ult = 0; self.vel = v();
  w.fx("beamCharge", self, { dur: T.r.charge });
}

function beamOrigin(self: Combatant, k: ArmaduraState): V {
  const a = aimOf(k);
  return add(self.pos, v(a.x * 0.4, 1.35 + a.y * 0.4, a.z * 0.4));
}

function tickBeam(self: Combatant, k: ArmaduraState, w: World) {
  const dt = w.dt;
  self.ult = 0; // o feixe não pode recarregar a própria Ultimate
  self.vel.x = 0; self.vel.z = 0;
  if (w.hasStatus(self, "flightLock")) self.vel.y -= GRAVITY * dt; else self.vel.y = 0;
  k.beamT -= dt;
  if (k.beam === 1) {
    if (k.beamT > 0) return;
    k.beam = 2; k.beamT = T.r.duration; k.beamTicks = 0; k.beamMult = mult(k);
    w.fx("beamStart", self, { dur: T.r.duration });
  }
  const ticks = Math.round(T.r.duration / T.r.tickEvery);
  const elapsed = T.r.duration - k.beamT;
  const due = k.beamT <= 0 ? ticks : Math.min(ticks, Math.floor(elapsed / T.r.tickEvery + 1e-6) + 1);
  while (k.beamTicks < due) {
    k.beamTicks++;
    const o = beamOrigin(self, k);
    const ray = w.rayEnd(o, add(o, scale(aimOf(k), T.r.length)));
    const end = ray.end;
    k.beamHit = Math.max(0.5, Math.hypot(end.x - o.x, end.y - o.y, end.z - o.z)); // o visual para no ponto de impacto
    for (const t of w.inCapsule(self, o, end, T.r.width)) w.damage(t, (T.r.total / ticks) * k.beamMult, self, { tag: "R", from: o });
  }
  self.ult = 0;
  if (k.beamT <= 0) endBeam(self, k, w);
}

export const ARMADURA_KIT: HeroKit = {
  id: "armadura",
  init(self) { Object.assign(self.kit, fresh()); },
  update(self, input, w) {
    const k = armaduraState(self);
    const dt = w.dt;
    k.ax = input.aim.x; k.ay = input.aim.y; k.az = input.aim.z;

    // stun bloqueia tudo e derruba o voo e o feixe
    if (w.hasStatus(self, "stun")) {
      if (k.flying) endFlight(self, k, w);
      endDash(self, k); endBeam(self, k, w); endShield(self, k, w); settle(self, k);
      return;
    }

    // Propulsão Tática: no ar o cd cai 35% mais rápido (o passo base já tirou 1x)
    if (!self.grounded) for (const key of KEYS) if (self.cd[key] > 0) self.cd[key] = Math.max(0, self.cd[key] - dt * (T.airRecharge - 1));

    // Sobrecarga do Reator: perde uma carga a cada `decay` s sem ganhar nenhuma
    if (k.over > 0 && w.time >= k.overUntil) { k.over--; k.overUntil = w.time + T.overcharge.decay; }

    k.hot = w.time < k.heatUntil; k.heatLeft = k.hot ? k.heatUntil - w.time : 0;
    if (k.beam > 0) { tickBeam(self, k, w); settle(self, k); return; }

    const locked = w.hasStatus(self, "flightLock");
    const rooted = w.hasStatus(self, "root");
    if (locked || rooted) { endFlight(self, k, w); endDash(self, k); }
    if (self.grounded && !k.flying) {
      k.dashUsed = false; k.groundT += dt;
      if (k.groundT > T.shift.regenDelay && w.time >= k.heatUntil) k.fuel = Math.min(T.shift.fuel, k.fuel + T.shift.regen * dt);
    } else k.groundT = 0;

    // air-dash: segundo toque no pulo no ar, ou `doubleJump` (adiado até sair do chão)
    if (input.jumpPressed) { if (!self.grounded) tryDash(self, k, input, w); }
    if (input.doubleJump) { if (!self.grounded) tryDash(self, k, input, w); else k.dashQueuedAt = w.time; }
    if (k.dashQueuedAt >= 0) {
      if (w.time - k.dashQueuedAt > 0.6) k.dashQueuedAt = -1;
      else if (!self.grounded && w.time - k.dashQueuedAt >= 0.1) { k.dashQueuedAt = -1; tryDash(self, k, input, w); }
    }
    if (k.dashing) {
      self.vel = scale(k.dashDir, T.dash.speed);
      if (w.time >= k.dashUntil) endDash(self, k);
    }

    // Voo Supersônico
    if (input.pressed.SHIFT) {
      if (k.flying && k.flightT > T.shift.minHold) endFlight(self, k, w);
      else if (!k.flying && self.cd.SHIFT <= 0 && !locked && !rooted && w.time >= k.heatUntil && k.fuel >= T.shift.minFuel) {
        endDash(self, k);
        k.flying = true; k.flightT = 0; self.cd.SHIFT = T.shift.cd;
        if (self.grounded) { self.pos.y = 0.05; self.vel.y = 5; }
        w.fx("flightStart", self);
      }
    }
    if (k.flying) {
      k.flightT += dt; k.fuel = Math.max(0, k.fuel - dt);
      let d = aimOf(k);
      if (k.flightT < 0.35 && self.pos.y < 1) d = norm(v(d.x, Math.max(d.y, 0.4), d.z));
      const sp = T.shift.speed * (1 - 0.5 * (w.hasStatus(self, "slow") ? clamp(w.statusValue(self, "slow", 0.5), 0, 1) : 0));
      const want = scale(d, sp);
      self.vel = add(self.vel, scale(sub(want, self.vel), Math.min(1, 10 * dt)));
      if (k.fuel <= 0) { endFlight(self, k, w); k.heatUntil = w.time + T.shift.overheat; self.vel.y = Math.min(self.vel.y, -3); w.fx("overheat", self, {}); }
      else if (self.grounded && k.flightT > 0.3 && self.vel.y <= 0) endFlight(self, k, w);
    }

    // Tiros Repulsores (LMB): cadência fixa, pode atirar voando, enraizado ou lento
    if (input.lmb && w.time >= k.nextShot) { k.nextShot = w.time + T.basic.interval; k.lastShotT = w.time; fireBolt(self, k, w); }
    if (input.pressed.Q && self.cd.Q <= 0) fireQ(self, k, w);
    // Escudo de Energia (botão direito): vale enquanto segura, até 3 s; a recarga só começa ao soltar ou quebrar.
    if (k.shielding) {
      const over = w.time - k.shieldT0 >= T.rmb.seconds;
      if (over || (!input.held.RMB && w.time - k.shieldT0 >= T.rmb.minHold)) endShield(self, k, w);
      else w.applyStatus(self, "dmgReduce", 0.1, T.rmb.reduce);
    } else if (input.pressed.RMB && self.cd.RMB <= 0) {
      k.shielding = true; k.shieldT0 = w.time; k.shieldUntil = w.time + T.rmb.seconds; k.lastET = w.time;
      w.applyStatus(self, "dmgReduce", 0.1, T.rmb.reduce);
      w.fx("shield", self, { until: k.shieldUntil });
    }
    // Pulso Repulsor (E)
    if (input.pressed.E && self.cd.E <= 0) {
      self.cd.E = T.e.cd; k.castId++; k.castOf.E = k.castId;
      const m = mult(k);
      for (const t of w.inCircle(self, self.pos, T.e.radius)) {
        const away = flat(sub(t.pos, self.pos)); const d = Math.hypot(away.x, away.z) || 1;
        w.damage(t, T.e.dmg * m, self, { tag: "E", from: self.pos, knockback: v((away.x / d) * T.e.push, 3, (away.z / d) * T.e.push) });
      }
      w.fx("pulse", self, { radius: T.e.radius });
    }
    if (input.pressed.V && self.cd.V <= 0) {
      self.cd.V = T.v.cd; k.lastVT = w.time; k.castId++; k.castOf.V = k.castId;
      w.fx("salvo", self);
      for (let i = 0; i < T.v.count; i++) {
        const fire = (ww: World) => { if (self.alive && !ww.hasStatus(self, "stun")) spawnMissile(self, k, ww, i); };
        if (i === 0) fire(w); else w.schedule(i * T.v.gap, fire);
      }
    }
    if (input.pressed.R && self.ult >= 100) startBeam(self, k, w);
    settle(self, k);
  },
  onHit(self, _t, _amount, w, opts) {
    const k = armaduraState(self);
    const tag = opts.tag ?? "";
    if (!CHARGE_TAGS.has(tag)) return;
    // uma carga por uso da habilidade, mesmo que ela acerte várias vezes (mísseis, feixe)
    if (k.chargedOf[tag] === k.castOf[tag]) return;
    k.chargedOf[tag] = k.castOf[tag];
    k.over = Math.min(T.overcharge.max, k.over + 1);
    k.overUntil = w.time + T.overcharge.decay;
    w.fx("overcharge", self, { stacks: k.over });
  },
  guarding(self) { return armaduraState(self).shielding; },
  fov(self) { return armaduraState(self).flying ? FOV.dash : FOV.base; },
  hud(self) {
    const k = armaduraState(self);
    return { resources: [k.hot ? { label: "Superaquecido", value: T.shift.overheat - k.heatLeft, max: T.shift.overheat } : { label: "Combustível", value: k.fuel, max: T.shift.fuel }, { label: "Sobrecarga", value: k.over, max: T.overcharge.max }] };
  },
};

export const createArmaduraVisual = createVisual;
