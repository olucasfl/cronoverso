import { canSpend, cutRecharge, fillCharges, iconCooldown, newCharges, spendCharge, stepCharges, type ChargePool } from "../core/charges.ts";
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
  velocidade: 8.1,
  velocidadePct: 108,
  basico: { nome: "Teia Rápida e Enredo", dano: 16, texto: "Fios de teia finos à distância (28 m), 3,2 por segundo, saindo de uma mão e da outra. Cada acerto soma 1 pilha de Enredo (7% de lentidão, até 4 pilhas por 4 s); com 4 pilhas o alvo fica preso por 0,8 s (uma vez a cada 6 s por alvo). Colado, golpe acrobático (botão esquerdo colado ou F), com +25% de dano no ar." },
  danoIndice: 3,
  passiva: {
    nome: "Aderência",
    texto: "Encostado numa parede, segure Pular para colar nela: sobe a 4 m/s, desliza devagar ou salta da parede com impulso (Pular de novo). Fôlego de 3 s, que volta ao pisar no chão. Dá para atirar colado. Salto duplo acrobático. Instinto Predador: cada abate reduz em 2,5 s as recargas ativas.",
  },
  habilidades: [
    { key: "RMB", nome: "Reflexo Acrobático", texto: "Esquiva direcional instantânea com 0,35 s sem dano; dispara sozinho uma teia de contra-ataque no inimigo que estiver na mira. Guarda 2 cargas.", recarga: 6, numeros: "2 cargas, 6 s cada; 0,35 s sem dano + teia de 25" },
    { key: "Q", nome: "Casulo de Teia", texto: "Projétil que causa dano, prende o alvo (65% de lentidão por 2 s) e o marca por 3 s. Em alvo no ar, derruba por 1,5 s. Marcado leva +20 no próximo golpe corpo a corpo e +25 no Estilingue.", recarga: 7, numeros: "40 de dano + 65% de lentidão por 2 s + marca por 3 s" },
    { key: "E", nome: "Estilingue Aranha", texto: "Puxa você rápido até o inimigo mirado e, ao chegar, desfere um chute giratório aéreo em área. Contra alvo marcado, +25 de dano.", recarga: 8, numeros: "55 de dano em área (+25 em marcado) + empurrão" },
    { key: "SHIFT", nome: "Balanço de Teia", texto: "Lança um fio esticado até o ponto mirado (30 m), a parede ou um inimigo e puxa você em arco em alta velocidade. Guarda até 4 fios: dá para encadear uma teia na outra e cada fio volta em 3,5 s. Soltar com Pular dá impulso extra.", recarga: 3.5, numeros: "4 fios seguidos; 3,5 s por fio; Pulo solta com impulso" },
    { key: "V", nome: "Campo de Teia", texto: "Lança uma cápsula que explode em teia: área de 5 m por 5 s com 55% de lentidão, voo bloqueado (Homem de Ferro e Thor caem) e marca em quem entra.", recarga: 14, numeros: "5 m por 5 s; 55% de lentidão; bloqueia voo; marca" },
    { key: "R", nome: "Teia Total", texto: "Salta girando, sem receber dano, e solta dezenas de fios em 360°: 150 de dano em 10 m, puxa de leve quem está perto e prende ao chão por 2 s. Depois, +25% de velocidade por 3 s para fugir.", recarga: 0, numeros: "150 de dano em 10 m + prende 2 s + 25% de velocidade por 3 s" },
  ],
  dica: "Marque com o Casulo, entre com o Estilingue e feche com o golpe. O Campo de Teia impede o voo de quem tenta escapar.",
  contraJogo: {
    vantagem: "Mobilidade e teias",
    desvantagem: "Menor vida do elenco (235 HP) e a teia não impede de atirar",
    regras: [
      "Quem está enredado fica lento; com 4 pilhas fica preso por 0,8 s, mas ainda gira a câmera, atira e ativa escudos.",
      "Dentro do Campo de Teia não dá para voar: saia da área ou derrube o Aranha antes.",
      "O Casulo (Q) em alvo no ar interrompe o voo por 1,5 s.",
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
//   webshot {id, hand 0|1, dir}      disparo de teia (Q, botão esquerdo, contra-ataque; id = id do projétil)
//   webhit  {target, kind, at, n?}   kind "slow" (Casulo), "stack" (Enredo, n pilhas) ou "root" (4 pilhas: preso)
//   strike  {step 0..2, hit, dir}    golpe do combo
//   dodge   {dir, dur}               esquiva
//   flip    {dir +1|-1, dur}         mortal do salto duplo
//   zip     {target, enemy, hand}    web-zip começou; zipEnd {at} terminou
//   fieldShot {from, to, dur} / fieldSet {id, at, radius, dur} / fieldExpire {id}   Campo de Teia
//   clingStart {at, dir} / wallJump {dir}   Aderência
//   quake   {dur, leap}              início da R; quakeBlast {at, radius, targets}
// ---------------------------------------------------------------------------------------------

const cdOf = (k: AbilityKey) => TECELAO.habilidades.find((h) => h.key === k)?.recarga ?? 0;
const CD = { Q: cdOf("Q"), E: cdOf("E"), SHIFT: cdOf("SHIFT"), V: cdOf("V"), RMB: cdOf("RMB") };
/** Reflexo Acrobático em cargas: 2 esquivas, cada uma volta em 6 s (0,35 s entre uma e outra). */
const DODGE_CHARGES = { max: 2, regen: 6, gap: 0.35 };

const MELEE = { range: 2.4, half: 0.8, gaps: [0.36, 0.36, 0.52] as const, comboReset: 1.1, kick: 3 };
const Q_DAMAGE = 40, Q_SLOW = 0.65, Q_SLOW_T = 2, Q_LOCK = 1.5, Q_SPEED = 55, Q_LIFE = 0.9, MARK_T = 3;
/** Botão esquerdo: teia rápida à distância (3,2 por segundo); colado, golpe acrobático. */
const WEB = { dmg: 16, interval: 0.3125, range: 28, speed: 80, melee: 2.8, meleeDmg: 34 };
/** Enredo: cada teia soma uma pilha (lentidão por pilha); na última, prende. `immune` = intervalo mínimo entre duas prisões no mesmo alvo. */
const ENREDO = { max: 4, perStack: 0.07, seconds: 4, root: 0.8, immune: 6 };
const COUNTER = { dmg: 25, range: 26 };
const STING = { dmg: 55, radius: 3.2, push: 9, speedFloor: 1.9, markBonus: 25 };
const KILL_CDCUT = 2.5;
const DODGE_T = 0.35, DODGE_SPEED = 13;
/** Balanço de Teia em cargas: até 5 teias seguidas (com 0,25 s entre uma e outra); cada fio volta em 3 s. */
const FIO = { max: 4, regen: 3.5, chain: 0.25 };
const SWING = { minLen: 5, maxLen: 24, maxT: 4.5, minHold: 0.22, pump: 9, kick: 7, drag: 0.12, release: 1.18, cdAfter: 0.9, gravity: 0.92, minAnchor: 10, pullMax: 16 };
const ZIP = { speed: 34, range: 30, maxT: 1.3, hit: 1.9, ground: 1.4, tolerance: 1.4, pull: 7, fov: 10 };
/** Campo de Teia: a cápsula voa até onde a mira acerta (`reach` m, `speed` m/s) e abre uma área de `radius` m (altura `height` m) por `seconds` s. */
const FIELD = { radius: 5, height: 7, seconds: 5, slow: 0.55, reach: 28, speed: 45, max: 2 };
const R = { damage: 150, root: 2, radius: 10, delay: 0.6, leap: 10.5, pullRadius: 13, pullSpeed: 8, haste: 1.25, hasteT: 3 };
/** Golpe no ar +25% e derruba um pouco; teia marcada estoura com +20; salto do balanço. */
const MOMENTUM = { air: 1.25, entangledBonus: 20, swingJump: { fwd: 7, up: 8.5 } };
const AIR_JUMP = 7.8;
/** Aderência: fôlego (s) na parede, velocidades (m/s) de subida e descida, alcance da parede (m) e impulso do salto de parede. */
const CLING = { stamina: 3, climb: 4, slide: 1.2, down: 4, reach: 0.9, jumpOut: 8.5, jumpUp: 10, jumpWindow: 0.35, regrip: 0.3, ledge: { up: 6, fwd: 3 } };

interface Zip { active: boolean; t: number; target: V; dist0: number; enemy: string | null; hand: 0 | 1; kick?: boolean; /** balanço de pêndulo: comprimento da corda */ swing?: number }
interface Field { id: number; pos: V; until: number; inside: Record<string, boolean> }
interface State {
  airJumps: number; speedMult: number;
  /** Fim da cadência do botão esquerdo e, por alvo, até quando ele não pode ser preso de novo pelo Enredo. */
  nextWeb: number; enredoImmune: Record<string, number>;
  combo: number; lastAtk: number; nextAtk: number; hand: 0 | 1;
  dodgeActive: boolean; dodgeUntil: number; dodgeDir: V;
  zip: Zip | null; zipK: number;
  /** Aderência na parede: grudado agora, segundos de fôlego gastos, para que lado fica a parede, quando soltou e se estava subindo. */
  cling: boolean; clingT: number; clingDir: V; clingEndAt: number; regripAt: number; climbing: boolean;
  /** Campos de Teia ativos e cargas do Reflexo Acrobático. */
  fields: Field[]; fieldSeq: number; dodge: ChargePool;
  /** Cargas do Balanço de Teia: dá para encadear até FIO.max seguidas; cada carga volta depois de FIO.regen s. */
  fio: ChargePool;
  /** Instante do último pulo que soltou o balanço (o salto duplo do mesmo quadro não vale). */
  swingJumpAt: number;
  /** Cópia da mira para a camada visual posar o braço. */
  aim: V;
}

const st = (c: Combatant) => c.kit as unknown as State;

function freshState(): State {
  return {
    airJumps: 1, speedMult: TECELAO.velocidade / BODY.walk, nextWeb: 0, enredoImmune: {},
    combo: 0, lastAtk: -9, nextAtk: 0, hand: 0,
    dodgeActive: false, dodgeUntil: 0, dodgeDir: v(0, 0, -1),
    zip: null, zipK: 0, cling: false, clingT: 0, clingDir: v(0, 0, -1), clingEndAt: -9, regripAt: 0, climbing: false,
    fields: [], fieldSeq: 1, dodge: newCharges(DODGE_CHARGES.max, DODGE_CHARGES.regen, DODGE_CHARGES.gap), fio: newCharges(FIO.max, FIO.regen, FIO.chain), swingJumpAt: -9,
    aim: v(0, 0, -1),
  };
}

/** Mão do mesmo lado da âncora (com o alvo do outro lado o braço da teia cruzava o corpo); quase de frente, segue o revezamento. */
const handToward = (c: Combatant, p: V, alt: 0 | 1): 0 | 1 => {
  const lat = (p.x - c.pos.x) * -Math.cos(c.yaw) + (p.z - c.pos.z) * Math.sin(c.yaw); // mesmo vetor de `side(c, 0)`
  return Math.abs(lat) < 1.2 ? alt : lat > 0 ? 0 : 1;
};
const side = (c: Combatant, hand: 0 | 1): V => { const y = c.yaw; return v(-Math.cos(y) * (hand === 0 ? 1 : -1), 0, Math.sin(y) * (hand === 0 ? 1 : -1)); };
const lockRefresh = (c: Combatant, s: State) => { c.moveLock = s.dodgeActive || !!s.zip?.active; };

/** Parede ao alcance (0,9 m na altura do peito): testa o rumo do movimento, a frente, os lados e a parede em que já estava colado. */
function findWall(self: Combatant, s: State, input: Input, w: World): V | null {
  const a = v(self.pos.x, self.pos.y + 1.1, self.pos.z), f = yawDir(self.yaw);
  const cand: V[] = [];
  if (Math.hypot(input.move.x, input.move.z) > 0.1) cand.push(norm(v(input.move.x, 0, input.move.z)));
  if (s.clingEndAt > -9 || s.cling) cand.push(s.clingDir);
  cand.push(f, v(-f.z, 0, f.x), v(f.z, 0, -f.x), v(-f.x, 0, -f.z));
  for (const d of cand) if (w.rayEnd(a, v(a.x + d.x * CLING.reach, a.y, a.z + d.z * CLING.reach)).blocked) return norm(d);
  return null;
}

/** Campo de Teia: quem está dentro (cilindro de `radius` x `height`) fica lento, não voa e leva a marca ao entrar. */
function tickFields(self: Combatant, s: State, w: World) {
  s.fields = s.fields.filter((f) => {
    if (w.time >= f.until) { w.fx("fieldExpire", self, { id: f.id }); return false; }
    const now: Record<string, boolean> = {};
    for (const o of w.enemiesOf(self)) {
      const dy = o.pos.y - f.pos.y;
      if (dist2D(o.pos, f.pos) > FIELD.radius + o.radius || dy < -2.5 || dy > FIELD.height) continue;
      now[o.id] = true;
      w.applyStatus(o, "slow", 0.3, FIELD.slow);
      w.applyStatus(o, "flightLock", 0.3);
      if (!f.inside[o.id]) { w.applyStatus(o, "entangled", MARK_T, 1); w.fx("webhit", self, { target: o.id, kind: "slow", air: !o.grounded, at: { ...o.pos } }); }
    }
    f.inside = now;
    return true;
  });
}

/** Campo de Teia: a cápsula sai da mão, voa até onde a mira acerta (parede, chão ou o ar à frente) e explode em teia. */
function castField(self: Combatant, s: State, input: Input, w: World) {
  const eye = v(self.pos.x, self.pos.y + 1.4, self.pos.z), aim = norm(input.aim);
  const ray = w.rayEnd(eye, v(eye.x + aim.x * FIELD.reach, eye.y + aim.y * FIELD.reach, eye.z + aim.z * FIELD.reach));
  let at: V;
  if (ray.blocked) at = v(ray.end.x - aim.x * 0.3, Math.max(0, ray.end.y - 0.3), ray.end.z - aim.z * 0.3);
  else if (aim.y < -0.05 && -eye.y / aim.y < FIELD.reach) { const tg = -eye.y / aim.y; at = v(eye.x + aim.x * tg, 0, eye.z + aim.z * tg); }
  else { const f = flat(input.aim); at = v(self.pos.x + f.x * 12, 0, self.pos.z + f.z * 12); }
  const r = Math.hypot(at.x, at.z);
  if (r > 30) { at.x *= 30 / r; at.z *= 30 / r; }
  const dur = Math.max(0.12, dist(eye, at) / FIELD.speed);
  const id = s.fieldSeq++;
  w.fx("fieldShot", self, { from: { ...eye }, to: { ...at }, dur, hand: s.hand });
  s.hand = (1 - s.hand) as 0 | 1;
  w.schedule(dur, (ww) => {
    if (!self.alive) return;
    s.fields.push({ id, pos: at, until: ww.time + FIELD.seconds, inside: {} });
    while (s.fields.length > FIELD.max) { const old = s.fields.shift()!; ww.fx("fieldExpire", self, { id: old.id }); }
    ww.fx("fieldSet", self, { id, at: { ...at }, radius: FIELD.radius, dur: FIELD.seconds });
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
      if (w.hasStatus(o, "entangled")) { dmg += STING.markBonus; w.clearStatus(o, "entangled"); w.fx("webPop", self, { at: { x: o.pos.x, y: o.pos.y + o.height / 2, z: o.pos.z } }); }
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
  let hand = s.hand; s.hand = (1 - s.hand) as 0 | 1;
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
    hand = handToward(self, a, hand); s.hand = (1 - hand) as 0 | 1;
    s.zip = { active: true, t: 0, target: a, dist0: len0, enemy: null, hand, swing: len0 };
    // arrancada: um chute tangente na direção da mira dá o primeiro arco
    const fw = norm(flat(aim)); self.vel.x += fw.x * SWING.kick; self.vel.z += fw.z * SWING.kick; if (self.vel.y < 8) self.vel.y = 8; // saltinho ao lançar a teia
    w.fx("zip", self, { target: { ...a }, enemy: null, hand, swing: true });
    lockRefresh(self, s);
    return true;
  }
  hand = handToward(self, target, hand); s.hand = (1 - hand) as 0 | 1;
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
        ww.applyStatus(t, "entangled", MARK_T, 1); // marca: o próximo golpe ou o Estilingue leva bônus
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
    if (w.hasStatus(best, "entangled")) { dmg += MOMENTUM.entangledBonus; w.clearStatus(best, "entangled"); w.fx("webPop", self, { at: { x: best.pos.x, y: best.pos.y + best.height / 2, z: best.pos.z } }); }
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

/** Botão esquerdo à distância: cada teia soma 1 pilha de Enredo (7% de lentidão); a 4ª prende por 0,8 s, no máximo uma vez a cada 6 s por alvo. */
function fireBasicWeb(self: Combatant, s: State, input: Input, w: World) {
  s.nextWeb = w.time + WEB.interval;
  spawnWeb(self, s, norm(input.aim), "basic", WEB.dmg, WEB.range, (t, ww) => {
    const n = Math.min(ENREDO.max, ww.statusValue(t, "enredo", 0) + 1);
    ww.applyStatus(t, "enredo", ENREDO.seconds, n);
    const sl = ENREDO.perStack * n;
    if (ww.statusValue(t, "slow", 0) <= sl) ww.applyStatus(t, "slow", ENREDO.seconds, sl); // não rebaixa uma lentidão mais forte (Casulo, Campo)
    if (n >= ENREDO.max && ww.time >= (s.enredoImmune[t.id] ?? 0)) {
      s.enredoImmune[t.id] = ww.time + ENREDO.immune;
      ww.clearStatus(t, "enredo");
      ww.applyStatus(t, "root", ENREDO.root);
      ww.fx("webhit", self, { target: t.id, kind: "root", air: !t.grounded, at: { ...t.pos }, n });
    } else ww.fx("webhit", self, { target: t.id, kind: "stack", air: !t.grounded, at: { ...t.pos }, n });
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

function ultimate(self: Combatant, s: State, w: World, rooted: boolean) {
  self.ult = 0;
  endZip(self, s, w, false);
  if (!rooted) { self.vel.y = R.leap; self.grounded = false; } // preso no chão, a explosão sai no lugar
  // puxa de leve quem está por perto para dentro do raio, antes de prender
  const pull = (ww: World) => { for (const o of ww.inCircle(self, self.pos, R.pullRadius)) { const to = sub(self.pos, o.pos), d = Math.hypot(to.x, to.z); if (d > R.radius * 0.5) { o.vel.x += (to.x / d) * R.pullSpeed; o.vel.z += (to.z / d) * R.pullSpeed; } } };
  w.applyStatus(self, "intangible", R.delay + 0.05); // girando no ar: sem dano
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
    ww.applyStatus(self, "haste", R.hasteT, R.haste); // fuga rápida depois da explosão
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
    tickFields(self, s, w);
    // cargas do Balanço de Teia: uma volta por FIO.regen s; o ícone de recarga mostra o tempo até a próxima (ou a espera entre teias seguidas)
    stepCharges(s.fio, w.dt); stepCharges(s.dodge, w.dt);
    self.cd.SHIFT = iconCooldown(s.fio, now);
    self.cd.RMB = iconCooldown(s.dodge, now);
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
    // Aderência: no ar, encostado numa parede e segurando Pular, cola nela. Empurrar contra a parede sobe, ficar parado desliza, afastar desce.
    // Pular de novo (solta e aperta, até 0,35 s depois) salta da parede com impulso. O fôlego (3 s) só volta no chão.
    const wasCling = s.cling;
    if (self.grounded) { s.clingT = 0; s.climbing = false; }
    s.cling = false;
    const free = !s.zip?.active && !s.dodgeActive && !rooted;
    if (input.jumpPressed && free && !self.grounded && (wasCling || now - s.clingEndAt < CLING.jumpWindow) && s.clingEndAt > -9) {
      s.clingEndAt = -9; s.regripAt = now + CLING.regrip; s.airJumps = 1; s.swingJumpAt = now;
      self.vel.x = -s.clingDir.x * CLING.jumpOut; self.vel.z = -s.clingDir.z * CLING.jumpOut; self.vel.y = CLING.jumpUp;
      w.fx("wallJump", self, { dir: { x: s.clingDir.x, z: s.clingDir.z } });
    } else if (input.jump && free && !self.grounded && s.clingT < CLING.stamina && now >= s.regripAt) {
      const wd = findWall(self, s, input, w);
      if (wd) {
        s.cling = true; s.clingDir = wd;
        if (!wasCling) w.fx("clingStart", self, { at: { x: self.pos.x + wd.x * 0.5, y: self.pos.y + 1.1, z: self.pos.z + wd.z * 0.5 }, dir: { x: wd.x, z: wd.z } });
      } else if (wasCling && s.climbing) {
        // topo da parede: um pulinho para a frente leva o corpo para cima da borda
        self.vel.y = Math.max(self.vel.y, CLING.ledge.up); self.vel.x += s.clingDir.x * CLING.ledge.fwd; self.vel.z += s.clingDir.z * CLING.ledge.fwd;
      }
    }
    if (s.cling) {
      s.clingT += w.dt;
      const into = input.move.x * s.clingDir.x + input.move.z * s.clingDir.z;
      s.climbing = into > 0.3;
      const vy = into > 0.3 ? CLING.climb : into < -0.3 ? -CLING.down : -CLING.slide;
      self.vel.x = s.clingDir.x * 0.4; self.vel.z = s.clingDir.z * 0.4; self.vel.y = vy; s.airJumps = 1;
    } else {
      if (wasCling) s.clingEndAt = now;
      s.climbing = false;
    }
    if (s.zip?.active) { if (s.zip.swing) tickSwing(self, s, w, input); else tickZip(self, s, w); }
    lockRefresh(self, s);

    // Salto duplo: um impulso extra no ar; dois toques no mesmo quadro no chão dão um salto alto com mortal.
    if (!rooted && !s.dodgeActive) {
      if (input.jumpPressed && !self.grounded && !s.cling && s.airJumps > 0 && s.swingJumpAt !== now) {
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
    if (input.pressed.RMB && canSpend(s.dodge, now) && !rooted && !s.dodgeActive) { endZip(self, s, w, false); spendCharge(s.dodge, now); self.cd.RMB = iconCooldown(s.dodge, now); startDodge(self, s, input, w); counterWeb(self, s, input, w); }
    if (input.pressed.E && self.cd.E <= 0 && !rooted && !s.dodgeActive) { endZip(self, s, w, false); if (startZip(self, s, input, w, true)) self.cd.E = CD.E; }
    if (input.pressed.SHIFT && canSpend(s.fio, now) && !rooted && !s.dodgeActive) {
      spendCharge(s.fio, now);
      self.cd.SHIFT = iconCooldown(s.fio, now);
      endZip(self, s, w, false); startZip(self, s, input, w);
    }
    if (input.pressed.V && self.cd.V <= 0) { self.cd.V = CD.V; castField(self, s, input, w); }
    if (input.pressed.R && self.ult >= 100) ultimate(self, s, w, rooted);
  },

  // bônus de recarga de fora (Treino, coleta, Sobrecarga...): as cargas do Balanço de Teia e da esquiva também andam
  cutCd(self, key, seconds) {
    const s = st(self), pool = key === "SHIFT" ? s.fio : key === "RMB" ? s.dodge : null;
    if (!pool) return;
    cutRecharge(pool, seconds);
    self.cd[key] = pool.n > 0 ? 0 : pool.t; // o próximo quadro refaz o ícone com a espera entre usos
  },
  refillCd(self) {
    const s = st(self); fillCharges(s.fio); fillCharges(s.dodge); self.cd.SHIFT = 0; self.cd.RMB = 0;
  },

  // Instinto Predador: cada abate encurta em 2,5 s as recargas que estão correndo.
  onHit(self, target, _amount, w) {
    if (target.hp > 0 || target.cls || target.ctrl === "dummy") return;
    for (const k of ["Q", "E", "V"] as const) self.cd[k] = Math.max(0, self.cd[k] - KILL_CDCUT);
    const s = st(self); cutRecharge(s.fio, KILL_CDCUT); cutRecharge(s.dodge, KILL_CDCUT);
    w.fx("predator", self, {});
  },

  fov(self) { return FOV.base + ZIP.fov * st(self).zipK; },

  hud(self) {
    const s = st(self);
    return {
      resources: [
        { label: "Saltos", value: self.grounded ? 2 : s.airJumps, max: 2 },
        { label: "Fios de teia", value: s.fio.n, max: FIO.max },
        { label: "Fôlego na parede", value: Math.max(0, CLING.stamina - s.clingT), max: CLING.stamina },
        { label: "Campos", value: s.fields.length, max: FIELD.max },
      ],
      charges: [{ key: "SHIFT", n: s.fio.n, max: s.fio.max, t: s.fio.t }, { key: "RMB", n: s.dodge.n, max: s.dodge.max, t: s.dodge.t }],
    };
  },
};

export const createTecelaoVisual: VisualFactory = createTecelaoVisualImpl;
