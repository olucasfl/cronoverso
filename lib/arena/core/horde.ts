import type { Combatant, HeroKit, Input, World } from "./kit.ts";
import { add, dist2D, flat, norm, scale, sub, v, yawDir } from "./math.ts";
import type { HeroId } from "./types";

export type MinionCls = "scout" | "gunner" | "tank";

/** Números das 3 classes comuns da Horda (vida base; cresce 6% por onda). */
export const MINION = {
  scout: { nome: "Batedor", hp: 90, speed: 11, radius: 0.4, height: 1.6, dmg: 14, range: 2.3, cooldown: 0.8 },
  gunner: { nome: "Atirador", hp: 140, speed: 5.2, radius: 0.42, height: 1.7, dmg: 12, range: 30, cooldown: 3.2, hover: 3 },
  tank: { nome: "Blindado", hp: 520, speed: 4.2, radius: 0.62, height: 2.2, dmg: 32, range: 3.2, cooldown: 2.6, shieldArc: 100, shieldCut: 0.75 },
} as const;

export const BOSS_HP_MULT = 3;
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

export interface WavePlan { wave: number; scout: number; gunner: number; tank: number; boss: number; isBoss: boolean; hpScale: number }

/** Composição de cada onda. Onda de chefe (5, 10, 15...) traz 1 chefe (2 a partir da onda 25) e só um punhado de batedores. */
export function wavePlan(wave: number, party: PartyScale = partyScale(2.2, 0)): WavePlan {
  const isBoss = wave % BOSS_EVERY === 0;
  const hpScale = (1 + 0.06 * (wave - 1)) * party.hp;
  const k = party.count, r = (x: number) => Math.round(x * k);
  if (isBoss) return { wave, scout: Math.max(2, r(4)), gunner: 0, tank: 0, boss: wave >= BOSS_PAIR_FROM ? 2 : 1, isBoss, hpScale };
  const gunner = wave >= 2 ? Math.min(6 + party.extraGunner * 2, r(1 + Math.floor((wave - 2) / 2)) + (wave >= 4 ? party.extraGunner : 0)) : 0;
  const tank = Math.min(4 + party.extraTank, r(Math.floor(wave / 3)) + (wave >= 6 ? party.extraTank : 0));
  return { wave, scout: Math.min(Math.round(14 * k), Math.max(2, r(3 + wave))), gunner, tank, boss: 0, isBoss, hpScale };
}

export const planTotal = (p: WavePlan) => p.scout + p.gunner + p.tank + p.boss;
export const BOSS_ORDER: HeroId[] = ["armadura", "bastiao", "estrondo", "tecelao"];
export const bossHero = (wave: number, i: number): HeroId => BOSS_ORDER[(Math.floor(wave / BOSS_EVERY) - 1 + i) % 4];

const FAKE_ID = "armadura" as HeroId;

/** Kits simples dos inimigos comuns. O Match decide para onde andam e quando `lmb` fica ligado; o kit só executa o golpe. */
export function minionKit(cls: MinionCls): HeroKit {
  const M = MINION[cls];
  return {
    id: FAKE_ID,
    init(self) { self.kit = { speedMult: M.speed / 7.5, next: 0, winding: false }; if (cls === "gunner") self.gravityScale = 0; },
    update(self: Combatant, input: Input, w: World) {
      const k = self.kit as { next: number; winding: boolean };
      if (cls === "gunner") { const hy = (self.kit as { hoverY?: number }).hoverY ?? MINION.gunner.hover; self.pos.y += (hy - self.pos.y) * Math.min(1, 3 * w.dt); self.vel.y = 0; self.grounded = false; }
      if (w.hasStatus(self, "stun")) return;
      if (!input.lmb || k.winding || w.time < k.next) return;
      const aim = norm(flat(input.aim)); // golpe sempre no plano
      if (cls === "scout") {
        k.next = w.time + M.cooldown;
        w.fx("minion_swing", self, { cls });
        for (const t of w.inCone(self, self.pos, aim, MINION.scout.range, 0.9)) w.damage(t, MINION.scout.dmg, self, { tag: "scout", knockback: scale(aim, 3) });
      } else if (cls === "tank") {
        k.winding = true; k.next = w.time + M.cooldown;
        const at = { ...self.pos }, dir = aim;
        w.fx("telegraph", self, { kind: "circle", at: add(at, scale(dir, 2)), radius: MINION.tank.range, seconds: 0.7 });
        w.schedule(0.7, (ww) => {
          k.winding = false;
          if (!self.alive) return;
          const c = add(self.pos, scale(dir, 2));
          for (const t of ww.inCircle(self, c, MINION.tank.range)) ww.damage(t, MINION.tank.dmg, self, { tag: "tank", knockback: scale(dir, 7) });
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
            w3.spawnProjectile({ owner: self, tag: "gunner", pos: origin(), vel: scale(dir, 26), radius: 0.22, life: 1.8, onHit: (t, p, w4) => { w4.damage(t, MINION.gunner.dmg, p.owner, { tag: "gunner", from: p.pos }); return true; } });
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
  return { move: d > MINION[cls].range - 0.4 ? 1 : 0, attack: d <= MINION[cls].range };
}

export { dist2D };
