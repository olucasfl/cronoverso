import { emptyInput, type Combatant, type Input, type World } from "./kit.ts";
import { add, dist, dist2D, dot, flat, norm, scale, sub, v, yawDir, type V } from "./math.ts";
import { separation, turnToward } from "./steer.ts";
import { lineClear, solidAt, type Terrain } from "./terrain.ts";
import type { AbilityKey, Difficulty, HeroId } from "./types";

/** Quanto cada dificuldade muda. Nenhuma é "aimbot": toda mira tem atraso, velocidade de giro limitada e dispersão. */
export interface DifficultyTuning {
  reaction: number;     // segundos entre decisões (e idade da informação de mira)
  aimError: number;     // rad de erro base na mira
  guardChance: number;  // chance de defender/esquivar quando leva dano
  ultDelay: number;     // segundos que espera com a Ultimate pronta
  abilityRate: number;  // chance por decisão de usar uma habilidade pronta
  strafe: number;       // 0..1 quanto se mexe de lado
  trackSpeed: number;   // rad/s: o quão rápido a mira acompanha o alvo
  burstOn: number;      // segundos atirando por rajada
  burstOff: number;     // pausa entre rajadas
  burstSpread: number;  // rad extra sorteado a cada rajada (quem erra a rajada inteira)
  jump: number;         // saltos por segundo (média)
  memory: number;       // segundos que lembra onde viu o alvo pela última vez depois de perdê-lo de vista
  dodge: number;        // chance de desviar de um projétil que vem em sua direção (depois do tempo de reação)
}

export const TUNING: Record<Difficulty, DifficultyTuning> = {
  facil: { reaction: 0.55, aimError: 0.16, guardChance: 0.1, ultDelay: 4, abilityRate: 0.3, strafe: 0.3, trackSpeed: 2.2, burstOn: 0.5, burstOff: 0.9, burstSpread: 0.2, jump: 0.05, memory: 1.5, dodge: 0.1 },
  medio: { reaction: 0.32, aimError: 0.065, guardChance: 0.45, ultDelay: 1.5, abilityRate: 0.6, strafe: 0.6, trackSpeed: 4, burstOn: 0.9, burstOff: 0.45, burstSpread: 0.09, jump: 0.15, memory: 3, dodge: 0.4 },
  dificil: { reaction: 0.18, aimError: 0.03, guardChance: 0.85, ultDelay: 0, abilityRate: 0.9, strafe: 0.9, trackSpeed: 6.5, burstOn: 1.4, burstOff: 0.25, burstSpread: 0.04, jump: 0.25, memory: 5, dodge: 0.75 },
};

/** Personalidade de combate por herói: distâncias e como defende. */
const PROFILE: Record<HeroId, { prefer: [number, number]; attack: number; shiftMin: number; guardKey: AbilityKey | null; guardHold: number }> = {
  armadura: { prefer: [12, 20], attack: 40, shiftMin: 24, guardKey: "RMB", guardHold: 1.4 },
  tecelao: { prefer: [3, 8], attack: 20, shiftMin: 9, guardKey: "RMB", guardHold: 0 },
  bastiao: { prefer: [3, 6], attack: 5, shiftMin: 8, guardKey: "RMB", guardHold: 1.8 },
  estrondo: { prefer: [8, 16], attack: 24, shiftMin: 10, guardKey: "RMB", guardHold: 1.2 },
  colosso: { prefer: [2, 5], attack: 5, shiftMin: 8, guardKey: "RMB", guardHold: 1.3 },
  optimus: { prefer: [4, 11], attack: 22, shiftMin: 9, guardKey: null, guardHold: 0 }, // o RMB é a troca de arma, não uma defesa
};

type Mode = "engage" | "retreat" | "cover" | "disengage";
interface Brain {
  target: string | null; nextThink: number; err: V; strafe: number; nextStrafe: number; lastHp: number; ultReadyAt: number; input: Input;
  aim: V | null; want: V; burstUntil: number; pauseUntil: number; burstErr: V;
  mode: Mode; modeUntil: number; coverSpot: V | null; guardUntil: number; lastDist: number; nextJump: number; noLosT: number;
  /** anti-travamento: onde estava, há quanto tempo está preso e o desvio lateral em curso */
  lastPos?: V; stuckT?: number; steerUntil?: number; steerDir?: V;
  /** flanco em curso (lado -1/1) e quando pode tentar outro; última vez que reagiu à mira do jogador */
  flankUntil?: number; flankSide?: number; nextFlank?: number; reactAt?: number;
  /** percepção: onde e quando viu cada inimigo pela última vez; palpite de onde está quem não vê (barulho, não visão) */
  seen?: Map<string, { pos: V; t: number }>; guess?: V; guessAt?: number;
  /** desvio de projétil em curso e velocidade suavizada (inércia) */
  dodgeUntil?: number; dodgeDir?: V; mv?: V;
}

export interface BotContext {
  point?: { x: number; z: number; r: number };
  chasePlayerId?: string;
  /** Sinalizador de revive do meu time: vou até lá se não há inimigo perto. */
  revive?: { x: number; z: number };
  /** Terreno e pilares do mapa, para linha de visão e cobertura. */
  terrain?: Terrain;
  pillars?: { x: number; z: number; r: number; h?: number }[];
  /** Pedestais de cura abertos ou prestes a abrir. */
  heals?: V[];
  /** Pontos de cobertura (pilares e muretas). */
  covers?: { x: number; z: number; r: number }[];
  /** Quem acompanhar quando não há inimigo (o jogador, na Horda): o bot anda até perto e para. */
  follow?: { x: number; z: number };
  /** Mapas com ruas sinuosas: direção do caminho até o destino, ou null se a linha reta está livre. */
  path?: (self: Combatant, goal: { x: number; z: number }) => { x: number; z: number } | null;
}

/** Sorteio determinístico fora do fluxo `w.rng` (os kits e os testes dependem da sequência da simulação; o tático do bot não pode deslocá-la). */
function jit(self: Combatant, t: number, salt: number): number {
  let h = Math.imul(Math.round(t * 1000) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(self.id.length * 131 + self.id.charCodeAt(self.id.length - 1) + salt, 0xc2b2ae35);
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const ang = (a: V, b: V) => Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)));
/** Gira `a` em direção a `b` no máximo `maxStep` radianos. */
function turn(a: V, b: V, maxStep: number): V {
  const th = ang(a, b);
  if (th <= maxStep || th < 1e-4) return b;
  const k = maxStep / th;
  return norm(add(scale(a, 1 - k), scale(b, k)));
}

/** Controla todos os bots: decidem de tempos em tempos, miram com atraso e dispersão, e se movem como jogadores. */
export class BotController {
  private brains = new Map<string, Brain>();
  difficulty: Difficulty;
  constructor(difficulty: Difficulty) { this.difficulty = difficulty; }

  think(self: Combatant, w: World, ctx: BotContext = {}): Input {
    let b = this.brains.get(self.id);
    if (!b) {
      b = { target: null, nextThink: 0, err: v(), strafe: 1, nextStrafe: 0, lastHp: self.hp, ultReadyAt: Infinity, input: emptyInput(), aim: null, want: v(0, 0, -1), burstUntil: 0, pauseUntil: 0, burstErr: v(), mode: "engage", modeUntil: 0, coverSpot: null, guardUntil: 0, lastDist: 0, nextJump: 0, noLosT: 0 };
      this.brains.set(self.id, b);
    }
    const tune = TUNING[this.difficulty];
    const prof = PROFILE[self.hero as HeroId];
    if (!prof || !self.alive) return emptyInput();
    const inp = b.input;
    inp.pressed = {}; inp.lmbPressed = false; inp.jumpPressed = false; inp.doubleJump = false; inp.melee = false;
    const R = (a = 1) => (w.rng() - 0.5) * 2 * a;

    // ---- decisão (tempo de reação): alvo, erro de mira, lado do strafe ----
    const decide = w.time >= b.nextThink;
    const tookHit = self.hp < b.lastHp - 0.01;
    b.lastHp = self.hp;
    if (decide) {
      b.nextThink = w.time + tune.reaction * (0.7 + w.rng() * 0.6);
      b.target = this.pickTarget(self, w, ctx, b, tune)?.id ?? null;
      const a = tune.aimError;
      b.err = v(R(a), R(a * 0.6), R(a));
      if (w.time >= b.nextStrafe) { b.strafe = w.rng() < 0.5 ? -1 : 1; b.nextStrafe = w.time + 0.7 + w.rng() * 1.5; }
    }
    const target = b.target ? w.combatants.find((c) => c.id === b!.target && c.alive) : undefined;

    // ---- desvio de projétil: com o tempo de reação, vê um tiro vindo e sai da linha dele (de lado, às vezes com pulo ou esquiva) ----
    if (decide && w.time >= (b.dodgeUntil ?? 0)) this.dodgeIncoming(self, w, b, inp, tune);

    inp.move = { x: 0, z: 0 }; inp.lmb = false; inp.held = {};
    if (ctx.revive && !(target && dist2D(target.pos, self.pos) < 11)) {
      const to = sub(v(ctx.revive.x, 0, ctx.revive.z), self.pos);
      const d = Math.hypot(to.x, to.z);
      if (d > 1.2) { const n = flat(to); inp.move = { x: n.x, z: n.z }; inp.aim = n; }
      return inp;
    }
    if (!target) {
      if (ctx.point) {
        const to = sub(v(ctx.point.x, 0, ctx.point.z), self.pos);
        if (Math.hypot(to.x, to.z) > ctx.point.r * 0.5) { const pd = ctx.path?.(self, ctx.point); const d = pd ? v(pd.x, 0, pd.z) : flat(to); inp.move = { x: d.x, z: d.z }; inp.aim = d; }
      } else if (ctx.follow) {
        // acompanha o líder: anda até uns 6 m, desacelera ao chegar e não se encosta nos outros aliados
        const to = sub(v(ctx.follow.x, 0, ctx.follow.z), self.pos);
        const dl = Math.hypot(to.x, to.z);
        const near = w.alliesOf(self).filter((a) => a !== self && a.alive && Math.abs(a.pos.x - self.pos.x) < 4 && Math.abs(a.pos.z - self.pos.z) < 4).map((a) => ({ x: a.pos.x, z: a.pos.z, r: a.radius }));
        const sp = separation(self.pos.x, self.pos.z, self.radius, near, 1.2);
        const pd = dl > 6 ? ctx.path?.(self, ctx.follow) : null;
        const go = dl > 6 ? scale(pd ? v(pd.x, 0, pd.z) : flat(to), Math.min(1, (dl - 6) / 6 + 0.25)) : v();
        const m = add(go, scale(sp, 0.8));
        const ml = Math.hypot(m.x, m.z);
        if (ml > 0.05) { b.mv = turnToward(b.mv ?? v(), ml > 1 ? v(m.x / ml, 0, m.z / ml) : m, 8 * w.dt); inp.move = { x: b.mv.x, z: b.mv.z }; if (dl > 6) inp.aim = flat(to); }
        else b.mv = v();
      }
      return inp;
    }

    const eye = add(self.pos, v(0, 1.5, 0));
    const mid = add(target.pos, v(0, target.height * 0.55, 0));
    const los = !ctx.terrain || lineClear(ctx.terrain, eye.x, eye.y, eye.z, mid.x, mid.y, mid.z, ctx.pillars);
    // percepção: sem linha de visão o bot NÃO sabe onde o alvo está. Vai e mira onde o viu por último (memória da dificuldade);
    // esgotada a memória, só tem um palpite grosseiro (barulho), renovado a cada 1,5 s, e nunca atira nele.
    if (los) (b.seen ??= new Map()).set(target.id, { pos: v(target.pos.x, target.pos.y, target.pos.z), t: w.time });
    const rec = b.seen?.get(target.id);
    let tpos: V = target.pos;
    if (!los) {
      if (rec && w.time - rec.t < tune.memory) tpos = rec.pos;
      else {
        if (!b.guess || w.time >= (b.guessAt ?? 0)) { b.guessAt = w.time + 1.5; b.guess = v(target.pos.x + (jit(self, w.time, 30) * 2 - 1) * 7, target.pos.y, target.pos.z + (jit(self, w.time, 31) * 2 - 1) * 7); }
        tpos = b.guess;
      }
    }
    const aimMid = add(tpos, v(0, target.height * 0.55, 0));
    const d2 = dist2D(tpos, self.pos);
    b.noLosT = los ? 0 : b.noLosT + w.dt;

    // ---- mira com atraso: a direção "desejada" só atualiza a cada decisão; a mira gira com velocidade limitada ----
    if (decide) {
      b.want = norm(add(norm(sub(aimMid, eye)), b.err));
      // a cada rajada o bot sorteia o quanto vai errar (quem erra, erra a rajada toda)
      if (w.time >= b.pauseUntil && w.time >= b.burstUntil) b.burstErr = v(R(tune.burstSpread), R(tune.burstSpread * 0.5), R(tune.burstSpread));
    }
    b.aim = b.aim ? turn(b.aim, norm(add(b.want, b.burstErr)), tune.trackSpeed * w.dt) : b.want;
    inp.aim = b.aim;

    // ---- modo tático ----
    const hpPct = self.hp / self.maxHp;
    const healSpot = (ctx.heals ?? []).reduce<V | null>((best, p) => (!best || dist2D(p, self.pos) < dist2D(best, self.pos) ? p : best), null);
    if (decide) {
      if (hpPct < 0.35 && b.mode !== "retreat") { b.mode = "retreat"; b.modeUntil = w.time + 7; b.coverSpot = this.coverFrom(self, target, ctx, 24); }
      else if (b.mode === "retreat" && (hpPct > 0.6 || w.time > b.modeUntil)) b.mode = "engage";
      else if (b.mode !== "engage" && b.mode !== "retreat" && w.time > b.modeUntil) b.mode = "engage";
      else if (b.mode === "engage" && d2 > 5 && ctx.covers?.length && (["Q", "E", "SHIFT"] as AbilityKey[]).every((k) => self.cd[k] > 1) && w.rng() < 0.35) {
        // sem habilidades: esconde atrás de um pilar até recarregar
        const best = this.coverFrom(self, target, ctx, 20);
        if (best) { b.mode = "cover"; b.coverSpot = best; b.modeUntil = w.time + 1.6 + w.rng() * 1.2; }
      }
    }

    // ---- flanco: de tempos em tempos corta pelo lado em vez de ir de frente (o Homem-Aranha vive disso; o Thor segura o centro) ----
    if (decide && b.mode === "engage" && w.time >= (b.nextFlank ?? 0) && d2 > 7) {
      const chance = self.hero === "tecelao" ? 0.5 : self.hero === "estrondo" ? 0.08 : 0.2;
      b.nextFlank = w.time + 5 + jit(self, w.time, 1) * 4;
      if (jit(self, w.time, 2) < chance * (0.5 + tune.strafe)) { b.flankUntil = w.time + 2.2 + jit(self, w.time, 3) * 1.2; b.flankSide = jit(self, w.time, 4) < 0.5 ? -1 : 1; }
    }

    // ---- reação à mira: o jogador está apontando para mim (com o atraso da reação, nunca instantâneo) ----
    if (decide && d2 < 40 && los && (target.ctrl === "player" || target.ctrl === "remote") && w.time >= (b.reactAt ?? 0)) {
      const toMe = norm(flat(sub(self.pos, target.pos)));
      if (dot(norm(flat(yawDir(target.yaw))), toMe) > Math.cos(0.14)) {
        b.reactAt = w.time + 0.9 + jit(self, w.time, 5) * 0.8;
        if (jit(self, w.time, 6) < 0.4 + tune.strafe * 0.5) { b.strafe = -b.strafe; b.nextStrafe = w.time + 0.5 + jit(self, w.time, 7) * 0.6; } // muda o padrão do strafe
        if (self.grounded && jit(self, w.time, 8) < 0.25 + tune.jump * 2) inp.jumpPressed = true;
        const ready = (k: AbilityKey) => self.cd[k] <= 0;
        const act = jit(self, w.time, 9) < 0.3 + tune.guardChance * 0.6;
        switch (self.hero as HeroId) {
          case "bastiao": // busca cobertura e levanta o escudo
            if (act && ready("RMB")) this.guard(b, inp, prof, w.time);
            if (act && d2 > 5) { const cs = this.coverFrom(self, target, ctx, 12); if (cs) { b.mode = "cover"; b.coverSpot = cs; b.modeUntil = w.time + 1.4 + jit(self, w.time, 10); } }
            break;
          case "armadura": // altitude: sobe quando está no chão; senão defende
            if (act && !(self.kit as { flying?: boolean }).flying && ready("SHIFT") && d2 > 8) inp.pressed.SHIFT = true;
            else if (act && ready("RMB")) this.guard(b, inp, prof, w.time);
            break;
          case "tecelao": // esquiva e sai pela lateral
            if (act && ready("RMB")) inp.pressed.RMB = true;
            else if (act && ready("SHIFT") && d2 > prof.shiftMin) inp.pressed.SHIFT = true;
            b.flankUntil = w.time + 1.6; b.flankSide = b.strafe;
            break;
          case "estrondo": // não cede o centro: barreira de tempestade e segue pressionando
            if (act && ready("RMB")) this.guard(b, inp, prof, w.time);
            break;
        }
      }
    }

    // ---- movimento ----
    const dir = flat(sub(tpos, self.pos));
    const side = v(-dir.z, 0, dir.x);
    const goTo = (p: V, speed = 1) => { const pd = ctx.path?.(self, p); const t = pd ? v(pd.x, 0, pd.z) : flat(sub(p, self.pos)); return scale(t, speed); };
    let m = v();
    const retreating = b.mode === "retreat";
    if (retreating) {
      if (healSpot && dist2D(healSpot, self.pos) > 1) m = goTo(healSpot);
      else if (b.coverSpot) m = dist2D(b.coverSpot, self.pos) > 0.8 ? goTo(b.coverSpot) : scale(side, b.strafe * 0.15); // atrás do pilar: quase parado, espiando
      else m = add(scale(dir, -0.8), scale(side, b.strafe * 0.6));
      // defende enquanto corre para a cura
      if (prof.guardKey && self.cd[prof.guardKey] <= 0 && (tookHit || d2 < 10) && decide) this.guard(b, inp, prof, w.time);
    } else if (b.mode === "cover" && b.coverSpot) {
      m = dist2D(b.coverSpot, self.pos) > 0.8 ? goTo(b.coverSpot) : v();
    } else if (b.mode === "disengage") {
      m = add(scale(dir, -0.7), scale(side, b.strafe * 0.7));
    } else {
      // engajado: nunca em linha reta; mantém a faixa de distância do herói e orbita
      const [lo, hi] = prof.prefer;
      let fwd = 0;
      if (d2 > hi) fwd = 1; else if (d2 < lo) fwd = lo > 6 ? -1 : -0.3;
      let sx = b.strafe * tune.strafe * (d2 < 24 ? 0.9 : 0.35);
      if (self.hero === "tecelao" && d2 > 4) sx = b.strafe * (0.5 + tune.strafe * 0.5); // flanqueia pelas laterais
      if (self.hero === "bastiao" && d2 > 8) { // avança de pilar em pilar
        const c = (ctx.covers ?? []).reduce<{ x: number; z: number; r: number } | null>((bst, q) => {
          const ahead = dist2D(v(q.x, 0, q.z), target.pos) < d2 - 3 && dist2D(v(q.x, 0, q.z), self.pos) < 14;
          return ahead && (!bst || dist2D(v(q.x, 0, q.z), target.pos) < dist2D(v(bst.x, 0, bst.z), target.pos)) ? q : bst;
        }, null);
        if (c) { const to = goTo(v(c.x, 0, c.z)); m = add(scale(norm(to), 0.8), scale(side, b.strafe * 0.3)); }
      }
      if (self.hero === "estrondo") { // segura o meio do mapa
        const toMid = Math.hypot(self.pos.x, self.pos.z);
        if (toMid > 14) { const c = goTo(v(0, 0, 0)); m = add(scale(norm(c), 0.6), scale(side, b.strafe * 0.5)); }
      }
      if (m.x === 0 && m.z === 0 && w.time < (b.flankUntil ?? 0)) m = add(scale(dir, d2 > lo ? 0.45 : 0), scale(side, (b.flankSide ?? 1) * 1.0));
      if (m.x === 0 && m.z === 0) m = add(scale(dir, fwd), scale(side, sx));
      // sem linha de visão por mais de 1,2 s: contorna pelo lado em vez de insistir na parede
      if (b.noLosT > 1.2) m = add(scale(dir, 0.4), scale(side, b.strafe));
      // ruas sinuosas: sem linha de visão ou longe demais, segue o caminho de verdade até o alvo
      if (ctx.path && (b.noLosT > 0.25 || d2 > hi * 1.7)) { const pd = ctx.path(self, tpos); if (pd) m = add(v(pd.x, 0, pd.z), scale(side, b.strafe * 0.08)); }
    }
    // desvio de projétil em curso: de lado, por cima do resto
    if (b.dodgeDir && w.time < (b.dodgeUntil ?? 0)) m = add(scale(b.dodgeDir, 1.3), scale(m, 0.15));
    // separação dos aliados (ninguém anda dentro do outro) e inércia (a direção gira com velocidade limitada, nada de meia-volta em 1 quadro)
    {
      const near = w.alliesOf(self).filter((a) => a !== self && a.alive && Math.abs(a.pos.x - self.pos.x) < 3.5 && Math.abs(a.pos.z - self.pos.z) < 3.5).map((a) => ({ x: a.pos.x, z: a.pos.z, r: a.radius }));
      if (near.length) m = add(m, scale(separation(self.pos.x, self.pos.z, self.radius, near, 0.9), 0.9));
      const l0 = Math.hypot(m.x, m.z);
      const want2 = l0 > 1 ? v(m.x / l0, 0, m.z / l0) : m;
      b.mv = turnToward(b.mv ?? v(), want2, (b.dodgeDir && w.time < (b.dodgeUntil ?? 0) ? 16 : 9) * w.dt);
      m = b.mv;
    }
    const ml = Math.hypot(m.x, m.z);
    if (ml > 0.01) inp.move = { x: m.x / Math.max(1, ml), z: m.z / Math.max(1, ml) };

    // ---- desvio de obstáculo: querendo andar e quase sem sair do lugar por 0,35 s => contorna e pula ----
    {
      const moved = b.lastPos ? Math.hypot(self.pos.x - b.lastPos.x, self.pos.z - b.lastPos.z) : 1;
      b.lastPos = v(self.pos.x, self.pos.y, self.pos.z);
      const wants = Math.hypot(inp.move.x, inp.move.z) > 0.3 && !self.moveLock;
      const expect = 5 * w.dt * 0.25; // um quarto de uma caminhada lenta
      b.stuckT = wants && moved < Math.max(0.004, expect) ? (b.stuckT ?? 0) + w.dt : 0;
      if (b.stuckT >= 0.35 && w.time >= (b.steerUntil ?? 0)) {
        const fwd = norm(v(inp.move.x, 0, inp.move.z));
        const probe = (sign: number) => { // "bigode" de 45 graus: quanto espaço livre há de cada lado
          const c = Math.SQRT1_2, dx = fwd.x * c - sign * fwd.z * c, dz = fwd.z * c + sign * fwd.x * c;
          let free = 0;
          for (let s = 0.75; s <= 3; s += 0.75) {
            const x = self.pos.x + dx * s, z = self.pos.z + dz * s;
            const blocked = (ctx.terrain && solidAt(ctx.terrain, x, self.pos.y + 0.9, z)) || (ctx.pillars ?? []).some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.5);
            if (blocked) break;
            free = s;
          }
          return { dx, dz, free };
        };
        const L = probe(1), Rr = probe(-1);
        const pick = L.free === Rr.free ? (w.rng() < 0.5 ? L : Rr) : L.free > Rr.free ? L : Rr;
        b.steerDir = v(pick.dx, 0, pick.dz); b.steerUntil = w.time + 0.6; b.stuckT = 0;
        if (self.grounded) { inp.jumpPressed = true; b.nextJump = w.time + 0.8; }
      }
      if (b.steerDir && w.time < (b.steerUntil ?? 0)) inp.move = { x: b.steerDir.x, z: b.steerDir.z };
    }

    // saltos de vez em quando
    if (decide && self.grounded && w.time >= b.nextJump && w.rng() < tune.jump * tune.reaction * 6 && d2 < 24) { inp.jumpPressed = true; b.nextJump = w.time + 1.2; }

    // ---- ataque básico em rajadas, só com linha de visão ----
    const inRange = d2 <= prof.attack && los && b.mode !== "cover";
    if (inRange && (w.time >= b.pauseUntil || w.time < b.burstUntil)) {
      if (w.time >= b.burstUntil) {
        // começa uma rajada (a duração varia um pouco)
        b.burstUntil = w.time + tune.burstOn * (0.7 + w.rng() * 0.6);
        b.pauseUntil = b.burstUntil + tune.burstOff * (0.7 + w.rng() * 0.8);
        inp.lmbPressed = true;
      }
      inp.lmb = w.time < b.burstUntil;
    }
    if (inp.lmb && !inp.lmbPressed && decide) inp.lmbPressed = true;
    // inimigo colado (a menos de 2,8 m, à vista): golpe rápido; a recarga do próprio golpe (≥ 0,9 s) já limita a cadência
    if (d2 < 2.8 && los && (self.meleeCd ?? 0) <= 0 && !self.melee) inp.melee = true;
    if (b.guardUntil > w.time && prof.guardKey) inp.held[prof.guardKey] = true;

    // ---- habilidades (uma por decisão, na ordem de prioridade de cada personalidade) ----
    if (decide && !retreating) {
      const ready = (k: AbilityKey) => self.cd[k] <= 0;
      const roll = () => w.rng() < tune.abilityRate;
      if (tookHit && prof.guardKey && ready(prof.guardKey) && w.rng() < tune.guardChance) this.guard(b, inp, prof, w.time);
      else this.powers(self, target, b, inp, d2, ready, roll, w, los);
      if (self.ult >= 100 && los) {
        if (b.ultReadyAt === Infinity) b.ultReadyAt = w.time + tune.ultDelay;
        // fácil: só quando o alvo está colado (oportunidade óbvia) e depois de esperar; os outros soltam de mais longe
        const okay = this.difficulty === "facil" ? d2 < 9 : d2 < 16;
        if (w.time >= b.ultReadyAt && okay) { inp.pressed.R = true; b.ultReadyAt = Infinity; }
      }
    }
    b.lastDist = d2;
    return inp;
  }

  /**
   * Alvo por utilidade (não "o mais perto"): perto, à vista, ferido, o que os aliados já miram (foco de fogo) e ameaças especiais
   * (drone prestes a explodir). O alvo atual ganha um bônus para o bot não ficar trocando. Só olha os 6 mais perto (custo fixo).
   */
  private pickTarget(self: Combatant, w: World, ctx: BotContext, b: Brain, tune: DifficultyTuning): Combatant | null {
    const cand = w.enemiesOf(self).filter((e) => e.alive).map((e) => ({ e, d: dist2D(e.pos, self.pos) })).sort((x, y) => x.d - y.d).slice(0, 6);
    if (!cand.length) return null;
    const mates = w.alliesOf(self).filter((a) => a !== self && a.alive);
    const eye = add(self.pos, v(0, 1.5, 0));
    let best: Combatant | null = null, bs = -Infinity;
    for (const { e, d } of cand) {
      const mid = add(e.pos, v(0, e.height * 0.55, 0));
      const vis = !ctx.terrain || lineClear(ctx.terrain, eye.x, eye.y, eye.z, mid.x, mid.y, mid.z, ctx.pillars);
      if (vis) (b.seen ??= new Map()).set(e.id, { pos: v(e.pos.x, e.pos.y, e.pos.z), t: w.time });
      const rec = b.seen?.get(e.id);
      let sc = 1 - Math.min(1, d / 40);
      sc += vis ? 0.45 : rec && w.time - rec.t < tune.memory ? 0.1 : -0.25;
      sc += (1 - e.hp / Math.max(1, e.maxHp)) * 0.45;
      const onIt = mates.filter((a) => this.brains.get(a.id)?.target === e.id).length;
      sc += Math.min(2, onIt) * 0.12;
      if (b.target === e.id) sc += 0.2;
      if (ctx.chasePlayerId && e.id === ctx.chasePlayerId) sc += 0.3;
      const cls = (e as { cls?: string }).cls;
      if (cls === "drone" && d < 14) sc += 0.5;       // vai explodir em cima: derruba primeiro
      else if (cls === "sniper") sc += 0.15;
      else if (cls === "tower") sc -= 0.6;            // a torre é objetivo à parte, não distração
      if (sc > bs) { bs = sc; best = e; }
    }
    return best;
  }

  /** Procura um projétil inimigo cuja trajetória passa perto de mim nos próximos 0,8 s e, com a chance da dificuldade, sai da linha. */
  private dodgeIncoming(self: Combatant, w: World, b: Brain, inp: Input, tune: DifficultyTuning) {
    const me = add(self.pos, v(0, 0.9, 0));
    for (const p of w.projectiles) {
      if (p.dead || p.owner.team === self.team) continue;
      const sp2 = dot(p.vel, p.vel);
      if (sp2 < 1) continue;
      const rel = sub(me, p.pos);
      const tHit = dot(rel, p.vel) / sp2;
      if (tHit < 0.04 || tHit > 0.8) continue;
      if (dist(add(p.pos, scale(p.vel, tHit)), me) > p.radius + 0.9) continue;
      if (jit(self, w.time, 20) >= tune.dodge) return;
      const perp = norm(flat(v(-p.vel.z, 0, p.vel.x)));
      b.dodgeDir = scale(perp, dot(flat(rel), perp) >= 0 ? 1 : -1);
      b.dodgeUntil = w.time + 0.45;
      if (self.grounded && jit(self, w.time, 21) < 0.3) inp.jumpPressed = true;
      if (self.hero === "tecelao" && self.cd.RMB <= 0 && jit(self, w.time, 22) < 0.5) inp.pressed.RMB = true; // esquiva de verdade
      return;
    }
  }

  /** Ponto atrás de um pilar, do lado oposto ao inimigo, que ainda não afasta o bot do combate (null se não há pilar bom). */
  private coverFrom(self: Combatant, target: Combatant, ctx: BotContext, maxWalk: number): V | null {
    let best: V | null = null, bd = Infinity;
    const d2 = dist2D(target.pos, self.pos);
    for (const c of ctx.covers ?? []) {
      const away = norm(flat(sub(v(c.x, 0, c.z), target.pos)));
      const spot = v(c.x + away.x * (c.r + 0.9), 0, c.z + away.z * (c.r + 0.9));
      const dd = dist2D(spot, self.pos);
      if (dd < maxWalk && dd < bd && dist2D(spot, target.pos) > Math.min(d2, 8) * 0.6) { bd = dd; best = spot; }
    }
    return best;
  }

  private guard(b: Brain, inp: Input, prof: { guardKey: AbilityKey | null; guardHold: number }, t: number) {
    if (!prof.guardKey) return;
    inp.pressed[prof.guardKey] = true; inp.held[prof.guardKey] = true;
    b.guardUntil = t + prof.guardHold;
  }

  /** Q/E/Shift/V por personalidade. */
  private powers(self: Combatant, target: Combatant, b: Brain, inp: Input, d2: number, ready: (k: AbilityKey) => boolean, roll: () => boolean, w: World, los: boolean) {
    const t = w.time;
    switch (self.hero as HeroId) {
      case "armadura": {
        const flying = !!(self.kit as { flying?: boolean }).flying;
        if (ready("E") && d2 < 26 && los && roll()) inp.pressed.E = true; // Overdrive quando a luta começa
        else if (ready("Q") && d2 < 28 && los && roll()) inp.pressed.Q = true;
        else if (ready("V") && d2 < 18 && los && roll()) inp.pressed.V = true;
        else if (flying && w.rng() < 0.3) inp.pressed.SHIFT = true; // desce depois de um tempo
        else if (!flying && ready("SHIFT") && d2 > 10 && roll() && w.rng() < 0.5) inp.pressed.SHIFT = true; // alterna altitude
        break;
      }
      case "tecelao": {
        const comboNow = (ready("E") && d2 > 4 && d2 < 24 && los && roll()) ? "E" : (ready("Q") && d2 < 22 && los && roll()) ? "Q" : null;
        if (comboNow) { inp.pressed[comboNow] = true; b.mode = "disengage"; b.modeUntil = t + 1.4; }
        else if (ready("SHIFT") && d2 > prof_shift(self) && roll()) inp.pressed.SHIFT = true; // balanço para flanquear
        else if (ready("V") && d2 < 10 && roll()) inp.pressed.V = true;
        if (b.mode === "disengage" && ready("RMB") && w.rng() < 0.5) inp.pressed.RMB = true; // esquiva logo depois do combo
        break;
      }
      case "bastiao": {
        const airborne = target.pos.y > 1.2 || d2 > 11;
        if (ready("Q") && los && (airborne || d2 > 8) && d2 < 26 && roll()) inp.pressed.Q = true;
        else if (ready("E") && d2 < 14 && roll()) inp.pressed.E = true; // grito de liderança antes de entrar
        else if (ready("SHIFT") && d2 > 3 && d2 < 9 && los && roll()) inp.pressed.SHIFT = true; // só entra de investida perto
        else if (ready("V") && d2 < 14 && los && roll()) inp.pressed.V = true;
        else if (ready("RMB") && d2 > 7 && d2 < 24 && los && w.rng() < 0.25) this.guard(b, inp, { guardKey: "RMB", guardHold: 1.8 }, t);
        break;
      }
      case "colosso": { // sem ataque à distância: fecha com salto ou investida e luta de perto
        if (d2 > 10 && d2 < 30 && los && ready("E") && roll()) inp.pressed.E = true;
        else if (d2 > prof_shift(self) && d2 < 16 && los && ready("SHIFT") && roll()) inp.pressed.SHIFT = true;
        else if ((d2 < 7 || (d2 < 10 && target.pos.y > 1.2)) && ready("Q") && los && roll()) inp.pressed.Q = true;
        else if (d2 < 4 && ready("V") && los && roll()) inp.pressed.V = true;
        else if (d2 < 3.2 && ready("RMB") && w.rng() < 0.1) this.guard(b, inp, { guardKey: "RMB", guardHold: 1.1 }, t);
        break;
      }
      case "optimus": { // canhão de longe, machado de perto; o Atropelar fecha a distância
        const weapon = (self.kit as { weapon?: string }).weapon;
        if (ready("RMB") && ((d2 > 9 && weapon === "axe") || (d2 < 4 && weapon === "gun")) && w.rng() < 0.5) inp.pressed.RMB = true;
        else if (ready("E") && d2 > 8 && d2 < 20 && los && roll()) inp.pressed.E = true;
        else if (ready("Q") && d2 > 7 && d2 < 30 && los && roll()) inp.pressed.Q = true;
        else if (ready("V") && d2 < 4 && los && roll()) inp.pressed.V = true;
        else if (ready("SHIFT") && d2 < 6 && w.rng() < 0.08) inp.pressed.SHIFT = true;
        break;
      }
      case "estrondo": {
        const fleeing = d2 > b.lastDist + 0.4 && d2 > 7;
        if (ready("SHIFT") && fleeing && d2 < 22 && roll()) inp.pressed.SHIFT = true; // pune quem recua
        else if (ready("Q") && d2 < 30 && los && roll()) inp.pressed.Q = true;
        else if (ready("E") && d2 < 10 && roll()) inp.pressed.E = true;
        else if (ready("V") && d2 < 20 && los && roll()) inp.pressed.V = true;
        break;
      }
    }
  }
}

const prof_shift = (self: Combatant) => PROFILE[self.hero as HeroId].shiftMin;
