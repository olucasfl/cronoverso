import { BODY, FOV, GRAVITY } from "../core/constants.ts";
import type { Combatant, HeroKit, Input, World } from "../core/kit.ts";
import { clamp, dist, dist2D, dot, flat, len, norm, scale, sub, v, yawDir, type V } from "../core/math.ts";
import type { AbilityKey, HeroDefinition } from "../core/types";
import type { VisualFactory } from "../render/visual.ts";
import { createTecelaoVisualImpl } from "./tecelao.vfx.ts";

/** Tecelão (inspirado em Homem-Aranha). Os números de recarga vêm de `habilidades` abaixo; o resto (dano, alcance) está nas constantes do kit. */
export const TECELAO: HeroDefinition = {
  id: "tecelao",
  nome: "Homem-Aranha",
  codinome: "Vizinho Amigo",
  funcao: "Assassino e mobilidade",
  cor: "#ff3355",
  glb: "/models/arena/tecelao.glb",
  hp: 235,
  velocidade: 8.6,
  velocidadePct: 115,
  basico: { nome: "Teia Rápida e Combo de Enredamento", dano: 26, texto: "Teias rápidas à distância (26 m). Três acertos seguidos no mesmo alvo o enredam; o próximo golpe corpo a corpo (botão esquerdo colado ou F) ou o Estilingue nele causa +20 de dano garantido e estoura a teia. Colado (menos de 2,8 m), vira um golpe acrobático de 34 de dano." },
  danoIndice: 3,
  passiva: {
    nome: "Sentido Aranha e Momentum Acrobático",
    texto: "Arcos de alerta na tela sempre que um inimigo mira (até 28 m), ataca pelas costas ou dispara na sua direção, e na hora você ganha +12% de velocidade por 1,5 s. Golpes corpo a corpo (botão esquerdo colado ou F) dados no ar causam +25% de dano e derrubam um pouco o alvo. Salto duplo acrobático. Instinto Predador: cada abate reduz em 2,5 s as recargas ativas.",
  },
  habilidades: [
    { key: "RMB", nome: "Reflexo Acrobático", texto: "Esquiva direcional instantânea com 0,35 s de intangibilidade; dispara sozinho uma teia de contra-ataque no inimigo que estiver na mira.", recarga: 6, numeros: "0,35 s intangível + teia de 25 de dano" },
    { key: "Q", nome: "Teia Pesada", texto: "Projétil que causa dano e prende o alvo: 65% de lentidão por 2 s, sem tirar a mira nem o escudo. Em alvo no ar, derruba por 1,5 s.", recarga: 6, numeros: "40 de dano + 65% de lentidão por 2 s" },
    { key: "E", nome: "Estilingue Aranha", texto: "Puxa você rápido até o inimigo mirado e, ao chegar, desfere um chute giratório aéreo em área.", recarga: 7, numeros: "55 de dano em área + empurrão" },
    { key: "SHIFT", nome: "Balanço de Teia", texto: "Lança uma linha elástica até o ponto mirado, a parede ou um inimigo, e puxa você em arco em alta velocidade. Guarda até 5 fios: dá para encadear uma teia na outra e cada fio volta em 3 s. Apertar Pulo no meio ou no fim do balanço solta o fio e lança você para a frente e para cima.", recarga: 3, numeros: "5 fios seguidos; Pulo solta com impulso" },
    { key: "V", nome: "Armadilha de Teia", texto: "Dispare à distância: a teia gruda no chão, numa parede ou num pilar onde a mira acertar. Quando um inimigo passa a menos de 3,5 m, dispara sozinha, puxa o inimigo para o centro e o prende.", recarga: 8, numeros: "30 de dano + puxa e prende por 1,5 s" },
    { key: "R", nome: "Rajada Sísmica de Teia", texto: "Salta girando e solta dezenas de fios em 360°. Puxa de leve os inimigos próximos para dentro do raio e então os prende ao chão.", recarga: 0, numeros: "150 de dano em 360° + imobiliza por 2 s" },
  ],
  dica: "Ataque de cima e de lado. Quem está preso na teia não escapa do seu próximo golpe.",
  contraJogo: {
    vantagem: "Mobilidade e teias",
    desvantagem: "Menor vida do elenco (235 HP) e a teia não impede de atirar",
    regras: [
      "Quem está preso na teia fica lento ou imóvel no chão, mas ainda gira a câmera, atira e ativa escudos (E).",
      "O Disparo de Teia (Q) em alvo no ar interrompe o voo por 1,5 s.",
    ],
  },
  // Modelo novo (Mixamo com sufixo numérico do Sketchfab): nomes exatos, porque "spine", "spine1" e "spine2" se confundem por prefixo.
  rig: {
    hips: "mixamorighips01", spine: ["mixamorigspine02", "mixamorigspine103", "mixamorigspine204"], head: "mixamorighead06",
    upperArmL: "mixamorigleftarm00", foreArmL: "mixamorigleftforearm011", handL: "mixamoriglefthand012",
    upperArmR: "mixamorigrightarm044", foreArmR: "mixamorigrightforearm045", handR: "mixamorigrighthand046",
    thighL: "mixamorigleftupleg077", calfL: "mixamorigleftleg078", footL: "mixamorigleftfoot079", toeL: "mixamoriglefttoebase080",
    thighR: "mixamorigrightupleg084", calfR: "mixamorigrightleg085", footR: "mixamorigrightfoot086", toeR: "mixamorigrighttoebase087",
  },
  materiais: {
    // malha atlética hexagonal fosca; só as teias em relevo (material próprio) têm brilho acetinado, e as lentes são brancas e nítidas
    Torso: { metalness: 0.08, roughness: 0.72, trama: "hex", tramaForca: 1.3 }, "Torso.002": { metalness: 0.08, roughness: 0.72, trama: "hex", tramaForca: 1.3 },
    Legs: { metalness: 0.08, roughness: 0.72, trama: "hex", tramaForca: 1.3 }, Hands: { metalness: 0.08, roughness: 0.72, trama: "hex", tramaForca: 1.1 },
    Mask: { metalness: 0.08, roughness: 0.72, trama: "hex", tramaForca: 1.0 },
    "Spiderman_Web_D_2.004": { metalness: 0.12, roughness: 0.38 },
    "Spiderman_Lens_D.004": { emissive: "#ffffff", emissiveIntensity: 1.2 },
  },
};

// ---------------------------------------------------------------------------------------------
// Kit de combate (Marco 2). Determinístico: só `w.rng()` e `w.time`, nada de Date/Math.random.
//
// Eventos para a camada visual (`w.fx`), todos com owner = o Tecelão:
//   webshot {id, hand 0|1, dir}      disparo da Q (id = id do projétil)
//   webhit  {target, kind, at}       Q acertou (kind "slow")
//   strike  {step 0..2, hit, dir}    golpe do combo
//   dodge   {dir, dur}               esquiva
//   flip    {dir +1|-1, dur}         mortal do salto duplo
//   zip     {target, enemy, hand}    web-zip começou; zipEnd {at} terminou
//   trapSet {id, at} / trapTrigger {id, at, targets} / trapExpire {id}
//   quake   {dur, leap}              início da R; quakeBlast {at, radius, targets}
//   spidersense {dir {x,z}, kind "aim"|"back"|"proj", strength 0..1, src}   passiva (HUD de arcos)
// ---------------------------------------------------------------------------------------------

const cdOf = (k: AbilityKey) => TECELAO.habilidades.find((h) => h.key === k)?.recarga ?? 0;
const CD = { Q: cdOf("Q"), E: cdOf("E"), SHIFT: cdOf("SHIFT"), V: cdOf("V"), RMB: cdOf("RMB") };

const MELEE = { range: 2.4, half: 0.8, gaps: [0.36, 0.36, 0.52] as const, comboReset: 1.1, kick: 3 };
const Q_DAMAGE = 40, Q_SLOW = 0.65, Q_SLOW_T = 2, Q_LOCK = 1.5, Q_SPEED = 55, Q_LIFE = 0.9;
/** Botão esquerdo: teia rápida à distância; colado, golpe acrobático. */
const WEB = { dmg: 26, interval: 0.32, range: 26, speed: 80, melee: 2.8, meleeDmg: 34, stackAt: 3, slow: 0.45, slowT: 1.5 };
const COUNTER = { dmg: 25, range: 26 };
const STING = { dmg: 55, radius: 3.2, push: 9, speedFloor: 1.9 };
const KILL_CDCUT = 2.5;
const DODGE_T = 0.35, DODGE_SPEED = 13;
/** Balanço de Teia em cargas: até 5 teias seguidas (com 0,25 s entre uma e outra); cada fio volta em 3 s. */
const FIO = { max: 5, regen: 3, chain: 0.25 };
const SWING = { minLen: 5, maxLen: 24, maxT: 4.5, minHold: 0.22, pump: 9, kick: 7, drag: 0.12, release: 1.18, cdAfter: 0.9, gravity: 0.92, minAnchor: 10, pullMax: 16 };
const ZIP = { speed: 34, range: 40, maxT: 1.3, hit: 1.9, ground: 1.4, tolerance: 1.4, pull: 7, fov: 10 };
/** Armadilha: gruda onde a mira acerta (chão, parede ou pilar, até `reach` m); ao passar alguém a `radius` m, puxa para o centro. */
const TRAP = { radius: 3.5, root: 1.5, arm: 0.35, life: 14, max: 2, ahead: 3, dmg: 30, reach: 26, pull: 9 };
const R = { damage: 150, root: 2, radius: 7.5, delay: 0.45, leap: 10.5, pullRadius: 11, pullSpeed: 8 };
/** Momentum acrobático: +12% de velocidade por 1,5 s quando um inimigo mira em você; golpe no ar +25% e derruba; teia estourada +20. */
const MOMENTUM = { haste: 1.12, seconds: 1.5, air: 1.25, entangledBonus: 20, swingJump: { fwd: 7, up: 8.5 } };
const AIR_JUMP = 7.8;
const SENSE = { scanEvery: 0.1, aimCos: 0.94, range: 28, hold: 0.9 };

interface Zip { active: boolean; t: number; target: V; dist0: number; enemy: string | null; hand: 0 | 1; kick?: boolean; /** balanço de pêndulo: comprimento da corda */ swing?: number }
interface Trap { id: number; pos: V; armAt: number; until: number }
interface State {
  airJumps: number; speedMult: number;
  /** Teias seguidas no mesmo alvo (Enredado aos 3) e fim da cadência do botão esquerdo. */
  webTarget: string | null; webStacks: number; webAt: number; nextWeb: number;
  combo: number; lastAtk: number; nextAtk: number; hand: 0 | 1;
  dodgeActive: boolean; dodgeUntil: number; dodgeDir: V;
  zip: Zip | null; zipK: number;
  /** Aderência na parede: grudado agora, há quanto tempo e para que lado fica a parede. */
  cling: boolean; clingT: number; clingDir: V;
  traps: Trap[]; trapSeq: number;
  /** Cargas do Balanço de Teia: dá para encadear até FIO.max seguidas; cada carga volta depois de FIO.regen s. */
  webCharges: number; webRegen: number; webChainAt: number;
  senseAt: Record<string, number>; scanAt: number;
  /** Instante do último pulo que soltou o balanço (o salto duplo do mesmo quadro não vale). */
  swingJumpAt: number;
  /** Último alerta do Sentido Aranha: o HUD de arcos lê `until`, `dir` (mundo, plano XZ) e `strength`. */
  sense: { until: number; dir: { x: number; z: number }; kind: string; strength: number };
  /** Cópia da mira para a camada visual posar o braço. */
  aim: V;
  /** Segundos que faltam do último alerta (para a barra do HUD). */
  senseLeft: number;
}

const st = (c: Combatant) => c.kit as unknown as State;

function freshState(): State {
  return {
    airJumps: 1, speedMult: TECELAO.velocidade / BODY.walk, webTarget: null, webStacks: 0, webAt: -9, nextWeb: 0,
    combo: 0, lastAtk: -9, nextAtk: 0, hand: 0,
    dodgeActive: false, dodgeUntil: 0, dodgeDir: v(0, 0, -1),
    zip: null, zipK: 0, cling: false, clingT: 0, clingDir: v(0, 0, -1), traps: [], trapSeq: 1, webCharges: FIO.max, webRegen: 0, webChainAt: 0, senseAt: {}, scanAt: 0, swingJumpAt: -9,
    sense: { until: 0, dir: { x: 0, z: -1 }, kind: "", strength: 0 }, aim: v(0, 0, -1), senseLeft: 0,
  };
}

const side = (c: Combatant, hand: 0 | 1): V => { const y = c.yaw; return v(-Math.cos(y) * (hand === 0 ? 1 : -1), 0, Math.sin(y) * (hand === 0 ? 1 : -1)); };
const lockRefresh = (c: Combatant, s: State) => { c.moveLock = s.dodgeActive || !!s.zip?.active; };

/** Passiva: avisa (evento + dado para o HUD) com throttle por fonte. */
function alert(self: Combatant, s: State, w: World, key: string, from: V, kind: string, strength: number, throttle: number) {
  if (w.time < (s.senseAt[key] ?? 0)) return;
  s.senseAt[key] = w.time + throttle;
  const d = flat(sub(from, self.pos));
  s.sense = { until: w.time + SENSE.hold, dir: { x: d.x, z: d.z }, kind, strength };
  w.fx("spidersense", self, { dir: { x: d.x, z: d.z }, kind, strength, src: key });
}

/**
 * Regra do Sentido Aranha (sem ler o Input do inimigo, que a simulação não expõe):
 *  - "aim": inimigo vivo (não boneco) a até 28 m cujo `yaw` aponta para você (cos > 0,94, ~20 graus);
 *  - "back": mesma coisa, mas você está de costas para ele; ou qualquer dano que chegue de trás (em `mitigate`);
 *  - "proj": projétil inimigo vindo na sua direção a menos de 24 m.
 */
function scan(self: Combatant, s: State, w: World) {
  if (w.time < s.scanAt) return;
  s.scanAt = w.time + SENSE.scanEvery;
  const enemies = w.enemiesOf(self);
  for (const e of enemies) {
    if (e.ctrl === "dummy" || dist2D(e.pos, self.pos) > SENSE.range) continue;
    if (dot(yawDir(e.yaw), flat(sub(self.pos, e.pos))) <= SENSE.aimCos) continue;
    const behind = dot(yawDir(self.yaw), flat(sub(e.pos, self.pos))) < -0.3;
    alert(self, s, w, `${e.id}:${behind ? "b" : "a"}`, e.pos, behind ? "back" : "aim", behind ? 1 : 0.6, 1);
    w.applyStatus(self, "haste", MOMENTUM.seconds, MOMENTUM.haste); // reage mais rápido a quem está mirando
  }
  for (const p of w.projectiles) {
    if (p.dead || !enemies.includes(p.owner)) continue;
    const to = sub(v(self.pos.x, self.pos.y + 1, self.pos.z), p.pos);
    const d = len(to);
    if (d < 1 || d > 24 || dot(norm(p.vel), norm(to)) < 0.93) continue;
    alert(self, s, w, `p${p.id}`, p.pos, "proj", 0.8, 99);
  }
}

function tickTraps(self: Combatant, s: State, w: World) {
  s.traps = s.traps.filter((tr) => {
    if (w.time >= tr.until) { w.fx("trapExpire", self, { id: tr.id }); return false; }
    if (w.time < tr.armAt) return true;
    // passou perto (3D, vale para armadilha de chão, parede ou pilar): dispara sozinha
    const hit = w.enemiesOf(self).filter((o) => dist(v(o.pos.x, o.pos.y + o.height / 2, o.pos.z), tr.pos) <= TRAP.radius);
    if (!hit.length) return true;
    for (const o of hit) {
      // puxa para o centro da teia e prende
      const to = sub(tr.pos, o.pos), d = Math.hypot(to.x, to.z);
      if (d > 0.3) { const k = Math.min(d, TRAP.radius) / d * TRAP.pull; o.vel.x += to.x * k; o.vel.z += to.z * k; }
      w.damage(o, TRAP.dmg, self, { tag: "V" }); w.applyStatus(o, "root", TRAP.root);
    }
    w.fx("trapTrigger", self, { id: tr.id, at: { ...tr.pos }, targets: hit.map((o) => o.id), radius: TRAP.radius });
    return false;
  });
}

function endZip(self: Combatant, s: State, w: World, arrived: boolean) {
  const z = s.zip;
  if (!z?.active) return;
  z.active = false;
  if (z.swing) {
    // soltar a corda no arco lança o corpo: mantém o embalo e dá um empurrão para cima e para a frente
    const h = Math.hypot(self.vel.x, self.vel.z), sp = Math.hypot(h, self.vel.y);
    if (sp > 6) { self.vel.x *= SWING.release; self.vel.z *= SWING.release; if (self.vel.y > 0) self.vel.y *= SWING.release; }
    const cap = 30, hh = Math.hypot(self.vel.x, self.vel.z);
    if (hh > cap) { self.vel.x *= cap / hh; self.vel.z *= cap / hh; }
    w.fx("zipEnd", self, { at: { ...z.target }, swing: true });
    lockRefresh(self, s);
    return;
  }
  // Conserva parte do embalo, sem virar míssil.
  self.vel.x *= 0.7; self.vel.z *= 0.7; self.vel.y *= 0.6;
  const h = Math.hypot(self.vel.x, self.vel.z);
  if (h > 16) { self.vel.x *= 16 / h; self.vel.z *= 16 / h; }
  if (arrived && z.enemy) s.nextAtk = Math.min(s.nextAtk, w.time); // chegou no inimigo: o golpe sai na hora
  if (arrived && z.kick) {
    // Estilingue Aranha: chute giratório aéreo em área ao chegar
    const at = v(self.pos.x, self.pos.y, self.pos.z);
    for (const o of w.inCircle(self, at, STING.radius)) {
      const away = flat(sub(o.pos, self.pos)); const d = Math.hypot(away.x, away.z) || 1;
      let dmg = STING.dmg;
      if (w.hasStatus(o, "entangled")) { dmg += MOMENTUM.entangledBonus; w.clearStatus(o, "entangled"); w.clearStatus(o, "slow"); w.fx("webPop", self, { at: { x: o.pos.x, y: o.pos.y + o.height / 2, z: o.pos.z } }); }
      w.damage(o, dmg, self, { tag: "E", from: at, knockback: v((away.x / d) * STING.push, 3, (away.z / d) * STING.push) });
    }
    w.fx("sling_kick", self, { at, radius: STING.radius });
  }
  w.fx("zipEnd", self, { at: { ...z.target } });
  lockRefresh(self, s);
}

function startZip(self: Combatant, s: State, input: Input, w: World, kick = false): boolean {
  const origin = v(self.pos.x, self.pos.y + 1.4, self.pos.z);
  const aim = norm(input.aim);
  // 1) inimigo perto da linha de mira
  let enemy: Combatant | null = null, bestT = Infinity;
  for (const e of w.enemiesOf(self)) {
    const c = v(e.pos.x, e.pos.y + e.height / 2, e.pos.z);
    const to = sub(c, origin);
    const t = dot(to, aim);
    if (t < 2 || t > ZIP.range || t >= bestT) continue;
    if (len(sub(to, scale(aim, t))) <= ZIP.tolerance + e.radius) { enemy = e; bestT = t; }
  }
  if (kick && !enemy) return false; // Estilingue só dispara com inimigo na mira
  let target: V;
  if (enemy) target = v(enemy.pos.x, enemy.pos.y + enemy.height / 2, enemy.pos.z);
  else if (aim.y < -0.08 && -origin.y / aim.y < ZIP.range) {
    const tg = -origin.y / aim.y; target = v(origin.x + aim.x * tg, 0.2, origin.z + aim.z * tg); // chão mirado
  } else {
    // sem alvo: âncora no ar (prédios do cenário), pelo menos 5 m de altura
    target = v(origin.x + aim.x * 26, Math.max(5, origin.y + aim.y * 26), origin.z + aim.z * 26);
  }
  const r = Math.hypot(target.x, target.z);
  if (r > 31) { target.x *= 31 / r; target.z *= 31 / r; }
  const hand = s.hand; s.hand = (1 - s.hand) as 0 | 1;
  if (!kick && !enemy && aim.y >= -0.08) {
    // BALANÇO: a corda prende num ponto alto (parede mirada, ou o ar) e o corpo vira pêndulo
    const hit = w.rayEnd(origin, v(origin.x + aim.x * ZIP.range, origin.y + aim.y * ZIP.range, origin.z + aim.z * ZIP.range));
    let a = hit.blocked && hit.end.y > origin.y + 3 ? hit.end : v(origin.x + aim.x * 22, origin.y + Math.max(SWING.minAnchor, aim.y * 22 + 6), origin.z + aim.z * 22);
    if (a.y < origin.y + SWING.minAnchor) a = v(a.x, origin.y + SWING.minAnchor, a.z);
    // ponto alto o bastante para o corpo subir no arco em vez de ser arrastado rente ao chão
    a = v(a.x, Math.min(34, Math.max(a.y, origin.y + Math.hypot(a.x - origin.x, a.z - origin.z) * 0.85)), a.z);
    const rr = Math.hypot(a.x, a.z); if (rr > 31) { a.x *= 31 / rr; a.z *= 31 / rr; }
    // corda curta o bastante para o fundo do arco passar a ~4 m do chão: voa em vez de arrastar
    const len0 = clamp(Math.min(dist(origin, a), a.y - 6), SWING.minLen, SWING.maxLen);
    s.zip = { active: true, t: 0, target: a, dist0: len0, enemy: null, hand, swing: len0 };
    // arrancada: um chute tangente na direção da mira dá o primeiro arco
    const fw = norm(flat(aim)); self.vel.x += fw.x * SWING.kick; self.vel.z += fw.z * SWING.kick; if (self.vel.y < 8) self.vel.y = 8; // saltinho ao lançar a teia
    w.fx("zip", self, { target: { ...a }, enemy: null, hand, swing: true });
    lockRefresh(self, s);
    return true;
  }
  const d0 = dist(v(self.pos.x, self.pos.y + 0.9, self.pos.z), target);
  s.zip = { active: true, t: 0, target, dist0: Math.max(d0, 1), enemy: enemy?.id ?? null, hand, kick };
  if (enemy && d0 > 3) { // "puxa o alvo": um empurrão em sua direção, só para fechar a distância
    const back = flat(sub(self.pos, enemy.pos));
    enemy.vel.x += back.x * ZIP.pull; enemy.vel.z += back.z * ZIP.pull;
  }
  w.fx("zip", self, { target: { ...target }, enemy: enemy?.id ?? null, hand });
  lockRefresh(self, s);
  return true;
}

function tickSwing(self: Combatant, s: State, w: World, input: Input) {
  const z = s.zip!, ropeLen = z.swing!;
  const held = !!input.held.SHIFT;
  if (input.jumpPressed && z.t > 0.1) {
    // pulo no meio ou no fim do balanço: solta o fio e lança o corpo para a frente e para cima (encadeia o parkour sem perder embalo)
    endZip(self, s, w, false);
    const h = Math.hypot(self.vel.x, self.vel.z), f = h > 1 ? v(self.vel.x / h, 0, self.vel.z / h) : norm(flat(input.aim));
    self.vel.x += f.x * MOMENTUM.swingJump.fwd; self.vel.z += f.z * MOMENTUM.swingJump.fwd;
    self.vel.y = Math.max(self.vel.y, 0) + MOMENTUM.swingJump.up;
    const hh = Math.hypot(self.vel.x, self.vel.z); if (hh > 30) { self.vel.x *= 30 / hh; self.vel.z *= 30 / hh; }
    s.swingJumpAt = w.time;
    w.fx("swingJump", self, { dir: { x: f.x, z: f.z } });
    w.fx("flip", self, { dir: 1, dur: 0.55 });
    return;
  }
  if ((!held && z.t > SWING.minHold) || z.t > SWING.maxT || (self.grounded && z.t > 0.35 && self.vel.y <= 0)) { endZip(self, s, w, false); return; }
  const dt = w.dt, p = v(self.pos.x, self.pos.y + 1.4, self.pos.z);
  const rel = sub(p, z.target), d = len(rel) || 1, n = scale(rel, 1 / d);
  self.vel.y -= GRAVITY * SWING.gravity * dt;                       // moveLock: a gravidade é nossa
  const mv = norm(v(input.move.x, 0, input.move.z));
  if (Math.hypot(input.move.x, input.move.z) > 0.1) {               // "bombear": empurrar no sentido do movimento aumenta o arco
    self.vel.x += mv.x * SWING.pump * dt; self.vel.z += mv.z * SWING.pump * dt;
  }
  self.vel.x *= 1 - SWING.drag * dt; self.vel.z *= 1 - SWING.drag * dt;
  if (d > ropeLen) {
    // corda esticada: a velocidade radial vira, no máximo, uma puxada que fecha a folga (sem acumular a cada quadro)
    const vr = self.vel.x * n.x + self.vel.y * n.y + self.vel.z * n.z;
    const want = -Math.min((d - ropeLen) * 5, SWING.pullMax);
    if (vr > want) { const dv = want - vr; self.vel.x += n.x * dv; self.vel.y += n.y * dv; self.vel.z += n.z * dv; }
  }
  z.t += dt;
}

function tickZip(self: Combatant, s: State, w: World) {
  const z = s.zip!;
  z.t += w.dt;
  if (z.enemy) { const e = w.combatants.find((o) => o.id === z.enemy); if (e?.alive) { z.target = v(e.pos.x, e.pos.y + e.height / 2, e.pos.z); } }
  const p0 = v(self.pos.x, self.pos.y + 0.9, self.pos.z);
  const to = sub(z.target, p0);
  const d = len(to);
  const arrived = d < (z.enemy ? ZIP.hit : ZIP.ground);
  if (arrived || z.t > ZIP.maxT || (z.t > 0.2 && dot(self.vel, to) < 0)) { endZip(self, s, w, arrived); return; }
  const prog = clamp(1 - d / z.dist0, 0, 1);
  const dir = norm(v(to.x / d, to.y / d + 0.5 * Math.sin(Math.PI * prog) * (z.dist0 > 6 ? 1 : 0.4), to.z / d));
  // Elástico: acelera rápido no começo e freia nos últimos metros.
  const sp = Math.min(ZIP.speed, 12 + 150 * z.t) * clamp(d / 5, 0.4, 1);
  self.vel.x = dir.x * sp; self.vel.y = dir.y * sp; self.vel.z = dir.z * sp;
}

function startDodge(self: Combatant, s: State, input: Input, w: World) {
  const m = Math.hypot(input.move.x, input.move.z);
  const dir = m > 0.1 ? norm(v(input.move.x, 0, input.move.z)) : scale(flat(input.aim), -1);
  s.dodgeDir = dir; s.dodgeActive = true; s.dodgeUntil = w.time + DODGE_T;
  w.applyStatus(self, "intangible", DODGE_T);
  self.vel.y = self.grounded ? 4.2 : self.vel.y * 0.4;
  w.fx("dodge", self, { dir, dur: DODGE_T });
  lockRefresh(self, s);
}

function fireWeb(self: Combatant, s: State, input: Input, w: World) {
  const hand = s.hand; s.hand = (1 - s.hand) as 0 | 1;
  const aim = norm(input.aim);
  const sd = side(self, hand);
  // Sai da altura do ombro, 0,6 m à frente: onde o pulso fica com o braço esticado.
  const pos = v(self.pos.x + sd.x * 0.2 + aim.x * 0.6, self.pos.y + 1.42 + aim.y * 0.6, self.pos.z + sd.z * 0.2 + aim.z * 0.6);
  const p = w.spawnProjectile({
    owner: self, tag: "Q", pos, vel: scale(aim, Q_SPEED), radius: 0.28, life: Q_LIFE,
    onHit(t, _p, ww) {
      const airborne = !t.grounded;
      const dealt = ww.damage(t, Q_DAMAGE, self, { tag: "Q", from: _p.pos });
      if (dealt > 0) {
        ww.applyStatus(t, "slow", Q_SLOW_T, Q_SLOW);
        if (airborne) { ww.applyStatus(t, "flightLock", Q_LOCK); t.vel.y = Math.min(t.vel.y, -7); } // derrubada aérea
        ww.fx("webhit", self, { target: t.id, kind: "slow", air: airborne, at: { ...t.pos } });
      }
      return true;
    },
  });
  w.fx("webshot", self, { id: p.id, hand, dir: aim });
}

function strike(self: Combatant, s: State, input: Input, w: World) {
  if (w.time - s.lastAtk > MELEE.comboReset) s.combo = 0;
  const step = s.combo;
  const dir = flat(input.aim);
  const mid = self.pos.y + self.height / 2;
  let best: Combatant | null = null, bd = Infinity;
  for (const o of w.inCone(self, self.pos, dir, MELEE.range, MELEE.half)) {
    if (Math.abs(o.pos.y + o.height / 2 - mid) > 1.7) continue;
    const d = dist2D(o.pos, self.pos);
    if (d < bd) { best = o; bd = d; }
  }
  s.lastAtk = w.time; s.nextAtk = w.time + MELEE.gaps[step]; s.combo = (step + 1) % 3;
  w.fx("strike", self, { step, hit: !!best, dir });
  if (best) {
    const air = !self.grounded;
    let dmg = WEB.meleeDmg * (air ? MOMENTUM.air : 1), kb = step === 2 ? scale(dir, MELEE.kick) : undefined;
    if (air) kb = { x: kb?.x ?? 0, y: -5, z: kb?.z ?? 0 }; // golpe aéreo: derruba um pouco o alvo
    if (w.hasStatus(best, "entangled")) { dmg += MOMENTUM.entangledBonus; w.clearStatus(best, "entangled"); w.clearStatus(best, "slow"); w.fx("webPop", self, { at: { x: best.pos.x, y: best.pos.y + best.height / 2, z: best.pos.z } }); }
    w.damage(best, dmg, self, { tag: "basic", knockback: kb });
  }
}

/** Teia lançada com a cadência do botão esquerdo (ou no contra-ataque do Reflexo): projétil rápido, que some em `range` metros. */
function spawnWeb(self: Combatant, s: State, aim: V, tag: string, dmg: number, range: number, onDamaged?: (t: Combatant, ww: World) => void) {
  return (ww: World) => {
    const hand = s.hand; s.hand = (1 - s.hand) as 0 | 1;
    const sd = side(self, hand);
    const pos = v(self.pos.x + sd.x * 0.2 + aim.x * 0.6, self.pos.y + 1.42 + aim.y * 0.6, self.pos.z + sd.z * 0.2 + aim.z * 0.6);
    const p = ww.spawnProjectile({
      owner: self, tag, pos, vel: scale(aim, WEB.speed), radius: 0.24, life: range / WEB.speed,
      onHit(t, pr, w3) {
        if (w3.damage(t, dmg, self, { tag, from: pr.pos }) > 0) onDamaged?.(t, w3);
        return true;
      },
    });
    ww.fx("webshot", self, { id: p.id, hand, dir: aim });
  };
}

/** Botão esquerdo à distância: 3 acertos seguidos no mesmo alvo o deixam Enredado. */
function fireBasicWeb(self: Combatant, s: State, input: Input, w: World) {
  s.nextWeb = w.time + WEB.interval;
  spawnWeb(self, s, norm(input.aim), "basic", WEB.dmg, WEB.range, (t, ww) => {
    if (s.webTarget === t.id && ww.time - s.webAt < 2.5) s.webStacks++; else { s.webTarget = t.id; s.webStacks = 1; }
    s.webAt = ww.time;
    if (s.webStacks >= WEB.stackAt) {
      s.webStacks = 0; s.webTarget = null;
      ww.applyStatus(t, "slow", WEB.slowT, WEB.slow);
      ww.applyStatus(t, "entangled", 6, 1); // o próximo golpe corpo a corpo ou o Estilingue estoura a teia: +20 garantido
      ww.fx("webhit", self, { target: t.id, kind: "slow", air: false, at: { ...t.pos } });
    }
  })(w);
}

/** Contra-ataque do Reflexo Acrobático: uma teia no inimigo mais perto da mira. */
function counterWeb(self: Combatant, s: State, input: Input, w: World) {
  const aim = norm(input.aim);
  const eye = v(self.pos.x, self.pos.y + 1.4, self.pos.z);
  let best: Combatant | null = null, bt = Infinity;
  for (const e of w.enemiesOf(self)) {
    const to = sub(v(e.pos.x, e.pos.y + e.height / 2, e.pos.z), eye);
    const t = dot(to, aim);
    if (t < 1 || t > COUNTER.range || t >= bt) continue;
    if (len(sub(to, scale(aim, t))) <= 1.3 + e.radius) { best = e; bt = t; }
  }
  if (!best) return;
  const dir = norm(sub(v(best.pos.x, best.pos.y + best.height / 2, best.pos.z), eye));
  spawnWeb(self, s, dir, "counter", COUNTER.dmg, COUNTER.range + 4)(w);
}

function placeTrap(self: Combatant, s: State, input: Input, w: World) {
  const eye = v(self.pos.x, self.pos.y + 1.4, self.pos.z), aim = norm(input.aim);
  const ray = w.rayEnd(eye, v(eye.x + aim.x * TRAP.reach, eye.y + aim.y * TRAP.reach, eye.z + aim.z * TRAP.reach));
  let pos: V;
  if (ray.blocked) pos = v(ray.end.x - aim.x * 0.15, ray.end.y - aim.y * 0.15, ray.end.z - aim.z * 0.15); // parede ou pilar
  else if (aim.y < -0.05 && -eye.y / aim.y < TRAP.reach) { const tg = -eye.y / aim.y; pos = v(eye.x + aim.x * tg, 0, eye.z + aim.z * tg); } // chão mirado
  else { const f = flat(input.aim); pos = v(self.pos.x + f.x * TRAP.ahead, 0, self.pos.z + f.z * TRAP.ahead); }
  const r = Math.hypot(pos.x, pos.z);
  if (r > 30) { pos.x *= 30 / r; pos.z *= 30 / r; }
  const tr: Trap = { id: s.trapSeq++, pos, armAt: w.time + TRAP.arm, until: w.time + TRAP.life };
  s.traps.push(tr);
  while (s.traps.length > TRAP.max) { const old = s.traps.shift()!; w.fx("trapExpire", self, { id: old.id }); }
  w.fx("trapSet", self, { id: tr.id, at: { ...pos }, radius: TRAP.radius });
}

function ultimate(self: Combatant, s: State, w: World, rooted: boolean) {
  self.ult = 0;
  endZip(self, s, w, false);
  if (!rooted) { self.vel.y = R.leap; self.grounded = false; } // preso no chão, a explosão sai no lugar
  // puxa de leve quem está por perto para dentro do raio, antes de prender
  const pull = (ww: World) => { for (const o of ww.inCircle(self, self.pos, R.pullRadius)) { const to = sub(self.pos, o.pos), d = Math.hypot(to.x, to.z); if (d > R.radius * 0.5) { o.vel.x += (to.x / d) * R.pullSpeed; o.vel.z += (to.z / d) * R.pullSpeed; } } };
  pull(w); w.schedule(R.delay / 2, pull);
  w.fx("quake", self, { dur: R.delay, leap: !rooted });
  w.schedule(R.delay, (ww) => {
    if (!self.alive) return;
    const center = v(self.pos.x, self.pos.y, self.pos.z);
    const hit = ww.inCircle(self, center, R.radius);
    const ids: string[] = [];
    for (const o of hit) {
      const airborne = !o.grounded;
      if (ww.damage(o, R.damage, self, { tag: "R", from: center }) <= 0) continue;
      ww.applyStatus(o, "root", R.root);
      if (airborne) { ww.applyStatus(o, "flightLock", R.root); o.vel.y = Math.min(o.vel.y, -6); } // "prende ao chão"
      ids.push(o.id);
    }
    ww.fx("quakeBlast", self, { at: center, radius: R.radius, targets: ids });
  });
}

export const TECELAO_KIT: HeroKit = {
  id: "tecelao",
  init(self) { Object.assign(self.kit, freshState()); },

  update(self, input, w) {
    const s = st(self);
    const now = w.time;
    s.aim.x = input.aim.x; s.aim.y = input.aim.y; s.aim.z = input.aim.z;
    if (self.grounded) s.airJumps = 1;
    scan(self, s, w);
    s.senseLeft = Math.max(0, s.sense.until - now);
    tickTraps(self, s, w);
    // cargas do Balanço de Teia: uma volta por FIO.regen s; o ícone de recarga mostra o tempo até a próxima (ou a espera entre teias seguidas)
    if (s.webCharges < FIO.max) { s.webRegen -= w.dt; if (s.webRegen <= 0) { s.webCharges++; s.webRegen = s.webCharges < FIO.max ? FIO.regen : 0; } }
    self.cd.SHIFT = s.webCharges > 0 ? Math.max(0, s.webChainAt - now) : Math.max(0, s.webRegen);
    s.zipK += ((s.zip?.active ? 1 : 0) - s.zipK) * Math.min(1, w.dt * 9);

    // Atordoado: nada funciona (nem o embalo de esquiva e teia).
    if (w.hasStatus(self, "stun")) {
      endZip(self, s, w, false); s.dodgeActive = false; lockRefresh(self, s);
      return;
    }
    const rooted = w.hasStatus(self, "root");

    if (s.dodgeActive) {
      if (now >= s.dodgeUntil) s.dodgeActive = false;
      else { self.vel.x = s.dodgeDir.x * DODGE_SPEED; self.vel.z = s.dodgeDir.z * DODGE_SPEED; self.vel.y -= GRAVITY * w.dt; } // moveLock: a gravidade é nossa
    }
    // aderência na parede: no ar, empurrando contra uma parede, gruda e desliza devagar (até 2,2 s); pular solta com impulso para longe
    const mvL = Math.hypot(input.move.x, input.move.z);
    s.cling = false;
    if (!self.grounded && !s.zip?.active && !s.dodgeActive && mvL > 0.1 && self.vel.y < 3 && s.clingT < 2.2) {
      const a = v(self.pos.x, self.pos.y + 1.1, self.pos.z), d = norm(v(input.move.x, 0, input.move.z));
      if (w.rayEnd(a, v(a.x + d.x * 0.9, a.y, a.z + d.z * 0.9)).blocked) { s.cling = true; s.clingDir = d; }
    }
    if (s.cling) {
      s.clingT += w.dt;
      self.vel.x *= 0.2; self.vel.z *= 0.2; self.vel.y = Math.max(self.vel.y, -1.7); s.airJumps = 1; // a gravidade do passo ainda soma ~0,4
      if (input.jumpPressed) {
        s.cling = false; s.clingT = 0.9;
        self.vel.x = -s.clingDir.x * 8; self.vel.z = -s.clingDir.z * 8; self.vel.y = 9.5;
        w.fx("wallJump", self, { dir: s.clingDir });
      }
    } else if (self.grounded) s.clingT = 0;
    if (s.zip?.active) { if (s.zip.swing) tickSwing(self, s, w, input); else tickZip(self, s, w); }
    lockRefresh(self, s);

    // Salto duplo: um impulso extra no ar; dois toques no mesmo quadro no chão dão um salto alto com mortal.
    if (!rooted && !s.dodgeActive) {
      if (input.jumpPressed && !self.grounded && s.airJumps > 0 && s.swingJumpAt !== now) {
        endZip(self, s, w, false);
        s.airJumps--;
        self.vel.y = AIR_JUMP;
        self.vel.x += input.move.x * 3; self.vel.z += input.move.z * 3;
        const fwd = yawDir(self.yaw);
        const back = input.move.x * fwd.x + input.move.z * fwd.z < -0.3;
        w.fx("flip", self, { dir: back ? -1 : 1, dur: 0.55 });
      } else if (input.doubleJump && self.grounded) {
        s.airJumps = 0; self.vel.y = BODY.jump + AIR_JUMP * 0.4; self.grounded = false;
        w.fx("flip", self, { dir: 1, dur: 0.6 });
      }
    }

    if (input.lmb && !s.dodgeActive) {
      // colado: golpe acrobático; de longe: teia rápida
      const close = w.enemiesOf(self).some((e) => dist2D(e.pos, self.pos) < WEB.melee + e.radius);
      if (close) { if (now >= s.nextAtk) strike(self, s, input, w); }
      else if (now >= s.nextWeb) fireBasicWeb(self, s, input, w);
    }
    if (input.pressed.Q && self.cd.Q <= 0) { self.cd.Q = CD.Q; fireWeb(self, s, input, w); }
    // Reflexo Acrobático (botão direito) e Estilingue Aranha (E) são deslocamentos: preso (root) não escapa por eles.
    if (input.pressed.RMB && self.cd.RMB <= 0 && !rooted && !s.dodgeActive) { endZip(self, s, w, false); self.cd.RMB = CD.RMB; startDodge(self, s, input, w); counterWeb(self, s, input, w); }
    if (input.pressed.E && self.cd.E <= 0 && !rooted && !s.dodgeActive) { endZip(self, s, w, false); if (startZip(self, s, input, w, true)) self.cd.E = CD.E; }
    if (input.pressed.SHIFT && s.webCharges > 0 && now >= s.webChainAt && !rooted && !s.dodgeActive) {
      if (s.webCharges === FIO.max) s.webRegen = FIO.regen;
      s.webCharges--; s.webChainAt = now + FIO.chain;
      self.cd.SHIFT = s.webCharges > 0 ? FIO.chain : s.webRegen;
      endZip(self, s, w, false); startZip(self, s, input, w);
    }
    if (input.pressed.V && self.cd.V <= 0) { self.cd.V = CD.V; placeTrap(self, s, input, w); }
    if (input.pressed.R && self.ult >= 100) ultimate(self, s, w, rooted);
  },

  // Instinto Predador: cada abate encurta em 2,5 s as recargas que estão correndo.
  onHit(self, target, _amount, w) {
    if (target.hp > 0 || target.cls || target.ctrl === "dummy") return;
    for (const k of ["Q", "E", "SHIFT", "V", "RMB"] as const) self.cd[k] = Math.max(0, self.cd[k] - KILL_CDCUT);
    w.fx("predator", self, {});
  },

  // Não mexe no dano: só avisa o Sentido Aranha (golpe vindo de trás ou de frente).
  mitigate(self, amount, source, w) {
    if (source !== self) {
      const behind = dot(yawDir(self.yaw), flat(sub(source.pos, self.pos))) < -0.25;
      alert(self, st(self), w, `hit:${source.id}`, source.pos, behind ? "back" : "aim", behind ? 1 : 0.7, 0.25);
    }
    return amount;
  },

  fov(self) { return FOV.base + ZIP.fov * st(self).zipK; },

  hud(self) {
    const s = st(self);
    return {
      resources: [
        { label: "Saltos", value: self.grounded ? 2 : s.airJumps, max: 2 },
        { label: "Fios de teia", value: s.webCharges, max: FIO.max },
        { label: "Armadilhas", value: s.traps.length, max: TRAP.max },
        { label: "Sentido", value: s.senseLeft / SENSE.hold * s.sense.strength, max: 1 },
      ],
    };
  },
};

export const createTecelaoVisual: VisualFactory = createTecelaoVisualImpl;
