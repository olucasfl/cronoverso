import { emptyInput, type Combatant, type Input, type World } from "./kit.ts";
import { add, dist2D, flat, norm, scale, sub, v, type V } from "./math.ts";
import type { AbilityKey, Difficulty, HeroId } from "./types";

/** Quanto cada dificuldade muda: reação, precisão de mira, guarda/esquiva e quando solta a Ultimate. */
export interface DifficultyTuning {
  reaction: number;     // segundos entre decisões
  aimError: number;     // rad de erro na mira
  guardChance: number;  // chance de defender/esquivar quando leva dano
  ultDelay: number;     // segundos que espera com a Ultimate pronta
  abilityRate: number;  // chance por decisão de usar uma habilidade pronta
  strafe: number;       // 0..1 quanto se mexe de lado
}

export const TUNING: Record<Difficulty, DifficultyTuning> = {
  facil: { reaction: 0.55, aimError: 0.16, guardChance: 0.1, ultDelay: 4, abilityRate: 0.3, strafe: 0.3 },
  medio: { reaction: 0.3, aimError: 0.065, guardChance: 0.45, ultDelay: 1.5, abilityRate: 0.6, strafe: 0.6 },
  dificil: { reaction: 0.12, aimError: 0.02, guardChance: 0.85, ultDelay: 0, abilityRate: 0.9, strafe: 0.9 },
};

/** Alcance de preferência e de ataque do botão básico por herói. */
const PROFILE: Record<HeroId, { prefer: number; attack: number; shiftMin: number; guardKey: AbilityKey | null }> = {
  armadura: { prefer: 14, attack: 40, shiftMin: 24, guardKey: "E" },
  tecelao: { prefer: 3.5, attack: 2.4, shiftMin: 9, guardKey: "E" },
  bastiao: { prefer: 4, attack: 2.6, shiftMin: 8, guardKey: "E" },
  estrondo: { prefer: 4, attack: 3.4, shiftMin: 10, guardKey: null },
};

interface Brain { target: string | null; nextThink: number; err: V; strafe: number; nextStrafe: number; lastHp: number; ultReadyAt: number; input: Input }

export interface BotContext { point?: { x: number; z: number; r: number }; chasePlayerId?: string; /** Sinalizador de revive do meu time: vou até lá se não há inimigo perto. */ revive?: { x: number; z: number } }

/** Controla todos os bots: cada um sorteia erro de mira e decide de tempos em tempos (tempo de reação). */
export class BotController {
  private brains = new Map<string, Brain>();
  difficulty: Difficulty;
  constructor(difficulty: Difficulty) { this.difficulty = difficulty; }

  think(self: Combatant, w: World, ctx: BotContext = {}): Input {
    let b = this.brains.get(self.id);
    if (!b) { b = { target: null, nextThink: 0, err: v(), strafe: 1, nextStrafe: 0, lastHp: self.hp, ultReadyAt: Infinity, input: emptyInput() }; this.brains.set(self.id, b); }
    const tune = TUNING[this.difficulty];
    const prof = PROFILE[self.hero as HeroId];
    if (!prof || !self.alive) return emptyInput();
    const inp = b.input;
    inp.pressed = {}; inp.lmbPressed = false; inp.jumpPressed = false; inp.doubleJump = false;

    // tempo de reação: só reavalia o alvo e os botões de tempos em tempos
    const decide = w.time >= b.nextThink;
    if (decide) {
      b.nextThink = w.time + tune.reaction * (0.7 + w.rng() * 0.6);
      const enemies = w.enemiesOf(self);
      let best: Combatant | null = null, bd = Infinity;
      for (const e of enemies) {
        const pref = ctx.chasePlayerId && e.id === ctx.chasePlayerId ? 0.7 : 1;
        const d = dist2D(e.pos, self.pos) * pref;
        if (d < bd) { bd = d; best = e; }
      }
      b.target = best?.id ?? null;
      const a = tune.aimError;
      b.err = v((w.rng() - 0.5) * 2 * a, (w.rng() - 0.5) * 2 * a * 0.6, (w.rng() - 0.5) * 2 * a);
      if (w.time >= b.nextStrafe) { b.strafe = w.rng() < 0.5 ? -1 : 1; b.nextStrafe = w.time + 0.8 + w.rng() * 1.6; }
    }
    const target = b.target ? w.combatants.find((c) => c.id === b!.target && c.alive) : undefined;
    const tookHit = self.hp < b.lastHp - 0.01;
    b.lastHp = self.hp;

    inp.move = { x: 0, z: 0 }; inp.lmb = false; inp.held = {};
    const nearFoe = target ? dist2D(target.pos, self.pos) < 11 : false;
    if (ctx.revive && !nearFoe) {
      const to = sub(v(ctx.revive.x, 0, ctx.revive.z), self.pos);
      const d = Math.hypot(to.x, to.z);
      if (d > 1.2) { const n = flat(to); inp.move = { x: n.x, z: n.z }; inp.aim = n; } else inp.aim = target ? norm(sub(add(target.pos, v(0, 1, 0)), add(self.pos, v(0, 1.5, 0)))) : inp.aim;
      return inp;
    }
    if (!target) {
      // sem inimigo: vai ao ponto de Dominação, se houver
      if (ctx.point) {
        const to = sub(v(ctx.point.x, 0, ctx.point.z), self.pos);
        if (Math.hypot(to.x, to.z) > ctx.point.r * 0.5) { const d = flat(to); inp.move = { x: d.x, z: d.z }; inp.aim = d; }
      }
      return inp;
    }

    const mid = add(target.pos, v(0, target.height * 0.55, 0));
    const eye = add(self.pos, v(0, 1.5, 0));
    const to = sub(mid, eye);
    const d2 = dist2D(target.pos, self.pos);
    inp.aim = norm(add(norm(to), b.err));

    // movimento: aproximar até o alcance preferido, afastar se perto demais (atiradores), e andar de lado
    const dir = flat(sub(target.pos, self.pos));
    const side = v(-dir.z, 0, dir.x);
    let fwd = 0;
    if (d2 > prof.prefer + 1.5) fwd = 1; else if (d2 < prof.prefer - 3 && prof.prefer > 8) fwd = -1;
    const sx = b.strafe * tune.strafe * (d2 < 20 ? 0.8 : 0.2);
    const m = add(scale(dir, fwd), scale(side, sx));
    const ml = Math.hypot(m.x, m.z);
    if (ml > 0.01) inp.move = { x: m.x / Math.max(1, ml), z: m.z / Math.max(1, ml) };

    // ataque básico
    inp.lmb = d2 <= prof.attack;
    if (inp.lmb && decide) inp.lmbPressed = true;

    if (decide) {
      const ready = (k: AbilityKey) => self.cd[k] <= 0;
      const roll = () => w.rng() < tune.abilityRate;
      if (tookHit && prof.guardKey && ready(prof.guardKey) && w.rng() < tune.guardChance) inp.pressed[prof.guardKey] = true;
      else if (tookHit && self.hero === "tecelao" && ready("E") && w.rng() < tune.guardChance) inp.pressed.E = true;
      else if (ready("Q") && d2 < 28 && roll()) inp.pressed.Q = true;
      else if (ready("V") && d2 < 16 && roll()) inp.pressed.V = true;
      else if (ready("SHIFT") && d2 > prof.shiftMin && roll()) inp.pressed.SHIFT = true;
      if (self.ult >= 100) {
        if (b.ultReadyAt === Infinity) b.ultReadyAt = w.time + tune.ultDelay;
        if (w.time >= b.ultReadyAt && d2 < 14) { inp.pressed.R = true; b.ultReadyAt = Infinity; }
      }
      if (this.difficulty === "dificil" && self.grounded && w.rng() < 0.05) inp.jumpPressed = true;
    }
    return inp;
  }
}
