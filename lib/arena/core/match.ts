import { HEROES } from "../heroes/index.ts";
import { KITS } from "../kits.ts";
import { BotController } from "./ai.ts";
import { emptyInput, type Combatant, type FxEvent, type Input, type Team } from "./kit.ts";
import { DEFAULT_MAP, MAPS, type MapLayout } from "./maps.ts";
import { dist2D, v, yawOf, type V } from "./math.ts";
import { rosterFor } from "./modes.ts";
import type { AbilityKey, ArenaMapId, Difficulty, GameModeId, HeroId } from "./types";
import { SimWorld, makeCombatant } from "./world.ts";

export interface MatchConfig { mode: GameModeId; hero: HeroId; difficulty: Difficulty; map?: ArenaMapId; seed?: number }
export type Phase = "countdown" | "live" | "roundEnd" | "suddenDeath" | "over";

export interface KillEntry { id: number; t: number; killer: string; killerHero: HeroId | "dummy"; killerTeam: Team; victim: string; victimHero: HeroId | "dummy"; victimTeam: Team; tag: string; mine: boolean; me: boolean }
export interface Banner { id: number; kind: "start" | "round" | "sudden" | "victory" | "defeat" | "wave" | "point"; text: string; sub?: string }
export interface Alert { id: number; text: string; tone: "good" | "bad" | "info" }
export interface DamagePop { id: number; amount: number; at: V; kill: boolean }

export interface SummaryRow { id: string; nome: string; hero: HeroId | "dummy"; team: Team; kills: number; deaths: number; damage: number; blocked: number; heal: number; accuracy: number; you: boolean; mvp?: boolean; svp?: boolean }
export interface Summary { mode: GameModeId; map: ArenaMapId; result: "win" | "lose" | "end"; label: string; rows: SummaryRow[]; seconds: number; wave?: number }

export interface HudSnap {
  phase: Phase; mode: GameModeId; time: number; timer: number | null; countdown: number;
  hp: number; maxHp: number; ult: number; alive: boolean; respawnIn: number;
  abilities: { key: AbilityKey; remaining: number; total: number }[];
  resources: { label: string; value: number; max: number }[];
  statuses: string[];
  scoreA: number; scoreB: number; scoreLabel: string; target: number;
  strip: { id: string; hero: HeroId | "dummy"; hpPct: number; alive: boolean; team: Team; you: boolean }[];
  dps?: { now: number; peak: number; total: number };
  wave?: number; control?: { team: Team | null; progress: number; contested: boolean };
  hitmarker: number; killmarker: number; damageTaken: number;
}

const ROUND_WINS = 2;
const COUNTDOWN = 3;
const TIME: Partial<Record<GameModeId, number>> = { duelo: 90, arena2v2: 120, dominacao: 240, caos: 300 };
const FFA_KILLS = 10, DOM_SCORE = 100;
const BOT_NAMES = ["Alfa", "Bravo", "Delta", "Eco", "Foxtrot", "Gama", "Hotel"];

interface Orb { pos: V; kind: "health" | "ult"; readyAt: number }
interface Track { attempts: number; hits: number; lastLmb: number; lastHit: number; prevCd: Record<string, number> }

/** Regras de uma partida contra bots: fases, placar, respawn, orbes, ondas e estatísticas. Roda sobre o SimWorld a 60 Hz. */
export class Match {
  readonly cfg: MatchConfig;
  readonly map: MapLayout;
  readonly world: SimWorld;
  readonly player: Combatant;
  readonly ai: BotController;
  phase: Phase = "countdown";
  phaseT = COUNTDOWN;
  scores = { a: 0, b: 0 };
  round = 1;
  wave = 0;
  orbs: Orb[] = [];
  kills: KillEntry[] = [];
  banners: Banner[] = [];
  alerts: Alert[] = [];
  pops: DamagePop[] = [];
  result: Summary["result"] = "end";
  private seq = 1;
  private seen = 0;
  private t0 = 0;
  private respawnAt = new Map<string, number>();
  private names = new Map<string, string>();
  private tracks = new Map<string, Track>();
  private dpsLog: { t: number; a: number }[] = [];
  private dpsTotal = 0; private dpsPeak = 0;
  private lastDamaged = new Map<string, number>();
  private lastPlayerHurt = -9;
  private prevStatus = { root: false, stun: false, flight: false, over: false };
  private hitmarker = 0; private killmarker = 0; private hurt = 0;
  private hitstopMs = 0;
  private control = { team: null as Team | null, progress: 0, contested: false };
  private domAcc = 0;
  private waveBreak = 0;
  private roundTimer: number;
  private teams: { player: Team; foe: Team };
  private sudden = false;

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.map = MAPS[cfg.map ?? DEFAULT_MAP[cfg.mode]];
    this.world = new SimWorld(cfg.seed ?? 11);
    this.world.obstacles = this.map.obstacles.map((o) => ({ ...o }));
    this.world.arenaRadius = this.map.radius;
    this.ai = new BotController(cfg.difficulty);
    const ffa = cfg.mode === "caos";
    this.teams = { player: ffa ? "solo" : "a", foe: ffa ? "solo" : "b" };
    this.roundTimer = TIME[cfg.mode] ?? 0;
    this.player = this.world.add(makeCombatant("player", cfg.hero, this.teams.player, HEROES[cfg.hero].hp, v(), "player"), KITS[cfg.hero]);
    this.names.set("player", "Você");
    this.buildRoster();
    this.placeAll();
    if (cfg.mode !== "treino") this.orbs = this.map.orbs.map((o) => ({ pos: o.pos, kind: o.kind, readyAt: 0 }));
    this.banner("start", cfg.mode === "duelo" || cfg.mode === "arena2v2" ? `ROUND ${this.round}` : "PREPARAR", cfg.mode === "horda" ? "Sobreviva às ondas" : undefined);
  }

  // ---------- montagem ----------
  private addBot(hero: HeroId, team: Team, name?: string) {
    const id = `bot${this.world.combatants.length}`;
    const c = this.world.add(makeCombatant(id, hero, team, HEROES[hero].hp, v(), "bot"), KITS[hero]);
    this.names.set(id, name ?? BOT_NAMES[(this.world.combatants.length - 2) % BOT_NAMES.length]);
    return c;
  }
  private buildRoster() {
    const { mode, hero } = this.cfg;
    if (mode === "treino") {
      [v(-4, 0, -10), v(4, 0, -20), v(0, 0, -15)].forEach((p, i) => {
        const d = this.world.add(makeCombatant(`dummy${i}`, "dummy", "b", 800, p));
        this.names.set(d.id, "Boneco");
      });
      return;
    }
    if (mode === "horda") return;
    const roster = rosterFor(mode, hero).slice(1);
    for (const r of roster) if (r.hero) this.addBot(r.hero, r.team === "ally" ? this.teams.player : this.teams.foe);
  }
  private spawnFor(c: Combatant): V {
    const idx = this.world.combatants.filter((o) => o.team === c.team && o !== c).length;
    let list = c.team === "solo" ? this.map.ffa : c.team === "a" ? this.map.spawnsA : this.map.spawnsB;
    if (this.cfg.mode === "treino" && c === this.player) list = [v(0, 0, 14)];
    if (this.cfg.mode === "horda") {
      if (c === this.player) list = [v(0, 0, 0)];
      else { const a = this.world.rng() * Math.PI * 2, r = this.map.radius * 0.72; return v(Math.cos(a) * r, 0, Math.sin(a) * r); }
    }
    const i = c === this.player ? 0 : (c.team === "solo" ? this.world.combatants.indexOf(c) : idx + 1);
    return { ...list[i % list.length] };
  }
  private resetCombatant(c: Combatant) {
    c.hp = c.maxHp; c.alive = true; c.vel = v(); c.status = {}; c.gravityScale = 1; c.moveLock = false; c.grounded = true;
    for (const k of Object.keys(c.cd) as AbilityKey[]) c.cd[k] = 0;
    c.kit = {};
    this.world.kitOf(c)?.init(c);
    c.pos = this.spawnFor(c);
    const to = v(-c.pos.x, 0, -c.pos.z);
    c.yaw = c.hero === "dummy" ? 0 : yawOf(to);
    this.world.fx("respawn", c, { yaw: c.yaw, at: { ...c.pos } });
  }
  private placeAll() {
    for (const c of this.world.combatants) if (c.hero !== "dummy") { const keepUlt = c.ult; this.resetCombatant(c); c.ult = this.phase === "countdown" && this.round === 1 ? 0 : keepUlt; }
    for (const c of this.world.combatants) if (c.hero === "dummy") { c.alive = true; c.hp = c.maxHp; }
  }

  // ---------- eventos de interface ----------
  private banner(kind: Banner["kind"], text: string, sub?: string) { this.banners.push({ id: this.seq++, kind, text, sub }); }
  private alert(text: string, tone: Alert["tone"]) { this.alerts.push({ id: this.seq++, text, tone }); if (this.alerts.length > 6) this.alerts.shift(); }
  drainUi() { const out = { banners: this.banners, alerts: this.alerts, pops: this.pops }; this.banners = []; this.alerts = []; this.pops = []; return out; }
  drainFx(): FxEvent[] { this.seen = 0; return this.world.drainEvents(); }
  consumeHitstop() { const m = this.hitstopMs; this.hitstopMs = 0; return m; }

  // ---------- passo ----------
  step(playerInput: Input) {
    const w = this.world;
    const live = this.phase === "live" || this.phase === "suddenDeath";
    const acting = live;
    for (const c of w.combatants) {
      if (c === this.player) w.setInput(c.id, acting && c.alive ? playerInput : emptyInput());
      else if (c.ctrl === "bot") w.setInput(c.id, acting && c.alive ? this.ai.think(c, w, { point: this.cfg.mode === "dominacao" ? this.map.point : undefined, chasePlayerId: this.cfg.mode === "horda" ? "player" : undefined }) : emptyInput());
    }
    const before = new Map<string, Record<string, number>>();
    for (const c of w.combatants) before.set(c.id, { ...c.cd });
    w.step();
    this.processFx();
    this.afterStep(before);
    this.phaseLogic(w.dt);
  }

  private trackOf(id: string) {
    let t = this.tracks.get(id);
    if (!t) { t = { attempts: 0, hits: 0, lastLmb: -9, lastHit: -9, prevCd: {} }; this.tracks.set(id, t); }
    return t;
  }
  private afterStep(before: Map<string, Record<string, number>>) {
    const w = this.world;
    for (const c of w.combatants) {
      if (c.hero === "dummy") continue;
      const t = this.trackOf(c.id), b = before.get(c.id)!;
      for (const k of ["Q", "E", "SHIFT", "V", "R"] as AbilityKey[]) if ((b[k] ?? 0) <= 0 && c.cd[k] > 0 && ["Q", "V", "R", "SHIFT"].includes(k)) t.attempts++;
      const inp = (w as unknown as { inputs: Map<string, Input> }).inputs.get(c.id);
      if (inp?.lmb && w.time - t.lastLmb >= 0.3) { t.attempts++; t.lastLmb = w.time; }
    }
  }

  private processFx() {
    const w = this.world;
    for (; this.seen < w.events.length; this.seen++) {
      const e = w.events[this.seen];
      const owner = w.combatants.find((c) => c.id === e.owner);
      if (!owner) continue;
      if (e.kind === "hit") {
        const amount = e.data.amount as number, target = w.combatants.find((c) => c.id === e.data.target);
        const t = this.trackOf(owner.id);
        if (w.time - t.lastHit > 0.25) { t.hits++; t.lastHit = w.time; }
        if (amount >= 45) this.hitstopMs = Math.max(this.hitstopMs, 40);
        if (owner === this.player && target) {
          this.hitmarker = 1;
          this.pops.push({ id: this.seq++, amount, at: { ...(e.data.at as V) }, kill: !target.alive });
          if (this.cfg.mode === "treino") { this.dpsLog.push({ t: w.time, a: amount }); this.dpsTotal += amount; }
        }
        if (target) {
          this.lastDamaged.set(target.id, w.time);
          if (target === this.player) { this.lastPlayerHurt = w.time; this.hurt = 1; }
        }
      } else if (e.kind === "hitstop") this.hitstopMs = Math.max(this.hitstopMs, Math.min(80, (e.data.ms as number) ?? 40));
      else if (e.kind === "death") this.onDeath(owner, w.combatants.find((c) => c.id === e.data.by), String(e.data.tag ?? ""));
      else if (owner === this.player) {
        if (e.kind === "bastiao_parry") this.alert("Parry Perfeito!", "good");
        else if (e.kind === "spidersense") this.alert("Sentido Aranha", "info");
      }
    }
    const dm = this.dpsLog.length ? this.dpsLog : [];
    while (dm.length && dm[0].t < w.time - 3) dm.shift();
    const p = this.player, f = (n: string) => w.hasStatus(p, n);
    const cur = { root: f("root") || f("slow"), stun: f("stun"), flight: f("flightLock"), over: false };
    const hud = KITS[this.cfg.hero].hud?.(p);
    const so = hud?.resources.find((r) => r.label === "Sobrecarga");
    cur.over = !!so && so.value >= so.max;
    if (cur.root && !this.prevStatus.root) this.alert("Preso na teia", "bad");
    if (cur.stun && !this.prevStatus.stun) this.alert("Atordoado", "bad");
    if (cur.flight && !this.prevStatus.flight) this.alert("Voo bloqueado", "bad");
    if (cur.over && !this.prevStatus.over) this.alert("Sobrecarga máxima", "good");
    this.prevStatus = cur;
    this.hitmarker = Math.max(0, this.hitmarker - w.dt * 6); this.killmarker = Math.max(0, this.killmarker - w.dt * 2); this.hurt = Math.max(0, this.hurt - w.dt * 3);
  }

  private onDeath(victim: Combatant, killer: Combatant | undefined, tag: string) {
    const w = this.world;
    if (killer) {
      this.kills.push({ id: this.seq++, t: w.time, killer: killer.id, killerHero: killer.hero, killerTeam: killer.team, victim: victim.id, victimHero: victim.hero, victimTeam: victim.team, tag, mine: killer === this.player, me: victim === this.player });
      if (this.kills.length > 6) this.kills.shift();
      if (killer === this.player) this.killmarker = 1;
    }
    const mode = this.cfg.mode;
    if (victim.hero === "dummy") { this.respawnAt.set(victim.id, w.time + 1.2); return; }
    if (mode === "caos") { if (killer && killer !== victim) { this.scores[killer === this.player ? "a" : "b"] += 0; } this.respawnAt.set(victim.id, w.time + 3); }
    else if (mode === "dominacao") this.respawnAt.set(victim.id, w.time + 5);
    else if (mode === "horda" && victim === this.player) this.finish("end", "Fim de jogo");
  }

  // ---------- fases por modo ----------
  private teamAlive(team: Team) { return this.world.combatants.filter((c) => c.hero !== "dummy" && c.team === team && c.alive); }
  private ffaKills(c: Combatant) { return this.world.stat(c).kills; }

  private phaseLogic(dt: number) {
    const w = this.world, mode = this.cfg.mode;
    // respawns
    for (const [id, at] of [...this.respawnAt]) if (w.time >= at && this.phase !== "over") {
      this.respawnAt.delete(id);
      const c = w.combatants.find((o) => o.id === id);
      if (c) { if (c.hero === "dummy") { c.alive = true; c.hp = c.maxHp; } else this.resetCombatant(c); }
    }
    // orbes
    for (const o of this.orbs) {
      if (w.time < o.readyAt) continue;
      for (const c of w.combatants) {
        if (!c.alive || c.hero === "dummy" || dist2D(c.pos, o.pos) > 1.5) continue;
        if (o.kind === "health" && c.hp >= c.maxHp) continue;
        if (o.kind === "health") w.heal(c, c.maxHp * 0.25); else c.ult = Math.min(100, c.ult + 30);
        o.readyAt = w.time + 15;
        w.fx("orb", c, { kind: o.kind, at: { ...o.pos } });
        if (c === this.player) this.alert(o.kind === "health" ? "+Vida" : "+Ultimate", "good");
        break;
      }
    }
    if (this.phase === "over") return;
    if (this.phase === "countdown") {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.phase = "live"; this.t0 = w.time; this.banner("start", mode === "treino" ? "TREINO LIVRE" : "LUTE!"); }
      return;
    }
    if (this.phase === "roundEnd") {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.round++; this.placeAll(); this.phase = "countdown"; this.phaseT = COUNTDOWN; this.roundTimer = TIME[mode] ?? 0; this.sudden = false; this.banner("round", `ROUND ${this.round}`); }
      return;
    }
    switch (mode) {
      case "treino": this.treino(dt); break;
      case "duelo": case "arena2v2": this.rounds(dt); break;
      case "dominacao": this.dominacao(dt); break;
      case "caos": this.caos(dt); break;
      case "horda": this.horda(dt); break;
    }
  }

  private treino(dt: number) {
    const w = this.world;
    for (const c of w.combatants) if (c.hero === "dummy" && c.alive && c.hp < c.maxHp && w.time - (this.lastDamaged.get(c.id) ?? -9) > 2) c.hp = c.maxHp;
    const p = this.player;
    if (p.alive && p.hp < p.maxHp && w.time - this.lastPlayerHurt > 3) w.heal(p, 40 * dt);
    const now = this.dpsLog.reduce((s, x) => s + x.a, 0) / 3;
    this.dpsPeak = Math.max(this.dpsPeak, now);
    if (!p.alive) { this.respawnAt.set(p.id, w.time + 1); }
  }

  private rounds(dt: number) {
    const w = this.world, { player, foe } = this.teams;
    if (this.roundTimer > 0 && !this.sudden) {
      this.roundTimer -= dt;
    }
    const a = this.teamAlive(player), b = this.teamAlive(foe);
    let winner: Team | null = null;
    if (!a.length && !b.length) winner = foe; else if (!a.length) winner = foe; else if (!b.length) winner = player;
    if (!winner && this.roundTimer <= 0 && !this.sudden) {
      const hp = (t: Team) => this.world.combatants.filter((c) => c.team === t && c.alive).reduce((s, c) => s + c.hp / c.maxHp, 0);
      const ha = hp(player), hb = hp(foe);
      if (Math.abs(ha - hb) < 0.01) { this.sudden = true; this.phase = "suddenDeath"; this.banner("sudden", "MORTE SÚBITA", "Próximo abate vence"); for (const c of w.combatants) if (c.alive) c.hp = Math.min(c.hp, c.maxHp * 0.3); return; }
      winner = ha > hb ? player : foe;
    }
    if (!winner) return;
    if (winner === player) this.scores.a++; else this.scores.b++;
    w.fx("roundEnd", this.player, { winner });
    if (this.scores.a >= ROUND_WINS || this.scores.b >= ROUND_WINS) { this.finish(this.scores.a > this.scores.b ? "win" : "lose"); return; }
    this.phase = "roundEnd"; this.phaseT = 3;
    this.banner("round", winner === player ? "ROUND VENCIDO" : "ROUND PERDIDO", `${this.scores.a} x ${this.scores.b}`);
  }

  private dominacao(dt: number) {
    const w = this.world, pt = this.map.point;
    this.roundTimer -= dt;
    const inside = (t: Team) => w.combatants.filter((c) => c.alive && c.hero !== "dummy" && c.team === t && Math.hypot(c.pos.x - pt.x, c.pos.z - pt.z) <= pt.r).length;
    const na = inside("a"), nb = inside("b");
    this.control.contested = na > 0 && nb > 0;
    if (!this.control.contested && (na > 0 || nb > 0)) {
      const t: Team = na > 0 ? "a" : "b";
      if (this.control.team !== t) { this.control.progress -= dt / 3; if (this.control.progress <= 0) { this.control.progress = 0; this.control.team = t; this.banner("point", t === "a" ? "PONTO CAPTURADO" : "PONTO PERDIDO"); } }
      else this.control.progress = Math.min(1, this.control.progress + dt / 3);
    }
    if (this.control.team && this.control.progress >= 0.99) { this.domAcc += dt * 2; while (this.domAcc >= 1) { this.domAcc--; this.scores[this.control.team === "a" ? "a" : "b"]++; } }
    if (this.control.team && this.control.progress < 0.99 && !this.control.contested) { /* em disputa de posse */ }
    if (this.scores.a >= DOM_SCORE || this.scores.b >= DOM_SCORE || this.roundTimer <= 0) this.finish(this.scores.a >= this.scores.b ? (this.scores.a === this.scores.b ? "end" : "win") : "lose");
    const p = this.player; if (!p.alive && !this.respawnAt.has(p.id)) this.respawnAt.set(p.id, w.time + 5);
  }

  private caos(dt: number) {
    const w = this.world;
    this.roundTimer -= dt;
    const players = w.combatants.filter((c) => c.hero !== "dummy");
    const top = players.reduce((m, c) => (this.ffaKills(c) > this.ffaKills(m) ? c : m), players[0]);
    this.scores.a = this.ffaKills(this.player);
    this.scores.b = Math.max(0, ...players.filter((c) => c !== this.player).map((c) => this.ffaKills(c)));
    if (this.ffaKills(top) >= FFA_KILLS || this.roundTimer <= 0) this.finish(top === this.player ? "win" : "lose");
    const p = this.player; if (!p.alive && !this.respawnAt.has(p.id)) this.respawnAt.set(p.id, w.time + 3);
  }

  private horda(dt: number) {
    const w = this.world;
    const foes = w.combatants.filter((c) => c.team === "b" && c.alive);
    if (!foes.length) {
      if (this.waveBreak <= 0) { this.waveBreak = this.wave === 0 ? 1 : 4; }
      this.waveBreak -= dt;
      if (this.waveBreak <= 0) {
        this.wave++;
        const n = Math.min(10, 1 + Math.ceil(this.wave * 1.4));
        const heroes: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo"];
        for (let i = 0; i < n; i++) { const c = this.addBot(heroes[(i + this.wave) % 4], "b", `Inimigo ${this.wave}.${i + 1}`); this.resetCombatant(c); }
        this.banner("wave", `ONDA ${this.wave}`, `${n} inimigos`);
        if (this.wave > 1) w.heal(this.player, this.player.maxHp * 0.3);
      }
    }
    this.scores.a = this.wave;
    // limpa corpos antigos para não crescer sem limite
    if (w.combatants.length > 60) w.combatants = w.combatants.filter((c) => c.alive || c === this.player);
  }

  finish(res: Summary["result"], label?: string) {
    if (this.phase === "over") return;
    this.phase = "over"; this.result = res; this.phaseT = 0;
    const seconds = Math.round(this.world.time - this.t0);
    void seconds;
    this.banner(res === "win" ? "victory" : "defeat", res === "win" ? "VITÓRIA" : res === "lose" ? "DERROTA" : (label ?? "FIM"), this.cfg.mode === "horda" ? `Onda ${this.wave}` : undefined);
  }

  // ---------- leitura ----------
  private accuracy(id: string) { const t = this.tracks.get(id); return t && t.attempts > 0 ? Math.min(1, t.hits / t.attempts) : 0; }
  private score(r: SummaryRow) { return r.kills * 100 + r.damage + r.heal * 0.5 + r.blocked * 0.2 - r.deaths * 50; }

  summary(): Summary {
    const w = this.world;
    const rows: SummaryRow[] = w.combatants.filter((c) => c.hero !== "dummy").map((c) => {
      const s = w.stat(c);
      return { id: c.id, nome: this.names.get(c.id) ?? c.id, hero: c.hero, team: c.team, kills: s.kills, deaths: s.deaths, damage: Math.round(s.damage), blocked: Math.round(s.blocked), heal: Math.round(s.heal), accuracy: this.accuracy(c.id), you: c === this.player };
    });
    const best = (list: SummaryRow[]) => list.reduce<SummaryRow | undefined>((m, r) => (!m || this.score(r) > this.score(m) ? r : m), undefined);
    const winTeam = this.result === "win" ? this.teams.player : this.result === "lose" ? this.teams.foe : null;
    const solo = this.cfg.mode === "caos" || this.cfg.mode === "horda" || this.cfg.mode === "treino";
    const mvp = solo ? best(rows) : best(rows.filter((r) => (winTeam ? r.team === winTeam : r.team === this.teams.player)));
    const svp = solo ? undefined : best(rows.filter((r) => r.team !== (mvp?.team ?? "a")));
    if (mvp) mvp.mvp = true;
    if (svp) svp.svp = true;
    const label = this.result === "win" ? "VITÓRIA" : this.result === "lose" ? "DERROTA" : this.cfg.mode === "horda" ? `Onda ${this.wave}` : "FIM";
    return { mode: this.cfg.mode, map: this.map.id, result: this.result, label, rows, seconds: Math.round(w.time - this.t0), wave: this.cfg.mode === "horda" ? this.wave : undefined };
  }

  snapshot(): HudSnap {
    const w = this.world, p = this.player, h = HEROES[this.cfg.hero];
    const timer = this.cfg.mode === "treino" || this.cfg.mode === "horda" ? null : this.sudden ? null : Math.max(0, Math.ceil(this.roundTimer));
    const abilities = (["Q", "E", "SHIFT", "V"] as AbilityKey[]).map((key) => ({ key, remaining: p.cd[key], total: h.habilidades.find((a) => a.key === key)?.recarga ?? 1 }));
    const statuses = Object.keys(p.status).filter((s) => w.hasStatus(p, s));
    const target = this.cfg.mode === "dominacao" ? DOM_SCORE : this.cfg.mode === "caos" ? FFA_KILLS : this.cfg.mode === "duelo" || this.cfg.mode === "arena2v2" ? ROUND_WINS : 0;
    const scoreLabel = this.cfg.mode === "horda" ? `ONDA ${this.wave}` : this.cfg.mode === "treino" ? "TREINO" : "";
    const dpsNow = this.dpsLog.reduce((s, x) => s + x.a, 0) / 3;
    return {
      phase: this.phase, mode: this.cfg.mode, time: w.time, timer, countdown: Math.max(0, Math.ceil(this.phaseT)),
      hp: p.hp, maxHp: p.maxHp, ult: p.ult, alive: p.alive, respawnIn: Math.max(0, (this.respawnAt.get(p.id) ?? 0) - w.time),
      abilities, resources: KITS[this.cfg.hero].hud?.(p).resources ?? [], statuses,
      scoreA: this.scores.a, scoreB: this.scores.b, scoreLabel, target,
      strip: w.combatants.filter((c) => c.hero !== "dummy" && c.team !== "b" || c.hero !== "dummy").slice(0, 12).map((c) => ({ id: c.id, hero: c.hero, hpPct: c.alive ? c.hp / c.maxHp : 0, alive: c.alive, team: c.team, you: c === p })),
      dps: this.cfg.mode === "treino" ? { now: dpsNow, peak: this.dpsPeak, total: this.dpsTotal } : undefined,
      wave: this.cfg.mode === "horda" ? this.wave : undefined,
      control: this.cfg.mode === "dominacao" ? { ...this.control } : undefined,
      hitmarker: this.hitmarker, killmarker: this.killmarker, damageTaken: this.hurt,
    };
  }

  nameOf(id: string) { return this.names.get(id) ?? id; }
}
