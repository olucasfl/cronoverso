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
  basico: { nome: "Combo Sentinela", dano: 48, texto: "Combo de 3 golpes de escudo (48, 52 e 64) em arco de 120° e 5,5 m. O terceiro bate o escudo e solta uma onda de ar azul-prateada com leve empurrão." },
  danoIndice: 3,
  passiva: {
    nome: "Absorção de Vibranium e Reflexo Perfeito",
    texto: "Bloquear dano com o escudo carrega a Energia Cinética (até 100%), que brilha azul-violeta na borda. Nos primeiros 0,35 s da guarda, o Reflexo Perfeito devolve projéteis ao atacante com 1,6x de velocidade, com estalo metálico grave e onda de choque.",
  },
  habilidades: [
    { key: "Q", nome: "Arremesso de Escudo Ricochete", texto: "Lança o escudo girando, com rastro tricolor e mira magnética: 70 no primeiro alvo e 48 em cada ricochete (até 3 alvos, 14 m). Em alvo no ar, derruba por 1,5 s. Se errar, ainda acerta quem estiver no caminho de volta.", recarga: 5.5, numeros: "70 de dano, ricochetes de 48 em até 3 alvos" },
    { key: "RMB", nome: "Égide de Vibranium", texto: "Segure o botão direito para erguer o escudo (até 5 s): -80% de dano frontal em arco de 150° e metade do empurrão e da lentidão. Ao soltar com energia cinética acumulada, a Descarga Cinética lança uma onda de choque de 6,5 m.", recarga: 5.5, numeros: "-80% de dano frontal; descarga de 40 a 75 de dano" },
    { key: "E", nome: "Grito de Liderança", texto: "Um brado que acelera e protege: você e os aliados em 12 m ganham velocidade e vida extra azul, e suas recargas andam 1,5 s na hora. Pulso dourado no chão.", recarga: 10, numeros: "+25% de velocidade e +75 de escudo por 4 s" },
    { key: "SHIFT", nome: "Salto de Supersoldado", texto: "Avança 14 m exatamente na direção da mira, inclusive para o alto contra voadores, com o escudo à frente barrando projéteis. Causa 55 de dano e empurra; quem for atingido no ar cai (1,2 s).", recarga: 6, numeros: "55 de dano + empurrão; derruba voador" },
    { key: "V", nome: "Golpe Sísmico de Escudo", texto: "Salta curto e bate o escudo no chão: onda de choque circular de 5,5 m que causa 75 de dano, joga os inimigos para o alto por 0,4 s e destrói projéteis na área.", recarga: 8.5, numeros: "75 de dano em 5,5 m + arremesso" },
    { key: "R", nome: "Justiça de Vibranium", texto: "Arremessa o escudo contra até 3 inimigos que estiverem na sua tela: ele salta de um para o outro em velocidade supersônica, causa dano alto e atordoa cada um por 2,2 s antes de voltar.", recarga: 0, numeros: "185 de dano + atordoa 2,2 s" },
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
  quake: { t0: number; hitAt: number; done: boolean } | null;
  /** Pose do arremesso da Ultimate; o escudo em si é o projétil `proj`. */
  ult: { t0: number; until: number } | null;
  /** O escudo está fora da mão (Q). */
  thrown: boolean; proj: Projectile | null;
  speedMult: number;
}

/** Números de balanceamento (fonte: tabela do herói). */
export const BASTIAO_TUNING = {
  guardMax: 5, guardMin: 0.3, parryWindow: 0.35, guardReduce: 0.8, guardCc: 0.5,
  /** cos(75°): a guarda cobre um arco frontal de 150°. */
  frontCos: 0.259, parryReflect: 0.75, parrySpeed: 1.6, parryEnergy: 25, guardSpeed: 0.55,
  /** Energia Cinética: pontos por ponto de dano barrado; abaixo de `kineticMin` soltar a guarda não descarrega. */
  kineticPerBlocked: 0.9, kineticMin: 15, dischargeRange: 6.5, dischargeHalf: 0.7, dischargeMin: 40, dischargeMax: 75, dischargeKnock: 9,
  swingDur: [0.45, 0.45, 0.45], swingHit: 0.16, swingRange: 5.5, swingHalf: 1.047, comboReset: 0.9, swingDamage: [48, 52, 64],
  cryRadius: 12, cryHaste: 1.25, cryShield: 75, crySeconds: 4, cryRefund: 1.5,
  qDamage: 70, qBounceDamage: 48, qReturnDamage: 40, qSpeed: 30, qOut: 1.1, qBounceRange: 14, qMaxTargets: 3, qLock: 1.5, qAssist: 0.42, qRadius: 0.65,
  dashSpeed: 26, dashTime: 0.55, dashWind: 0.12, dashRamp: 0.18, dashDamage: 55, dashKnock: 12, dashProbe: 1.15, dashDown: 1.2, dashMaxUp: 0.87, dashMaxDown: -0.5,
  quakeRadius: 5.5, quakeDamage: 75, quakeLeap: 7.5, quakeDelay: 0.38, quakeEnd: 0.6, quakeStun: 0.4, quakeUp: 8, quakeKnock: 3,
  /** Ultimate: o escudo salta entre até `ultMax` inimigos à vista (cone de ±`ultCone` rad na horizontal e ±`ultTilt` na vertical). */
  ultDamage: 185, ultStun: 2.2, ultMax: 3, ultRange: 45, ultCone: 0.85, ultTilt: 1.0, ultSpeed: 52, ultPose: 0.55,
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
  s.guard = false; s.swing = null; s.dash = null; s.quake = null; s.ult = null;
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
      const dmg = (p.data.hits as number) === 0 ? T.qDamage : T.qBounceDamage;
      ww.damage(t, dmg, o, { tag: "Q", knockback: v(dirH.x * 3, airborne ? -8 : 0, dirH.z * 3), from: p.pos });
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
    w.damage(t, T.swingDamage[step], self, { tag: step === 2 ? "basic2" : "basic", knockback: v(kb.x * (step === 2 ? 1.8 : 1), 0.5, kb.z * (step === 2 ? 1.8 : 1)), from: self.pos });
  }
  w.fx("bastiao_swing_hit", self, { step, n: targets.length, at: { ...self.pos }, yaw: self.yaw, range: T.swingRange });
}

/** Inimigos que a câmera mostra (cone da mira, com linha de visão), encadeados do mais central ao vizinho mais próximo. */
function ultTargets(self: Combatant, input: Input, w: World): Combatant[] {
  const eye = chest(self, 1.5), aim = norm(input.aim), af = norm(aimFlat(input));
  const seen: { e: Combatant; ang: number }[] = [];
  for (const e of w.enemiesOf(self)) {
    if (!e.alive) continue;
    const at = chest(e, e.height / 2), to = sub(at, eye), d = len(to);
    if (d > T.ultRange || d < 0.5) continue;
    const hz = Math.acos(Math.min(1, Math.max(-1, dot(norm(flat(to)), af))));
    const tilt = Math.acos(Math.min(1, Math.max(-1, dot(norm(to), aim))));
    if (hz > T.ultCone || tilt > T.ultTilt) continue;
    if (w.rayEnd(eye, at).blocked) continue;
    seen.push({ e, ang: tilt });
  }
  seen.sort((a, b) => a.ang - b.ang);
  if (!seen.length) return [];
  const out = [seen.shift()!.e];
  while (out.length < T.ultMax && seen.length) {
    const from = chest(out[out.length - 1], out[out.length - 1].height / 2);
    let bi = -1, bd = Infinity;
    seen.forEach((c, i) => { const d = dist(from, chest(c.e, c.e.height / 2)); if (d < bd && !w.rayEnd(from, chest(c.e, c.e.height / 2)).blocked) { bd = d; bi = i; } });
    if (bi < 0) break;
    out.push(seen.splice(bi, 1)[0].e);
  }
  return out;
}

/** Justiça de Vibranium: o escudo voa de alvo em alvo (dano alto + stun) e volta para a mão. */
function throwUltShield(self: Combatant, s: BastiaoState, targets: Combatant[], w: World) {
  const origin = add(chest(self, 1.4), scale(flat(yawDir(self.yaw)), 0.7));
  const queue = targets.map((t) => t.id);
  s.thrown = true;
  s.proj = w.spawnProjectile({
    owner: self, tag: "bastiao_ult_shield", pos: origin, vel: scale(norm(sub(chest(targets[0], targets[0].height / 2), origin)), T.ultSpeed), radius: 0.9, life: 9,
    data: { queue, i: 0, returning: false, hits: 0 },
    onUpdate(p, _dt, ww) {
      const o = p.owner;
      if (!o.alive) { p.dead = true; return; }
      let cur: Combatant | undefined;
      while (!p.data.returning) {
        const id = (p.data.queue as string[])[p.data.i as number];
        if (id === undefined) { p.data.returning = true; break; }
        cur = ww.enemiesOf(o).find((e) => e.id === id && e.alive);
        if (cur) break;
        p.data.i = (p.data.i as number) + 1;
      }
      if (p.data.returning) {
        const to = sub(chest(o, 1.2), p.pos);
        if (len(to) < 1.2) { p.dead = true; ww.fx("bastiao_catch", o, { at: { ...p.pos } }); return; }
        p.vel = scale(norm(to), T.ultSpeed);
      } else if (cur) {
        p.vel = scale(norm(sub(chest(cur, cur.height / 2), p.pos)), T.ultSpeed);
      }
    },
    onHit(t, p, ww) {
      const o = p.owner, queue = p.data.queue as string[];
      if (p.data.returning || t.id !== queue[p.data.i as number]) { p.hit.delete(t.id); return false; } // só o alvo da vez; quem estiver no caminho fica para depois
      const dirH = flat(p.vel);
      ww.damage(t, T.ultDamage, o, { tag: "R", knockback: v(dirH.x * 0.6, 2, dirH.z * 0.6), from: p.pos });
      ww.applyStatus(t, "stun", T.ultStun, 1);
      p.data.hits = (p.data.hits as number) + 1;
      p.data.i = (p.data.i as number) + 1;
      ww.fx("bastiao_ult_hit", o, { at: chest(t, t.height / 2), n: p.data.hits });
      ww.fx("hitstop", o, { ms: HITSTOP_MS });
      return false;
    },
  });
  s.ult = { t0: w.time, until: w.time + T.ultPose };
  w.fx("bastiao_throw", self, { id: s.proj.id });
  w.fx("bastiao_ult_start", self, { targets: queue.length });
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

/** Descarga Cinética: ao soltar a guarda com energia acumulada, onda frontal que escala de 40 a 75 de dano. */
function discharge(self: Combatant, w: World) {
  const s = S(self);
  const k = s.kinetic / 100, dmg = T.dischargeMin + (T.dischargeMax - T.dischargeMin) * k;
  const dir = yawDir(self.yaw);
  let n = 0;
  for (const t of w.inCone(self, self.pos, dir, T.dischargeRange, T.dischargeHalf)) {
    if (w.damage(t, dmg, self, { tag: "discharge", knockback: v(dir.x * T.dischargeKnock, 2, dir.z * T.dischargeKnock), from: self.pos }) > 0) n++;
  }
  w.fx("bastiao_discharge", self, { at: { ...self.pos }, yaw: self.yaw, range: T.dischargeRange, k, n });
  s.kinetic = 0;
}

export const BASTIAO_KIT: HeroKit = {
  id: "bastiao",
  init(self) {
    const st: BastiaoState = {
      guard: false, guardT0: -9, guardEnd: 0, guardLeft: 0, combo: 0, comboT: -9,
      swing: null, dash: null, quake: null, ult: null, kinetic: 0, slowSeen: null, thrown: false, proj: null, speedMult: BASTIAO.velocidade / BODY.walk,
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
      if (!q.done && w.time >= q.hitAt) {
        q.done = true; self.vel.x = 0; self.vel.z = 0; if (!self.grounded) self.vel.y = -16;
        quakeImpact(self, w);
      }
      if (w.time >= q.t0 + T.quakeEnd) { s.quake = null; self.moveLock = false; }
      else return;
    }
    if (s.ult && w.time >= s.ult.until) s.ult = null;

    // guarda: segurar mantém; soltar encerra depois do mínimo
    if (s.guard) {
      self.kit.speedMult = base * T.guardSpeed;
      s.guardLeft = Math.max(0, s.guardEnd - w.time);
      // lentidão que chega com a guarda erguida vale metade (uma vez por efeito)
      const sl = self.status.slow;
      if (sl && sl !== s.slowSeen && w.hasStatus(self, "slow")) { sl.value *= T.guardCc; s.slowSeen = sl; }
      const released = !input.held.RMB && w.time - s.guardT0 >= T.guardMin;
      if (w.time >= s.guardEnd || released) {
        s.guard = false; s.guardLeft = 0; self.cd.RMB = cdOf("RMB");
        if (released && s.kinetic >= T.kineticMin) discharge(self, w);
      }
      else if (w.time - s.guardT0 <= T.parryWindow) parryProjectiles(self, w);
    }

    // --- Ultimate: sem inimigo à vista não gasta a carga ---
    if (input.pressed.R && self.ult >= 100 && !s.thrown) {
      const targets = ultTargets(self, input, w);
      if (targets.length) {
        self.ult = 0; s.guard = false; s.swing = null;
        throwUltShield(self, s, targets, w);
        return;
      }
    }
    // --- Investida de Escudo ---
    if (input.pressed.SHIFT && self.cd.SHIFT <= 0) {
      self.cd.SHIFT = cdOf("SHIFT"); s.guard = false; s.swing = null;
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
      s.quake = { t0: w.time, hitAt: w.time + T.quakeDelay, done: false };
      self.moveLock = true; self.vel = v(0, T.quakeLeap, 0); self.grounded = false;
      w.fx("bastiao_quake", self, { at: { ...self.pos }, delay: T.quakeDelay });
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
      // o brado devolve 1,5 s de recarga das outras habilidades do Capitão
      for (const k of Object.keys(self.cd)) if (k !== "E") self.cd[k as keyof typeof self.cd] = Math.max(0, self.cd[k as keyof typeof self.cd] - T.cryRefund);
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
    w.fx("bastiao_block", self, { at: add(self.pos, add(v(0, 1.2, 0), scale(yawDir(self.yaw), 0.8))) });
    const left = amount * (1 - T.guardReduce);
    s_addKinetic(self, (amount - left) * T.kineticPerBlocked);
    if (opts.knockback) opts.knockback = scale(opts.knockback, T.guardCc); // a guarda também segura metade do empurrão
    return left;
  },

  onHit(self, _target, _amount, w, opts) {
    // a escudada final do combo trava um instante (metade do hitstop da Ultimate)
    if (opts.tag === "basic2") w.fx("hitstop", self, { ms: HITSTOP_MS / 2 });
  },

  guarding(self) { return S(self).guard; },

  fov(self) {
    const s = S(self);
    if (s.dash) return FOV.base + (FOV.dash - FOV.base) * 0.5;
    return FOV.base;
  },

  hud(self) {
    const s = S(self);
    return { resources: [
      { label: "Guarda", value: s.guard ? s.guardLeft : 0, max: T.guardMax },
      { label: "Escudo", value: s.thrown ? 0 : 1, max: 1 },
      { label: "Energia cinética", value: s.kinetic, max: 100 },
    ] };
  },
};

export const createBastiaoVisual: VisualFactory = createBastiaoVisualImpl;
