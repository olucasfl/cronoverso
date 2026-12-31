import { BODY, FOV, GRAVITY, HITSTOP_MS } from "../core/constants.ts";
import { canSpend, cutRecharge, fillCharges, iconCooldown, newCharges, spendCharge, stepCharges, type ChargePool } from "../core/charges.ts";
import type { Combatant, DamageOpts, HeroKit, Input, Projectile, World } from "../core/kit.ts";
import { add, dist, dot, flat, len, norm, scale, sub, v, yawDir, yawOf, type V } from "../core/math.ts";
import type { HeroDefinition } from "../core/types";
import type { VisualFactory } from "../render/visual.ts";
import { createBastiaoVisualImpl } from "./bastiao.vfx.ts";

/** Bastião (inspirado em Capitão América). O comportamento de combate entra no Marco 2. */
export const BASTIAO: HeroDefinition = {
  id: "bastiao",
  nome: "Capitão América",
  codinome: "Sentinela da Liberdade",
  funcao: "Tanque na linha de frente",
  cor: "#3b82ff",
  glb: "/models/arena/bastiao.glb",
  hp: 375,
  velocidade: 7.9,
  velocidadePct: 105,
  basico: { nome: "Combo Sentinela", dano: 48, texto: "Combo de 3 golpes de escudo (48, 52 e 64) em arco de 120° e 5,5 m. O terceiro bate o escudo e solta uma onda de ar azul-prateada com leve empurrão." },
  alcanceCorpo: 5.5,
  danoIndice: 3,
  passiva: {
    nome: "Absorção de Vibranium",
    texto: "Tudo que a Muralha barra carrega a Energia Cinética (até 100%), que brilha azul-violeta na borda do escudo. Cheia, o 3º golpe do combo solta uma onda de 90 de dano em 6 m. Nos primeiros 0,35 s da guarda, o Reflexo Perfeito devolve projéteis ao atacante com 1,6x de velocidade.",
  },
  habilidades: [
    { key: "Q", nome: "Arremesso de Escudo Ricochete", texto: "Lança o escudo girando: 70 no primeiro alvo e 48 em cada ricochete (até 3 alvos, do mais perto ao mais longe). Em alvo no ar, derruba por 1,5 s. Com o escudo fora, a Muralha fica indisponível até ele voltar.", recarga: 6, numeros: "70 de dano, ricochete 48 em até 3 alvos" },
    { key: "RMB", nome: "Muralha de Vibranium", texto: "Segure o botão direito para erguer o escudo: projéteis causam só 10% do dano e golpes e explosões, 40%. O escudo aguenta 300 de integridade e racha em 3 estágios (75%, 50% e 25%). Se quebrar, você fica atordoado 0,5 s e 6 s sem escudo; ele volta com metade. Sem apanhar por 2 s, regenera 35 por segundo. Anda 30% mais devagar.", recarga: 0.3, numeros: "300 de integridade; projétil 10%, área e corpo a corpo 40%" },
    { key: "E", nome: "Formação", texto: "Você e os aliados em 12 m ganham velocidade e vida extra azul por 4 s. Sem aliados, só você.", recarga: 12, numeros: "+25% de velocidade e +75 de escudo por 4 s" },
    { key: "SHIFT", nome: "Salto de Supersoldado", texto: "Avança 14 m exatamente na direção da mira, inclusive para o alto contra voadores, com o escudo à frente barrando projéteis. Causa 55 de dano e empurra; quem for atingido no ar cai (1,2 s). Guarda até 3 cargas: cada investida gasta uma e cada carga volta sozinha em 7 s.", recarga: 7, numeros: "3 cargas, 7 s por carga · 55 de dano + empurrão; derruba voador" },
    { key: "V", nome: "Golpe Sísmico de Escudo", texto: "Salta alto (uns 4 m) e desce batendo o escudo no chão: onda de choque circular de 5,5 m que causa 75 de dano, joga os inimigos para o alto por 0,4 s e destrói projéteis na área.", recarga: 9, numeros: "75 de dano em 5,5 m + arremesso" },
    { key: "R", nome: "Liberdade Inabalável", texto: "Prepara por 0,5 s, investe 16 m sem ser parado por controle, empurra quem está na frente (40) e fecha com uma pancada de 130 em 7 m que lança para o alto. Depois, 8 s de Escudo Eterno: a Muralha não quebra, +120 de vida extra, arremessos sem recarga com 4 ricochetes, e aliados em 12 m ganham +30% de velocidade e -25% de dano.", recarga: 0, numeros: "40 na investida, 130 na pancada; 8 s de Escudo Eterno" },
  ],
  dica: "Apanhe no escudo e responda: a Muralha racha, a Energia Cinética enche e o 3º golpe vira onda. Quebrar o escudo custa 6 s.",
  contraJogo: {
    vantagem: "Tanque, parry e ricochete",
    desvantagem: "Não voa e o ataque básico tem alcance curto",
    regras: [
      "A Muralha barra 90% do que vem de longe: quem atira precisa de explosão e de corpo a corpo para quebrá-la.",
      "O Arremesso de Escudo (Q) em alvo no ar interrompe o voo por 1,5 s.",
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
    // uniforme de tecido balístico fosco; couro tático e fivelas ganham acabamento próprio pela cor do atlas
    cap_suit: {
      metalness: 0.04, roughness: 0.84, envMap: 0.45, boost: 0.82, trama: "weave", tramaForca: 1.4,
      zonas: [
        { quando: (h, s, v) => h >= 14 && h <= 45 && s > 0.3 && v < 0.65, metalness: 0.08, roughness: 0.62 }, // couro marrom
        // vermelho tático sóbrio (luvas, botas, listras), fosco como o couro do cinto
        { quando: (h, s, v) => (h < 14 || h > 340) && s > 0.55 && v > 0.45, metalness: 0.08, roughness: 0.62, cor: "#e12222" }, // o boost 0.82 do material leva isto a #b91c1c
        { quando: (_h, s, v) => s < 0.18 && v > 0.3 && v < 0.8, metalness: 0.25, roughness: 0.5 }, // fivelas e cinza
      ],
    },
    // o único elemento com reflexo metálico de verdade
    shield: {
      metalness: 0.88, roughness: 0.24, envMap: 1.5, trama: "brushed", tramaForca: 0.45,
      // a estrela central é prata metálica (#e2e8f0), não dourada
      zonas: [{ quando: (h, s, v) => h >= 35 && h <= 65 && s > 0.3 && v > 0.55, metalness: 0.95, roughness: 0.18, cor: "#e2e8f0" }],
    },
  },
};

// ---- Marco 2: combate (kit determinístico, sem three) e visual (bastiao.vfx.ts). ----

/** Estado privado do Bastião em `self.kit`; a camada visual lê estes campos para posar o corpo e esconder o escudo. */
export interface BastiaoState {
  guard: boolean; guardT0: number; guardEnd: number; guardLeft: number;
  combo: number; comboT: number;
  swing: { t0: number; step: number; done: boolean } | null;
  /** Investida: `dir` é o rumo horizontal fixo e `y` o seno da inclinação da mira (voa para cima ou desce); `hit` guarda quem já levou o golpe. */
  dash: { t0: number; until: number; dir: V; y: number; go: number; hit: string[] } | null;
  /** Energia Cinética (0 a 100), carregada pelo dano que a guarda barra; `slowSeen` evita cortar a mesma lentidão duas vezes. */
  kinetic: number; slowSeen: unknown;
  /** Golpe Sísmico (V): salto curto e pancada no chão. */
  quake: { t0: number; hitAt: number; dive: boolean; done: boolean } | null;
  /** Pose do arremesso da Ultimate; o escudo em si é o projétil `proj`. */
  ult: { t0: number; until: number } | null;
  /** O escudo está fora da mão (Q). */
  thrown: boolean; proj: Projectile | null;
  speedMult: number;
  /** Muralha de Vibranium: integridade atual, estágio de rachadura (0 a 3), último golpe barrado e fim do bloqueio depois de quebrar (0 = inteira). */
  wall: number; wallStage: number; wallHitT: number; brokenUntil: number;
  /** Fim do Escudo Eterno (0 = fora dele). */
  eternalUntil: number;
  /** Liberdade Inabalável: preparo, investida imparável e pancada. */
  ultSeq: { phase: "prep" | "charge" | "slam"; go: number; until: number; slamAt: number; slamDone: boolean; dir: V; hit: string[] } | null;
  /** Investida de Escudo (Shift) em cargas: até 3 seguidas, cada carga volta em SHIFT_CHARGES.regen s. */
  shift: ChargePool;
}
export const SHIFT_CHARGES = { max: 3, regen: 7, gap: 0.8 };

/** Números de balanceamento (fonte: tabela do herói). */
export const BASTIAO_TUNING = {
  guardMin: 0.3, parryWindow: 0.35, guardCc: 0.5,
  /** Muralha: parte do dano que passa (projétil 10%, resto 40%), integridade, regeneração, quebra e retorno. */
  wallMax: 300, wallProj: 0.1, wallArea: 0.4, wallRegen: 35, wallRegenDelay: 2, wallBreakStun: 0.5, wallBreakLock: 6, wallBack: 0.5, wallStages: [0.75, 0.5, 0.25],
  /** cos(75°): a guarda cobre um arco frontal de 150°. */
  frontCos: 0.259, parryReflect: 0.75, parrySpeed: 1.6, parryEnergy: 25, guardSpeed: 0.7,
  /** Energia Cinética: pontos por ponto de dano barrado; abaixo de `kineticMin` soltar a guarda não descarrega. */
  kineticPerBlocked: 0.9, waveRange: 6, waveDamage: 90, waveKnock: 9,
  swingDur: [0.45, 0.45, 0.45], swingHit: 0.16, swingRange: 5.5, swingHalf: 1.047, comboReset: 0.9, swingDamage: [48, 52, 64],
  cryRadius: 12, cryHaste: 1.25, cryShield: 75, crySeconds: 4,
  qDamage: 70, qBounceDamage: 48, qReturnDamage: 40, qSpeed: 30, qOut: 1.1, qBounceRange: 14, qMaxTargets: 3, qMaxEternal: 4, qLock: 1.5, qAssist: 0.42, qRadius: 0.65,
  dashSpeed: 26, dashTime: 0.55, dashWind: 0.12, dashRamp: 0.18, dashDamage: 55, dashKnock: 12, dashProbe: 1.15, dashDown: 1.2, dashMaxUp: 0.87, dashMaxDown: -0.5,
  quakeRadius: 5.5, quakeDamage: 75, quakeLeap: 13.5, quakeDelay: 0.56, quakeDive: 6, quakeEnd: 1.4, quakeStun: 0.4, quakeUp: 8, quakeKnock: 3,
  /** Liberdade Inabalável: preparo, investida (`ultCharge` m em `ultChargeTime` s, imune a controle), pancada final e o Escudo Eterno. */
  ultPrep: 0.5, ultCharge: 16, ultChargeTime: 0.45, ultProbe: 1.5, ultPush: 40, ultPushKnock: 14, ultSlamDelay: 0.2, ultSlamEnd: 0.6,
  ultSlamDamage: 130, ultSlamRadius: 7, ultSlamUp: 10, ultSlamStun: 0.4,
  eternalSeconds: 8, eternalBonus: 120, eternalRadius: 12, eternalHaste: 1.3, eternalReduce: 0.25, ultPose: 0.55,
} as const;
const T = BASTIAO_TUNING;
const PARRY_HITSTOP_MS = 45;
const D = BASTIAO.habilidades;
const cdOf = (k: string) => D.find((h) => h.key === k)!.recarga;

const S = (c: Combatant) => c.kit as unknown as BastiaoState;
const isEnemy = (a: Combatant, b: Combatant) => a !== b && (a.team === "solo" || b.team === "solo" || a.team !== b.team);
const chest = (c: Combatant, y = 1.2): V => add(c.pos, v(0, y, 0));
const aimFlat = (input: Input): V => flat(input.aim);

/** Soma Energia Cinética (0 a 100). */
function s_addKinetic(c: Combatant, n: number) { const st = S(c); st.kinetic = Math.min(100, st.kinetic + n); }

function cancelActions(self: Combatant, s: BastiaoState) {
  s.guard = false; s.swing = null; s.dash = null; s.quake = null; s.ult = null; s.ultSeq = null;
  self.moveLock = false;
}

/** Devolve ao atacante os projéteis teleguiados que chegam na frente durante a janela do Parry. */
function parryProjectiles(self: Combatant, w: World) {
  const f = yawDir(self.yaw);
  const c0 = chest(self);
  for (const p of w.projectiles) {
    if (p.dead || p.data.reflected || !isEnemy(self, p.owner)) continue;
    if (p.tag === "bastiao_shield" || p.tag === "bastiao_ult_shield") continue;
    const to = sub(p.pos, c0);
    if (len(to) > 5 || dot(flat(to), f) < 0.2) continue;
    const attacker = p.owner;
    const speed = Math.max(len(p.vel), 12) * T.parrySpeed;
    p.vel = scale(norm(sub(chest(attacker, 1), p.pos)), speed);
    p.owner = self; p.hit.clear(); p.data.reflected = true; p.life = Math.max(p.life, 3);
    // se o míssil guarda o alvo, o alvo agora é quem atirou
    for (const key of ["target", "targetId", "homingTarget"]) {
      if (key in p.data) p.data[key] = typeof p.data[key] === "string" ? attacker.id : attacker;
    }
    s_addKinetic(self, T.parryEnergy);
    w.fx("bastiao_parry", self, { at: { ...p.pos }, projectile: true });
    w.fx("hitstop", self, { ms: PARRY_HITSTOP_MS });
  }
}

function throwShield(self: Combatant, s: BastiaoState, input: Input, w: World) {
  const origin = add(chest(self, 1.3), scale(flat(input.aim), 0.8));
  // mira magnética: o alvo mais perto da mira (até ~12°) ganha a trajetória
  let dir = norm(input.aim), best: number = T.qAssist;
  for (const e of w.enemiesOf(self)) {
    const to = sub(chest(e, e.height / 2), origin);
    if (len(to) > 35) continue;
    const ang = Math.acos(Math.min(1, Math.max(-1, dot(norm(to), norm(input.aim)))));
    if (ang < best) { best = ang; dir = norm(to); }
  }
  s.thrown = true;
  s.proj = w.spawnProjectile({
    owner: self, tag: "bastiao_shield", pos: origin, vel: scale(dir, T.qSpeed), radius: T.qRadius, life: 6,
    data: { hits: 0, returning: false, out: 0, max: S(self).eternalUntil > w.time ? T.qMaxEternal : T.qMaxTargets },
    onUpdate(p, dt, ww) {
      const o = p.owner;
      if (!o.alive) { p.dead = true; return; }
      if (!p.data.returning) {
        p.data.out = (p.data.out as number) + dt;
        if ((p.data.out as number) > T.qOut) p.data.returning = true;
      }
      if (p.data.returning) {
        const to = sub(chest(o, 1.2), p.pos);
        if (len(to) < 1.1) { p.dead = true; ww.fx("bastiao_catch", o, { at: { ...p.pos } }); return; }
        p.vel = scale(norm(to), T.qSpeed * 1.15);
      }
    },
    onHit(t, p, ww) {
      const o = p.owner;
      if (p.data.returning) {
        // quem o escudo não pegou na ida ainda leva um golpe menor na volta: errar a mira não é mais desperdício total
        ww.damage(t, T.qReturnDamage, o, { tag: "Qback", knockback: v(0, 0, 0), from: p.pos });
        ww.fx("bastiao_bounce", o, { at: chest(t, t.height / 2), air: false });
        return false;
      }
      const airborne = !t.grounded || t.pos.y > 0.4;
      const dirH = flat(p.vel);
      const dmg = (p.data.hits as number) === 0 ? T.qDamage : T.qBounceDamage;
      ww.damage(t, dmg, o, { tag: "Q", knockback: v(dirH.x * 3, airborne ? -8 : 0, dirH.z * 3), from: p.pos });
      if (airborne) ww.applyStatus(t, "flightLock", T.qLock);
      p.data.hits = (p.data.hits as number) + 1;
      ww.fx("bastiao_bounce", o, { at: chest(t, t.height / 2), air: airborne });
      let next: Combatant | null = null, nd: number = T.qBounceRange;
      if ((p.data.hits as number) < (p.data.max as number)) {
        for (const e of ww.enemiesOf(o)) {
          if (p.hit.has(e.id)) continue;
          const d = dist(e.pos, t.pos);
          if (d < nd) { nd = d; next = e; }
        }
      }
      if (next) p.vel = scale(norm(sub(chest(next, next.height / 2), p.pos)), T.qSpeed * 1.1);
      else p.data.returning = true;
      return false;
    },
  });
  w.fx("bastiao_throw", self, { id: s.proj.id });
}

function swingHit(self: Combatant, step: number, w: World) {
  const dir = yawDir(self.yaw);
  const targets = w.inCone(self, self.pos, dir, T.swingRange, T.swingHalf);
  for (const t of targets) {
    const kb = scale(dir, 3);
    w.damage(t, T.swingDamage[step], self, { tag: step === 2 ? "basic2" : "basic", knockback: v(kb.x * (step === 2 ? 1.8 : 1), 0.5, kb.z * (step === 2 ? 1.8 : 1)), from: self.pos });
  }
  w.fx("bastiao_swing_hit", self, { step, n: targets.length, at: { ...self.pos }, yaw: self.yaw, range: T.swingRange });
  if (step === 2 && S(self).kinetic >= 99.9) kineticWave(self, w);
}

/** Impacto do Golpe Sísmico: onda circular que machuca, joga para o alto e apaga projéteis inimigos. */
function quakeImpact(self: Combatant, w: World) {
  let n = 0;
  for (const t of w.inCircle(self, self.pos, T.quakeRadius)) {
    const away = norm(flat(sub(t.pos, self.pos)));
    if (w.damage(t, T.quakeDamage, self, { tag: "V", knockback: v(away.x * T.quakeKnock, T.quakeUp, away.z * T.quakeKnock), from: self.pos }) > 0) { n++; w.applyStatus(t, "stun", T.quakeStun, 1); }
  }
  for (const p of w.projectiles) {
    if (p.dead || !isEnemy(self, p.owner) || p.tag === "bastiao_shield") continue;
    if (dist(p.pos, self.pos) <= T.quakeRadius) { p.dead = true; w.fx("bastiao_block", self, { at: { ...p.pos } }); }
  }
  w.fx("bastiao_slam", self, { at: { ...self.pos }, yaw: self.yaw, range: T.quakeRadius, n });
  w.fx("hitstop", self, { ms: HITSTOP_MS / 2 });
}

/** Onda da Absorção de Vibranium: com a Energia Cinética cheia, o 3º golpe do combo explode em volta (90 de dano em 6 m). */
function kineticWave(self: Combatant, w: World) {
  const s = S(self);
  let n = 0;
  for (const t of w.inCircle(self, self.pos, T.waveRange)) {
    const away = norm(flat(sub(t.pos, self.pos)));
    if (w.damage(t, T.waveDamage, self, { tag: "wave", knockback: v(away.x * T.waveKnock, 3, away.z * T.waveKnock), from: self.pos }) > 0) n++;
  }
  w.fx("bastiao_discharge", self, { at: { ...self.pos }, yaw: self.yaw, range: T.waveRange, k: 1, n, circle: true });
  s.kinetic = 0;
}

/** Fração de rachadura (0 inteira, 3 quase quebrando) para a integridade atual. */
function stageOf(wall: number): number {
  const f = wall / T.wallMax;
  return f > T.wallStages[0] ? 0 : f > T.wallStages[1] ? 1 : f > T.wallStages[2] ? 2 : 3;
}

/** Liberdade Inabalável, fase a fase: prepara (0,5 s), investe 16 m sem poder ser parado, bate no chão e abre o Escudo Eterno. */
function runUlt(self: Combatant, s: BastiaoState, w: World) {
  const u = s.ultSeq!;
  self.moveLock = true;
  const gravity = () => { if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0; };
  if (u.phase === "prep") {
    self.vel.x = 0; self.vel.z = 0; gravity();
    if (w.time >= u.go) {
      u.phase = "charge"; u.until = w.time + T.ultChargeTime;
      w.applyStatus(self, "unstoppable", T.ultChargeTime + 0.05);
      w.fx("bastiao_dash", self, { dir: u.dir, y: 0 });
    }
    return;
  }
  if (u.phase === "charge") {
    const sp = T.ultCharge / T.ultChargeTime;
    self.vel.x = u.dir.x * sp; self.vel.z = u.dir.z * sp; gravity();
    // o escudo à frente barra projéteis e empurra quem estiver no caminho (cada um apanha uma vez)
    const probe = add(add(self.pos, v(0, 1.1, 0)), scale(u.dir, 1.2));
    for (const p of w.projectiles) {
      if (p.dead || !isEnemy(self, p.owner) || p.tag === "bastiao_shield") continue;
      if (dist(p.pos, probe) <= 1.8) { p.dead = true; w.fx("bastiao_block", self, { at: { ...p.pos } }); }
    }
    for (const t of w.inCircle(self, add(self.pos, scale(u.dir, 0.9)), T.ultProbe)) {
      if (u.hit.includes(t.id)) continue;
      u.hit.push(t.id);
      w.damage(t, T.ultPush, self, { tag: "R-charge", knockback: v(u.dir.x * T.ultPushKnock, 3, u.dir.z * T.ultPushKnock), from: self.pos });
      w.fx("bastiao_dashhit", self, { at: chest(t, 1), air: false });
    }
    if (w.time >= u.until) {
      u.phase = "slam"; u.slamAt = w.time + T.ultSlamDelay; u.until = w.time + T.ultSlamEnd;
      self.vel.x = u.dir.x * 6; self.vel.z = u.dir.z * 6;
      w.fx("bastiao_quake", self, { at: { ...self.pos }, delay: T.ultSlamDelay });
    }
    return;
  }
  // pancada final
  self.vel.x *= 0.8; self.vel.z *= 0.8; gravity();
  if (!u.slamDone && w.time >= u.slamAt) {
    u.slamDone = true; self.vel.x = 0; self.vel.z = 0;
    let n = 0;
    for (const t of w.inCircle(self, self.pos, T.ultSlamRadius)) {
      const away = norm(flat(sub(t.pos, self.pos)));
      if (w.damage(t, T.ultSlamDamage, self, { tag: "R", knockback: v(away.x * 4, T.ultSlamUp, away.z * 4), from: self.pos }) > 0) { n++; w.applyStatus(t, "stun", T.ultSlamStun, 1); }
    }
    for (const p of w.projectiles) if (!p.dead && isEnemy(self, p.owner) && p.tag !== "bastiao_shield" && dist(p.pos, self.pos) <= T.ultSlamRadius) p.dead = true;
    w.fx("bastiao_slam", self, { at: { ...self.pos }, yaw: self.yaw, range: T.ultSlamRadius, n });
    w.fx("hitstop", self, { ms: HITSTOP_MS });
    // Escudo Eterno: a Muralha não quebra por 8 s, vida extra, e os aliados por perto avançam mais rápido e apanham menos
    s.eternalUntil = w.time + T.eternalSeconds; s.wall = T.wallMax; s.brokenUntil = 0;
    w.applyStatus(self, "tempHp", T.eternalSeconds, w.statusValue(self, "tempHp", 0) + T.eternalBonus);
    for (const a of w.alliesOf(self)) {
      if (dist(a.pos, self.pos) > T.eternalRadius) continue;
      w.applyStatus(a, "haste", T.eternalSeconds, T.eternalHaste);
      w.applyStatus(a, "dmgReduce", T.eternalSeconds, T.eternalReduce);
    }
    w.fx("bastiao_cry", self, { radius: T.eternalRadius, seconds: T.eternalSeconds });
    w.fx("bastiao_eternal", self, { seconds: T.eternalSeconds });
    s.ult = { t0: w.time, until: w.time + T.ultPose };
  }
  if (w.time >= u.until) { s.ultSeq = null; self.moveLock = false; }
}

export const BASTIAO_KIT: HeroKit = {
  id: "bastiao",
  init(self) {
    const st: BastiaoState = {
      guard: false, guardT0: -9, guardEnd: 0, guardLeft: 0, combo: 0, comboT: -9,
      swing: null, dash: null, quake: null, ult: null, kinetic: 0, slowSeen: null, thrown: false, proj: null, speedMult: BASTIAO.velocidade / BODY.walk,
      wall: T.wallMax, wallStage: 0, wallHitT: -9, brokenUntil: 0, eternalUntil: 0, ultSeq: null,
      shift: newCharges(SHIFT_CHARGES.max, SHIFT_CHARGES.regen, SHIFT_CHARGES.gap),
    };
    Object.assign(self.kit, st);
  },

  update(self, input, w) {
    const s = S(self);
    const base = BASTIAO.velocidade / BODY.walk;
    s.speedMult = base;
    stepCharges(s.shift, w.dt); self.cd.SHIFT = iconCooldown(s.shift, w.time); // o ícone mostra a espera entre duas investidas ou o tempo até a próxima carga
    // `stun` bloqueia tudo; `root` e `slow` não silenciam (só travam o andar na simulação)
    if (w.hasStatus(self, "stun")) { cancelActions(self, s); s.guardLeft = 0; if (s.proj?.dead) { s.proj = null; s.thrown = false; } return; }
    if (s.thrown && (!s.proj || s.proj.dead)) { s.thrown = false; s.proj = null; }
    const ah = Math.hypot(input.aim.x, input.aim.z);
    if (ah > 0.01 && !s.dash && !s.ult && !s.ultSeq) self.yaw = yawOf(input.aim);

    // --- Muralha: volta depois dos 6 s, regenera sem apanhar e fica inteira no Escudo Eterno ---
    const eternal = w.time < s.eternalUntil;
    if (s.brokenUntil && w.time >= s.brokenUntil) { s.brokenUntil = 0; s.wall = T.wallMax * T.wallBack; s.wallHitT = w.time; w.fx("bastiao_wall_back", self, {}); }
    if (eternal) s.wall = T.wallMax;
    else if (!s.brokenUntil && s.wall < T.wallMax && w.time - s.wallHitT >= T.wallRegenDelay) s.wall = Math.min(T.wallMax, s.wall + T.wallRegen * w.dt);
    s.wallStage = s.brokenUntil ? 3 : stageOf(s.wall);
    if (s.eternalUntil && !eternal) s.eternalUntil = 0;

    // --- Liberdade Inabalável em andamento ---
    if (s.ultSeq) { runUlt(self, s, w); return; }

    // --- investida em andamento ---
    if (s.dash) {
      const d = s.dash;
      // antecipação: agacha e firma o escudo (parado) antes de arrancar; depois ganha velocidade em ~0,2 s, como alguém pesado
      const sp = w.time < d.go ? 0 : T.dashSpeed * Math.min(1, 0.35 + 0.65 * ((w.time - d.go) / T.dashRamp));
      const flatK = Math.sqrt(Math.max(0, 1 - d.y * d.y));
      self.vel.x = d.dir.x * sp * flatK; self.vel.z = d.dir.z * sp * flatK;
      // a investida segue a mira em 3D: para cima contra voadores, ou descendo; rente ao chão vale a gravidade normal
      if (w.time >= d.go && (d.y > 0.05 || (d.y < -0.05 && !self.grounded))) { self.vel.y = sp * d.y; if (d.y > 0.05) self.grounded = false; }
      else if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0;
      if (w.time < d.go) return;
      // o escudo à frente barra projéteis que chegam de frente
      const probe = add(add(self.pos, v(0, 1.1, 0)), scale(norm(v(d.dir.x * flatK, d.y, d.dir.z * flatK)), 1.2));
      for (const p of w.projectiles) {
        if (p.dead || !isEnemy(self, p.owner) || p.tag === "bastiao_shield" || p.tag === "bastiao_ult_shield") continue;
        if (dist(p.pos, probe) <= 1.8) { p.dead = true; w.fx("bastiao_block", self, { at: { ...p.pos } }); }
      }
      // atravessa: cada inimigo no caminho leva o golpe uma vez e a corrida segue
      const reach = add(self.pos, scale(d.dir, 0.9));
      for (const t of w.inCircle(self, reach, T.dashProbe + (d.y > 0.2 ? 0.8 : 0))) {
        if (d.hit.includes(t.id)) continue;
        d.hit.push(t.id);
        const side = v(-d.dir.z, 0, d.dir.x), sgn = dot(flat(sub(t.pos, self.pos)), side) >= 0 ? 1 : -1;
        const airborne = !t.grounded || t.pos.y > 0.4;
        w.damage(t, T.dashDamage, self, { tag: "SHIFT", knockback: v(d.dir.x * T.dashKnock + side.x * sgn * 4, airborne ? -14 : 3, d.dir.z * T.dashKnock + side.z * sgn * 4), from: self.pos });
        if (airborne) w.applyStatus(t, "flightLock", T.dashDown); // queda forçada: o voador não consegue voltar ao ar
        w.fx("bastiao_dashhit", self, { at: chest(t, 1), air: airborne });
      }
      if (w.time >= d.until) { s.dash = null; self.moveLock = false; self.vel.x = d.dir.x * 9; self.vel.z = d.dir.z * 9; if (self.vel.y > 4) self.vel.y = 4; } // derrapa ao parar
      return;
    }

    // --- Golpe Sísmico: salto curto e pancada; o corpo fica parado no ar até a onda sair ---
    if (s.quake) {
      const q = s.quake;
      // moveLock desliga a gravidade do mundo: ela é nossa durante o salto
      if (!self.grounded) self.vel.y -= GRAVITY * w.dt;
      // sobe até o ápice (~3,8 m), desce e bate o escudo ao tocar o chão (com tempo limite, para nunca travar no ar)
      if (!q.dive && w.time >= q.hitAt) { q.dive = true; self.vel.x = 0; self.vel.z = 0; if (!self.grounded) self.vel.y = Math.min(self.vel.y, 0) - T.quakeDive; }
      if (q.dive && !q.done && (self.grounded || w.time >= q.hitAt + 0.9)) { q.done = true; self.vel.x = 0; self.vel.z = 0; quakeImpact(self, w); }
      if (w.time >= q.t0 + T.quakeEnd) { s.quake = null; self.moveLock = false; }
      else return;
    }
    if (s.ult && w.time >= s.ult.until) s.ult = null;

    // guarda: segurar mantém; soltar encerra depois do mínimo
    if (s.guard) {
      self.kit.speedMult = base * T.guardSpeed;
      s.guardLeft = s.wall;
      // lentidão que chega com a guarda erguida vale metade (uma vez por efeito)
      const sl = self.status.slow;
      if (sl && sl !== s.slowSeen && w.hasStatus(self, "slow")) { sl.value *= T.guardCc; s.slowSeen = sl; }
      const released = !input.held.RMB && w.time - s.guardT0 >= T.guardMin;
      if (released) { s.guard = false; s.guardLeft = 0; self.cd.RMB = cdOf("RMB"); }
      else if (w.time - s.guardT0 <= T.parryWindow) parryProjectiles(self, w);
    }

    // --- Ultimate: Liberdade Inabalável (não depende de ter alvo: a carga é sempre gasta) ---
    if (input.pressed.R && self.ult >= 100 && !s.thrown) {
      self.ult = 0; s.guard = false; s.swing = null;
      const fl = norm(aimFlat(input)), dir = Math.hypot(fl.x, fl.z) > 0.01 ? fl : yawDir(self.yaw);
      s.ultSeq = { phase: "prep", go: w.time + T.ultPrep, until: 0, slamAt: 0, slamDone: false, dir, hit: [] };
      self.moveLock = true; self.yaw = yawOf(dir); self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      w.fx("bastiao_ult_start", self, { dir });
      return;
    }
    // --- Investida de Escudo ---
    if (input.pressed.SHIFT && canSpend(s.shift, w.time)) {
      spendCharge(s.shift, w.time); self.cd.SHIFT = iconCooldown(s.shift, w.time); s.guard = false; s.swing = null;
      const aim = norm(input.aim);
      const fl = norm(aimFlat(input)), dir = Math.hypot(fl.x, fl.z) > 0.01 ? fl : yawDir(self.yaw);
      const y = Math.max(T.dashMaxDown, Math.min(T.dashMaxUp, aim.y));
      s.dash = { t0: w.time, until: w.time + T.dashWind + T.dashTime, dir, y, go: w.time + T.dashWind, hit: [] };
      self.moveLock = true; self.yaw = yawOf(dir);
      self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      w.fx("bastiao_dash", self, { dir, y });
      return;
    }
    // --- Golpe Sísmico de Escudo ---
    if (input.pressed.V && self.cd.V <= 0 && !s.thrown) {
      self.cd.V = cdOf("V"); s.guard = false; s.swing = null;
      s.quake = { t0: w.time, hitAt: w.time + T.quakeDelay, dive: false, done: false };
      self.moveLock = true; self.vel = v(0, T.quakeLeap, 0); self.grounded = false;
      w.fx("bastiao_quake", self, { at: { ...self.pos }, delay: T.quakeDelay, jump: true });
      return;
    }
    // --- Arremesso de Escudo ---
    if (input.pressed.Q && self.cd.Q <= 0 && !s.thrown && !s.brokenUntil) {
      self.cd.Q = eternal ? 0 : cdOf("Q"); s.guard = false; s.swing = null;
      throwShield(self, s, input, w);
    }
    // --- Grito de Liderança ---
    if (input.pressed.E && self.cd.E <= 0) {
      self.cd.E = cdOf("E");
      for (const t of [self, ...w.alliesOf(self).filter((a) => dist(a.pos, self.pos) <= T.cryRadius)]) {
        w.applyStatus(t, "haste", T.crySeconds, T.cryHaste);
        w.applyStatus(t, "tempHp", T.crySeconds, T.cryShield);
      }
      w.fx("bastiao_cry", self, { radius: T.cryRadius, seconds: T.crySeconds });
    }
    // --- Guarda de Vibranium (botão direito) ---
    if (input.pressed.RMB && self.cd.RMB <= 0 && !s.guard && !s.thrown && !s.brokenUntil) {
      s.guard = true; s.guardT0 = w.time; s.guardEnd = Infinity; s.swing = null;
      self.kit.speedMult = base * T.guardSpeed;
      w.fx("bastiao_guard", self, { seed: w.rng() });
    }
    // --- Socos e Escudo ---
    if (s.swing) {
      const sw = s.swing; const el = w.time - sw.t0;
      if (!sw.done && el >= T.swingHit) { sw.done = true; swingHit(self, sw.step, w); }
      if (el >= T.swingDur[sw.step]) s.swing = null;
    } else if (input.lmb && !s.guard) {
      const step = w.time - s.comboT < T.comboReset ? (s.combo + 1) % 3 : 0;
      s.combo = step; s.comboT = w.time;
      s.swing = { t0: w.time, step, done: false };
      w.fx("bastiao_swing", self, { step });
    }
  },

  mitigate(self, amount, source, w, opts: DamageOpts) {
    const s = S(self);
    if (source === self) return amount;
    if (!s.guard) return amount;
    const from = opts.from ?? source.pos;
    const to = flat(sub(from, self.pos));
    const frontal = Math.hypot(from.x - self.pos.x, from.z - self.pos.z) < 0.01 || dot(to, yawDir(self.yaw)) >= T.frontCos;
    if (!frontal) return amount;
    if (w.time - s.guardT0 <= T.parryWindow) {
      // Parry Perfeito: o golpe volta ao atacante e uma onda de choque o afasta
      const away = flat(sub(source.pos, self.pos));
      w.damage(source, amount * T.parryReflect, self, { tag: "parry", pierce: true, knockback: v(away.x * 6, 1.5, away.z * 6) });
      s_addKinetic(self, T.parryEnergy);
      w.fx("hitstop", self, { ms: PARRY_HITSTOP_MS });
      w.fx("bastiao_parry", self, { at: add(self.pos, add(v(0, 1.2, 0), scale(yawDir(self.yaw), 1))), projectile: false });
      return 0;
    }
    const eternal = w.time < s.eternalUntil;
    let left = amount * (opts.ranged ? T.wallProj : T.wallArea);
    let blocked = amount - left;
    let quebrou = false;
    if (!eternal) {
      if (blocked >= s.wall) { left += blocked - s.wall; blocked = s.wall; s.wall = 0; quebrou = true; } else s.wall -= blocked;
    }
    s.wallHitT = w.time;
    s_addKinetic(self, blocked * T.kineticPerBlocked);
    const at = add(self.pos, add(v(0, 1.2, 0), scale(yawDir(self.yaw), 0.8)));
    w.fx("bastiao_block", self, { at });
    const stage = quebrou ? 3 : stageOf(s.wall);
    if (stage > s.wallStage) w.fx("bastiao_crack", self, { at, stage });
    s.wallStage = stage;
    if (quebrou) {
      s.guard = false; s.guardLeft = 0; s.swing = null; s.brokenUntil = w.time + T.wallBreakLock;
      w.applyStatus(self, "stun", T.wallBreakStun);
      w.fx("bastiao_shatter", self, { at });
      w.fx("hitstop", self, { ms: HITSTOP_MS });
    }
    if (opts.knockback) opts.knockback = scale(opts.knockback, T.guardCc); // a guarda também segura metade do empurrão
    return left;
  },

  onHit(self, _target, _amount, w, opts) {
    // a escudada final do combo trava um instante (metade do hitstop da Ultimate)
    if (opts.tag === "basic2") w.fx("hitstop", self, { ms: HITSTOP_MS / 2 });
  },

  // bônus de recarga de fora (Treino, coleta, abates, Sobrecarga) chegam às cargas da investida
  cutCd(self, key, seconds) {
    if (key !== "SHIFT") return;
    const s = S(self); cutRecharge(s.shift, seconds); self.cd.SHIFT = s.shift.n > 0 ? 0 : s.shift.t;
  },
  refillCd(self) { fillCharges(S(self).shift); self.cd.SHIFT = 0; },

  guarding(self) { return S(self).guard; },

  fov(self) {
    const s = S(self);
    if (s.dash) return FOV.base + (FOV.dash - FOV.base) * 0.5;
    return FOV.base;
  },

  hud(self) {
    const s = S(self);
    return { charges: [{ key: "SHIFT", n: s.shift.n, max: s.shift.max, t: s.shift.t }], resources: [
      { label: "Muralha", value: s.brokenUntil ? 0 : s.wall, max: T.wallMax },
      { label: "Escudo", value: s.thrown ? 0 : 1, max: 1 },
      { label: "Energia cinética", value: s.kinetic, max: 100 },
    ] };
  },
};

export const createBastiaoVisual: VisualFactory = createBastiaoVisualImpl;
