import { BODY, FOV, GRAVITY, HITSTOP_MS } from "../core/constants.ts";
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
  basico: { nome: "Varredura de Escudo", dano: 48, texto: "Giro amplo com o escudo: onda cinética em arco de 120° e 5,5 m, que acerta todos à frente." },
  danoIndice: 3,
  passiva: {
    nome: "Defesa Inabalável",
    texto: "Segurar a guarda (botão direito) reduz o dano frontal. Ativar a guarda até 0,25 s antes de um golpe faz o Parry Perfeito: devolve o projétil teleguiado ao atacante com o dobro da velocidade e uma onda de choque azul e branca.",
  },
  habilidades: [
    { key: "Q", nome: "Arremesso de Escudo", texto: "Lança o escudo girando, com rastro tricolor e mira magnética, ricocheteando em até 3 alvos. Se errar, o escudo ainda acerta quem estiver no caminho de volta. Em alvo no ar, derruba por 1,5 s.", recarga: 5, numeros: "65 de dano, ricocheteia em até 3 alvos; na volta acerta quem não foi atingido (40)" },
    { key: "RMB", nome: "Guarda de Vibranium", texto: "Segure o botão direito para erguer o escudo (até 3,5 s). Nos primeiros 0,25 s vale como Parry Perfeito. A recarga começa quando a guarda cai.", recarga: 5, numeros: "-70% de dano frontal" },
    { key: "E", nome: "Grito de Liderança", texto: "Um brado que acelera e protege: você e os aliados próximos ganham velocidade e vida extra azul.", recarga: 9, numeros: "+25% de velocidade e +65 de escudo por 3,5 s" },
    { key: "SHIFT", nome: "Investida de Escudo", texto: "Avança com o escudo à frente, atropela e empurra o primeiro inimigo atingido.", recarga: 5, numeros: "50 de dano + empurrão forte" },
    { key: "V", nome: "Impacto Sísmico", texto: "Bate o escudo no chão e abre um cone frontal de energia que levanta os inimigos.", recarga: 8, numeros: "55 de dano + levanta inimigos" },
    { key: "R", nome: "Onda de Choque Vibranium", texto: "Salta e golpeia o solo com força máxima: anel de choque azul e branco de longo alcance.", recarga: 0, numeros: "150 de dano em cone largo + atordoa por 1,8 s" },
  ],
  dica: "Guarda no tempo certo vale mais que dano: o Parry Perfeito devolve o golpe e abre espaço.",
  contraJogo: {
    vantagem: "Tanque, parry e ricochete",
    desvantagem: "Não voa e o ataque básico tem alcance curto",
    regras: [
      "É o maior contra-jogo de quem atira de longe: o parry devolve o golpe e o escudo derruba voadores.",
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
    cap_suit: { metalness: 0.0, roughness: 0.62, envMap: 0.7 },
    shield: { metalness: 0.9, roughness: 0.28, envMap: 1.3 },
  },
};

// ---- Marco 2: combate (kit determinístico, sem three) e visual (bastiao.vfx.ts). ----

/** Estado privado do Bastião em `self.kit`; a camada visual lê estes campos para posar o corpo e esconder o escudo. */
export interface BastiaoState {
  guard: boolean; guardT0: number; guardEnd: number; guardLeft: number;
  combo: number; comboT: number;
  swing: { t0: number; step: number; done: boolean } | null;
  dash: { t0: number; until: number; dir: V; go: number } | null;
  slam: { t0: number } | null;
  ult: { t0: number } | null;
  /** O escudo está fora da mão (Q). */
  thrown: boolean; proj: Projectile | null;
  speedMult: number;
}

/** Números de balanceamento (fonte: tabela do herói). */
export const BASTIAO_TUNING = {
  guardMax: 3.5, guardMin: 0.3, parryWindow: 0.25, guardReduce: 0.7,
  /** cos(70°): a guarda cobre um arco frontal de 140°. */
  frontCos: 0.34, parryReflect: 0.5, guardSpeed: 0.55,
  swingDur: [0.45, 0.45, 0.45], swingHit: 0.16, swingRange: 5.5, swingHalf: 1.047, comboReset: 0.9,
  cryRadius: 12, cryHaste: 1.25, cryShield: 65, crySeconds: 3.5,
  qDamage: 65, qReturnDamage: 40, qSpeed: 30, qOut: 1.1, qBounceRange: 12, qMaxTargets: 3, qLock: 1.5, qAssist: 0.42, qRadius: 0.65,
  dashSpeed: 24, dashTime: 0.4, dashWind: 0.15, dashRamp: 0.22, dashDamage: 50, dashKnock: 16,
  slamDamage: 55, slamRange: 7.5, slamHalf: 0.6, slamLift: 9, slamHop: 5.5,
  ultDamage: 240, ultRange: 16, ultHalf: 1.3, ultStun: 2.4, ultLeap: 9,
} as const;
const T = BASTIAO_TUNING;
const D = BASTIAO.habilidades;
const cdOf = (k: string) => D.find((h) => h.key === k)!.recarga;

const S = (c: Combatant) => c.kit as unknown as BastiaoState;
const isEnemy = (a: Combatant, b: Combatant) => a !== b && (a.team === "solo" || b.team === "solo" || a.team !== b.team);
const chest = (c: Combatant, y = 1.2): V => add(c.pos, v(0, y, 0));
const aimFlat = (input: Input): V => flat(input.aim);

function cancelActions(self: Combatant, s: BastiaoState) {
  s.guard = false; s.swing = null; s.dash = null; s.slam = null; s.ult = null;
  self.moveLock = false;
}

/** Devolve ao atacante os projéteis teleguiados que chegam na frente durante a janela do Parry. */
function parryProjectiles(self: Combatant, w: World) {
  const f = yawDir(self.yaw);
  const c0 = chest(self);
  for (const p of w.projectiles) {
    if (p.dead || p.data.reflected || !isEnemy(self, p.owner)) continue;
    if (!p.data.homing && !/missile|homing/i.test(p.tag)) continue;
    const to = sub(p.pos, c0);
    if (len(to) > 4.5 || dot(flat(to), f) < 0.2) continue;
    const attacker = p.owner;
    const speed = Math.max(len(p.vel), 12) * 2;
    p.vel = scale(norm(sub(chest(attacker, 1), p.pos)), speed);
    p.owner = self; p.hit.clear(); p.data.reflected = true; p.life = Math.max(p.life, 3);
    // se o míssil guarda o alvo, o alvo agora é quem atirou
    for (const key of ["target", "targetId", "homingTarget"]) {
      if (key in p.data) p.data[key] = typeof p.data[key] === "string" ? attacker.id : attacker;
    }
    w.fx("bastiao_parry", self, { at: { ...p.pos }, projectile: true });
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
    data: { hits: 0, returning: false, out: 0 },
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
      ww.damage(t, T.qDamage, o, { tag: "Q", knockback: v(dirH.x * 3, airborne ? -8 : 0, dirH.z * 3), from: p.pos });
      if (airborne) ww.applyStatus(t, "flightLock", T.qLock);
      p.data.hits = (p.data.hits as number) + 1;
      ww.fx("bastiao_bounce", o, { at: chest(t, t.height / 2), air: airborne });
      let next: Combatant | null = null, nd: number = T.qBounceRange;
      if ((p.data.hits as number) < T.qMaxTargets) {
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
    w.damage(t, BASTIAO.basico.dano, self, { tag: step === 2 ? "basic2" : "basic", knockback: v(kb.x, 0.5, kb.z), from: self.pos });
  }
  w.fx("bastiao_swing_hit", self, { step, n: targets.length, at: { ...self.pos }, yaw: self.yaw, range: T.swingRange });
}

function slamImpact(self: Combatant, s: BastiaoState, w: World) {
  const dir = yawDir(self.yaw);
  for (const t of w.inCone(self, self.pos, dir, T.slamRange, T.slamHalf)) {
    const away = flat(sub(t.pos, self.pos));
    w.damage(t, T.slamDamage, self, { tag: "V", knockback: v(away.x * 3, T.slamLift, away.z * 3), from: self.pos });
    w.applyStatus(t, "lifted", 0.9, 1);
  }
  w.fx("bastiao_slam", self, { at: { ...self.pos }, yaw: self.yaw, range: T.slamRange, half: T.slamHalf });
  s.slam = null;
}

function ultImpact(self: Combatant, s: BastiaoState, w: World) {
  const dir = yawDir(self.yaw);
  let n = 0;
  for (const t of w.inCone(self, self.pos, dir, T.ultRange, T.ultHalf)) {
    const away = flat(sub(t.pos, self.pos));
    const got = w.damage(t, T.ultDamage, self, { tag: "R", knockback: v(away.x * 9, 4, away.z * 9), from: self.pos });
    w.applyStatus(t, "stun", T.ultStun, 1);
    if (got > 0) n++;
  }
  w.fx("bastiao_ult", self, { at: { ...self.pos }, yaw: self.yaw, range: T.ultRange, half: T.ultHalf, hits: n });
  w.fx("hitstop", self, { ms: HITSTOP_MS });
  s.ult = null; self.moveLock = false; self.vel.x = 0; self.vel.z = 0;
}

export const BASTIAO_KIT: HeroKit = {
  id: "bastiao",
  init(self) {
    const st: BastiaoState = {
      guard: false, guardT0: -9, guardEnd: 0, guardLeft: 0, combo: 0, comboT: -9,
      swing: null, dash: null, slam: null, ult: null, thrown: false, proj: null, speedMult: BASTIAO.velocidade / BODY.walk,
    };
    Object.assign(self.kit, st);
  },

  update(self, input, w) {
    const s = S(self);
    const base = BASTIAO.velocidade / BODY.walk;
    s.speedMult = base;
    // `stun` bloqueia tudo; `root` e `slow` não silenciam (só travam o andar na simulação)
    if (w.hasStatus(self, "stun")) { cancelActions(self, s); s.guardLeft = 0; if (s.proj?.dead) { s.proj = null; s.thrown = false; } return; }
    if (s.thrown && (!s.proj || s.proj.dead)) { s.thrown = false; s.proj = null; }
    const ah = Math.hypot(input.aim.x, input.aim.z);
    if (ah > 0.01 && !s.dash && !s.ult) self.yaw = yawOf(input.aim);

    // --- investida em andamento ---
    if (s.dash) {
      const d = s.dash;
      // antecipação: agacha e firma o escudo (parado) antes de arrancar; depois ganha velocidade em ~0,2 s, como alguém pesado
      const sp = w.time < d.go ? 0 : T.dashSpeed * Math.min(1, 0.35 + 0.65 * ((w.time - d.go) / T.dashRamp));
      self.vel.x = d.dir.x * sp; self.vel.z = d.dir.z * sp;
      if (!self.grounded) self.vel.y -= GRAVITY * w.dt; else self.vel.y = 0;
      if (w.time < d.go) return;
      const probe = add(self.pos, scale(d.dir, 0.9));
      const hits = w.inCircle(self, probe, 0.9).sort((a, b) => dist(a.pos, self.pos) - dist(b.pos, self.pos));
      if (hits.length) {
        const t = hits[0];
        w.damage(t, T.dashDamage, self, { tag: "SHIFT", knockback: v(d.dir.x * T.dashKnock, 3, d.dir.z * T.dashKnock), from: self.pos });
        w.fx("bastiao_dashhit", self, { at: chest(t, 1) });
        s.dash = null; self.moveLock = false; self.vel.x *= 0.15; self.vel.z *= 0.15;
      } else if (w.time >= d.until) {
        s.dash = null; self.moveLock = false; self.vel.x = d.dir.x * 9; self.vel.z = d.dir.z * 9; // derrapa ao parar
      }
      return;
    }

    // --- salto da Ultimate ---
    if (s.ult) {
      self.vel.y -= GRAVITY * w.dt;
      const el = w.time - s.ult.t0;
      if ((el > 0.2 && self.grounded) || el > 1.4) ultImpact(self, s, w);
      return;
    }

    // --- Impacto Sísmico: pulinho e pancada no chão ---
    if (s.slam) {
      const el = w.time - s.slam.t0;
      if ((el >= 0.25 && self.grounded) || el >= 0.7) slamImpact(self, s, w);
      return;
    }

    // guarda: segurar mantém; soltar encerra depois do mínimo
    if (s.guard) {
      self.kit.speedMult = base * T.guardSpeed;
      s.guardLeft = Math.max(0, s.guardEnd - w.time);
      if (w.time >= s.guardEnd || (!input.held.RMB && w.time - s.guardT0 >= T.guardMin)) { s.guard = false; s.guardLeft = 0; self.cd.RMB = cdOf("RMB"); }
      else if (w.time - s.guardT0 <= T.parryWindow) parryProjectiles(self, w);
    }

    // --- Ultimate ---
    if (input.pressed.R && self.ult >= 100) {
      self.ult = 0; s.guard = false; s.swing = null;
      const dir = aimFlat(input);
      s.ult = { t0: w.time }; self.moveLock = true; self.grounded = false;
      self.vel = v(dir.x * 5, T.ultLeap, dir.z * 5);
      w.fx("bastiao_ult_start", self, { dir });
      return;
    }
    // --- Investida de Escudo ---
    if (input.pressed.SHIFT && self.cd.SHIFT <= 0) {
      self.cd.SHIFT = cdOf("SHIFT"); s.guard = false; s.swing = null;
      const mv = Math.hypot(input.move.x, input.move.z);
      const dir = mv > 0.1 ? norm(v(input.move.x, 0, input.move.z)) : aimFlat(input);
      s.dash = { t0: w.time, until: w.time + T.dashWind + T.dashTime, dir, go: w.time + T.dashWind };
      self.moveLock = true; self.yaw = yawOf(dir);
      self.vel = v(0, self.grounded ? 0 : self.vel.y * 0.2, 0);
      w.fx("bastiao_dash", self, { dir });
      return;
    }
    // --- Impacto Sísmico ---
    if (input.pressed.V && self.cd.V <= 0) {
      self.cd.V = cdOf("V"); s.guard = false; s.swing = null;
      s.slam = { t0: w.time };
      if (self.grounded) { self.vel.y = T.slamHop; self.grounded = false; }
      w.fx("bastiao_slam_start", self, {});
      return;
    }
    // --- Arremesso de Escudo ---
    if (input.pressed.Q && self.cd.Q <= 0 && !s.thrown) {
      self.cd.Q = cdOf("Q"); s.guard = false; s.swing = null;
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
    if (input.pressed.RMB && self.cd.RMB <= 0 && !s.guard && !s.thrown) {
      s.guard = true; s.guardT0 = w.time; s.guardEnd = w.time + T.guardMax; s.swing = null;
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
    if (!s.guard || source === self) return amount;
    const from = opts.from ?? source.pos;
    const to = flat(sub(from, self.pos));
    const frontal = Math.hypot(from.x - self.pos.x, from.z - self.pos.z) < 0.01 || dot(to, yawDir(self.yaw)) >= T.frontCos;
    if (!frontal) return amount;
    if (w.time - s.guardT0 <= T.parryWindow) {
      // Parry Perfeito: o golpe volta ao atacante e uma onda de choque o afasta
      const away = flat(sub(source.pos, self.pos));
      w.damage(source, amount * T.parryReflect, self, { tag: "parry", pierce: true, knockback: v(away.x * 6, 1.5, away.z * 6) });
      w.fx("bastiao_parry", self, { at: add(self.pos, add(v(0, 1.2, 0), scale(yawDir(self.yaw), 1))), projectile: false });
      return 0;
    }
    w.fx("bastiao_block", self, { at: add(self.pos, add(v(0, 1.2, 0), scale(yawDir(self.yaw), 0.8))) });
    return amount * (1 - T.guardReduce);
  },

  onHit(self, _target, _amount, w, opts) {
    // a escudada final do combo trava um instante (metade do hitstop da Ultimate)
    if (opts.tag === "basic2") w.fx("hitstop", self, { ms: HITSTOP_MS / 2 });
  },

  guarding(self) { return S(self).guard; },

  fov(self) {
    const s = S(self);
    if (s.dash) return FOV.base + (FOV.dash - FOV.base) * 0.5;
    if (s.ult) return FOV.base + 4;
    return FOV.base;
  },

  hud(self) {
    const s = S(self);
    return { resources: [
      { label: "Guarda", value: s.guard ? s.guardLeft : 0, max: T.guardMax },
      { label: "Escudo", value: s.thrown ? 0 : 1, max: 1 },
    ] };
  },
};

export const createBastiaoVisual: VisualFactory = createBastiaoVisualImpl;
