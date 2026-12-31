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
  basico: { nome: "Tiros Repulsores", dano: 17, texto: "Disparos de plasma de longo alcance, alternando as mãos, com explosão pequena no impacto (17 no alvo e 6 em quem estiver a 2 m). Todo 3º tiro sai duplo." },
  danoIndice: 4,
  passiva: {
    nome: "Reator Adaptativo",
    texto: "Toque duplo no pulo, no ar, faz um air-dash com rastro de plasma. No ar os poderes recarregam 35% mais rápido. Cada habilidade que acerta acumula Sobrecarga do Reator: +8% de dano por carga, até 3, por 4 s. Com 3 cargas, o próximo tiro do botão esquerdo vira um Disparo Perfurante de 34 de dano que atravessa os inimigos e gasta as cargas.",
  },
  habilidades: [
    { key: "Q", nome: "Canhão de Palma", texto: "Segure Q para carregar a palma (de 0,2 a 1 s) e solte: o disparo atravessa todos no caminho, cresce com a carga e derruba quem voa (sem voo por 1,5 s). Carregar vale mais que apertar.", recarga: 6, numeros: "40 a 120 de dano, atravessa, derruba voadores" },
    { key: "RMB", nome: "Escudo de Energia", texto: "Segure o botão direito: cúpula holográfica hexagonal ao redor do corpo, que reduz 60% do dano por até 3 s. Absorver dano dá +1 carga de Sobrecarga na hora e, ao soltar (ou quando o tempo acaba), a cúpula solta um pulso: 40 de dano em 5 m e um empurrão proporcional ao que ela absorveu. A recarga começa ao soltar.", recarga: 9, numeros: "-60% de dano; pulso de 40 + empurrão" },
    { key: "E", nome: "Modo Overdrive", texto: "Por 7 s a armadura passa do limite: +12% de cadência e de dano, combustível de voo infinito e +100 de vida bônus. Cada abate soma 1 s ao Overdrive. O Overdrive é para o voo e a vida extra: quem só atira não ganha quase nada com ele.", recarga: 22, numeros: "7 s: +12% cadência e dano, voo infinito, +100 de vida" },
    { key: "SHIFT", nome: "Voo Supersônico", texto: "Arrancada aérea em alta velocidade, com trilhas nos propulsores. Combustível de 4 s. Segure pular no voo para pairar parado no ar (gasta menos combustível). Desligar o voo com mais de 15% de combustível faz o reabastecimento no chão começar mais rápido; zerar superaquece e derruba a armadura.", recarga: 10, numeros: "Voo de 4 s de combustível; pairar com pular" },
    { key: "V", nome: "Micro-Mísseis com Trava de Mira", texto: "Segure V por até 0,6 s para travar nos inimigos dentro do cone da mira (até 4 alvos; com um só alvo, todos os mísseis vão nele) e solte: quatro micro-mísseis teleguiados saem dos ombros.", recarga: 12, numeros: "4 mísseis de 20 em área de 1,8 m" },
    { key: "R", nome: "Unibeam Máximo", texto: "Carrega o reator por 0,7 s e dispara um feixe contínuo e largo por 3 s. Durante o feixe a mira gira devagar, você fica imune a controle e leva 50% menos dano. Termina com uma explosão na ponta do feixe.", recarga: 0, numeros: "180 de dano/s por 3 s + explosão de 80 em 5 m" },

  ],
  dica: "Fique no ar: é lá que seus poderes voltam mais rápido. Carregue o Canhão de Palma antes de uma troca e ligue o Overdrive para a luta decisiva.",
  contraJogo: {
    vantagem: "Voo e alcance",
    desvantagem: "Alvo exposto, sem cobertura, com combustível limitado",
    regras: [
      "O voo (Shift) tem 4,0 s de combustível. Ao zerar, os propulsores superaquecem: você cai e fica 5 s sem voar. No chão o combustível recarrega devagar.",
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
    // a armadura inteira é um material só: vermelho (verniz automotivo), ouro escovado e o resto saem da cor do atlas;
    // só o ciano (reator, palmas, olhos) brilha
    armor_body: {
      metalness: 0.7, roughness: 0.35, envMap: 1.3, clearcoat: 0.6, clearcoatRoughness: 0.18,
      zonas: [
        { quando: (h, s) => (h < 14 || h > 340) && s > 0.45, metalness: 0.78, roughness: 0.28 }, // placas vermelhas
        { quando: (h, s, v) => h >= 14 && h <= 50 && s > 0.15 && v > 0.55, metalness: 0.9, roughness: 0.22 }, // ouro das juntas
        { quando: (_h, s) => s < 0.22, metalness: 0.6, roughness: 0.4 }, // cinza de articulação
      ],
      emissive: "#6fd8ff", emissiveIntensity: 1.6, emissivaQuando: (h, s, v) => h > 170 && h < 215 && s > 0.35 && v > 0.55,
    },
    armor_face: {
      metalness: 0.9, roughness: 0.22, envMap: 1.3,
      emissive: "#9fe6ff", emissiveIntensity: 1.6, emissivaQuando: (h, s, v) => h > 165 && h < 220 && s > 0.2 && v > 0.65,
    },
  },
};

// ---- Marco 2: combate (a camada visual fica em armadura.vfx.ts) ----

const ab = (k: AbilityKey) => ARMADURA.habilidades.find((h) => h.key === k)!;

/** Números do kit. hp, dano básico e recargas vêm da tabela ARMADURA; o resto é ajuste fino deste herói. */
export const ARMADURA_TUNING = {
  /** Tiros Repulsores: mais cadência, explosão pequena e todo 3º tiro duplo (as duas mãos). */
  basic: { dmg: ARMADURA.basico.dano, interval: 0.3, speed: 70, radius: 0.12, life: 1.1, splash: 6, splashRadius: 2, doubleEvery: 3 },
  /** Canhão de Palma: segurar de `minHold` a `maxHold` s; o dano vai de `min` a `max` e a bala atravessa. */
  q: { cd: ab("Q").recarga, speed: 90, radius: 0.3, life: 1, minHold: 0.2, maxHold: 1, min: 40, max: 120, grow: 0.25, knock: 1.5 },
  rmb: { cd: ab("RMB").recarga, seconds: 3, reduce: 0.6, minHold: 0.6 },
  /** Pulso final do escudo: dano fixo e empurrão que cresce com o dano absorvido (`full` = absorção que dá o empurrão máximo). */
  pulse: { radius: 5, dmg: 40, pushMin: 7, pushMax: 16, full: 150 },
  /** Modo Overdrive: duração, bônus de cadência e dano, vida bônus e tempo somado por abate. */
  e: { cd: ab("E").recarga, seconds: 7, boost: 1.12, bonus: 100, kill: 1 },
  /** Voo: 4 s de combustível; zerar = superaquecimento (cai e fica sem voo). Pairar (pular segurado) gasta `hoverBurn` do normal. */
  shift: { cd: ab("SHIFT").recarga, fuel: 4, speed: 19, lock: 1.5, minHold: 0.25, regen: 0.6, regenDelay: 1, minFuel: 0.9, overheat: 5, hoverBurn: 0.4 },
  v: { cd: ab("V").recarga, count: 4, dmg: 20, gap: 0.1, splash: 1.8, speed: 30, turn: 4, life: 3 },
  /** Unibeam: 3 s a 180/s; durante o feixe imune a controle e -50% de dano; explosão final na ponta. */
  r: { charge: 0.7, duration: 3, tickEvery: 0.1, total: 540, length: 40, width: 0.6, reduce: 0.5, endDmg: 80, endRadius: 5 },
  dash: { speed: 20, seconds: 0.22, cooldown: 1.2 },
  /** Disparo Perfurante: com 3 cargas de Sobrecarga o próximo tiro atravessa e gasta as cargas. */
  pierce: { dmg: 34, speed: 90, radius: 0.22, life: 1.2 },
  /** Escudo: absorver dano dá carga (no máximo uma por `gap`). */
  conv: { gap: 0.4 },
  /** Voo: desligar com mais de `early` do combustível acelera o reabastecimento; superaquecer causa um pouso de impacto. */
  flight: { early: 0.15, fastRegen: 2, crashDmg: 30, crashRadius: 3.5, crashPush: 8, crashFall: 14 },
  lock: { max: 0.6, cone: 0.85, range: 60, targets: 4 },
  /** Unibeam: velocidade máxima de giro da mira durante o feixe (rad/s). */
  beamTurn: 1.3,
  /** No ar as habilidades recarregam 35% mais rápido. */
  airRecharge: 1.35,
  /** Sobrecarga do Reator: +8% de dano por carga (máx. 3); cada carga some 4 s depois da última que ganhou. */
  overcharge: { perStack: 0.08, max: 3, decay: 4 },
} as const;
const T = ARMADURA_TUNING;
const KEYS: AbilityKey[] = ["Q", "E", "SHIFT", "V", "R"];
/** Habilidades (não o tiro básico) que acumulam Sobrecarga. */
const CHARGE_TAGS = new Set(["Q", "V", "R"]);

/** Estado privado do kit em `self.kit`. A camada visual também lê isto para saber o que animar. */
export interface ArmaduraState {
  fuel: number; flying: boolean; flightT: number;
  /** Superaquecimento: sem voo até `heatUntil`. `groundT` conta o tempo no chão para a recarga. */
  heatUntil: number; groundT: number; hot: boolean; heatLeft: number;
  dashing: boolean; dashUntil: number; dashDir: V; dashUsed: boolean; dashReadyAt: number; dashQueuedAt: number;
  nextShot: number;
  /** Mão do próximo tiro (alterna) e contagem para o tiro duplo. */
  hand: number; shotN: number;
  /** Canhão de Palma carregando (início) e Overdrive até `odUntil`. */
  qc: { t0: number } | null; odUntil: number; hovering: boolean; absorbed: number;
  over: number; overUntil: number;
  castId: number; castOf: Record<string, number>; chargedOf: Record<string, number>;
  /** 0 nada, 1 carregando o reator, 2 feixe aceso. */
  beam: 0 | 1 | 2; beamT: number; beamTicks: number; beamMult: number; beamLen: number; beamHit: number; beamDur: number;
  ax: number; ay: number; az: number;
  shieldUntil: number; shielding: boolean; shieldT0: number;
  lastShotT: number; lastQT: number; lastVT: number; lastET: number;
  /** Voo desligado cedo: reabastece 2x mais rápido. `crash`: o superaquecimento pede um pouso de impacto. */
  fastRegen: boolean; crash: boolean; convAt: number;
  /** Trava de mira do V: `ids` dos inimigos marcados. */
  lock: { t0: number; ids: string[] } | null;
  /** Direção real do Unibeam, que gira devagar atrás da mira. */
  bd: V;
}

const fresh = (): ArmaduraState => ({
  fuel: T.shift.fuel, flying: false, flightT: 0, heatUntil: 0, groundT: 0, hot: false, heatLeft: 0,
  dashing: false, dashUntil: 0, dashDir: v(0, 0, -1), dashUsed: false, dashReadyAt: 0, dashQueuedAt: -1,
  nextShot: 0, hand: 0, shotN: 0, qc: null, odUntil: 0, hovering: false, absorbed: 0, over: 0, overUntil: 0,
  castId: 0, castOf: {}, chargedOf: {},
  beam: 0, beamT: 0, beamTicks: 0, beamMult: 1, beamLen: T.r.length, beamHit: T.r.length, beamDur: T.r.duration,
  ax: 0, ay: 0, az: -1, shieldUntil: 0, shielding: false, shieldT0: 0,
  lastShotT: -9, lastQT: -9, lastVT: -9, lastET: -9,
  fastRegen: false, crash: false, convAt: -9, lock: null, bd: v(0, 0, -1),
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
  // Pulso integrado ao escudo (antigo Pulso Repulsor): sai ao fechar a cúpula; o empurrão cresce com o dano que ela absorveu
  const f = clamp(k.absorbed / T.pulse.full, 0, 1), push = T.pulse.pushMin + (T.pulse.pushMax - T.pulse.pushMin) * f, m = mult(k);
  for (const t of w.inCircle(self, self.pos, T.pulse.radius)) {
    const away = flat(sub(t.pos, self.pos)); const d = Math.hypot(away.x, away.z) || 1;
    w.damage(t, T.pulse.dmg * m, self, { tag: "shieldPulse", from: self.pos, knockback: v((away.x / d) * push, 3, (away.z / d) * push) });
  }
  w.fx("shieldPulse", self, { radius: T.pulse.radius, power: f });
  k.absorbed = 0;
}
function endDash(self: Combatant, k: ArmaduraState) {
  if (!k.dashing) return;
  k.dashing = false;
  self.vel = scale(self.vel, 0.4);
}
function endBeam(self: Combatant, k: ArmaduraState, w: World, boom = false) {
  if (k.beam === 0) return;
  const wasOn = k.beam === 2;
  k.beam = 0; k.beamT = 0;
  self.ult = 0;
  if (wasOn && boom && self.alive) {
    // explosão na ponta do feixe
    const o = beamOrigin(self, k), a = aimOf(k), tip = add(o, scale(a, k.beamHit));
    for (const t of w.inCircle(self, tip, T.r.endRadius)) w.damage(t, T.r.endDmg * k.beamMult, self, { tag: "R", from: tip, knockback: v(0, 0, 0) });
    w.fx("beamBoom", self, { at: { ...tip }, r: T.r.endRadius });
  }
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
  if (k.over >= T.overcharge.max) {
    // Reator Adaptativo: 3 cargas viram um disparo perfurante, que atravessa todo mundo no caminho
    k.over = 0; k.overUntil = 0;
    w.spawnProjectile({
      owner: self, tag: "pierce", pos: o, vel: scale(toward(self, k, o), T.pierce.speed), radius: T.pierce.radius, life: T.pierce.life,
      onHit: (t, p, ww) => { ww.damage(t, T.pierce.dmg * m, self, { tag: "pierce", from: p.pos, knockback: v(0, 0, 0) }); ww.fx("pierceHit", self, { at: add(t.pos, v(0, t.height / 2, 0)) }); return false; },
    });
    w.fx("shot", self, { tag: "pierce" });
    w.fx("pierceShot", self, {});
    return;
  }
  // mãos alternadas; todo 3º tiro sai duplo (uma bala de cada mão)
  k.shotN++;
  const double = k.shotN % T.basic.doubleEvery === 0;
  const sides = double ? [-1, 1] : [k.hand ? 1 : -1];
  k.hand = k.hand ? 0 : 1;
  for (const side of sides) {
    const mo = muzzle(self, k, side);
    w.spawnProjectile({
      owner: self, tag: "basic", pos: mo, vel: scale(toward(self, k, mo), T.basic.speed), radius: T.basic.radius, life: T.basic.life,
      onHit: (t, p, ww) => {
        ww.damage(t, T.basic.dmg * m, self, { tag: "basic", from: p.pos });
        for (const o of ww.inCircle(self, p.pos, T.basic.splashRadius)) if (o !== t) ww.damage(o, T.basic.splash * m, self, { tag: "splash", from: p.pos });
        ww.fx("shotBoom", self, { at: { ...p.pos } });
        return true;
      },
    });
  }
  w.fx("shot", self, { tag: "basic", side: sides[0], double });
}

function fireQ(self: Combatant, k: ArmaduraState, w: World, held: number) {
  const o = add(add(self.pos, v(0, 1.3, 0)), scale(aimOf(k), 0.8));
  const m = mult(k);
  const f = clamp((held - T.q.minHold) / (T.q.maxHold - T.q.minHold), 0, 1);
  const dmg = T.q.min + (T.q.max - T.q.min) * f;
  self.cd.Q = T.q.cd; k.qc = null; k.lastQT = w.time; k.castId++; k.castOf.Q = k.castId;
  w.spawnProjectile({
    owner: self, tag: "Q", pos: o, vel: scale(toward(self, k, o), T.q.speed), radius: T.q.radius + T.q.grow * f, life: T.q.life,
    onHit: (t, p, ww) => {
      const d = flat(p.vel);
      ww.damage(t, dmg * m, self, { tag: "Q", from: p.pos, knockback: v(d.x * 0.06, 0, d.z * 0.06) });
      // derruba quem voa: sem voo por um tempo e puxado para o chão
      if (!t.grounded || t.pos.y > 0.5) { ww.applyStatus(t, "flightLock", T.q.knock + 0.5 * f); t.vel.y = Math.min(t.vel.y, -10); }
      return false; // atravessa
    },
  });
  w.fx("shot", self, { tag: "Q", charge: f });
}

function explodeMissile(self: Combatant, p: { pos: V }, direct: Combatant | null, m: number, w: World) {
  if (direct) w.damage(direct, T.v.dmg * m, self, { tag: "V", from: p.pos });
  for (const t of w.inCircle(self, p.pos, T.v.splash)) if (t !== direct) w.damage(t, T.v.dmg * m, self, { tag: "V", from: p.pos });
  w.fx("boom", self, { at: { ...p.pos }, r: T.v.splash });
}

function spawnMissile(self: Combatant, k: ArmaduraState, w: World, i: number, locked: Combatant | null = null) {
  const a = aimOf(k); const r = rightOf(a);
  const side = i % 2 === 0 ? -1 : 1;
  const o = add(add(self.pos, v(0, 1.55, 0)), scale(r, 0.4 * side));
  const j = () => (w.rng() - 0.5) * 0.25;
  const vel = add(add(scale(a, 9), v(0, 7 + j() * 4, 0)), scale(r, side * (5 + j() * 3)));
  const m = mult(k);
  const aimPoint = add(add(self.pos, v(0, 1.5, 0)), scale(a, 45));
  w.spawnProjectile({
    owner: self, tag: "V", pos: o, vel, radius: 0.22, life: T.v.life,
    data: { age: 0, side, target: locked, dir: { ...a }, aimPoint },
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

/** Marca os inimigos que entram no cone da mira enquanto V está segurado. */
function scanLock(self: Combatant, k: ArmaduraState, w: World) {
  const lock = k.lock!;
  const eye = add(self.pos, v(0, 1.5, 0)), a = aimOf(k);
  for (const e of w.enemiesOf(self)) {
    if (lock.ids.length >= T.lock.targets) break;
    if (lock.ids.includes(e.id)) continue;
    const to = sub(add(e.pos, v(0, e.height / 2, 0)), eye), d = Math.hypot(to.x, to.y, to.z);
    if (d > T.lock.range || d < 1) continue;
    if ((to.x * a.x + to.y * a.y + to.z * a.z) / d < T.lock.cone) continue;
    lock.ids.push(e.id);
    w.fx("lockOn", self, { target: e.id, n: lock.ids.length });
  }
}

/** Solta os 4 mísseis: cada um vai a um alvo travado (em ordem); com um alvo só, todos nele; sem trava, como antes. */
function fireSalvo(self: Combatant, k: ArmaduraState, w: World) {
  const lock = k.lock!; k.lock = null;
  const targets = lock.ids.map((id) => w.combatants.find((c) => c.id === id)).filter((c): c is Combatant => !!c && c.alive);
  k.lastVT = w.time; k.castId++; k.castOf.V = k.castId;
  w.fx("salvo", self, { locked: targets.length });
  for (let i = 0; i < T.v.count; i++) {
    const tgt = targets.length ? targets[i % targets.length] : null;
    const fire = (ww: World) => { if (self.alive && !ww.hasStatus(self, "stun")) spawnMissile(self, k, ww, i, tgt); };
    if (i === 0) fire(w); else w.schedule(i * T.v.gap, fire);
  }
}

function startBeam(self: Combatant, k: ArmaduraState, w: World) {
  k.flying = false; k.dashing = false;
  k.beam = 1; k.beamT = T.r.charge; k.beamTicks = 0; k.beamLen = T.r.length; k.beamHit = T.r.length; k.beamDur = T.r.duration;
  k.castId++; k.castOf.R = k.castId;
  self.ult = 0; self.vel = v();
  w.fx("beamCharge", self, { dur: T.r.charge });
}

function beamOrigin(self: Combatant, k: ArmaduraState): V {
  const a = aimOf(k); // durante o feixe `ax/ay/az` já guarda a direção limitada
  return add(self.pos, v(a.x * 0.4, 1.35 + a.y * 0.4, a.z * 0.4));
}

function tickBeam(self: Combatant, k: ArmaduraState, w: World) {
  const dt = w.dt;
  self.ult = 0; // o feixe não pode recarregar a própria Ultimate
  if (k.beam === 2) { w.applyStatus(self, "unstoppable", 0.1); w.applyStatus(self, "dmgReduce", 0.1, T.r.reduce); } // imune a controle e -50% de dano durante o feixe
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
  if (k.beamT <= 0) endBeam(self, k, w, true);
}

export const ARMADURA_KIT: HeroKit = {
  id: "armadura",
  init(self) { Object.assign(self.kit, fresh()); },
  update(self, input, w) {
    const k = armaduraState(self);
    const dt = w.dt;
    if (k.beam === 2) {
      // varredura: a mira do feixe só gira devagar atrás da câmera
      const want = norm(input.aim), cur = norm(k.bd);
      const ang = Math.acos(clamp(cur.x * want.x + cur.y * want.y + cur.z * want.z, -1, 1)), maxA = T.beamTurn * dt;
      k.bd = ang <= maxA ? want : norm(add(cur, scale(sub(want, cur), maxA / ang)));
      k.ax = k.bd.x; k.ay = k.bd.y; k.az = k.bd.z;
    } else {
      k.ax = input.aim.x; k.ay = input.aim.y; k.az = input.aim.z;
      k.bd = norm(input.aim);
    }

    // stun bloqueia tudo e derruba o voo e o feixe
    if (w.hasStatus(self, "stun")) {
      if (k.flying) endFlight(self, k, w);
      endDash(self, k); endBeam(self, k, w); endShield(self, k, w); k.lock = null; settle(self, k);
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
      const fast = k.fastRegen ? T.flight.fastRegen : 1;
      if (k.groundT > T.shift.regenDelay / fast && w.time >= k.heatUntil) k.fuel = Math.min(T.shift.fuel, k.fuel + T.shift.regen * fast * dt);
      if (k.fuel >= T.shift.fuel) k.fastRegen = false;
    } else k.groundT = 0;

    // air-dash: segundo toque no pulo no ar, ou `doubleJump` (adiado até sair do chão)
    if (input.jumpPressed) { if (!self.grounded) tryDash(self, k, input, w); }
    if (input.doubleJump) { if (!self.grounded) tryDash(self, k, input, w); else k.dashQueuedAt = w.time; }
    if (k.dashQueuedAt >= 0) {
      if (w.time - k.dashQueuedAt > 0.6) k.dashQueuedAt = -1;
      else if (!self.grounded && w.time - k.dashQueuedAt >= 0.1) { k.dashQueuedAt = -1; tryDash(self, k, input, w); }
    }
    // pouso de impacto do superaquecimento: dano e empurrão em quem está embaixo
    if (k.crash && self.grounded && !k.flying) {
      k.crash = false;
      for (const t of w.inCircle(self, self.pos, T.flight.crashRadius)) {
        const away = flat(sub(t.pos, self.pos)); const d = Math.hypot(away.x, away.z) || 1;
        w.damage(t, T.flight.crashDmg, self, { tag: "crash", from: self.pos, knockback: v((away.x / d) * T.flight.crashPush, 4, (away.z / d) * T.flight.crashPush) });
      }
      w.fx("crash", self, { at: { ...self.pos }, radius: T.flight.crashRadius });
    }
    if (k.dashing) {
      self.vel = scale(k.dashDir, T.dash.speed);
      if (w.time >= k.dashUntil) endDash(self, k);
    }

    // Voo Supersônico
    if (input.pressed.SHIFT) {
      if (k.flying && k.flightT > T.shift.minHold) { if (k.fuel > T.flight.early * T.shift.fuel) k.fastRegen = true; endFlight(self, k, w); }
      else if (!k.flying && self.cd.SHIFT <= 0 && !locked && !rooted && w.time >= k.heatUntil && k.fuel >= T.shift.minFuel) {
        endDash(self, k);
        k.flying = true; k.flightT = 0; k.fastRegen = false; self.cd.SHIFT = T.shift.cd;
        if (self.grounded) { self.pos.y += 0.05; self.vel.y = 5; } // sobe do chão em que está (telhado incluso), não do y=0
        w.fx("flightStart", self);
      }
    }
    if (!k.flying) k.hovering = false;
    if (k.flying) {
      k.flightT += dt;
      k.hovering = input.jump && k.flightT > 0.35;
      if (w.time >= k.odUntil) k.fuel = Math.max(0, k.fuel - dt * (k.hovering ? T.shift.hoverBurn : 1));
      let d = aimOf(k);
      if (k.flightT < 0.35 && self.pos.y < 1) d = norm(v(d.x, Math.max(d.y, 0.4), d.z));
      const sp = T.shift.speed * (1 - 0.5 * (w.hasStatus(self, "slow") ? clamp(w.statusValue(self, "slow", 0.5), 0, 1) : 0));
      const want = k.hovering ? v(0, 0, 0) : scale(d, sp); // pairar: pular segurado para no ar
      self.vel = add(self.vel, scale(sub(want, self.vel), Math.min(1, (k.hovering ? 6 : 10) * dt)));
      if (k.fuel <= 0) { endFlight(self, k, w); k.heatUntil = w.time + T.shift.overheat; k.crash = true; k.fastRegen = false; self.vel.y = Math.min(self.vel.y, -T.flight.crashFall); w.fx("overheat", self, {}); }
      else if (self.grounded && k.flightT > 0.3 && self.vel.y <= 0) endFlight(self, k, w);
    }

    // Tiros Repulsores (LMB): cadência fixa, pode atirar voando, enraizado ou lento
    const od = w.time < k.odUntil;
    if (od) w.applyStatus(self, "dmgBoost", 0.1, T.e.boost);
    if (input.lmb && !k.qc && w.time >= k.nextShot) { k.nextShot = w.time + T.basic.interval / (od ? T.e.boost : 1); k.lastShotT = w.time; fireBolt(self, k, w); }
    // Canhão de Palma (Q): segurar carrega, soltar dispara (ou ao chegar no máximo)
    if (k.qc) {
      const held = w.time - k.qc.t0;
      if (!input.held.Q || held >= T.q.maxHold) fireQ(self, k, w, held);
    } else if (input.pressed.Q && self.cd.Q <= 0 && !k.lock) { k.qc = { t0: w.time }; w.fx("palmCharge", self, { max: T.q.maxHold }); }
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
    // Modo Overdrive (E): cadência e dano, combustível infinito e vida bônus por alguns segundos
    if (input.pressed.E && self.cd.E <= 0) {
      self.cd.E = T.e.cd; k.odUntil = w.time + T.e.seconds;
      w.applyStatus(self, "tempHp", T.e.seconds, w.statusValue(self, "tempHp", 0) + T.e.bonus);
      w.fx("overdrive", self, { seconds: T.e.seconds });
    }
    // Micro-Mísseis: segurar V trava nos inimigos do cone da mira (até 0,6 s); soltar dispara
    if (!k.lock && input.pressed.V && self.cd.V <= 0) { self.cd.V = T.v.cd; k.lock = { t0: w.time, ids: [] }; w.fx("lockStart", self, {}); }
    if (k.lock) {
      scanLock(self, k, w);
      if (!input.held.V || w.time - k.lock.t0 >= T.lock.max) fireSalvo(self, k, w);
    }
    if (input.pressed.R && self.ult >= 100) startBeam(self, k, w);
    settle(self, k);
  },
  onHit(self, _t, _amount, w, opts) {
    const k = armaduraState(self);
    const tag = opts.tag ?? "";
    // abate durante o Overdrive: a vida já caiu a zero (a morte é marcada logo depois) e o modo ganha tempo
    if (_t.alive && _t.hp <= 0 && w.time < k.odUntil) { k.odUntil += T.e.kill; w.fx("overdriveKill", self, { until: k.odUntil }); }
    if (!CHARGE_TAGS.has(tag)) return;
    // uma carga por uso da habilidade, mesmo que ela acerte várias vezes (mísseis, feixe)
    if (k.chargedOf[tag] === k.castOf[tag]) return;
    k.chargedOf[tag] = k.castOf[tag];
    k.over = Math.min(T.overcharge.max, k.over + 1);
    k.overUntil = w.time + T.overcharge.decay;
    w.fx("overcharge", self, { stacks: k.over });
  },
  mitigate(self, amount, source, w, opts) {
    const k = armaduraState(self);
    // Escudo de Energia + Conversão: o dano absorvido vira carga e um pulso para quem está colado
    if (!k.shielding || source === self || amount <= 0 || opts.tag === "shieldPulse" || w.time - k.convAt < T.conv.gap) return amount;
    k.convAt = w.time; k.absorbed += amount * T.rmb.reduce;
    k.over = Math.min(T.overcharge.max, k.over + 1); k.overUntil = w.time + T.overcharge.decay;
    w.fx("overcharge", self, { stacks: k.over });
    return amount;
  },
  guarding(self) { return armaduraState(self).shielding; },
  fov(self) { return armaduraState(self).flying ? FOV.dash : FOV.base; },
  hud(self) {
    const k = armaduraState(self);
    return { resources: [
      k.hot ? { label: "Superaquecido", value: T.shift.overheat - k.heatLeft, max: T.shift.overheat } : { label: "Combustível", value: k.fuel, max: T.shift.fuel },
      { label: "Sobrecarga", value: k.over, max: T.overcharge.max },
    ] };
  },
};

export const createArmaduraVisual = createVisual;
