import type { Combatant, HeroKit, Input, World } from "./kit.ts";
import { add, dist2D, flat, norm, scale, sub, v, yawDir } from "./math.ts";
import { GRAVITY } from "./constants.ts";
import type { HeroId } from "./types";

export type MinionCls = "scout" | "gunner" | "tank" | "leaper" | "sniper" | "tower" | "drone";

/** Números das 3 classes comuns da Horda (vida base; cresce 6% por onda). */
export const MINION = {
  // Ritmo da Horda: a maioria anda devagar e aguenta mais, para dar tempo de ler quem vem e de onde. Só o Rastejante (variante do saltador) é rápido.
  scout: { nome: "Batedor", hp: 165, speed: 5.4, radius: 0.4, height: 1.6, dmg: 14, range: 2.3, cooldown: 0.9 },
  gunner: { nome: "Atirador", hp: 250, speed: 3.9, radius: 0.42, height: 1.7, dmg: 12, range: 30, cooldown: 3.4 },
  tank: { nome: "Blindado", hp: 900, speed: 3.1, radius: 0.62, height: 2.2, dmg: 32, range: 3.2, cooldown: 2.8, shieldArc: 100, shieldCut: 0.75 },
  /** Salta por cima de muros e cai em cima de você: aviso no chão de 0,5 s, dano em área ao pousar. */
  leaper: { nome: "Saltador", hp: 210, speed: 5.2, radius: 0.42, height: 1.6, dmg: 16, range: 2.3, cooldown: 1.0, leapMin: 6, leapMax: 17, leapCd: 6, leapWind: 0.5, leapDmg: 26, leapRadius: 2.5 },
  /** Fica longe e dá um tiro só, forte: a linha vermelha mostra o caminho por 1,1 s antes. */
  sniper: { nome: "Franco-atirador", hp: 180, speed: 3.5, radius: 0.4, height: 1.8, dmg: 38, range: 48, cooldown: 5.4, wind: 1.1 },
  /** Voa baixo até você, pisca e explode em área depois de 0,7 s. Dá para derrubar antes. */
  drone: { nome: "Drone Bombardeiro", hp: 80, speed: 6.2, radius: 0.4, height: 1, dmg: 0, range: 4, cooldown: 99, hover: 4.5, fuse: 0.7, boomDmg: 36, boomRadius: 3.2 },
  /** Objetivo da onda: parada, alta, atira bolas lentas com aviso. Não conta no limite de inimigos. */
  tower: { nome: "Torre Sombria", hp: 1100, speed: 0.01, radius: 1.3, height: 7, dmg: 30, range: 44, cooldown: 3.4, wind: 0.9 },
} as const;

/**
 * Rostos da Horda: os inimigos corpo a corpo (batedor, saltador, blindado) sorteiam um personagem e um tamanho a partir do id.
 * Só do id e da classe, sem gastar o `rng` da partida: a sequência das ondas não muda e o cliente online, que recebe apenas
 * `cls` e `scale`, escolhe o mesmo rosto do servidor sem campo novo no protocolo.
 * `alt` = altura em metros do modelo com tamanho 1; `tam` = faixa do tamanho; `hp` e `vel` multiplicam a classe.
 */
export interface Variant {
  id: string; nome: string; cls: "scout" | "leaper" | "tank" | "gunner" | "sniper";
  /** Peso em cada estilo de horda, na ordem de `TEMAS` (Infectados, Presídio, Circo). Peso baixo, mas não zero, é a "mistura" entre estilos. */
  peso: readonly [number, number, number];
  tam: [number, number]; hp: number; vel: number; dmg: number; alt: number;
  /** Clipes do `clips.json`: jeito de andar, correr, disparar (acima de ~5 m/s) e o golpe. `golpe` = ritmo da animação do golpe. */
  anim: { walk: string; run: string; sprint: string; atk: string; golpe: number; idle?: string; death?: string; back?: string; left?: string; right?: string; leap?: string; tell?: string };
  /** Só atiradores: arma na mão do modelo (o pacote de humanos vem sem arma). */
  arma?: "fuzil" | "sniper";
}
/** Animações dos humanos armados (pacote Shooter): mira parada, anda/corre com o fuzil, anda de costas e de lado, tiro e morte. */
const ATIRADOR = { walk: "atirador/walk", run: "atirador/run", sprint: "atirador/run", atk: "atirador/fire", golpe: 1, idle: "atirador/idle", death: "atirador/die", back: "atirador/back", left: "atirador/strafe_l", right: "atirador/strafe_r" } as const;
export const VARIANTS: readonly Variant[] = [
  { id: "prisioneiro", nome: "Prisioneiro", cls: "scout", peso: [1, 4, 0.5], tam: [0.92, 1.1], hp: 1, vel: 1, dmg: 1, alt: 1.78, anim: { walk: "horda/walk", run: "horda/injured_run", sprint: "horda/zombie_run", atk: "horda/zombie_punch", golpe: 1.2, idle: "horda/idle", death: "horda/death" } },
  { id: "escoteira", nome: "Escoteira Infectada", cls: "scout", peso: [4, 0.5, 1], tam: [0.8, 0.95], hp: 0.8, vel: 1, dmg: 0.85, alt: 1.62, anim: { walk: "horda/walk", run: "horda/zombie_run", sprint: "horda/zombie_run", atk: "horda/zombie_attack", golpe: 1.2, idle: "horda/idle", death: "horda/death" } },
  { id: "palhaco", nome: "Palhaço Pálido", cls: "scout", peso: [0.5, 1.5, 4], tam: [0.95, 1.12], hp: 1.1, vel: 1.06, dmg: 1.1, alt: 1.86, anim: { walk: "walk", run: "horda/injured_run", sprint: "run", atk: "horda/zombie_punch", golpe: 1.3, idle: "horda/idle", death: "horda/death" } },
  { id: "parasita", nome: "Parasita", cls: "leaper", peso: [1, 1, 1], tam: [0.9, 1.1], hp: 1, vel: 1, dmg: 1.05, alt: 1.74, anim: { walk: "horda/walk", run: "horda/zombie_run", sprint: "horda/zombie_run", atk: "horda/zombie_attack", golpe: 1.3, idle: "horda/idle", death: "horda/death", leap: "horda/leap", tell: "horda/scream" } },
  { id: "zumbia", nome: "Soldada Infectada", cls: "leaper", peso: [1, 3, 1], tam: [0.92, 1.05], hp: 1.1, vel: 1.05, dmg: 1.1, alt: 1.8, anim: { walk: "horda/walk", run: "horda/zombie_run", sprint: "horda/zombie_run", atk: "horda/zombie_attack", golpe: 1.3, idle: "horda/idle", death: "horda/death", leap: "horda/leap", tell: "horda/scream" } },
  { id: "ch10", nome: "Rastejante", cls: "leaper", peso: [0.7, 0.2, 0.4], tam: [0.72, 0.88], hp: 0.7, vel: 1.9, dmg: 0.9, alt: 1.77, anim: { walk: "horda/crawl", run: "horda/crawl_run", sprint: "horda/crawl_run", atk: "horda/bite", golpe: 1.3, idle: "horda/crawl", death: "horda/death", leap: "horda/leap", tell: "horda/scream" } },
  { id: "abobora", nome: "Abóbora Brutal", cls: "tank", peso: [3, 1, 2], tam: [1.05, 1.25], hp: 1, vel: 1, dmg: 1.1, alt: 2.35, anim: { walk: "horda/walk", run: "horda/injured_run", sprint: "horda/injured_run", atk: "horda/mutant_punch", golpe: 1, idle: "horda/idle", death: "horda/death" } },
  { id: "warrok", nome: "Warrok", cls: "tank", peso: [1, 3, 1], tam: [1.08, 1.3], hp: 1.4, vel: 0.9, dmg: 1.35, alt: 2.7, anim: { walk: "horda/walk", run: "horda/zombie_run", sprint: "horda/zombie_run", atk: "horda/mutant_punch", golpe: 1, idle: "horda/idle", death: "horda/death" } },
  // humanos armados: o atirador (que antes era um drone que pairava) e o franco-atirador agora andam no chão
  { id: "soldado", nome: "Soldado", cls: "gunner", peso: [2, 3, 1], tam: [0.96, 1.06], hp: 1, vel: 1, dmg: 1, alt: 1.79, anim: ATIRADOR, arma: "fuzil" },
  { id: "exo", nome: "Exo", cls: "gunner", peso: [2, 1, 3], tam: [0.98, 1.1], hp: 1.15, vel: 0.95, dmg: 1.1, alt: 1.8, anim: ATIRADOR, arma: "fuzil" },
  { id: "arqueira", nome: "Caçadora", cls: "sniper", peso: [3, 1, 2], tam: [0.94, 1.02], hp: 0.9, vel: 1.05, dmg: 1, alt: 1.8, anim: ATIRADOR, arma: "sniper" },
  { id: "vanguarda", nome: "Vanguarda", cls: "sniper", peso: [1, 3, 2], tam: [1, 1.1], hp: 1.1, vel: 0.95, dmg: 1.1, alt: 1.82, anim: ATIRADOR, arma: "sniper" },
];
/**
 * Estilos de horda: cada onda sorteia os inimigos pesando um estilo (as ondas vêm em pares: 1-2 Infectados, 3-4 Presídio, 5-6 Circo, e repete).
 * A letra do estilo é a primeira do id do inimigo ("i12", "p13", "c14"), então o cliente online enxerga o mesmo estilo sem campo novo no protocolo.
 */
export const TEMAS = [{ id: "i", nome: "Infectados" }, { id: "p", nome: "Presídio" }, { id: "c", nome: "Circo" }] as const;
export const themeOf = (wave: number) => TEMAS[Math.floor(Math.max(0, wave - 1) / 2) % TEMAS.length];
const themeIdx = (id: string) => TEMAS.findIndex((t) => t.id === id[0]);
/** murmur3 fmix32: espalha bem ids parecidos ("m7", "m8"...). */
export function hashId(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16;
  return h >>> 0;
}
export function variantOf(cls: string | undefined, id: string): Variant | null {
  if (cls !== "scout" && cls !== "leaper" && cls !== "tank" && cls !== "gunner" && cls !== "sniper") return null;
  const list = VARIANTS.filter((x) => x.cls === cls), ti = themeIdx(id);
  const w = (x: Variant) => (ti >= 0 ? x.peso[ti] : (x.peso[0] + x.peso[1] + x.peso[2]) / 3); // id sem estilo (réplicas antigas, testes): média
  const tot = list.reduce((a, x) => a + w(x), 0);
  let r = ((hashId(id) & 0xffff) / 0x10000) * tot;
  for (const x of list) { r -= w(x); if (r < 0) return x; }
  return list[list.length - 1];
}
/** Tamanho sorteado (dentro de `tam`) do inimigo. */
export function sizeOf(v: Variant, id: string): number { return v.tam[0] + (((hashId(id) >>> 16) & 0xffff) / 0x10000) * (v.tam[1] - v.tam[0]); }
/** Vida cresce mais devagar que a altura (tamanho^1,6) e a velocidade cai um pouco nos grandes. */
export const sizeHp = (size: number) => Math.pow(size, 1.6);
export const sizeSpeed = (size: number) => 1 / Math.pow(size, 0.35);

export const BOSS_HP_MULT = 3.6;
export const BOSS_SCALE = 1.35;
export const BOSS_EVERY = 5;
/** A partir desta onda os chefes vêm em dupla; antes, um por marco. */
export const BOSS_PAIR_FROM = 25;
/** A vida dos chefes cresce 20% a cada ciclo de 20 ondas. */
export const BOSS_CYCLE = 20;
export const BOSS_CYCLE_HP = 0.2;
export const bossHpScale = (wave: number) => 1 + BOSS_CYCLE_HP * Math.floor((wave - 1) / BOSS_CYCLE);
/** Recompensa ao derrubar o último chefe da onda. */
export const VICTORY_OVERCHARGE = { seconds: 12, cdrate: 0.2, revivePct: 0.75 };
export const WAVE_BREAK = 8;
export const MAX_ENEMIES = 26;

/**
 * Tamanho do grupo: humanos contam 1 e aliados da máquina 0,4 (ajudam, mas não jogam como uma pessoa).
 * Sozinho com 3 bots dá 2,2; quatro pessoas dão 4. Cada faixa muda quantidade, vida, chefe e portais.
 */
export interface PartyScale { n: number; count: number; hp: number; boss: number; maxEnemies: number; portals: number; extraTank: number; extraGunner: number }
export function partyScale(humans: number, bots: number): PartyScale {
  const n = Math.max(1, Math.min(4, humans + 0.4 * bots));
  return {
    n,
    count: 0.55 + 0.25 * n,                 // 1: 0,8  2: 1,05  3: 1,3  4: 1,55
    hp: 0.85 + 0.12 * (n - 1),              // inimigos comuns: 0,85 a 1,21
    boss: 0.8 + 0.45 * (n - 1),             // vida do chefe: 0,8 a 2,15
    maxEnemies: Math.min(40, Math.round(18 + 5 * n)),
    portals: n >= 3 ? 1 : 0,                // 3 ou mais: um portal a mais por onda
    extraTank: n >= 3 ? 1 : 0,
    extraGunner: n >= 2.5 ? 1 : 0,
  };
}
/**
 * De quais portais a próxima onda sai. Imprevisível de propósito: às vezes um só (emboscada),
 * às vezes dois ou três, às vezes todos (cerco), e nunca igual à onda anterior. Dentro do conjunto,
 * os portais têm pesos desiguais, então um deles costuma despejar mais que os outros.
 * Grupos pequenos pegam menos cercos; ondas altas, mais.
 */
export function pickSpawnSet(rng: () => number, labels: string[], prev: string[], wave: number, partyN: number): { labels: string[]; weights: number[] } {
  const total = labels.length;
  const siege = Math.min(0.32, 0.06 + wave * 0.012) * (partyN < 1.5 ? 0.5 : 1);
  const w1 = 0.2, w2 = 0.3, w3 = 0.3;
  const roll = rng() * (w1 + w2 + w3 + siege);
  let n = roll < w1 ? 1 : roll < w1 + w2 ? 2 : roll < w1 + w2 + w3 ? 3 : total;
  n = Math.max(1, Math.min(total, n));
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  let pick: string[] = [];
  for (let tries = 0; tries < 8; tries++) {
    const bag = [...labels];
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    pick = bag.slice(0, n);
    if (!same(pick, prev) || total === n && prev.length === total && tries > 3) break;
    if (same(pick, prev) && total === n) n = Math.max(1, n - 1); // cerco repetido vira um conjunto menor
  }
  const weights = pick.map(() => 0.4 + rng() * 1.2);
  return { labels: pick, weights };
}
export const SOLO_SCALE = partyScale(1, 0);

export interface WavePlan { wave: number; scout: number; gunner: number; tank: number; leaper: number; sniper: number; drone: number; boss: number; isBoss: boolean; hpScale: number }

/** Composição de cada onda. Onda de chefe (5, 10, 15...) traz 1 chefe (2 a partir da onda 25) e só um punhado de batedores. */
export function wavePlan(wave: number, party: PartyScale = partyScale(2.2, 0)): WavePlan {
  const isBoss = wave % BOSS_EVERY === 0;
  const hpScale = (1 + 0.06 * (wave - 1)) * party.hp;
  const k = party.count, r = (x: number) => Math.round(x * k);
  if (isBoss) return { wave, scout: Math.max(2, r(4)), gunner: 0, tank: 0, leaper: wave >= 10 ? r(2) : 0, sniper: 0, drone: wave >= 10 ? r(2) : 0, boss: wave >= BOSS_PAIR_FROM ? 2 : 1, isBoss, hpScale };
  const gunner = wave >= 2 ? Math.min(6 + party.extraGunner * 2, r(1 + Math.floor((wave - 2) / 2)) + (wave >= 4 ? party.extraGunner : 0)) : 0;
  const tank = Math.min(4 + party.extraTank, r(Math.floor(wave / 3)) + (wave >= 6 ? party.extraTank : 0));
  const leaper = wave >= 3 ? Math.min(6, r(1 + Math.floor((wave - 3) / 2))) : 0;
  const sniper = wave >= 5 ? Math.min(3, r(Math.floor(wave / 5)) + (wave >= 12 ? 1 : 0)) : 0;
  // quem pula e quem atira de longe entra no lugar de parte dos batedores, para o total não explodir
  const scout = Math.max(2, Math.min(Math.round(14 * k), r(3 + wave)) - Math.floor((leaper + sniper) / 2));
  const drone = wave >= 4 ? Math.min(5, r(Math.floor(wave / 4))) : 0;
  return { wave, scout, gunner, tank, leaper, sniper, drone, boss: 0, isBoss, hpScale };
}

/** Elites sombrios (heróis corrompidos) nas ondas normais: a partir da 7; mais cedo e em maior número com grupo grande. */
export function eliteCount(wave: number, party: PartyScale): number {
  if (wave < 7 || wave % BOSS_EVERY === 0) return 0;
  return 1 + (wave >= 14 ? 1 : 0) + (wave >= 22 ? 1 : 0) + (party.n >= 3 ? 1 : 0);
}
export const ELITE = { hpMult: 2.6, scale: 1.2 };

/**
 * Diretor da Horda (ideia do Diretor de IA de Left 4 Dead, versão leve): a onda tem sempre os mesmos inimigos, mas só uma abertura entra de
 * uma vez; o resto espera numa reserva e sai em grupos. O ritmo segue o estresse do grupo: calmo (vida alta, pouco dano recente, poucos
 * inimigos vivos) empurra mais e mais rápido; tenso (vida baixa, muito dano, aliado caído) dá respiro. Nunca muda vida, dano nem a quantidade.
 */
export type DirectorMood = "calm" | "normal" | "tense";
export const DIRECTOR = { openMin: 6, openFrac: 0.55, failsafe: 45, emptyMax: 3 };
/** Quantos entram de cara. Ondas pequenas (até `openMin`) entram inteiras, como antes. */
export const directorOpen = (total: number) => Math.min(total, Math.max(DIRECTOR.openMin, Math.ceil(total * DIRECTOR.openFrac)));
export function directorBeat(s: { hpFrac: number; dmgFrac: number; downed: number; foes: number; open: number }): { mood: DirectorMood; interval: number; group: number } {
  if (s.hpFrac < 0.45 || s.dmgFrac > 0.25 || s.downed > 0) return { mood: "tense", interval: 9, group: 1 };
  if (s.hpFrac >= 0.7 && s.dmgFrac < 0.08 && s.foes <= Math.max(2, Math.round(s.open * 0.4))) return { mood: "calm", interval: 2.5, group: 4 };
  return { mood: "normal", interval: 5, group: 2 };
}
/** Mistura as classes na proporção do plano (sem sorteio): a abertura e a reserva têm a mesma cara da onda. */
export function directorOrder<T extends string>(counts: [T, number][]): T[] {
  const items: { cls: T; k: number }[] = [];
  for (const [cls, n] of counts) for (let i = 0; i < n; i++) items.push({ cls, k: (i + 0.5) / n });
  return items.map((x, idx) => ({ ...x, idx })).sort((a, b) => a.k - b.k || a.idx - b.idx).map((x) => x.cls);
}

export const planTotal = (p: WavePlan) => p.scout + p.gunner + p.tank + p.leaper + p.sniper + p.drone + p.boss;
export const BOSS_ORDER: HeroId[] = ["armadura", "bastiao", "estrondo", "tecelao", "colosso", "optimus"];
export const bossHero = (wave: number, i: number): HeroId => BOSS_ORDER[(Math.floor(wave / BOSS_EVERY) - 1 + i) % BOSS_ORDER.length];

const FAKE_ID = "armadura" as HeroId;

/**
 * Poderes dos rostos da Horda: cada um tem aviso no chão (anel ou linha), tempo de preparo e recarga longa, então dá para ler e fugir.
 * Tudo roda no servidor (o cliente online só vê os avisos e os impactos que já conhece) e só depende do id do inimigo.
 * `ini`/`fim` = faixa de distância do alvo em que o poder dispara.
 */
export const PODER = {
  prisioneiro: { nome: "Investida", ini: 6, fim: 15, wind: 0.45, cd: 9, haste: 2.4, dur: 0.9 },
  escoteira: { nome: "Grito", ini: 0, fim: 22, wind: 0.6, cd: 14, radius: 9, haste: 1.5, dur: 5 },
  palhaco: { nome: "Risada", ini: 0, fim: 7, wind: 0.6, cd: 11, radius: 7, slow: 0.35, dur: 2 },
  parasita: { nome: "Toxina", slow: 0.4, dur: 2.5 },
  zumbia: { nome: "Fúria", hpFrac: 0.4, haste: 1.35 },
  abobora: { nome: "Pisão", ini: 0, fim: 7, wind: 0.9, cd: 10, radius: 5.5, dmg: 28, slow: 0.45, dur: 1.8 },
  warrok: { nome: "Rugido", ini: 0, fim: 9, wind: 0.8, cd: 12, radius: 8, dmg: 12, slow: 0.5, dur: 2.5, push: 9 },
  soldado: { nome: "Granada", ini: 10, fim: 28, wind: 1.0, cd: 10, radius: 3.2, dmg: 28 },
  exo: { nome: "Salva", ini: 8, fim: 28, wind: 0.6, cd: 9, shots: 8, gap: 0.07, dmg: 7 },
} as const;
export const poderDe = (variantId: string | undefined) => (variantId ? (PODER as Record<string, { nome: string }>)[variantId] : undefined);

type MinionState = { next: number; winding: boolean; air: boolean; airAt: number; leapNext: number; vid?: string; poderNext?: number; enraged?: boolean };
/** Id do rosto (cacheado no estado do kit); "" quando o inimigo não tem rosto. */
function vid(self: Combatant, k: MinionState): string {
  if (k.vid === undefined) k.vid = variantOf((self.cls as string | undefined) ?? "", self.id)?.id ?? "";
  return k.vid;
}
/** Dispara o poder do rosto quando o alvo mais perto está na faixa certa e a recarga acabou. Dura o aviso inteiro com `winding` ligado. */
function poder(self: Combatant, k: MinionState, cls: MinionCls, input: Input, w: World, dm: number) {
  const id = vid(self, k);
  if (!id) return;
  if (id === "zumbia") { // passiva: abaixo de 40% de vida, corre mais
    if (!k.enraged && self.hp < self.maxHp * PODER.zumbia.hpFrac) { k.enraged = true; w.applyStatus(self, "haste", 999, PODER.zumbia.haste); w.fx("telegraph", self, { kind: "circle", at: { x: self.pos.x, y: 0, z: self.pos.z }, radius: 2.5, seconds: 0.5 }); }
    return;
  }
  if (k.winding) return;
  const P = (PODER as unknown as Record<string, Record<string, number>>)[id];
  if (!P || P.wind === undefined || w.time < (k.poderNext ?? 0)) return;
  const foe = w.enemiesOf(self).reduce<Combatant | null>((b, e) => (!b || dist2D(e.pos, self.pos) < dist2D(b.pos, self.pos) ? e : b), null);
  if (!foe) return;
  const d = dist2D(foe.pos, self.pos);
  if (d < P.ini || d > P.fim) return;
  k.poderNext = w.time + P.cd; k.winding = true;
  const here = () => ({ x: self.pos.x, y: 0, z: self.pos.z });
  const done = () => { k.winding = false; };
  const dir = norm(flat(sub(foe.pos, self.pos)));
  if (id === "prisioneiro") {
    w.fx("telegraph", self, { kind: "line", at: add(self.pos, v(0, 0.2, 0)), dir, length: Math.min(d, 14), seconds: P.wind });
    w.schedule(P.wind, (ww) => { done(); if (self.alive) ww.applyStatus(self, "haste", P.dur, P.haste); });
  } else if (id === "escoteira") {
    w.fx("telegraph", self, { kind: "circle", at: here(), radius: P.radius, seconds: P.wind });
    w.schedule(P.wind, (ww) => {
      done(); if (!self.alive) return;
      for (const a of ww.alliesOf(self)) if (a.alive && a.cls && dist2D(a.pos, self.pos) <= P.radius) ww.applyStatus(a, "haste", P.dur, P.haste);
      ww.fx("minion_slam", self, { at: here(), radius: P.radius });
    });
  } else if (id === "palhaco" || id === "warrok" || id === "abobora") {
    const centro = id === "abobora" ? add(self.pos, scale(dir, 2)) : self.pos;
    const at = { x: centro.x, y: 0, z: centro.z };
    w.fx("telegraph", self, { kind: "circle", at, radius: P.radius, seconds: P.wind });
    w.schedule(P.wind, (ww) => {
      done(); if (!self.alive) return;
      for (const t of ww.inCircle(self, at, P.radius)) {
        if (P.dmg) ww.damage(t, P.dmg * dm, self, { tag: id, knockback: P.push ? scale(norm(flat(sub(t.pos, at))), P.push) : undefined });
        ww.applyStatus(t, "slow", P.dur, P.slow);
      }
      ww.fx("minion_slam", self, { at, radius: P.radius });
    });
  } else if (id === "soldado") {
    const at = { x: foe.pos.x, y: 0, z: foe.pos.z }; // cai onde o alvo estava: andar tira da frente
    w.fx("telegraph", self, { kind: "circle", at, radius: P.radius, seconds: P.wind });
    w.schedule(P.wind, (ww) => {
      done(); if (!self.alive) return;
      for (const t of ww.inCircle(self, at, P.radius)) ww.damage(t, P.dmg * dm, self, { tag: "granada", knockback: scale(norm(flat(sub(t.pos, at))), 7) });
      ww.fx("minion_slam", self, { at, radius: P.radius });
    });
  } else if (id === "exo") {
    const origin = () => add(self.pos, v(0, 1.4, 0)), aim = norm({ ...input.aim });
    w.fx("telegraph", self, { kind: "line", at: origin(), dir: aim, length: 30, seconds: P.wind });
    w.schedule(P.wind, (ww) => {
      if (!self.alive) { done(); return; }
      for (let i = 0; i < P.shots; i++) ww.schedule(i * P.gap, (w3) => {
        if (!self.alive) return;
        w3.fx("minion_shot", self, {});
        w3.spawnProjectile({ owner: self, tag: "gunner", pos: origin(), vel: scale(aim, 28), radius: 0.2, life: 1.6, onHit: (t, pr, w4) => { w4.damage(t, P.dmg * dm, pr.owner, { tag: "gunner", from: pr.pos }); return true; } });
      });
      ww.schedule(P.shots * P.gap + 0.3, () => done());
    });
  } else done();
  void cls;
}

/** Kits simples dos inimigos comuns. O Match decide para onde andam e quando `lmb` fica ligado; o kit só executa o golpe. */
export function minionKit(cls: MinionCls): HeroKit {
  const M = MINION[cls];
  return {
    id: FAKE_ID,
    init(self) { self.kit = { speedMult: M.speed / 7.5, next: 0, winding: false, air: false, airAt: 0, leapNext: 0 }; if (cls === "drone") self.gravityScale = 0; },
    update(self: Combatant, input: Input, w: World) {
      const k = self.kit as { next: number; winding: boolean; air: boolean; airAt: number; leapNext: number };
      const dm = (self.kit as { dmgMult?: number }).dmgMult ?? 1; // rosto e tamanho do inimigo (shapeMinion)
      if (cls === "leaper" && k.air) {                       // no ar: a gravidade é nossa (moveLock) e o pouso causa o dano
        self.vel.y -= GRAVITY * w.dt;
        if ((self.grounded && w.time - k.airAt > 0.2) || w.time - k.airAt > 1.8 || !self.alive) {
          k.air = false; k.winding = false; self.moveLock = false; self.vel.x = 0; self.vel.z = 0;
          if (self.alive) {
            const at = { ...self.pos };
            for (const t of w.inCircle(self, at, MINION.leaper.leapRadius)) w.damage(t, MINION.leaper.leapDmg * dm, self, { tag: "leaper", knockback: scale(norm(flat(sub(t.pos, at))), 6) });
            w.fx("minion_slam", self, { at, radius: MINION.leaper.leapRadius });
            if (vid(self, k) === "parasita") for (const t of w.inCircle(self, at, MINION.leaper.leapRadius)) w.applyStatus(t, "slow", PODER.parasita.dur, PODER.parasita.slow);
          }
        }
        return;
      }
      if (cls === "drone") { const hy = k.winding ? 1 : MINION.drone.hover; self.pos.y += (hy - self.pos.y) * Math.min(1, 4 * w.dt); self.vel.y = 0; self.grounded = false; }
      if (w.hasStatus(self, "stun")) return;
      // `dormant`: inimigo de estação do Treino que ainda não acordou (nem os poderes automáticos disparam)
      if (self.alive && !(self.kit as { dormant?: boolean }).dormant && (cls === "scout" || cls === "leaper" || cls === "tank" || cls === "gunner")) poder(self, k, cls, input, w, dm);
      if (!input.lmb || k.winding || w.time < k.next) return;
      const aim = norm(flat(input.aim)); // golpe sempre no plano
      if (cls === "leaper") {
        const foe = w.enemiesOf(self).reduce<Combatant | null>((b, e) => (!b || dist2D(e.pos, self.pos) < dist2D(b.pos, self.pos) ? e : b), null);
        const d = foe ? dist2D(foe.pos, self.pos) : 0;
        if (foe && d > MINION.leaper.range + 1.2) {
          if (w.time < k.leapNext || d < MINION.leaper.leapMin || d > MINION.leaper.leapMax) return;
          k.leapNext = w.time + MINION.leaper.leapCd; k.winding = true;
          const land = { x: foe.pos.x, y: 0, z: foe.pos.z };
          w.fx("telegraph", self, { kind: "circle", at: land, radius: MINION.leaper.leapRadius, seconds: MINION.leaper.leapWind });
          w.schedule(MINION.leaper.leapWind, (ww) => {
            if (!self.alive) { k.winding = false; return; }
            const T = Math.max(0.5, Math.min(0.95, dist2D(land, self.pos) / 15));
            self.vel.x = (land.x - self.pos.x) / T; self.vel.z = (land.z - self.pos.z) / T; self.vel.y = 0.5 * GRAVITY * T;
            self.moveLock = true; self.grounded = false; k.air = true; k.airAt = ww.time;
            ww.fx("minion_leap", self, { to: land });
          });
          return;
        }
        k.next = w.time + M.cooldown;
        w.fx("minion_swing", self, { cls });
        for (const t of w.inCone(self, self.pos, aim, MINION.leaper.range, 0.9)) w.damage(t, MINION.leaper.dmg * dm, self, { tag: "leaper", knockback: scale(aim, 3) });
        return;
      }
      if (cls === "drone") {
        k.winding = true;
        w.fx("telegraph", self, { kind: "circle", at: { x: self.pos.x, y: 0, z: self.pos.z }, radius: MINION.drone.boomRadius, seconds: MINION.drone.fuse });
        w.schedule(MINION.drone.fuse, (ww) => {
          if (!self.alive) return;
          const at = { x: self.pos.x, y: 0, z: self.pos.z };
          for (const t of ww.inCircle(self, at, MINION.drone.boomRadius)) ww.damage(t, MINION.drone.boomDmg, self, { tag: "drone", knockback: scale(norm(flat(sub(t.pos, at))), 8) });
          ww.fx("minion_slam", self, { at, radius: MINION.drone.boomRadius });
          ww.damage(self, 99999, self, { pierce: true, tag: "drone" });
        });
        return;
      }
      if (cls === "tower") {
        k.winding = true; k.next = w.time + M.cooldown;
        const origin = () => add(self.pos, v(0, 6, 0));
        const dir = norm({ ...input.aim });
        w.fx("telegraph", self, { kind: "line", at: origin(), dir, length: 50, seconds: MINION.tower.wind });
        w.schedule(MINION.tower.wind, (ww) => {
          k.winding = false;
          if (!self.alive) return;
          ww.fx("minion_shot", self, { heavy: true });
          ww.spawnProjectile({ owner: self, tag: "tower", pos: origin(), vel: scale(dir, 22), radius: 0.55, life: 2.6, onHit: (t, p, w4) => { w4.damage(t, MINION.tower.dmg, p.owner, { tag: "tower", from: p.pos }); return true; } });
        });
        return;
      }
      if (cls === "sniper") {
        k.winding = true; k.next = w.time + M.cooldown;
        const origin = () => add(self.pos, v(0, 1.5, 0));
        const dir = norm({ ...input.aim });                    // a direção fica travada no começo: a linha vermelha é o aviso
        w.fx("telegraph", self, { kind: "line", at: origin(), dir, length: 52, seconds: MINION.sniper.wind });
        w.schedule(MINION.sniper.wind, (ww) => {
          k.winding = false;
          if (!self.alive) return;
          ww.fx("minion_shot", self, { heavy: true });
          ww.spawnProjectile({ owner: self, tag: "sniper", pos: origin(), vel: scale(dir, 70), radius: 0.2, life: 1.0, onHit: (t, p, w4) => { w4.damage(t, MINION.sniper.dmg * dm, p.owner, { tag: "sniper", from: p.pos }); return true; } });
        });
        return;
      }
      if (cls === "scout") {
        k.next = w.time + M.cooldown;
        w.fx("minion_swing", self, { cls });
        for (const t of w.inCone(self, self.pos, aim, MINION.scout.range, 0.9)) w.damage(t, MINION.scout.dmg * dm, self, { tag: "scout", knockback: scale(aim, 3) });
      } else if (cls === "tank") {
        k.winding = true; k.next = w.time + M.cooldown;
        const at = { ...self.pos }, dir = aim;
        w.fx("telegraph", self, { kind: "circle", at: add(at, scale(dir, 2)), radius: MINION.tank.range, seconds: 0.7 });
        w.schedule(0.7, (ww) => {
          k.winding = false;
          if (!self.alive) return;
          const c = add(self.pos, scale(dir, 2));
          for (const t of ww.inCircle(self, c, MINION.tank.range)) ww.damage(t, MINION.tank.dmg * dm, self, { tag: "tank", knockback: scale(dir, 7) });
          ww.fx("minion_slam", self, { at: c, radius: MINION.tank.range });
        });
      } else {
        k.winding = true; k.next = w.time + M.cooldown;
        // telegrafa 0,5 s e só então trava a direção: dá tempo de sair da frente
        const origin = () => add(self.pos, v(0, 1.4, 0));
        const dir = norm({ ...input.aim });
        w.fx("telegraph", self, { kind: "line", at: origin(), dir, length: 30, seconds: 0.5 });
        w.schedule(0.5, (ww) => {
          if (!self.alive) { k.winding = false; return; }
          for (let i = 0; i < 3; i++) ww.schedule(i * 0.12, (w3) => {
            if (!self.alive) return;
            w3.fx("minion_shot", self, {});
            w3.spawnProjectile({ owner: self, tag: "gunner", pos: origin(), vel: scale(dir, 26), radius: 0.22, life: 1.8, onHit: (t, p, w4) => { w4.damage(t, MINION.gunner.dmg * dm, p.owner, { tag: "gunner", from: p.pos }); return true; } });
          });
          ww.schedule(0.4, () => { k.winding = false; });
        });
      }
    },
    mitigate: cls === "tank"
      ? (self, amount, source, _w, opts) => {
          if (opts.pierce) return amount;
          const from = opts.from ?? source.pos;
          const toSrc = norm(flat(sub(from, self.pos)));
          const face = yawDir(self.yaw);
          const cos = toSrc.x * face.x + toSrc.z * face.z;
          return cos > Math.cos((MINION.tank.shieldArc / 2) * Math.PI / 180) ? amount * (1 - MINION.tank.shieldCut) : amount;
        }
      : undefined,
  };
}

/** Distância em que cada classe prefere ficar do alvo. */
export function minionWants(cls: MinionCls, d: number): { move: number; attack: boolean } {
  if (cls === "gunner") return { move: d > 22 ? 1 : d < 12 ? -1 : 0, attack: d < 30 };
  if (cls === "drone") return { move: d > 2.5 ? 1 : 0, attack: d < MINION.drone.range };
  if (cls === "tower") return { move: 0, attack: d < MINION.tower.range };
  if (cls === "sniper") return { move: d > 36 ? 1 : d < 22 ? -1 : 0, attack: d < MINION.sniper.range };
  if (cls === "leaper") return { move: d > MINION.leaper.range - 0.4 ? 1 : 0, attack: d <= MINION.leaper.leapMax };
  return { move: d > MINION[cls].range - 0.4 ? 1 : 0, attack: d <= MINION[cls].range };
}

export { dist2D };
