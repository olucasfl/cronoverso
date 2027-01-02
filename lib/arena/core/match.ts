import { HEROES } from "../heroes/index.ts";
import { MELEE } from "./melee.ts";
import { clearCooldowns, cutCooldown, KITS } from "../kits.ts";
import { BotController, TUNING } from "./ai.ts";
import { ULT_CHARGE } from "./constants.ts";
import { makeMission, missionStartingAt, objectiveSnap, type ObjKind, type ObjSnap, tickGenerators, type Objective } from "./objective.ts";
import { BOSS_HP_MULT, DIRECTOR, directorBeat, directorOpen, directorOrder, VICTORY_OVERCHARGE, bossHpScale, BOSS_SCALE, partyScale, sizeHp, sizeOf, sizeSpeed, themeOf, variantOf, pickSpawnSet, eliteCount, ELITE, MINION, WAVE_BREAK, bossHero, minionKit, minionWants, planTotal, wavePlan, type MinionCls } from "./horde.ts";
import { emptyInput, type Combatant, type FxEvent, type Input, type Team } from "./kit.ts";
import { DEFAULT_MAP, PORTAL_INFO, layoutFor, type MapLayout, type PedestalKind, type Spawn } from "./maps.ts";
import { add, dist2D, flat, norm, scale, sub, v, yawOf, type V } from "./math.ts";
import { NavGrid } from "./nav.ts";
import { AttackTokens, angleAround, arriveFactor, ringPoint, separation, smoothNoise, turnToward } from "./steer.ts";
import { lineClear } from "./terrain.ts";
import { rosterFor } from "./modes.ts";
import { jsonSafe, revive, type NetEv, type NetMatch } from "./netstate.ts";
import type { AbilityKey, ArenaMapId, Difficulty, GameModeId, HeroId } from "./types";
import { SimWorld, makeCombatant } from "./world.ts";
import { TREINO_ACORDA, TREINO_HORDA, TREINO_LARGADA, TREINO_RESPAWN, TREINO_SPARRING, zonaDe, type TreinoZonaId } from "./treino-zonas.ts";

/** Vaga de uma partida online (além do anfitrião): humano remoto ou bot, com herói e time da sala. */
export interface OnlineSlot { id: string; name: string; hero: HeroId; team: Team; human: boolean }
export interface MatchConfig { /** Ferramentas de análise: o jogador local também é conduzido pela IA dos bots (partida só de máquinas). */ auto?: boolean; /** Réplica de cliente: nunca simula, só recebe o estado do servidor. */ replica?: boolean; /** Quem está jogando neste navegador (id da conta); padrão: o anfitrião. */ local?: string; /** Nomes de exibição por id (partida online). */ names?: Record<string, string>; mode: GameModeId; hero: HeroId; difficulty: Difficulty; /** Só vale com `mapOverride` (ferramentas internas): o jogo sempre usa o mapa fixo do modo. */ map?: ArenaMapId; mapOverride?: boolean; seed?: number; /** Id do anfitrião online (padrão "player"). */ hostId?: string; /** Partida online: substitui os bots padrão por estas vagas. */ online?: OnlineSlot[]; /** Heróis escolhidos no lobby para os bots aliados, na ordem das vagas (o que faltar usa o padrão). */ allies?: HeroId[] }
export type Phase = "countdown" | "live" | "roundEnd" | "suddenDeath" | "over";

export interface KillEntry { id: number; t: number; killer: string; killerName: string; killerHero: HeroId | "dummy"; killerTeam: Team; victim: string; victimName: string; victimHero: HeroId | "dummy"; victimTeam: Team; tag: string; mine: boolean; me: boolean }
export interface Banner { id: number; kind: "start" | "round" | "sudden" | "victory" | "defeat" | "wave" | "point" | "boss"; text: string; sub?: string }
export interface Alert { id: number; text: string; tone: "good" | "bad" | "info" }
export interface DamagePop { id: number; amount: number; at: V; kill: boolean; /** Acerto no escudo do Blindado (dano reduzido) ou nas costas dele (crítico). */ kind?: "shield" | "back" }

export interface SummaryRow { id: string; nome: string; hero: HeroId | "dummy"; team: Team; kills: number; deaths: number; assists: number; damage: number; blocked: number; heal: number; accuracy: number; you: boolean; bot: boolean; lider: boolean; mvp?: boolean; svp?: boolean }
export interface Summary {
  mode: GameModeId; map: ArenaMapId; result: "win" | "lose" | "end"; label: string; rows: SummaryRow[]; seconds: number;
  wave?: number; kills?: number; record?: { bestWave: number; bestKills: number; newWave: boolean; newKills: boolean };
}

/** Pedestal de recurso: fixo no mapa, com anel de recarga. `total` é a duração da espera atual (para o anel). */
export interface Orb { pos: V; kind: PedestalKind; amount: number; respawn: number; readyAt: number; active: boolean; lockFor: number; every?: number; total: number; warned: boolean }
export interface Beacon { id: number; victim: string; team: Team; pos: V; expires: number; progress: number }

export interface HudSnap {
  phase: Phase; mode: GameModeId; hero: HeroId; time: number; timer: number | null; countdown: number;
  hp: number; maxHp: number; /** Vida bônus (faixa azul): absorve dano antes da vida. */ bonus: number; ult: number; alive: boolean; respawnIn: number; shielded: boolean;
  abilities: { key: AbilityKey; remaining: number; total: number }[];
  /** Golpe rápido (F): recarga restante e total. */
  melee: { remaining: number; total: number };
  resources: { label: string; value: number; max: number }[];
  charges: { key: AbilityKey; n: number; max: number; t: number }[];
  statuses: string[];
  round: number; scoreA: number; scoreB: number; scoreLabel: string; target: number;
  overtime: boolean; zone: number | null;
  strip: { id: string; hero: HeroId | "dummy"; hpPct: number; alive: boolean; team: Team; you: boolean }[];
  board: { id: string; nome: string; kills: number; you: boolean; leader: boolean; hero: HeroId | "dummy" }[];
  dps?: { now: number; peak: number; total: number };
  wave?: number; breakIn?: number; enemiesLeft?: number; kills?: number; boss?: { nome: string; hp: number; max: number; fury: boolean };
  /** Portais por onde a onda sai (Horda) e segundos até o Orbe Supremo abrir (só nos últimos 5 s). */
  portals?: string[]; supremeIn?: number; objective?: ObjSnap;
  /** Horda: onda em que começa a próxima missão (quando nenhuma está ativa). */
  nextMission?: number;
  /** Horda, no intervalo: a próxima onda e a missão que começa nela, para o aviso grande no centro (some quando a onda começa). */
  preview?: { wave: number; boss: boolean; theme: string; total: number; mission?: { kind: ObjKind; title: string; detail: string; rounds: number; idx: number } };
  control?: { team: Team | null; progress: number; contested: boolean; overtime: boolean; pctA: number; pctB: number };
  beacons: { id: number; mine: boolean; progress: number; left: number }[];
  /** Treino: poderes infinitos (recargas zeradas o tempo todo); desligado, valem as recargas normais. */ infinito: boolean;
  /** Treino: bots e inimigos só passeiam, sem atacar (para testar combos e mira sem ser interrompido). */ botsOff: boolean;
  hitmarker: number; /** O último acerto foi pesado (45 de dano ou mais): a mira pulsa maior. */ hitHeavy: boolean; killmarker: number; damageTaken: number;
  /** Tabela do Tab: todos os jogadores com as estatísticas ao vivo. */
  table: TableRow[]; mineTeam: Team; elapsed: number; mapId: string; modeTimer: number | null; humans: number;
}
export interface TableRow extends SummaryRow { alive: boolean; hpPct: number; respawnIn: number }

/** Números fechados de cada modo (tempos, metas, recompensas). */
export const RULES = {
  countdown: 3,
  rounds: { wins: 2, time: { duelo: 90, arena2v2: 120 } as Record<string, number> },
  overtime: { ring: 15, minRadius: 3, dpsStart: 10, dpsEnd: 30, cap: 20 },
  revive: { life: 6, hold: 2.5, hp: 0.5, radius: 3 },
  dom: { time: 240, rate: 1.5, capture: 3, respawn: 5, shield: 2, goal: 100, hold: 99, otCap: 90 },
  caos: { kills: 12, time: 180, respawn: 3, heal: 60, cdCut: 2, leaderUlt: 15, shield: 1, otCap: 90 },
  horda: { firstBreak: 8, breakTime: WAVE_BREAK, orbHeal: 100, orbUlt: 25 },
  treino: { regenAfter: 2, regenRate: 160, dummyRespawn: 3 },
} as const;

const NAMES = ["Alfa", "Bravo", "Delta", "Eco", "Foxtrot", "Gama", "Hotel"];
const HERO_CYCLE: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo", "colosso", "optimus"];
const CD_KEYS: AbilityKey[] = ["Q", "E", "SHIFT", "V", "RMB"];
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

interface Track { attempts: number; hits: number; lastLmb: number; lastHit: number }
interface DummyStat { total: number; log: { t: number; a: number }[] }

/** Regras de uma partida contra bots. Roda sobre o SimWorld a 60 Hz e não conhece three nem React. */
export class Match {
  readonly cfg: MatchConfig;
  readonly map: MapLayout;
  readonly world: SimWorld;
  /** Corpo que a câmera e a HUD acompanham (o meu, ou o de quem estou espectando). */
  player: Combatant;
  /** O meu corpo (nunca muda). */
  me: Combatant;
  readonly replica: boolean;
  readonly ai: BotController;
  hero: HeroId;
  phase: Phase = "countdown";
  phaseT: number = RULES.countdown;
  scores = { a: 0, b: 0 };
  round = 1;
  wave = 0;
  orbs: Orb[] = [];
  beacons: Beacon[] = [];
  kills: KillEntry[] = [];
  banners: Banner[] = [];
  alerts: Alert[] = [];
  pops: DamagePop[] = [];
  result: Summary["result"] = "end";
  roundTimer = 0;
  overtime = false;
  zoneRadius: number | null = null;
  leaderId: string | null = null;
  hs = { phase: "break" as "break" | "wave", timer: RULES.horda.firstBreak as number };
  overtimeAt = 0;
  private seq = 1;
  private seen = 0;
  private t0 = 0;
  private respawnAt = new Map<string, number>();
  private names = new Map<string, string>();
  private tracks = new Map<string, Track>();
  private slot = new Map<string, number>();
  private lastHurt = new Map<string, number>();
  private lastCombat = new Map<string, number>();
  private dummies = new Map<string, DummyStat>();
  private dpsLog: { t: number; a: number }[] = [];
  private dpsTotal = 0; private dpsPeak = 0;
  private prevStatus = { root: false, stun: false, flight: false, over: false };
  private hitmarker = 0; private hitHeavy = false; private killmarker = 0; private hurt = 0;
  private hitstopMs = 0;
  private control = { team: null as Team | null, capTeam: null as Team | null, cap: 0, contested: false, pctA: 0, pctB: 0 };
  private domOvertime = false;
  private tieOT = false; private tieOTAt = 0;
  private minInputs = new Map<string, Input>();
  /** Portais pelos quais a próxima onda (ou a atual) sai, e por onde cada inimigo entrou. */
  waveSpawn: string[] = [];
  private minWp = new Map<string, { x: number; z: number; until: number }>();
  /** Rotas alternativas de cada portão até a praça (calculadas na grade de navegação) e a rota que cada inimigo escolheu. */
  private portalRoutes = new Map<string, { x: number; z: number }[][]>();
  private minRoute = new Map<string, { pts: { x: number; z: number }[]; until: number }>();
  /** Movimento dos inimigos da Horda: velocidade suavizada (inércia) e cache da linha de visão de cada um. */
  private minSt = new Map<string, { vx: number; vz: number; los: boolean; losAt: number; noLosT: number; px: number; pz: number; pt: number; navUntil: number }>();
  /** Fichas de ataque corpo a corpo: no máximo 3 por alvo atacam juntos; os outros cercam em anel e esperam a vez. */
  private tokens = new AttackTokens(3, 1.2);
  /** Diretor da Horda: inimigos da onda que ainda não entraram, quando sai o próximo grupo e o estresse medido do grupo. */
  private reserve: Exclude<MinionCls, "tower">[] = [];
  private reserveSpawn: ((cls: Exclude<MinionCls, "tower">) => void) | null = null;
  private dirNext = 0; private dirLast = 0; private waveAt = 0; private dirDmg = 0; private dirPrev = new Map<string, number>();
  dirMood: "calm" | "normal" | "tense" = "normal";
  private minFrameT = -1; private minList: { id: string; target: string; dist: number }[] = [];
  /** Navegação dos inimigos terrestres da Horda (nasce na primeira vez que precisa; o mapa não muda). */
  /** Peso de cada portal ativo da onda (um despeja mais que os outros). */
  private spawnWeights: number[] = [];
  /** Objetivo da onda atual (Horda). */
  obj: Objective | null = null;
  private missionN = 0;
  private nav: NavGrid | null = null; private navAt = -1;
  /** Mapas sinuosos: cada bot tem o seu campo de caminho até o destino atual, renovado a cada 0,5 s ou quando o destino anda. */
  private botNavs = new Map<string, { g: NavGrid; at: number; gx: number; gz: number }[]>();
  private botNavTpl: NavGrid | null = null;
  private botPath = (c: Combatant, goal: { x: number; z: number }): { x: number; z: number } | null => {
    const tpl = (this.botNavTpl ??= NavGrid.forMap(this.map));
    if (tpl.clear(c.pos.x, c.pos.z, goal.x, goal.z)) return null;
    // O mesmo bot pede caminho para destinos diferentes no mesmo quadro (perseguir um rival e ir a um pedestal). Com um campo só,
    // cada pedido invalidava o anterior e a busca refazia a cada passo; por isso cada bot guarda até 3 campos, um por destino.
    let list = this.botNavs.get(c.id);
    if (!list) { list = []; this.botNavs.set(c.id, list); }
    const t = this.world.time;
    let e = list.find((x) => Math.hypot(goal.x - x.gx, goal.z - x.gz) <= 5);
    if (!e) {
      if (list.length < 3) { e = { g: tpl.fork(), at: -9, gx: 1e9, gz: 1e9 }; list.push(e); }
      else e = list.reduce((a, b) => (b.at < a.at ? b : a)); // reaproveita o campo mais antigo
    }
    if (t - e.at >= 0.5 || Math.hypot(goal.x - e.gx, goal.z - e.gz) > 5) { e.at = t; e.gx = goal.x; e.gz = goal.z; e.g.flow([goal]); }
    return e.g.dir(c.pos.x, c.pos.z);
  };
  private furious = new Set<string>();
  /** Próximo golpe de assinatura de cada chefe (tempo do mundo). */
  private sigAt = new Map<string, number>();
  private deadAt = new Map<string, number>();
  private mid = 1;
  private shotAt = 0;
  private teams: { player: Team; foe: Team };
  private hostId = "player";
  private pendingHero = new Map<string, HeroId>();
  private pendingTeam = new Map<string, Team>();
  private pendingJoin: OnlineSlot[] = [];
  /** Entrada mais recente de cada humano remoto (partida online). */
  readonly remoteInputs = new Map<string, Input>();
  private emoteSeen = new Map<string, number>(); private emoteAt = new Map<string, number>();
  /** Gesto pedido na entrada de quem joga: vira o evento `emote` (todos veem, inclusive pela rede). Contador que não mudou = já tratado; no máximo um gesto a cada 0,6 s. */
  private emoteIn(c: Combatant, inp: Input) {
    if (!inp.emoteN || inp.emoteN === (this.emoteSeen.get(c.id) ?? 0)) return;
    this.emoteSeen.set(c.id, inp.emoteN);
    if (!inp.emote || !c.alive || this.phase === "over" || this.replica) return;
    const w = this.world; if (w.time - (this.emoteAt.get(c.id) ?? -9) < 0.6) return;
    this.emoteAt.set(c.id, w.time); w.fx("emote", c, { id: inp.emote - 1 });
  }

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.hero = cfg.hero;
    // cada modo tem o seu mapa fixo: `cfg.map` só existe para as ferramentas de análise e de desempenho
    this.map = layoutFor(cfg.mode, cfg.mapOverride ? (cfg.map ?? DEFAULT_MAP[cfg.mode]) : DEFAULT_MAP[cfg.mode]);
    this.world = new SimWorld(cfg.seed ?? 11);
    this.world.obstacles = this.map.obstacles.map((o) => ({ ...o }));
    this.world.terrain = this.map.terrain;
    this.world.arenaRadius = this.map.bounds ? Infinity : this.map.radius;
    this.world.bounds = this.map.bounds ? { ...this.map.bounds } : null;
    if (this.map.bounds) this.world.fallbackSpawn = { ...this.map.spawnsA[0] };
    this.ai = new BotController(cfg.difficulty);
    const ffa = cfg.mode === "caos";
    this.teams = { player: ffa ? "solo" : "a", foe: ffa ? "solo" : "b" };
    this.roundTimer = RULES.rounds.time[cfg.mode] ?? (cfg.mode === "dominacao" ? RULES.dom.time : cfg.mode === "caos" ? RULES.caos.time : 0);
    const pid = cfg.hostId ?? "player";
    this.player = this.world.add(makeCombatant(pid, cfg.hero, this.teams.player, HEROES[cfg.hero].hp, v(), "player"), KITS[cfg.hero]);
    this.slot.set(pid, 0);
    this.names.set(pid, cfg.names?.[pid] ?? "Você");
    this.replica = !!cfg.replica;
    this.me = this.player;
    this.buildRoster();
    if (cfg.names) for (const [id, n] of Object.entries(cfg.names)) if (!this.names.has(id) || id === pid) this.names.set(id, n);
    this.hostId = pid;
    if (cfg.local && cfg.local !== pid && this.setLocal(cfg.local)) this.me = this.player;
    this.buildOrbs();
    this.pickPortals();
    this.buildCovers();
    this.placeAll();
    if (cfg.mode === "treino") {
      // treino livre: sem contagem nem aviso de início, o jogador já entra jogando
      this.phase = "live"; this.phaseT = 0; this.t0 = this.world.time; this.resetOrbs();
      return;
    }
    // réplica (convidado ou espectador que acabou de entrar): quem manda no que aparece é o snapshot do anfitrião; um banner local
    // de abertura faria parecer que a partida recomeçou
    if (cfg.replica) return;
    const intro = cfg.mode === "duelo" || cfg.mode === "arena2v2" ? `ROUND ${this.round}` : "PREPARAR";
    this.banner("start", intro, cfg.mode === "horda" ? "Defendam a arena" : undefined);
  }

  // ---------- montagem ----------
  private addBot(hero: HeroId, team: Team, name?: string) {
    const id = `bot${this.world.combatants.length}`;
    const c = this.world.add(makeCombatant(id, hero, team, HEROES[hero].hp, v(), "bot"), KITS[hero]);
    this.slot.set(id, this.world.combatants.filter((o) => o.team === team && o !== c).length);
    this.names.set(id, name ?? NAMES[(this.world.combatants.length - 2) % NAMES.length]);
    return c;
  }
  /** Humano controlado por outro navegador: usa o id da conta, para os clientes reconhecerem o próprio corpo. */
  addRemote(id: string, hero: HeroId, team: Team, name: string) {
    const c = this.world.add(makeCombatant(id, hero, team, HEROES[hero].hp, v(), "remote"), KITS[hero]);
    this.slot.set(id, this.world.combatants.filter((o) => o.team === team && o !== c).length);
    this.names.set(id, name);
    return c;
  }
  private buildRoster() {
    const { mode, hero } = this.cfg;
    if (mode === "treino") {
      // 10, 20 e 30 m do ponto onde o jogador nasce (z = 14): um parado, um em zigue-zague, um que atira
      const specs: [string, V][] = [["dummy0", v(-8, 0, 5.06)], ["dummy1", v(0, 0, -4)], ["dummy2", v(8, 0, -8.63)]];
      specs.forEach(([id, p], i) => {
        this.world.add(makeCombatant(id, "dummy", "b", 800, p));
        this.names.set(id, ["Alvo parado", "Alvo em zigue-zague", "Alvo atirador"][i]);
        this.dummies.set(id, { total: 0, log: [] });
      });
      this.buildTrainSlots();
      return;
    }
    if (this.cfg.online) {
      for (const s of this.cfg.online) {
        if (s.human) this.addRemote(s.id, s.hero, s.team, s.name);
        else this.addBot(s.hero, s.team, s.name);
      }
      return;
    }
    let ai = 0;
    for (const r of rosterFor(mode, hero).slice(1)) if (r.hero) this.addBot(r.team === "ally" ? (this.cfg.allies?.[ai++] ?? r.hero) : r.hero, r.team === "ally" ? this.teams.player : r.team === "foe" ? this.teams.foe : "solo");
  }
  private clearOf(p: V): V {
    let q = { ...p };
    for (let i = 0; i < 14; i++) {
      const o = this.map.obstacles.find((ob) => Math.hypot(ob.x - q.x, ob.z - q.z) < ob.r + 1.8);
      if (!o) return q;
      q = v(q.x + 2.4, 0, q.z + (i % 2 ? 2 : -2));
    }
    return q;
  }
  private buildOrbs() {
    const horde = this.cfg.mode === "horda";
    this.orbs = this.map.pedestals.map((d) => ({
      pos: v(d.x, d.y, d.z), kind: d.kind, amount: d.amount, respawn: d.respawn,
      // bloqueados e eventos ficam "fechados" até a luta começar (resetOrbs)
      readyAt: d.lockFor || d.every ? Infinity : 0, active: !horde, lockFor: d.lockFor ?? 0, every: d.every, total: d.lockFor ?? d.every ?? d.respawn, warned: false,
    }));
  }
  /** Começo de cada round: os pedestais com trava ou evento abrem contando a partir de agora. */
  private resetOrbs() {
    const t = this.world.time;
    for (const o of this.orbs) {
      if (this.cfg.mode === "horda") continue;
      o.warned = false;
      o.readyAt = o.lockFor ? t + o.lockFor : o.every ? t + o.every : 0;
      o.total = o.lockFor || o.every || o.respawn;
    }
  }
  /** Efeito de cada recurso. Devolve false se não serve para quem encostou (vida cheia). */
  private applyOrb(o: Orb, c: Combatant): string | null {
    const w = this.world;
    switch (o.kind) {
      case "health": if (c.hp >= c.maxHp) return null; w.heal(c, o.amount); return `+${o.amount} HP`;
      case "ult": c.ult = Math.min(100, c.ult + o.amount); return `+${o.amount}% Ultimate`;
      case "cdr": for (const k of CD_KEYS) cutCooldown(c, k, o.amount); return `-${o.amount}s nas recargas`;
      case "haste": w.applyStatus(c, "haste", 6, 1 + o.amount / 100); w.applyStatus(c, "dmgBoost", 6, 1 + o.amount / 100); return `+${o.amount}% velocidade e dano`;
      case "supreme": c.ult = Math.min(100, c.ult + o.amount); w.applyStatus(c, "tempHp", 10, 80); return `Orbe Supremo: +${o.amount}% Ultimate e escudo`;
      case "supply": if (c.hp >= c.maxHp && c.ult >= 100) return null; w.heal(c, o.amount); c.ult = Math.min(100, c.ult + 25); return "Suprimento: vida e Ultimate";
    }
  }

  /** Ponto de nascimento: por time/vaga, e no Caos o ponto mais longe de quem está vivo. */
  private spawnFor(c: Combatant): Spawn {
    const M = this.cfg.mode;
    if (M === "treino") { const h = this.trainHome.get(c.id)?.home; return h ? v(h.x, 0, h.z) : v(0, 0, 14); }
    if (M === "horda") { const i = this.slot.get(c.id) ?? 0; return [v(0, 0, 0), v(-3, 0, 2.5), v(3, 0, 2.5), v(0, 0, 5)][i % 4]; }
    if (c.team === "solo") {
      const alive = this.world.combatants.filter((o) => o !== c && o.alive && o.hero !== "dummy");
      const pts = [...this.map.ffa, ...this.map.spawnsA, ...this.map.spawnsB];
      if (!alive.length) return { ...this.map.ffa[(this.slot.get(c.id) ?? 0) % this.map.ffa.length] };
      let best = pts[0], bd = -1;
      for (const p of pts) { const d = Math.min(...alive.map((o) => dist2D(o.pos, p))); if (d > bd) { bd = d; best = p; } }
      return { ...best };
    }
    const list = c.team === "a" ? this.map.spawnsA : this.map.spawnsB;
    return { ...list[(this.slot.get(c.id) ?? 0) % list.length] };
  }
  private resetCombatant(c: Combatant) {
    // trocas pedidas durante a partida valem no próximo renascimento / início de round
    const ph = this.pendingHero.get(c.id);
    if (ph) { this.pendingHero.delete(c.id); if (c.hero !== ph) { c.hero = ph; c.maxHp = HEROES[ph].hp; this.world.setKit(c, KITS[ph]); if (c === this.player && !this.replica) this.hero = ph; this.world.fx("swap", c, { hero: ph }); } }
    const pt = this.pendingTeam.get(c.id);
    if (pt) { this.pendingTeam.delete(c.id); c.team = pt; this.slot.set(c.id, this.world.combatants.filter((o) => o.team === pt && o !== c).length); }
    c.hp = c.maxHp; c.alive = true; c.vel = v(); c.status = {}; c.gravityScale = 1; c.moveLock = false; c.grounded = true;
    for (const k of Object.keys(c.cd) as AbilityKey[]) c.cd[k] = 0;
    c.kit = {};
    this.world.kitOf(c)?.init(c);
    const sp = this.spawnFor(c);
    c.pos = v(sp.x, sp.y, sp.z);
    c.yaw = sp.yaw ?? yawOf(v(-c.pos.x, 0, -c.pos.z));
    this.world.fx("respawn", c, { yaw: c.yaw, at: { ...c.pos } });
  }
  private placeAll() {
    this.world.projectiles = [];
    this.beacons = [];
    for (const c of this.world.combatants) if (c.hero !== "dummy" && !c.cls) { const keep = c.ult; this.resetCombatant(c); c.ult = this.phase === "countdown" && this.round === 1 ? 0 : keep; }
    for (const c of this.world.combatants) if (c.ctrl === "dummy") { c.alive = true; c.hp = c.maxHp; }
  }

  // ---------- treino ----------
  /** Treino livre: troca de herói na hora, com vida cheia e sem voltar ao lobby. */
  swapHero(h: HeroId) {
    if (this.cfg.mode !== "treino" || h === this.hero) return;
    const c = this.player;
    c.hero = h; c.maxHp = HEROES[h].hp; c.hp = c.maxHp; c.status = {}; c.vel = v(); c.gravityScale = 1; c.moveLock = false;
    for (const k of Object.keys(c.cd) as AbilityKey[]) c.cd[k] = 0;
    c.kit = {}; this.world.setKit(c, KITS[h]);
    this.hero = h;
    this.world.fx("swap", c, { hero: h });
    this.alert(`Herói: ${HEROES[h].nome}`, "info");
  }
  cycleHero() { this.swapHero(HERO_CYCLE[(HERO_CYCLE.indexOf(this.hero) + 1) % HERO_CYCLE.length]); }
  /** Treino: moradores das estações (um posto por inimigo; o inimigo que cai volta inteiro ao mesmo posto). */
  private tslots: { zona: TreinoZonaId; kind: "minion" | "hero"; cls?: Exclude<import("./horde.ts").MinionCls, "tower">; tema?: "i" | "p" | "c"; home: { x: number; z: number }; idx: number; id: string; deadAt: number }[] = [];
  private trainHome = new Map<string, { zona: TreinoZonaId; home: { x: number; z: number } }>();
  private trainAwake = new Set<string>();
  private botsOff = false;
  toggleBots() { if (this.cfg.mode !== "treino") return; this.botsOff = !this.botsOff; this.alert(this.botsOff ? "Inimigos passivos: só passeiam" : "Inimigos ativos: atacam quando você chega perto", "info"); }
  /** Treino: poderes infinitos (padrão) ou recargas normais, como numa partida de verdade. */
  private infinito = true;
  toggleInfinito() { if (this.cfg.mode !== "treino") return; this.infinito = !this.infinito; this.alert(this.infinito ? "Poderes infinitos" : "Poderes com recarga normal", "info"); }
  fillUlt() { if (this.cfg.mode === "treino") { this.player.ult = 100; this.alert("Ultimate carregada", "good"); } }
  dummyInfo(id: string) {
    const d = this.dummies.get(id); if (!d) return null;
    const now = d.log.reduce((s, x) => s + x.a, 0) / 3;
    return { total: Math.round(d.total), dps: Math.round(now) };
  }

  // ---------- interface ----------
  private banner(kind: Banner["kind"], text: string, sub?: string) { this.banners.push({ id: this.seq++, kind, text, sub }); this.netEv("$banner", this.hostId, { kind, text, sub }); }
  // ---------- rede ----------
  /** Eventos recentes para os clientes (cada um com número de sequência; o cliente confirma o que já viu). */
  netEvents: NetEv[] = [];
  private netSeq = 0; private netSeen = 0;
  private netEv(k: string, o: string, d: Record<string, unknown>) {
    if (this.replica) return;
    this.netEvents.push({ seq: ++this.netSeq, k, o, t: this.world.time, d: jsonSafe(d) as Record<string, unknown> });
    if (this.netEvents.length > 120) this.netEvents.splice(0, this.netEvents.length - 120);
  }
  private captureNet() {
    const ev = this.world.events;
    for (; this.netSeen < ev.length; this.netSeen++) { const e = ev[this.netSeen]; this.netEv(e.kind, e.owner, e.data); }
  }
  /** Está esperando para renascer (modos com respawn)? Quem não está e morreu vira espectador. */
  respawning(id: string) { return this.respawnAt.has(id); }
  /** Sala mudou durante a partida (herói, time, quem entrou/saiu): aplica no próximo renascimento ou round. */
  syncRoster(slots: OnlineSlot[]) {
    if (this.replica) return;
    const humans = slots.filter((x) => x.human);
    for (const x of humans) {
      const c = this.world.combatants.find((o) => o.id === x.id);
      if (!c) { if (!this.pendingJoin.some((j) => j.id === x.id)) this.pendingJoin.push(x); continue; }
      if (c.hero !== x.hero) this.pendingHero.set(c.id, x.hero); else this.pendingHero.delete(c.id);
      if (c.team !== x.team) this.pendingTeam.set(c.id, x.team); else this.pendingTeam.delete(c.id);
    }
    this.pendingJoin = this.pendingJoin.filter((j) => humans.some((x) => x.id === j.id));
    for (const c of [...this.world.combatants]) if (c.ctrl === "remote" && !humans.some((x) => x.id === c.id)) { this.world.remove(c.id); this.respawnAt.delete(c.id); this.pendingHero.delete(c.id); this.pendingTeam.delete(c.id); }
  }
  private flushJoins() {
    if (!this.pendingJoin.length) return;
    if (!(this.phase === "countdown" || ["caos", "dominacao", "horda"].includes(this.cfg.mode))) return;
    for (const x of this.pendingJoin.splice(0)) { const c = this.addRemote(x.id, x.hero, x.team, x.name); this.resetCombatant(c); }
  }
  /** Passa a acompanhar outro corpo (espectador, ou eu morto seguindo um aliado). */
  setLocal(id: string) {
    const c = this.world.combatants.find((o) => o.id === id && o.hero !== "dummy");
    if (!c) return false;
    this.player = c; this.hero = c.hero as HeroId;
    const ffa = this.cfg.mode === "caos";
    this.teams = { player: ffa ? "solo" : c.team, foe: ffa ? "solo" : c.team === "a" ? "b" : "a" };
    return true;
  }
  private alertAt = new Map<string, number>();
  /** Mesmo aviso não empilha: vários inimigos mirando juntos geram uma só faixa a cada 2 s. */
  private alert(text: string, tone: Alert["tone"]) {
    const last = this.alertAt.get(text) ?? -9;
    if (this.world.time - last < 2) return;
    this.alertAt.set(text, this.world.time);
    this.alerts.push({ id: this.seq++, text, tone }); if (this.alerts.length > 6) this.alerts.shift();
  }
  drainUi() { const out = { banners: this.banners, alerts: this.alerts, pops: this.pops }; this.banners = []; this.alerts = []; this.pops = []; return out; }
  drainFx(): FxEvent[] { this.seen = 0; this.netSeen = 0; return this.world.drainEvents(); }
  consumeHitstop() { const m = this.hitstopMs; this.hitstopMs = 0; return m; }
  nameOf(id: string) { return this.names.get(id) ?? id; }

  // ---------- passo ----------
  step(playerInput: Input) {
    const w = this.world;
    const acting = this.phase === "live" || this.phase === "suddenDeath";
    const myTeamBeacon = (team: Team) => this.beacons.find((b) => b.team === team);
    for (const c of w.combatants) {
      if (c === this.player && !this.cfg.auto) { w.setInput(c.id, acting && c.alive ? playerInput : emptyInput()); this.emoteIn(c, playerInput); }
      else if (c.cls) w.setInput(c.id, acting && c.alive ? this.minionInput(c) : emptyInput());
      else if (c.ctrl === "remote") { const ri = this.remoteInputs.get(c.id) ?? emptyInput(); w.setInput(c.id, acting && c.alive ? ri : emptyInput()); if (acting) this.emoteIn(c, ri); }
      else if (c.ctrl === "bot" || (this.cfg.auto && c === this.player)) {
        const bc = myTeamBeacon(c.team);
        w.setInput(c.id, acting && c.alive ? (this.trainIdle(c) ?? this.ai.think(c, w, { point: this.cfg.mode === "dominacao" ? this.map.point : undefined, chasePlayerId: undefined, terrain: this.map.terrain, pillars: this.map.obstacles, heals: this.healSpots(), covers: this.coverPoints, path: this.map.winding ? this.botPath : undefined, revive: bc ? { x: bc.pos.x, z: bc.pos.z } : undefined, follow: this.cfg.mode === "horda" && this.player.alive && c !== this.player ? { x: this.player.pos.x, z: this.player.pos.z } : undefined })) : emptyInput());
      }
    }
    if (this.cfg.mode === "treino") this.dummyBrains();
    const before = new Map<string, Record<string, number>>();
    for (const c of w.combatants) if (c.hero !== "dummy") before.set(c.id, { ...c.cd });
    w.step();
    this.processFx();
    this.captureNet();
    this.afterStep(before, playerInput);
    this.phaseLogic(w.dt);
  }

  private minionInput(c: Combatant): Input {
    const w = this.world;
    const idle = this.trainIdle(c);
    if (idle) return idle;
    const inp = this.minInputs.get(c.id) ?? emptyInput();
    this.minInputs.set(c.id, inp);
    inp.lmb = false; inp.move = { x: 0, z: 0 };
    let target: Combatant | undefined, bd = Infinity;
    for (const e of w.enemiesOf(c)) { const d = dist2D(e.pos, c.pos); if (d < bd) { bd = d; target = e; } }
    if (!target || !c.cls) return inp;
    let dir = flat(sub(target.pos, c.pos));
    let want = minionWants(c.cls, bd);
    // sem linha reta (prédio, muro): segue o caminho calculado em vez de bater na parede
    if (c.cls !== "drone" && this.nav && !this.nav.clear(c.pos.x, c.pos.z, target.pos.x, target.pos.z)) {
      const nd = this.nav.dir(c.pos.x, c.pos.z);
      if (nd) { dir = v(nd.x, 0, nd.z); want = { move: 1, attack: false }; }
    }
    let scripted = false; // rota de portal, laje do atirador ou chafariz: o roteiro manda (sem anel nem fichas)
    const rota = this.minRoute.get(c.id);
    if (rota) {
      const q = rota.pts[0];
      // chegou no ponto, o tempo da rota acabou ou o alvo já está à vista e perto: segue o jogo normal
      if (!q || w.time > rota.until || (bd < 16 && this.nav?.clear(c.pos.x, c.pos.z, target.pos.x, target.pos.z))) this.minRoute.delete(c.id);
      else if (Math.hypot(q.x - c.pos.x, q.z - c.pos.z) < 3.5) rota.pts.shift();
      else { dir = flat(v(q.x - c.pos.x, 0, q.z - c.pos.z)); want = { move: 1, attack: false }; scripted = true; }
    }
    const wp = this.minWp.get(c.id);
    if (wp) {
      const dw = Math.hypot(wp.x - c.pos.x, wp.z - c.pos.z);
      // o atirador só atira quando já chegou na laje (ou se o alvo estiver bem perto)
      if (dw < 3 || w.time > wp.until) this.minWp.delete(c.id);
      else { dir = flat(v(wp.x - c.pos.x, 0, wp.z - c.pos.z)); want = { move: 1, attack: c.cls === "gunner" && bd < 24 }; scripted = true; }
    }
    const hs = hash(c.id);
    const st = this.minSt.get(c.id) ?? { vx: 0, vz: 0, los: true, losAt: -9, noLosT: 0, px: c.pos.x, pz: c.pos.z, pt: w.time, navUntil: -1 };
    this.minSt.set(c.id, st);
    // encostou numa quina andando em linha reta e não sai do lugar: por 2,5 s segue o campo de caminho em vez da reta
    if (w.time - st.pt > 1.5) {
      if (Math.hypot(c.pos.x - st.px, c.pos.z - st.pz) < 0.6 && want.move > 0 && !scripted && c.cls !== "drone" && c.cls !== "tower") st.navUntil = w.time + 2.5;
      st.px = c.pos.x; st.pz = c.pos.z; st.pt = w.time;
    }
    if (w.time < st.navUntil && this.nav) {
      const nd = this.nav.dir(c.pos.x, c.pos.z);
      if (nd) { dir = v(nd.x, 0, nd.z); want = { move: 1, attack: false }; scripted = true; }
    }
    const melee = c.cls === "scout" || c.cls === "tank" || c.cls === "leaper";
    const ranged = c.cls === "gunner" || c.cls === "sniper";
    let lat = 0, canAttack = true;
    if (!scripted && melee && bd < 16) {
      // fichas de ataque: só os 3 mais perto atacam; os outros cercam em anel, andando devagar, e entram quando a ficha libera
      this.prepMinions(w);
      if (!this.tokens.request(c.id, target.id, bd, w.time, this.minList)) {
        const ringR = 5.5 + (hs % 4) * 1.1;
        const a0 = angleAround(target.pos.x, target.pos.z, c.pos.x, c.pos.z);
        const p = ringPoint(target.pos.x, target.pos.z, a0 + ((hs & 1) ? 0.3 : -0.3), ringR);
        if (this.nav && !this.nav.clear(c.pos.x, c.pos.z, p.x, p.z)) want = { move: 0, attack: false };
        else { dir = flat(sub(p, c.pos)); want = { move: arriveFactor(dist2D(p, c.pos), 2.5, 0.2), attack: false }; }
        canAttack = c.cls === "leaper" && bd >= MINION.leaper.leapMin; // saltador pula de longe sem precisar de ficha
      } else lat = smoothNoise(w.time * 0.4, hs) * 0.35; // com a ficha: vai quase reto, só um leve desvio
    } else if (!scripted && melee) {
      lat = smoothNoise(w.time * 0.35, hs) * (bd > 24 ? 0.5 : 0.3);
    } else if (!scripted && ranged) {
      // só atira com linha de visão; sem ela, anda até conseguir enxergar o alvo (contorna o prédio em vez de atirar na parede)
      if (w.time - st.losAt >= 0.25 + (hs % 5) * 0.03) {
        st.losAt = w.time;
        const eye = add(c.pos, v(0, 1.4, 0)), tm = add(target.pos, v(0, target.height * 0.55, 0));
        st.los = lineClear(this.map.terrain, eye.x, eye.y, eye.z, tm.x, tm.y, tm.z, this.map.obstacles);
      }
      st.noLosT = st.los ? 0 : st.noLosT + w.dt;
      if (!st.los) {
        const nd = this.nav?.dir(c.pos.x, c.pos.z);
        if (nd) dir = v(nd.x, 0, nd.z);
        want = { move: 1, attack: false };
        canAttack = st.noLosT > 5; // preso sem caminho: não fica mudo para sempre
      } else if (c.cls === "sniper") {
        // atirou: troca de posição antes do próximo tiro (quem fica parado é o primeiro a morrer)
        const nextShot = (c.kit as { next?: number }).next ?? 0;
        if (nextShot - w.time > 3.2) lat = ((hs & 1) ? 1 : -1) * 0.9;
      } else lat = smoothNoise(w.time * 0.5, hs) * 0.85; // atirador: balança para os dois lados com pausas, sem seno
    } else if (!scripted && c.cls === "drone") {
      lat = bd > 6 ? smoothNoise(w.time * 0.6, hs) * 0.8 : 0; // vem em curva e fecha reto no final
    }
    if ((c.cls === "scout" || c.cls === "leaper") && bd > 14 && want.move > 0 && !scripted) want = { ...want, move: 0.75 + 0.25 * smoothNoise(w.time * 0.3, hs + 99) };
    const side = v(-dir.z, 0, dir.x);
    let m = add(scale(dir, want.move), scale(side, bd > 3 ? lat : 0));
    if (c.cls !== "tower") {
      // separação: ninguém anda dentro do outro (some a fila indiana e o bolo na porta)
      const near: { x: number; z: number; r: number }[] = [];
      for (const o of w.combatants) if (o !== c && o.cls && o.alive && Math.abs(o.pos.x - c.pos.x) < 3.5 && Math.abs(o.pos.z - c.pos.z) < 3.5) near.push({ x: o.pos.x, z: o.pos.z, r: o.radius });
      const sp = separation(c.pos.x, c.pos.z, c.radius, near, 0.7);
      m = add(m, scale(sp, 1.4));
      // inércia: a direção gira aos poucos (o blindado é pesado, o batedor é ágil)
      const ml0 = Math.hypot(m.x, m.z);
      const want2 = ml0 > 1 ? v(m.x / ml0, 0, m.z / ml0) : m;
      const rate = c.cls === "tank" ? 3.5 : c.cls === "sniper" ? 3 : c.cls === "gunner" ? 4 : c.cls === "drone" ? 6 : 8.5;
      const cur = turnToward(v(st.vx, 0, st.vz), want2, rate * w.dt);
      st.vx = cur.x; st.vz = cur.z;
      m = cur;
    }
    const ml = Math.hypot(m.x, m.z);
    if (ml > 0.01) inp.move = { x: m.x / Math.max(1, ml), z: m.z / Math.max(1, ml) };
    const mid = add(target.pos, v(0, target.height * 0.55, 0));
    const err = TUNING[this.cfg.difficulty].aimError * 1.4;
    inp.aim = norm(add(norm(sub(mid, add(c.pos, v(0, c.cls === "gunner" ? 1.4 : c.cls === "tower" ? 6 : 1.2, 0)))), v((w.rng() - 0.5) * err, 0, (w.rng() - 0.5) * err)));
    inp.lmb = want.attack && canAttack;
    return inp;
  }

  /** Lista (uma vez por quadro) de quem corpo a corpo está a menos de 16 m do alvo, para repartir as fichas de ataque. */
  private prepMinions(w: SimWorld) {
    if (this.minFrameT === w.time) return;
    this.minFrameT = w.time; this.minList = [];
    for (const m of w.combatants) {
      if (!m.alive || (m.cls !== "scout" && m.cls !== "tank" && m.cls !== "leaper")) continue;
      let t: Combatant | undefined, d = Infinity;
      for (const e of w.enemiesOf(m)) { const dd = dist2D(e.pos, m.pos); if (dd < d) { d = dd; t = e; } }
      if (t && d < 16) this.minList.push({ id: m.id, target: t.id, dist: d });
    }
  }

  // ---------- estações do treino ----------
  /** Heróis do Sparring: os dois primeiros da fila que não são o herói do jogador. */
  private sparHero(idx: number): HeroId {
    const rest = HERO_CYCLE.filter((h) => h !== this.hero);
    return rest[(idx * 2 + (this.hero === "armadura" ? 1 : 0)) % rest.length];
  }
  private buildTrainSlots() {
    this.tslots = [];
    TREINO_HORDA.forEach((q, i) => this.tslots.push({ zona: q.zona, kind: "minion", cls: q.cls, tema: q.tema, home: { x: q.x, z: q.z }, idx: i, id: "", deadAt: -1 }));
    TREINO_SPARRING.forEach((q, i) => this.tslots.push({ zona: "sparring", kind: "hero", home: { x: q.x, z: q.z }, idx: i, id: "", deadAt: -1 }));
    for (const sl of this.tslots) this.spawnTrainSlot(sl);
  }
  private spawnTrainSlot(sl: (typeof this.tslots)[number]) {
    const w = this.world;
    if (sl.kind === "minion" && sl.cls) {
      const id = `${sl.tema}${this.mid++}`;
      const c = w.add(makeCombatant(id, "dummy", "b", 1, v(sl.home.x, 0, sl.home.z), "bot"), minionKit(sl.cls));
      this.shapeMinion(c, sl.cls, 1); // vida da classe na onda 1, a mesma da Horda
      c.yaw = yawOf(v(-c.pos.x, 0, 14 - c.pos.z));
      sl.id = id;
    } else {
      const h = this.sparHero(sl.idx);
      const c = this.addBot(h, "b", `Sparring ${HEROES[h].nome}`);
      c.pos = v(sl.home.x, 0, sl.home.z); c.yaw = yawOf(v(-c.pos.x, 0, 14 - c.pos.z));
      sl.id = c.id;
    }
    this.trainHome.set(sl.id, { zona: sl.zona, home: sl.home });
    sl.deadAt = -1;
  }
  /** Corpo some depois de uns segundos; passado o tempo de volta o inimigo reaparece no posto com a vida cheia. */
  private trainSlotsTick(dt: number) {
    const w = this.world;
    if (!this.nav && !this.replica && this.map.terrain.boxes.length) this.nav = NavGrid.forMap(this.map);
    if (this.nav && w.time - this.navAt >= 0.4) { this.navAt = w.time; this.nav.flow(this.friendlies().filter((f) => f.alive).map((f) => f.pos)); }
    for (const sl of this.tslots) {
      if (sl.deadAt < 0) continue;
      const since = w.time - sl.deadAt;
      if (sl.kind === "minion" && sl.id && since >= TREINO_RESPAWN.corpo) { w.remove(sl.id); this.trainHome.delete(sl.id); this.trainAwake.delete(sl.id); this.minInputs.delete(sl.id); this.minRoute.delete(sl.id); sl.id = ""; }
      if (since < TREINO_RESPAWN.volta) continue;
      if (sl.kind === "minion") this.spawnTrainSlot(sl);
      else {
        const c = w.combatants.find((o) => o.id === sl.id);
        if (!c) { this.spawnTrainSlot(sl); continue; }
        const h = this.sparHero(sl.idx);
        if (c.hero !== h) this.pendingHero.set(c.id, h);
        this.resetCombatant(c); this.trainAwake.delete(c.id); sl.deadAt = -1;
        w.fx("spawn", c, { at: { ...c.pos } });
      }
    }
    void dt;
  }
  /**
   * Morador de estação parado: passeia perto do posto e só vira inimigo quando o jogador chega perto da zona (ou quando é ferido).
   * Devolve null quando é para lutar de verdade (o cérebro de bot ou de inimigo da Horda assume).
   */
  private trainIdle(c: Combatant): Input | null {
    if (this.cfg.mode !== "treino") return null;
    const slot = this.trainHome.get(c.id);
    if (!slot) return null;
    const w = this.world, z = zonaDe(slot.zona), p = this.player;
    const dc = p.alive ? Math.hypot(p.pos.x - z.x, p.pos.z - z.z) : Infinity, trig = z.r + TREINO_ACORDA;
    const was = this.trainAwake.has(c.id);
    // quem apanhou de longe também acorda (atirador de 40 m), com folga maior para desistir
    const hurt = c.hp < c.maxHp;
    const awake = !this.botsOff && p.alive && (dc < trig || ((was || hurt) && dc < trig * (hurt ? 2.6 : TREINO_LARGADA)));
    (c.kit as { dormant?: boolean }).dormant = !awake;
    if (awake) { this.trainAwake.add(c.id); return null; }
    this.trainAwake.delete(c.id);
    const inp = emptyInput();
    if (c.hp < c.maxHp && Math.hypot(c.pos.x - slot.home.x, c.pos.z - slot.home.z) < 5) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.25 * w.dt); // em casa, recupera
    // passeio: a cada ~4 s um ponto novo perto do posto; de vez em quando o herói corre
    const hs = hash(c.id), k = Math.floor((w.time + (hs % 7)) / 4);
    const h01 = (n: number) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
    const a = h01(hs * 7 + k * 131) * Math.PI * 2, rr = 1 + h01(hs + k * 977) * 3.5;
    const tx = slot.home.x + Math.cos(a) * rr, tz = slot.home.z + Math.sin(a) * rr;
    const dx = tx - c.pos.x, dz = tz - c.pos.z, d = Math.hypot(dx, dz);
    const run = c.cls ? false : h01(hs + k * 31) < 0.3;
    if (d > 0.8) { const sp = c.cls === "drone" ? 0.5 : run ? 1 : 0.45; inp.move = { x: (dx / d) * sp, z: (dz / d) * sp }; inp.aim = norm(v(dx, 0, dz)); }
    else inp.aim = norm(v(-c.pos.x, 0, 14 - c.pos.z));
    return inp;
  }

  /** Alvos do treino: um parado, um em zigue-zague e um que atira de tempos em tempos. */
  private dummyBrains() {
    const w = this.world, t = w.time;
    const zig = w.combatants.find((c) => c.id === "dummy1");
    if (zig?.alive) { zig.pos.x = Math.sin(t * 0.9) * 3.5; zig.yaw = 0; }
    const sh = w.combatants.find((c) => c.id === "dummy2");
    if (sh?.alive && !this.botsOff && this.phase === "live" && t - this.shotAt >= 3 && this.player.alive) {
      this.shotAt = t;
      const from = add(sh.pos, v(0, 1.4, 0)), dir = norm(sub(add(this.player.pos, v(0, 1.2, 0)), from));
      w.fx("telegraph", sh, { kind: "line", at: from, dir, length: 30, seconds: 0.4 });
      w.schedule(0.4, (ww) => { if (!sh.alive) return; ww.spawnProjectile({ owner: sh, tag: "dummyshot", pos: from, vel: scale(dir, 24), radius: 0.3, life: 2, onHit: (tg, p, w2) => { w2.damage(tg, 15, p.owner, { tag: "dummyshot", from: p.pos }); return true; } }); });
    }
  }

  private trackOf(id: string) {
    let t = this.tracks.get(id);
    if (!t) { t = { attempts: 0, hits: 0, lastLmb: -9, lastHit: -9 }; this.tracks.set(id, t); }
    return t;
  }
  private afterStep(before: Map<string, Record<string, number>>, playerInput: Input) {
    const w = this.world;
    for (const c of w.combatants) {
      if (c.hero === "dummy" || !c.alive) continue;
      const t = this.trackOf(c.id), b = before.get(c.id);
      if (!b) continue;
      for (const k of ["Q", "V", "R", "SHIFT"] as AbilityKey[]) if ((b[k] ?? 0) <= 0 && c.cd[k] > 0) t.attempts++;
      const lmb = c === this.player ? playerInput.lmb : (w as unknown as { inputs: Map<string, Input> }).inputs.get(c.id)?.lmb;
      if (lmb && w.time - t.lastLmb >= 0.3) { t.attempts++; t.lastLmb = w.time; }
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
        this.lastCombat.set(owner.id, w.time);
        if (target) {
          this.lastCombat.set(target.id, w.time); this.lastHurt.set(target.id, w.time);
          const ds = this.dummies.get(target.id);
          if (ds && owner === this.player) { ds.total += amount; ds.log.push({ t: w.time, a: amount }); }
        }
        if (owner === this.player && target) {
          this.hitmarker = 1; this.hitHeavy = amount >= 45;
          this.pops.push({ id: this.seq++, amount, at: { ...(e.data.at as V) }, kill: !target.alive, kind: e.data.shield ? "shield" : e.data.back ? "back" : undefined });
          if (this.cfg.mode === "treino") { this.dpsLog.push({ t: w.time, a: amount }); this.dpsTotal += amount; }
        }
        if (target === this.player) this.hurt = 1;
      } else if (e.kind === "hitstop") this.hitstopMs = Math.max(this.hitstopMs, Math.min(80, (e.data.ms as number) ?? 40));
      else if (e.kind === "death") this.onDeath(owner, w.combatants.find((c) => c.id === e.data.by), String(e.data.tag ?? ""));
      else if (owner === this.player) {
        if (e.kind === "bastiao_parry") this.alert("Parry Perfeito!", "good");
        else if (e.kind === "spidersense") this.alert("Sentido Aranha", "info");
      }
    }
    for (const d of this.dummies.values()) while (d.log.length && d.log[0].t < w.time - 3) d.log.shift();
    while (this.dpsLog.length && this.dpsLog[0].t < w.time - 3) this.dpsLog.shift();
    const p = this.player, f = (n: string) => w.hasStatus(p, n);
    const cur = { root: f("root") || f("slow"), stun: f("stun"), flight: f("flightLock"), over: false };
    const so = KITS[this.hero].hud?.(p).resources.find((r) => r.label === "Sobrecarga");
    cur.over = !!so && so.value >= so.max;
    if (cur.root && !this.prevStatus.root) this.alert("Preso na teia", "bad");
    if (cur.stun && !this.prevStatus.stun) this.alert("Atordoado", "bad");
    if (cur.flight && !this.prevStatus.flight) this.alert("Voo bloqueado", "bad");
    if (cur.over && !this.prevStatus.over) this.alert("Sobrecarga máxima", "good");
    this.prevStatus = cur;
    this.hitmarker = Math.max(0, this.hitmarker - w.dt * 6); this.killmarker = Math.max(0, this.killmarker - w.dt * 2); this.hurt = Math.max(0, this.hurt - w.dt * 3);
  }

  private onDeath(victim: Combatant, killer: Combatant | undefined, tag: string) {
    const w = this.world, mode = this.cfg.mode;
    const label = (c: Combatant) => (c === this.player ? "Você" : this.names.get(c.id) ?? c.id);
    if (killer && killer !== victim && !(victim.ctrl === "dummy")) {
      this.kills.push({ id: this.seq++, t: w.time, killer: killer.id, killerName: label(killer), killerHero: killer.hero, killerTeam: killer.team, victim: victim.id, victimName: label(victim), victimHero: victim.hero, victimTeam: victim.team, tag, mine: killer === this.player, me: victim === this.player });
      if (this.kills.length > 6) this.kills.shift();
    }
    if (killer === this.player && killer !== victim) this.killmarker = 1;
    if (victim.boss && mode === "horda") {
      for (const dx of [-1.6, 1.6]) this.orbs.push({ pos: v(victim.pos.x + dx, 0, victim.pos.z), kind: "supreme", amount: 35, respawn: Infinity, readyAt: 0, active: true, lockFor: 0, total: 0, warned: false });
      this.alert("Chefe derrotado: 2 Orbes Supremos", "good");
      if (!w.combatants.some((c) => c.boss && c.team === "b" && c.alive && c !== victim)) this.victoryReward();
    }
    // missão de caçada: cada inimigo comum abatido conta (torre e chefes não)
    const mo = this.obj;
    if (mode === "horda" && mo && mo.kind === "purge" && !mo.done && !mo.failed && victim.cls && victim.cls !== "tower" && victim.team === "b" && !victim.boss) {
      mo.count = (mo.count ?? 0) + 1;
      if (mo.count >= (mo.target ?? Infinity)) this.completeObjective();
    }
    if (mode === "treino") { const ts = this.tslots.find((q) => q.id === victim.id); if (ts) { ts.deadAt = w.time; return; } }
    if (victim.cls || (victim.boss && mode === "horda")) { this.deadAt.set(victim.id, w.time); return; }
    if (victim.ctrl === "dummy") { this.respawnAt.set(victim.id, w.time + RULES.treino.dummyRespawn); return; }
    if (mode === "treino") { this.respawnAt.set(victim.id, w.time + 1); return; }
    if (mode === "arena2v2") {
      if (w.alliesOf(victim).some((a) => a.alive)) this.beacons.push({ id: this.seq++, victim: victim.id, team: victim.team, pos: { ...victim.pos, y: 0 }, expires: w.time + RULES.revive.life, progress: 0 });
    } else if (mode === "dominacao") this.respawnAt.set(victim.id, w.time + RULES.dom.respawn);
    else if (mode === "caos") {
      const wasLeader = this.leaderId === victim.id;
      this.respawnAt.set(victim.id, w.time + RULES.caos.respawn);
      if (killer && killer !== victim && killer.alive) {
        w.heal(killer, RULES.caos.heal);
        for (const k of CD_KEYS) cutCooldown(killer, k, RULES.caos.cdCut);
        if (wasLeader) { killer.ult = Math.min(100, killer.ult + RULES.caos.leaderUlt); if (killer === this.player) this.alert("Líder derrubado: +15% extra de Ultimate", "good"); }
        if (killer === this.player) this.alert("Sifão: +60 HP e recargas reduzidas", "good");
      }
    }
  }

  // ---------- fases ----------
  private teamAlive(team: Team) { return this.world.combatants.filter((c) => c.hero !== "dummy" && !c.cls && c.team === team && c.alive); }
  /**
   * Golpe de assinatura de cada chefe sombrio, além do kit normal: avisa no chão, atinge depois. O ritmo acelera na fúria.
   * Estrondo: tempestade de raios sobre o grupo. Armadura: chuva de mísseis. Bastião: abalo sísmico em volta. Tecelão: armadilhas de teia.
   */
  private bossSignature(b: Combatant) {
    const w = this.world, SIG: Record<string, number> = { estrondo: 9, armadura: 10, bastiao: 11, tecelao: 8, colosso: 11, optimus: 10 };
    const cd = SIG[b.hero]; if (!cd) return;
    const next = this.sigAt.get(b.id) ?? w.time + 6;
    if (!this.sigAt.has(b.id)) this.sigAt.set(b.id, next);
    if (w.time < next) return;
    const targets = this.friendlies().filter((c) => c.alive);
    if (!targets.length) return;
    this.sigAt.set(b.id, w.time + cd * (this.furious.has(b.id) ? 0.65 : 1));
    const strike = (x: number, z: number, r: number, dmg: number, delay: number, extra?: (f: Combatant) => void) => {
      w.fx("boss_warn", b, { center: { x, z }, radius: r, duration: delay });
      w.schedule(delay, (ww) => {
        ww.fx("boss_strike", b, { center: { x, z }, radius: r });
        if (b.hero === "estrondo") ww.fx("thunder", b, { center: { x, y: 0, z }, radius: r });
        for (const f of this.friendlies()) {
          if (!f.alive || f.pos.y > 3.2 || dist2D(f.pos, { x, y: 0, z }) > r + 0.4) continue;
          const away = v(f.pos.x - x, 0, f.pos.z - z), len = Math.hypot(away.x, away.z) || 1;
          ww.damage(f, dmg, b, { tag: "boss_sig", from: v(x, 0, z), knockback: v((away.x / len) * 7, 5, (away.z / len) * 7) });
          extra?.(f);
        }
      });
    };
    const around = (c: Combatant, spread: number) => ({ x: c.pos.x + (w.rng() - 0.5) * spread, z: c.pos.z + (w.rng() - 0.5) * spread });
    if (b.hero === "estrondo") {
      for (let i = 0; i < 4 + (this.furious.has(b.id) ? 2 : 0); i++) { const t = targets[i % targets.length], p = i < targets.length ? { x: t.pos.x, z: t.pos.z } : around(t, 9); strike(p.x, p.z, 3, 55, 1 + i * 0.18); }
    } else if (b.hero === "armadura") {
      for (let i = 0; i < 5; i++) { const t = targets[i % targets.length], p = i < targets.length ? { x: t.pos.x, z: t.pos.z } : around(t, 8); strike(p.x, p.z, 2.6, 42, 1.1 + i * 0.12); }
    } else if (b.hero === "bastiao") {
      strike(b.pos.x, b.pos.z, 7, 48, 1.1);
    } else if (b.hero === "colosso") {
      for (let i = 0; i < 3; i++) { const t = targets[i % targets.length], p = i < targets.length ? { x: t.pos.x, z: t.pos.z } : around(t, 7); strike(p.x, p.z, 4.5, 45, 1.2 + i * 0.35); }
    } else if (b.hero === "optimus") {
      for (let i = 0; i < 4; i++) { const t = targets[i % targets.length], p = i < targets.length ? { x: t.pos.x, z: t.pos.z } : around(t, 8); strike(p.x, p.z, 3, 40, 1.1 + i * 0.22); }
    } else {
      for (const t of targets) strike(t.pos.x, t.pos.z, 3, 22, 0.9, (f) => w.applyStatus(f, "webbed", 1.8));
    }
    this.banner("boss", "GOLPE DO CHEFE", ({ estrondo: "Tempestade sombria", armadura: "Chuva de mísseis", bastiao: "Abalo sísmico", colosso: "Pisotada gama", optimus: "Salva de íons", tecelao: "Armadilhas de teia" } as Record<string, string>)[b.hero] ?? "");
  }

  private fighters() { return this.world.combatants.filter((c) => c.hero !== "dummy" && !c.cls && !(c.boss && c.team === "b" && this.cfg.mode === "horda")); }
  private kc(c: Combatant) { return this.world.stat(c).kills; }

  private phaseLogic(dt: number) {
    const w = this.world, mode = this.cfg.mode;
    this.flushJoins();
    for (const [id, at] of [...this.respawnAt]) if (w.time >= at && this.phase !== "over") {
      this.respawnAt.delete(id);
      const c = w.combatants.find((o) => o.id === id);
      if (!c) continue;
      if (c.ctrl === "dummy") { c.alive = true; c.hp = c.maxHp; }
      else { this.resetCombatant(c); if (mode === "dominacao") w.applyStatus(c, "intangible", RULES.dom.shield, 1); else if (mode === "caos") w.applyStatus(c, "intangible", RULES.caos.shield, 1); if (c === this.player && mode !== "treino") this.alert("Renasceu", "info"); }
    }
    for (const o of this.orbs) {
      if (o.every && o.active && !o.warned && o.readyAt - w.time <= 5 && isFinite(o.readyAt)) { o.warned = true; this.alert("Orbe Supremo abre em 5s", "info"); }
      if (!o.active || w.time < o.readyAt) continue;
      for (const c of w.combatants) {
        if (!c.alive || c.hero === "dummy" || c.cls || c.boss || dist2D(c.pos, o.pos) > 1.5 || Math.abs(c.pos.y - o.pos.y) > 2.2) continue;
        const msg = this.applyOrb(o, c);
        if (!msg) continue;
        o.readyAt = w.time + (o.every ?? o.respawn); o.total = o.every ?? o.respawn; o.warned = false;
        if (!isFinite(o.respawn) && !o.every) o.active = false;
        w.fx("orb", c, { kind: o.kind, at: { ...o.pos } });
        if (c === this.player) this.alert(msg, "good");
        break;
      }
    }
    if (this.phase === "over") return;
    if (this.phase === "countdown") {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.phase = "live"; this.t0 = w.time; this.resetOrbs(); this.banner("start", mode === "treino" ? "TREINO LIVRE" : "LUTEM!"); }
      return;
    }
    if (this.phase === "roundEnd") {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        this.round++; this.overtime = false; this.zoneRadius = null; this.placeAll();
        this.phase = "countdown"; this.phaseT = RULES.countdown; this.roundTimer = RULES.rounds.time[mode] ?? 0;
        this.banner("round", `ROUND ${this.round}`);
      }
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
    const w = this.world, p = this.player;
    this.trainSlotsTick(dt);
    for (const c of w.combatants) if (c.ctrl === "dummy" && c.alive && c.hp < c.maxHp && w.time - (this.lastCombat.get(c.id) ?? -9) > RULES.treino.regenAfter) c.hp = c.maxHp;
    if (p.alive && w.time - (this.lastCombat.get(p.id) ?? -9) > RULES.treino.regenAfter) {
      if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + RULES.treino.regenRate * dt);
    }
    // poderes infinitos: recargas e combustível sempre cheios (a Suprema não entra: ela tem o botão de carregar)
    if (this.infinito && p.alive) {
      clearCooldowns(p, CD_KEYS);
      if (typeof p.kit.fuel === "number") p.kit.fuel = 4; // combustível da Armadura
    }
    this.dpsPeak = Math.max(this.dpsPeak, this.dpsLog.reduce((s, x) => s + x.a, 0) / 3);
    if (!p.alive && !this.respawnAt.has(p.id)) this.respawnAt.set(p.id, w.time + 1);
  }

  /** Anel que fecha em direção ao centro: depois de 15 s só sobra o miolo e quem está fora toma dano contínuo. */
  private overtimeTick(dt: number, fighters: Combatant[]) {
    const w = this.world, o = RULES.overtime;
    const k = Math.min(1, (w.time - this.overtimeAt) / o.ring);
    this.zoneRadius = this.map.radius + (o.minRadius - this.map.radius) * k;
    const dps = o.dpsStart + (o.dpsEnd - o.dpsStart) * k;
    for (const c of fighters) if (c.alive && Math.hypot(c.pos.x, c.pos.z) > this.zoneRadius) {
      c.hp -= dps * dt; this.lastCombat.set(c.id, w.time);
      if (c.hp <= 0) { c.hp = 0; c.alive = false; w.stat(c).deaths++; w.fx("death", c, { by: c.id, tag: "zone" }); }
    }
  }

  private rounds(dt: number) {
    const w = this.world, { player, foe } = this.teams, mode = this.cfg.mode;
    const all = this.fighters();
    if (mode === "arena2v2") this.reviveTick(dt);
    const a = this.teamAlive(player), b = this.teamAlive(foe);
    let winner: Team | null = null;
    if (!a.length && !b.length) winner = foe; else if (!a.length) winner = foe; else if (!b.length) winner = player;
    if (!winner && !this.overtime) {
      this.roundTimer -= dt;
      if (this.roundTimer <= 0) {
        this.roundTimer = 0; this.overtime = true; this.overtimeAt = w.time; this.phase = "suddenDeath";
        this.banner("sudden", "MORTE SÚBITA", "O anel de energia está fechando");
        this.alert("Fique dentro do anel", "bad");
      }
    }
    if (!winner && this.overtime) {
      this.overtimeTick(dt, all);
      // rede de segurança: anel fechado há 20 s e ninguém caiu, vence quem tem mais vida
      if (w.time - this.overtimeAt > RULES.overtime.ring + RULES.overtime.cap) {
        const pct = (t: Team) => this.teamAlive(t).reduce((s, c) => s + c.hp / c.maxHp, 0);
        winner = pct(player) >= pct(foe) ? player : foe;
      }
    }
    if (!winner) return;
    this.beacons = [];
    if (winner === player) this.scores.a++; else this.scores.b++;
    w.fx("roundEnd", this.player, { winner });
    if (this.scores.a >= RULES.rounds.wins || this.scores.b >= RULES.rounds.wins) { this.finish(this.scores.a > this.scores.b ? "win" : "lose"); return; }
    this.phase = "roundEnd"; this.phaseT = 3;
    this.banner("round", winner === player ? "ROUND VENCIDO" : "ROUND PERDIDO", `${this.scores.a} x ${this.scores.b}`);
  }

  /** Arena 2v2: o aliado caído deixa um sinalizador por 6 s; o parceiro perto por 2,5 s sem tomar dano revive com 50% de vida. */
  private reviveTick(dt: number) {
    const w = this.world, R = RULES.revive;
    this.beacons = this.beacons.filter((b) => {
      const victim = w.combatants.find((c) => c.id === b.victim);
      if (!victim || victim.alive || w.time >= b.expires) return false;
      const mate = w.combatants.find((c) => c.alive && c.team === b.team && c.id !== b.victim && dist2D(c.pos, b.pos) <= R.radius);
      if (mate && w.time - (this.lastHurt.get(mate.id) ?? -9) > 0.5) b.progress += dt; else b.progress = 0;
      if (b.progress >= R.hold) {
        const keep = victim.ult;
        this.resetCombatant(victim); victim.pos = { ...b.pos }; victim.hp = victim.maxHp * R.hp; victim.ult = keep;
        w.fx("revive", victim, { at: { ...b.pos } });
        this.alert(victim === this.player ? "Você foi revivido" : "Aliado revivido", "good");
        return false;
      }
      return true;
    });
  }

  private dominacao(dt: number) {
    const w = this.world, pt = this.map.point, D = RULES.dom, C = this.control;
    const inside = (t: Team) => w.combatants.filter((c) => c.alive && c.hero !== "dummy" && c.team === t && Math.hypot(c.pos.x - pt.x, c.pos.z - pt.z) <= pt.r).length;
    const na = inside("a"), nb = inside("b");
    C.contested = na > 0 && nb > 0;
    const only: Team | null = na > 0 && nb === 0 ? "a" : nb > 0 && na === 0 ? "b" : null;
    // captura: 3 s sozinho na zona para virar dono
    if (only && only !== C.team) {
      if (C.capTeam !== only) { C.capTeam = only; C.cap = 0; }
      C.cap += dt / D.capture;
      if (C.cap >= 1) { C.team = only; C.cap = 0; C.capTeam = null; this.banner("point", only === "a" ? "ZONA CAPTURADA" : "ZONA PERDIDA"); }
    } else C.cap = Math.max(0, C.cap - dt / D.capture);
    // pontuação: só o dono sobe (+1,5%/s) e só se não há inimigo dentro
    if (C.team) {
      const enemyIn = C.team === "a" ? nb : na;
      const key = C.team === "a" ? "pctA" : "pctB";
      if (enemyIn === 0) {
        C[key] = Math.min(D.goal, C[key] + D.rate * dt);
        if (this.domOvertime) this.domOvertime = false;
      } else if (C[key] >= D.hold - 0.001) {
        // prorrogação: o rival está na zona quando o dono chega a 99%; segura em 99 até limpar
        C[key] = D.hold;
        if (!this.domOvertime) { this.domOvertime = true; this.banner("sudden", "PRORROGAÇÃO", "Limpe a zona para fechar"); }
      }
    }
    this.overtime = this.domOvertime || this.tieOT;
    this.scores.a = Math.floor(C.pctA); this.scores.b = Math.floor(C.pctB);
    this.roundTimer = Math.max(0, this.roundTimer - dt);
    if (C.pctA >= D.goal - 1e-6) this.finish("win");
    else if (C.pctB >= D.goal - 1e-6) this.finish("lose");
    else if (this.roundTimer <= 0) {
      if (Math.abs(C.pctA - C.pctB) > 0.01) this.finish(C.pctA > C.pctB ? "win" : "lose");
      else if (!this.tieOT) { this.tieOT = true; this.tieOTAt = w.time; this.overtime = true; this.banner("sudden", "PRORROGAÇÃO", "Quem pontuar primeiro vence"); }
      else if (w.time - this.tieOTAt > D.otCap) this.desempate();
    }
    const p = this.player; if (!p.alive && !this.respawnAt.has(p.id)) this.respawnAt.set(p.id, w.time + D.respawn);
    for (const c of w.combatants) if (!c.alive && (c.ctrl === "bot" || c.ctrl === "remote") && c.hero !== "dummy" && !this.respawnAt.has(c.id)) this.respawnAt.set(c.id, w.time + D.respawn);
  }

  private caos(dt: number) {
    const w = this.world, K = RULES.caos;
    this.roundTimer = Math.max(0, this.roundTimer - dt);
    const all = this.fighters();
    const sorted = [...all].sort((a, b) => this.kc(b) - this.kc(a));
    const topK = this.kc(sorted[0]), tied = sorted.filter((c) => this.kc(c) === topK);
    this.leaderId = topK > 0 && tied.length === 1 ? sorted[0].id : null;
    this.scores.a = this.kc(this.player);
    this.scores.b = Math.max(0, ...all.filter((c) => c !== this.player).map((c) => this.kc(c)));
    if (topK >= K.kills) this.finish(sorted[0] === this.player ? "win" : "lose");
    else if (this.roundTimer <= 0) {
      if (tied.length === 1) this.finish(sorted[0] === this.player ? "win" : "lose");
      else if (!this.tieOT) { this.tieOT = true; this.tieOTAt = w.time; this.overtime = true; this.banner("sudden", "PRORROGAÇÃO", "O próximo abate decide"); }
      else if (w.time - this.tieOTAt > K.otCap) this.desempate();
    }
    for (const c of all) if (!c.alive && !this.respawnAt.has(c.id)) this.respawnAt.set(c.id, w.time + K.respawn);
  }

  // ---------- horda ----------
  /** Grupo atual: humanos vivos ou não (a vaga conta) e aliados da máquina; recalculado a cada onda. */
  private party() { const f = this.friendlies(); const humans = f.filter((c) => c.ctrl !== "bot").length; return partyScale(Math.max(1, humans), f.length - humans); }
  private friendlies() { return this.world.combatants.filter((c) => c.team === "a" && c.hero !== "dummy"); }
  /** Pedestais de cura abertos ou que abrem em até 4 s: para onde o bot recua com pouca vida. */
  private healSpots(): V[] {
    const t = this.world.time;
    return this.orbs.filter((o) => (o.kind === "health" || o.kind === "supply") && o.active && o.readyAt - t < 4).map((o) => o.pos);
  }
  private coverPoints = (() => [] as { x: number; z: number; r: number }[])();
  /** Pilares e muretas: pontos para os bots se esconderem. */
  private buildCovers() {
    this.coverPoints = [
      ...this.map.obstacles.map((o) => ({ x: o.x, z: o.z, r: o.r })),
      ...this.map.terrain.boxes.filter((b) => b.y0 === 0 && b.top >= 1.2).map((b) => ({ x: b.x, z: b.z, r: Math.max(b.hx, b.hz) * 0.9 })),
    ];
  }
  /** Sorteia de quais portais a próxima onda sai (mais portais nas ondas altas). */
  private pickPortals() {
    if (this.cfg.mode !== "horda") return;
    const r = pickSpawnSet(() => this.world.rng(), this.map.portals.map((p) => p.label), this.waveSpawn, this.wave + 1, this.party().n);
    this.waveSpawn = r.labels; this.spawnWeights = r.weights;
  }
  private hordeSpawn(plan: ReturnType<typeof wavePlan>) {
    const w = this.world, R = this.map.radius;
    const portals = this.map.portals.filter((p) => this.waveSpawn.includes(p.label));
    const order = this.waveSpawn.map((l) => portals.find((p) => p.label === l)!).filter(Boolean);
    const sumW = this.spawnWeights.reduce((a, b) => a + b, 0) || 1;
    const pick = () => { let r = w.rng() * sumW; for (let i = 0; i < order.length; i++) { r -= this.spawnWeights[i] ?? 1; if (r <= 0) return order[i]; } return order[0] ?? this.map.portals[0]; };
    const place = (pt = pick()): V => v(pt.x * 0.97 + (w.rng() - 0.5) * 4, 0, pt.z * 0.97 + (w.rng() - 0.5) * 4);
    const room = () => this.party().maxEnemies - w.combatants.filter((c) => c.team === "b" && c.alive).length;
    // cada portão tem um tipo preferido: metade das vezes o inimigo sai do portão ativo que "gosta" dele
    const pickFor = (cls: string) => {
      const fav = order.find((p) => PORTAL_INFO[p.label]?.prefere === cls);
      return fav && w.rng() < 0.55 ? fav : pick();
    };
    const add1 = (cls: Exclude<MinionCls, "tower">) => {
      if (room() <= 0) return;
      const id = `${themeOf(plan.wave).id}${this.mid++}`;
      const c = w.add(makeCombatant(id, "dummy", "b", 1, place(pickFor(cls)), "bot"), minionKit(cls));
      this.shapeMinion(c, cls, plan.hpScale);
      c.yaw = yawOf(v(-c.pos.x, 0, -c.pos.z));
      this.assignRoute(c);
    };
    for (let i = 0; i < plan.boss; i++) {
      const h = bossHero(plan.wave, i), id = `boss${this.mid++}`;
      const c = w.add(makeCombatant(id, h, "b", Math.round(HEROES[h].hp * BOSS_HP_MULT * bossHpScale(plan.wave) * this.party().boss), place(), "bot"), KITS[h]);
      c.boss = true; c.scale = (c.scale ?? 1) * BOSS_SCALE; c.radius *= BOSS_SCALE; c.height *= BOSS_SCALE;
      this.banner("boss", `${HEROES[h].nome} Sombrio`, "Chefe da onda " + plan.wave);
      this.names.set(id, `${HEROES[h].nome} Sombrio`);
      c.yaw = yawOf(v(-c.pos.x, 0, -c.pos.z));
    }
    for (let i = 0; i < eliteCount(plan.wave, this.party()); i++) {
      const h = bossHero(plan.wave + 2, i), id = `elite${this.mid++}`;
      const c = w.add(makeCombatant(id, h, "b", Math.round(HEROES[h].hp * ELITE.hpMult * plan.hpScale), place(pickFor("elite")), "bot"), KITS[h]);
      c.elite = true; c.scale = (c.scale ?? 1) * ELITE.scale; c.radius *= ELITE.scale; c.height *= ELITE.scale;
      this.names.set(id, `${HEROES[h].nome} Sombrio`); c.yaw = yawOf(v(-c.pos.x, 0, -c.pos.z));
    }
    const counts = (["scout", "leaper", "sniper", "drone", "gunner", "tank"] as const).map((cls) => [cls, plan[cls]] as [Exclude<MinionCls, "tower">, number]);
    const total = counts.reduce((a, [, n]) => a + n, 0), open = directorOpen(total);
    this.reserve = []; this.reserveSpawn = add1; this.waveAt = w.time; this.dirNext = w.time + 4; this.dirLast = w.time; this.dirDmg = 0; this.dirPrev.clear(); this.dirMood = "normal";
    if (total <= open) counts.forEach(([cls, n]) => { for (let i = 0; i < n; i++) add1(cls); }); // onda pequena: tudo de uma vez, como antes
    else { const list = directorOrder(counts); list.slice(0, open).forEach((cls) => add1(cls)); this.reserve = list.slice(open); }
  }
  /** Mede o estresse do grupo e solta os próximos inimigos da reserva (só no anfitrião). */
  private directorTick(dt: number, foes: number) {
    const w = this.world;
    if (!this.reserve.length || this.replica || !this.reserveSpawn) return;
    let maxHp = 0, hp = 0, downed = 0;
    for (const f of this.friendlies()) {
      if (!f.alive) { downed++; continue; }
      maxHp += f.maxHp; hp += f.hp;
      const prev = this.dirPrev.get(f.id) ?? f.hp;
      if (f.hp < prev) this.dirDmg += prev - f.hp;
      this.dirPrev.set(f.id, f.hp);
    }
    this.dirDmg *= Math.exp(-dt / 6); // janela de uns 6 s
    const beat = directorBeat({ hpFrac: maxHp ? hp / maxHp : 0, dmgFrac: maxHp ? this.dirDmg / maxHp : 0, downed, foes, open: directorOpen(foes + this.reserve.length) });
    this.dirMood = beat.mood;
    const failsafe = w.time - this.waveAt > DIRECTOR.failsafe; // a onda não pode emperrar esperando respiro
    // sem ninguém em campo não espera o intervalo todo (no máximo DIRECTOR.emptyMax s desde o último grupo)
    const due = w.time >= this.dirNext || (foes === 0 && w.time - this.dirLast >= Math.min(beat.interval, DIRECTOR.emptyMax));
    if (!due && !failsafe) return;
    const cap = this.party().maxEnemies, alive = () => w.combatants.filter((c) => c.team === "b" && c.alive).length;
    // só solta enquanto há vaga: quem não cabe continua na reserva (o spawn descartaria o inimigo)
    for (let i = 0; i < (failsafe ? this.reserve.length : beat.group) && this.reserve.length && alive() < cap; i++) this.reserveSpawn(this.reserve.shift()!);
    this.dirNext = w.time + (failsafe ? 0 : beat.interval); this.dirLast = w.time;
  }
  /** Último chefe da onda caiu: levanta os aliados caídos e dá Sobrecarga da Vitória (recargas +20% por 12 s). */
  private victoryReward() {
    const w = this.world, V = VICTORY_OVERCHARGE;
    this.beacons = [];
    for (const c of this.friendlies()) {
      if (!c.alive) { const keep = c.ult, at = { ...c.pos }; this.resetCombatant(c); c.pos = at; c.hp = c.maxHp * V.revivePct; c.ult = keep; w.fx("revive", c, { at }); }
      w.applyStatus(c, "overcharge", V.seconds, 1 + V.cdrate);
    }
    this.banner("point", "SOBRECARGA DA VITÓRIA", `Aliados de volta · recargas +${Math.round(V.cdrate * 100)}% por ${V.seconds} s`);
  }
  /** Rota por classe: batedores flanqueiam pelos corredores laterais, atiradores sobem nas lajes, blindados vão pelo centro. */
  /** Rotas do portão mais perto de `p`: a direta (lista vazia) e até 2 por ruas diferentes. Só existem se o mapa tem obstáculos que separem os caminhos. */
  routesFrom(p: { x: number; z: number }): { x: number; z: number }[][] {
    if (!this.nav) return [[]];
    let best = this.map.portals[0];
    for (const q of this.map.portals) if (!best || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z)) best = q;
    if (!best) return [[]];
    let r = this.portalRoutes.get(best.label);
    if (!r) {
      const found = this.nav.routes({ x: best.x * 0.97, z: best.z * 0.97 }, [{ x: 0, z: 0 }], 3);
      r = [[], ...found.slice(1).filter((x) => x.length > 0)]; // a primeira é o caminho direto, que o próprio campo de navegação já faz
      this.portalRoutes.set(best.label, r);
    }
    return r;
  }
  private assignRoute(c: Combatant) {
    const w = this.world;
    // batedores e saltadores escolhem entre a rua direta e as ruas alternativas do portão: as ondas chegam por mais de um lado
    if ((c.cls === "scout" || c.cls === "leaper") && this.nav) {
      const rs = this.routesFrom(c.pos);
      if (rs.length > 1) {
        const roll = w.rng(), pick = roll < 0.4 ? 0 : roll < 0.75 || rs.length < 3 ? 1 : 2;
        if (pick > 0) this.minRoute.set(c.id, { pts: rs[pick].map((q) => ({ ...q })), until: w.time + 45 });
        return;
      }
    }
    if (c.cls === "scout" || c.cls === "leaper") {
      const n = Math.hypot(c.pos.x, c.pos.z) || 1, px = -c.pos.z / n, pz = c.pos.x / n, s = w.rng() < 0.5 ? -1 : 1;
      this.minWp.set(c.id, { x: c.pos.x * 0.55 + px * s * 20, z: c.pos.z * 0.55 + pz * s * 20, until: w.time + 7 });
    }
  }
  /** Onda em que começa a próxima missão (para o aviso "próxima missão"). */
  private previewKey = ""; private previewVal: HudSnap["preview"];
  /** Aviso do intervalo: onda que vem aí + missão que começa nela (texto igual ao do cartão do canto; não gasta sorteio). */
  private wavePreview(): HudSnap["preview"] {
    if (this.hs.phase !== "break") return undefined;
    const n = this.wave + 1, party = this.party(), key = `${n}|${party.n}|${this.obj ? 1 : 0}|${this.missionN}`;
    if (key === this.previewKey) return this.previewVal;
    const plan = wavePlan(n, party), slot = this.obj ? undefined : missionStartingAt(n);
    let mission: NonNullable<HudSnap["preview"]>["mission"];
    if (slot) { const m = makeMission(slot, this.missionN, () => 0.5, party.n, plan.hpScale); mission = { kind: m.kind, title: m.title, detail: m.detail, rounds: slot.rounds, idx: this.missionN }; }
    this.previewKey = key; this.previewVal = { wave: n, boss: plan.isBoss, theme: themeOf(n).nome, total: planTotal(plan), mission };
    return this.previewVal;
  }
  private nextMissionWave(): number | undefined { for (let w = Math.max(1, this.wave + (this.hs.phase === "break" ? 1 : 0)); w < this.wave + 12; w++) if (missionStartingAt(w)) return w; return undefined; }
  /** Começa a missão desta onda, se for onde uma começa. A torre nasce como um inimigo parado e alto e fica até a missão acabar. */
  private startMissionIfDue(plan: ReturnType<typeof wavePlan>) {
    const slot = missionStartingAt(plan.wave);
    if (!slot || this.obj) return;
    this.obj = makeMission(slot, this.missionN++, () => this.world.rng(), this.party().n, plan.hpScale);
    const o = this.obj;
    if (o.kind === "tower") {
      const w = this.world, id = `tower${this.mid++}`, n = o.nodes[0];
      const c = w.add(makeCombatant(id, "dummy", "b", o.maxHp, v(n.x, 0, n.z), "bot"), minionKit("tower"));
      c.cls = "tower"; c.radius = MINION.tower.radius; c.height = MINION.tower.height; this.names.set(id, MINION.tower.nome);
      c.yaw = yawOf(v(-n.x, 0, -n.z)); o.towerId = id;
    }
    // o aviso grande da missão já saiu no intervalo (snapshot.preview); aqui o cartão só voar para o canto
  }
  private tickObjective(dt: number, foes: Combatant[]) {
    const o = this.obj, w = this.world;
    if (!o || o.done || o.failed) return;
    if (o.kind === "generators") {
      if (tickGenerators(o, this.friendlies().filter((c) => c.alive).map((c) => c.pos), foes.map((c) => c.pos), dt)) this.completeObjective();
    } else if (o.kind === "tower") {
      const t = w.combatants.find((c) => c.id === o.towerId);
      if (!t || !t.alive) this.completeObjective();
      else o.hp = t.hp, o.nodes[0].pct = t.hp / t.maxHp;
    }
  }
  private completeObjective() {
    const o = this.obj; if (!o || o.done) return;
    o.done = true;
    for (const c of this.friendlies()) if (c.alive) { this.world.heal(c, c.maxHp * 0.4); c.ult = Math.min(100, c.ult + 30); }
    this.banner("point", "MISSÃO CUMPRIDA", "Todos recuperam vida · +30% de Ultimate");
    this.alert("Missão cumprida", "good");
  }
  /** Prazo estourado: sem recompensa e um tombo na Ultimate. A Horda segue (antes a partida acabava em derrota e parecia um erro). */
  private failMission() {
    const o = this.obj; if (!o || o.done || o.failed || this.phase === "over") return;
    o.failed = true;
    for (const c of this.friendlies()) if (c.alive) c.ult = Math.max(0, c.ult - 40);
    this.alert("Missão falhou", "bad");
    this.banner("defeat", "MISSÃO FALHOU", "Sem recompensa · −40% de Ultimate · a Horda continua");
  }
  /** Classe + rosto + tamanho do inimigo: vida, velocidade, raio e altura saem da classe, do personagem sorteado (`variantOf`) e do tamanho. */
  private shapeMinion(c: Combatant, cls: Exclude<MinionCls, "tower">, hpScale: number) {
    const m = MINION[cls], va = variantOf(cls, c.id), size = va ? sizeOf(va, c.id) : 1;
    c.cls = cls; c.scale = size === 1 ? c.scale : size;
    c.maxHp = c.hp = Math.max(1, Math.round(m.hp * hpScale * (va ? va.hp * sizeHp(size) : 1)));
    c.radius = m.radius * size; c.height = m.height * size;
    if (va) { const kk = c.kit as { speedMult: number; dmgMult?: number }; kk.speedMult *= va.vel * sizeSpeed(size); kk.dmgMult = va.dmg * size; }
    this.names.set(c.id, va ? va.nome : m.nome);
  }
  /** Reforço fora do plano (chafariz perdido): sai de um portal ativo. */
  private extraMinion(cls: "scout" | "leaper" | "gunner" | "tank" | "sniper") {
    const w = this.world;
    const portals = this.map.portals.filter((p) => this.waveSpawn.includes(p.label));
    const pt = portals[Math.floor(w.rng() * portals.length)] ?? this.map.portals[0];
    const id = `${themeOf(this.wave).id}${this.mid++}`;
    const c = w.add(makeCombatant(id, "dummy", "b", 1, v(pt.x * 0.97 + (w.rng() - 0.5) * 4, 0, pt.z * 0.97 + (w.rng() - 0.5) * 4), "bot"), minionKit(cls));
    this.shapeMinion(c, cls, wavePlan(this.wave, this.party()).hpScale); c.yaw = yawOf(v(-c.pos.x, 0, -c.pos.z));
    this.assignRoute(c);
  }
  private beginBreak() {
    const w = this.world;
    const ob = this.obj;
    if (ob && !ob.done && !ob.failed && this.wave >= (ob.endWave ?? this.wave)) this.failMission();
    if (this.phase === "over") return;
    if (ob && (ob.done || ob.failed) && this.wave >= (ob.endWave ?? 0) - 99) {
      if (ob.towerId) w.remove(ob.towerId);
      this.obj = null;
    }
    this.reserve = [];
    this.hs.phase = "break"; this.hs.timer = this.wave === 0 ? RULES.horda.firstBreak : RULES.horda.breakTime;
    this.pickPortals();
    if (this.wave > 0) {
      for (const o of this.orbs) { o.active = true; o.readyAt = 0; o.total = 0; }
      for (const c of this.friendlies()) if (!c.alive) { this.resetCombatant(c); w.applyStatus(c, "intangible", 2, 1); }
      this.alert("Intervalo tático", "info");
    }
  }
  private horda(dt: number) {
    const w = this.world, H = this.hs;
    for (const [id, at] of [...this.deadAt]) if (w.time - at > 2.5) { this.deadAt.delete(id); w.remove(id); this.minInputs.delete(id); this.minRoute.delete(id); }
    if (this.friendlies().every((c) => !c.alive) && this.wave > 0 && H.phase === "wave") { this.finish("end", `Onda ${this.wave}`); return; }
    if (!this.nav && !this.replica && this.map.terrain.boxes.length) this.nav = NavGrid.forMap(this.map);
    if (this.nav && w.time - this.navAt >= 0.4) { this.navAt = w.time; this.nav.flow(this.friendlies().filter((f) => f.alive).map((f) => f.pos)); }
    const foes = w.combatants.filter((c) => c.team === "b" && c.alive && c.cls !== "tower"); // a torre da missão não segura o fim da onda
    for (const f of this.friendlies()) if (f.alive && w.hasStatus(f, "overcharge")) for (const k of CD_KEYS) cutCooldown(f, k, dt * VICTORY_OVERCHARGE.cdrate);
    for (const b of foes) {
      if (!b.boss) continue;
      if (!this.furious.has(b.id) && b.hp <= b.maxHp * 0.5) {
        this.furious.add(b.id);
        w.applyStatus(b, "haste", 9999, 1.25);
        this.banner("boss", "FÚRIA", `${this.names.get(b.id) ?? "Chefe"} acelera`);
        w.fx("boss_fury", b, {});
      }
      if (this.furious.has(b.id)) for (const k of CD_KEYS) cutCooldown(b, k, dt * 0.35); // recargas 35% mais rápidas
      if (!this.replica) this.bossSignature(b);
    }
    if (H.phase === "break") {
      H.timer -= dt;
      if (H.timer <= 0) {
        this.wave++; H.phase = "wave"; this.waveSpawn = this.waveSpawn.length ? this.waveSpawn : [];
        for (const o of this.orbs) o.active = false;
        const plan = wavePlan(this.wave, this.party());
        this.hordeSpawn(plan);
        this.startMissionIfDue(plan);
        if (plan.isBoss) this.banner("boss", `ONDA ${this.wave}: CHEFE`, `${planTotal(plan)} inimigos`);
      }
    } else if (!foes.length && !this.reserve.length) this.beginBreak();
    else { this.tickObjective(dt, foes); this.directorTick(dt, foes.length); }
    this.scores.a = this.wave;
  }

  /**
   * A prorrogação não pode durar para sempre (ninguém pontua na Dominação, ninguém abate no Caos). Passado o limite, decide quem causou
   * mais dano entre os empatados (Caos) ou entre os times (Dominação); se nem isso separar, termina em empate.
   */
  private desempate() {
    const dano = (cs: Combatant[]) => cs.reduce((t, c) => t + this.world.stat(c).damage, 0);
    if (this.cfg.mode === "caos") {
      const all = this.fighters(), top = Math.max(...all.map((c) => this.kc(c)));
      const rank = all.filter((c) => this.kc(c) === top).sort((a, b) => this.world.stat(b).damage - this.world.stat(a).damage);
      if (rank.length === 1 || this.world.stat(rank[0]).damage > this.world.stat(rank[1]).damage) return this.finish(rank[0] === this.player ? "win" : "lose");
      return this.finish("end", "EMPATE");
    }
    const a = dano(this.world.combatants.filter((c) => c.team === "a" && c.hero !== "dummy")), b = dano(this.world.combatants.filter((c) => c.team === "b" && c.hero !== "dummy"));
    if (Math.abs(a - b) > 1) return this.finish((a > b) === (this.teams.player === "a") ? "win" : "lose");
    this.finish("end", "EMPATE");
  }
  /**
   * O líder encerra a partida agora e vale o placar de agora (a tela final aparece para todos, como se o tempo tivesse acabado).
   * Placar igual desempata por dano; sem diferença nenhuma, termina em empate. Não existe no Treino (ele nunca acaba).
   */
  finishNow() {
    if (this.phase === "over" || this.cfg.mode === "treino") return;
    const mode = this.cfg.mode;
    if (mode === "horda") { this.finish("end", `Onda ${this.wave}`); return; }
    if (mode === "caos") {
      const all = this.fighters(), top = Math.max(...all.map((c) => this.kc(c)));
      const lideres = all.filter((c) => this.kc(c) === top);
      if (lideres.length === 1) { this.finish(lideres[0] === this.player ? "win" : "lose"); return; }
      this.desempate(); return;
    }
    const { a, b } = this.scores;
    if (a !== b) { this.finish((a > b) === (this.teams.player === "a") ? "win" : "lose"); return; }
    this.desempate();
  }
  finish(res: Summary["result"], label?: string) {
    if (this.phase === "over") return;
    this.phase = "over"; this.result = res; this.phaseT = 0;
    this.banner(res === "win" ? "victory" : "defeat", res === "win" ? "VITÓRIA" : res === "lose" ? "DERROTA" : (label ?? "FIM DE JOGO"), this.cfg.mode === "horda" ? `Onda ${this.wave}` : undefined);
  }

  // ---------- leitura ----------
  /** Linhas ao vivo para a tabela do Tab (mesmos números do resumo final). */
  private tableRows(): TableRow[] {
    const w = this.world;
    return this.fighters().map((c) => {
      const s = w.stat(c);
      return { id: c.id, nome: this.names.get(c.id) ?? c.id, hero: c.hero, team: c.team, kills: s.kills, deaths: s.deaths, assists: s.assists, bot: c.ctrl === "bot", lider: this.cfg.hostId ? c.id === this.cfg.hostId || (c.ctrl === "player" && this.cfg.local === undefined) : c.ctrl === "player", damage: Math.round(s.damage), blocked: Math.round(s.blocked), heal: Math.round(s.heal), accuracy: this.accuracy(c.id), you: c === this.player,
        alive: c.alive, hpPct: c.alive ? c.hp / c.maxHp : 0, respawnIn: Math.max(0, (this.respawnAt.get(c.id) ?? 0) - w.time) };
    }).sort((a, b) => b.kills - a.kills || b.damage - a.damage);
  }
  private accuracy(id: string) { const t = this.tracks.get(id); return t && t.attempts > 0 ? Math.min(1, t.hits / t.attempts) : 0; }
  private score(r: SummaryRow) { return r.kills * 100 + r.damage + r.heal * 0.5 + r.blocked * 0.2 - r.deaths * 50; }

  summary(): Summary {
    const w = this.world;
    // Horda: os Sombrios e demais inimigos não são jogadores nem time; só o esquadrão aliado entra no resumo e no pódio
    const rows: SummaryRow[] = this.fighters().filter((c) => this.cfg.mode !== "horda" || c.team === this.teams.player).map((c) => {
      const s = w.stat(c);
      return { id: c.id, nome: this.names.get(c.id) ?? c.id, hero: c.hero, team: c.team, kills: s.kills, deaths: s.deaths, assists: s.assists, bot: c.ctrl === "bot", lider: this.cfg.hostId ? c.id === this.cfg.hostId || (c.ctrl === "player" && this.cfg.local === undefined) : c.ctrl === "player", damage: Math.round(s.damage), blocked: Math.round(s.blocked), heal: Math.round(s.heal), accuracy: this.accuracy(c.id), you: c === this.player };
    });
    const best = (list: SummaryRow[]) => list.reduce<SummaryRow | undefined>((m, r) => (!m || this.score(r) > this.score(m) ? r : m), undefined);
    const winTeam = this.result === "win" ? this.teams.player : this.result === "lose" ? this.teams.foe : null;
    const solo = this.cfg.mode === "caos" || this.cfg.mode === "horda" || this.cfg.mode === "treino";
    const mvp = solo ? best(rows) : best(rows.filter((r) => (winTeam ? r.team === winTeam : r.team === this.teams.player)));
    const svp = solo ? undefined : best(rows.filter((r) => r.team !== (mvp?.team ?? "a")));
    if (mvp) mvp.mvp = true;
    if (svp) svp.svp = true;
    const label = this.result === "win" ? "VITÓRIA" : this.result === "lose" ? "DERROTA" : this.cfg.mode === "horda" ? `Onda ${this.wave}` : "FIM";
    return { mode: this.cfg.mode, map: this.map.id, result: this.result, label, rows, seconds: Math.round(w.time - this.t0), wave: this.cfg.mode === "horda" ? this.wave : undefined, kills: w.stat(this.player).kills };
  }


  /** Estado da partida para os clientes (tudo que a HUD e o cenário leem além dos corpos). */
  netState(): NetMatch {
    const w = this.world, t = w.time;
    const st: NetMatch["st"] = {};
    for (const c of w.combatants) { if (c.hero === "dummy" && !c.cls) continue; const s = w.stat(c), tr = this.tracks.get(c.id); st[c.id] = [s.kills, s.deaths, Math.round(s.damage), Math.round(s.blocked), Math.round(s.heal), tr?.attempts ?? 0, tr?.hits ?? 0]; }
    const rsp: Record<string, number> = {};
    for (const [id, at] of this.respawnAt) rsp[id] = at;
    return {
      ph: this.phase, pt: this.phaseT, sc: [this.scores.a, this.scores.b], rd: this.round, wv: this.wave, rt: this.roundTimer, ot: this.overtime, zr: this.zoneRadius, ld: this.leaderId,
      hs: { ...this.hs }, res: this.result, t0: this.t0,
      ob: this.orbs.map((o) => ({ x: o.pos.x, y: o.pos.y, z: o.pos.z, kind: o.kind, amount: o.amount, respawn: isFinite(o.respawn) ? o.respawn : -1, readyAt: isFinite(o.readyAt) ? o.readyAt : null, active: o.active, lockFor: o.lockFor, every: o.every, total: isFinite(o.total) ? o.total : 0, warned: o.warned })),
      bc: this.beacons.map((b) => ({ id: b.id, victim: b.victim, team: b.team, x: b.pos.x, z: b.pos.z, expires: b.expires, progress: b.progress })),
      kl: this.kills.slice(-6), ctl: { ...this.control }, dom: this.domOvertime, tie: this.tieOT, rsp, st, ws: [...this.waveSpawn], ob2: this.obj ? { ...this.obj, nodes: this.obj.nodes.map((n) => ({ ...n })) } : null,
    };
    void t;
  }

  private lastNetEv = 0;
  /** Réplica: aplica o estado e os eventos novos vindos do servidor. `time` é o relógio do servidor no snapshot. */
  private netPrimed = false;
  applyNet(m: NetMatch, evs: NetEv[], time: number) {
    if (!this.replica) return;
    // quem entra com a partida rolando recebe o histórico de eventos do anfitrião: banners antigos ("LUTEM!", "ROUND 2") não podem reaparecer
    const entrouNoMeio = !this.netPrimed && m.ph !== "countdown"; this.netPrimed = true;
    const w = this.world, p = this.player;
    w.time = time;
    this.phase = m.ph; this.phaseT = m.pt; this.scores = { a: m.sc[0], b: m.sc[1] }; this.round = m.rd; this.wave = m.wv; this.roundTimer = m.rt; this.overtime = m.ot; this.zoneRadius = m.zr; this.leaderId = m.ld;
    this.hs = { ...m.hs }; this.t0 = m.t0; this.domOvertime = m.dom; this.tieOT = m.tie; this.waveSpawn = [...m.ws]; this.obj = m.ob2 ? { ...m.ob2, nodes: m.ob2.nodes.map((n) => ({ ...n })) } : null;
    this.control = { ...this.control, team: m.ctl.team as Team | null, capTeam: m.ctl.capTeam as Team | null, cap: m.ctl.cap, contested: m.ctl.contested, pctA: m.ctl.pctA, pctB: m.ctl.pctB };
    this.orbs = m.ob.map((o) => ({ pos: v(o.x, o.y, o.z), kind: o.kind as PedestalKind, amount: o.amount, respawn: o.respawn < 0 ? Infinity : o.respawn, readyAt: o.readyAt ?? Infinity, active: o.active, lockFor: o.lockFor, every: o.every, total: o.total, warned: o.warned }));
    this.beacons = m.bc.map((b) => ({ id: b.id, victim: b.victim, team: b.team as Team, pos: v(b.x, 0, b.z), expires: b.expires, progress: b.progress }));
    this.respawnAt = new Map(Object.entries(m.rsp));
    for (const [id, a] of Object.entries(m.st)) {
      const c = w.combatants.find((o) => o.id === id); if (!c) continue;
      const s = w.stat(c); s.kills = a[0]; s.deaths = a[1]; s.damage = a[2]; s.blocked = a[3]; s.heal = a[4];
      this.tracks.set(id, { attempts: a[5], hits: a[6], lastLmb: -9, lastHit: -9 });
    }
    // vitória/derrota é do ponto de vista do anfitrião: quem joga do outro lado vê o contrário
    const hostC = w.combatants.find((c) => c.id === this.hostId);
    const sameSide = !hostC || this.cfg.mode === "caos" || this.cfg.mode === "horda" || p.team === hostC.team;
    this.result = (m.res === "win" || m.res === "lose") && !sameSide ? (m.res === "win" ? "lose" : "win") : (m.res as Summary["result"]);
    this.kills = m.kl.map((k) => ({ ...k, killerName: k.killer === p.id ? "Você" : this.names.get(k.killer) ?? k.killerName, victimName: k.victim === p.id ? "Você" : this.names.get(k.victim) ?? k.victimName, mine: k.killer === p.id, me: k.victim === p.id }));
    for (const e of evs) {
      if (e.seq <= this.lastNetEv) continue;
      this.lastNetEv = e.seq;
      if (entrouNoMeio && e.k === "$banner") continue;
      const d = revive(e.d, (id) => w.combatants.find((c) => c.id === id)) as Record<string, unknown>;
      if (e.k === "$banner") {
        let kind = d.kind as Banner["kind"], text = String(d.text);
        if (!sameSide && kind === "victory") { kind = "defeat"; text = "DERROTA"; } else if (!sameSide && kind === "defeat") { kind = "victory"; text = "VITÓRIA"; }
        this.banners.push({ id: this.seq++, kind, text, sub: d.sub as string | undefined });
        continue;
      }
      w.events.push({ kind: e.k, t: e.t, owner: e.o, data: d });
      this.presentFx(e.k, e.o, d);
    }
  }
  /** Parte "só de apresentação" do processFx: marcador de acerto, números de dano, tremor e alertas do jogador local. */
  private presentFx(kind: string, ownerId: string, d: Record<string, unknown>) {
    const p = this.player;
    if (kind === "hit") {
      const amount = d.amount as number, target = d.target as Combatant | undefined;
      if (amount >= 45) this.hitstopMs = Math.max(this.hitstopMs, 40);
      if (ownerId === p.id && target) { this.hitmarker = 1; this.hitHeavy = amount >= 45; this.pops.push({ id: this.seq++, amount, at: { ...(d.at as V) }, kill: !target.alive, kind: d.shield ? "shield" : d.back ? "back" : undefined }); }
      if (target === p) this.hurt = 1;
    } else if (kind === "death") { if (d.by === p.id && ownerId !== p.id) this.killmarker = 1; }
    else if (kind === "hitstop") this.hitstopMs = Math.max(this.hitstopMs, Math.min(80, (d.ms as number) ?? 40));
    else if (ownerId === p.id) {
      if (kind === "bastiao_parry") this.alert("Parry Perfeito!", "good");
      else if (kind === "spidersense") this.alert("Sentido Aranha", "info");
    }
  }
  /** Réplica: decaimento dos marcadores da HUD (o servidor só manda o gatilho). */
  tickPresentation(dt: number) {
    this.hitmarker = Math.max(0, this.hitmarker - dt * 6); this.killmarker = Math.max(0, this.killmarker - dt * 2); this.hurt = Math.max(0, this.hurt - dt * 3);
  }

  /** `subject`: quem a câmera acompanha ao espectar. Vida, habilidades, recursos e ultimate saem dele (sem isso o HUD mostraria o jogador caído). */
  snapshot(subject?: Combatant): HudSnap {
    const w = this.world, p = subject ?? this.player, hero = (subject && subject.hero !== "dummy" ? subject.hero : this.hero) as HeroId, h = HEROES[hero], M = this.cfg.mode;
    const timed = M === "duelo" || M === "arena2v2" || M === "dominacao" || M === "caos";
    const timer = timed && !(this.overtime && (M === "duelo" || M === "arena2v2")) ? Math.max(0, Math.ceil(this.roundTimer)) : null;
    const abilities = (["RMB", "Q", "E", "SHIFT", "V"] as AbilityKey[]).map((key) => ({ key, remaining: p.cd[key], total: h.habilidades.find((a) => a.key === key)?.recarga ?? 1 }));
    const target = M === "dominacao" ? RULES.dom.goal : M === "caos" ? RULES.caos.kills : M === "duelo" || M === "arena2v2" ? RULES.rounds.wins : 0;
    const fighters = this.fighters();
    const board = M === "caos" ? [...fighters].sort((a, b) => this.kc(b) - this.kc(a)).map((c) => ({ id: c.id, nome: this.names.get(c.id) ?? c.id, kills: this.kc(c), you: c === p, leader: c.id === this.leaderId, hero: c.hero })) : [];
    const bosses = w.combatants.filter((c) => c.boss && c.team === "b" && c.alive);
    const foesLeft = M === "horda" ? w.combatants.filter((c) => c.team === "b" && c.alive).length + this.reserve.length : undefined;
    const bb = (b: Beacon) => ({ id: b.id, mine: b.team === this.teams.player, progress: Math.min(1, b.progress / RULES.revive.hold), left: Math.max(0, b.expires - w.time) });
    return {
      phase: this.phase, mode: M, hero, time: w.time, timer, countdown: Math.max(0, Math.ceil(this.phaseT)),
      hp: p.hp, maxHp: p.maxHp, bonus: w.bonusOf(p), ult: p.ult, alive: p.alive, respawnIn: Math.max(0, (this.respawnAt.get(p.id) ?? 0) - w.time), shielded: w.hasStatus(p, "intangible") && M !== "treino",
      abilities, melee: { remaining: p.meleeCd ?? 0, total: MELEE[hero].cd }, resources: KITS[hero].hud?.(p).resources ?? [], charges: KITS[hero].hud?.(p).charges ?? [], statuses: Object.keys(p.status).filter((s) => w.hasStatus(p, s)),
      round: this.round, scoreA: this.scores.a, scoreB: this.scores.b, infinito: this.cfg.mode === "treino" && this.infinito, botsOff: this.botsOff, scoreLabel: M === "horda" ? `ONDA ${Math.max(1, this.wave)}` : M === "treino" ? "TREINO LIVRE" : "", target,
      overtime: this.overtime, zone: this.zoneRadius,
      strip: fighters.slice(0, 12).map((c) => ({ id: c.id, hero: c.hero, hpPct: c.alive ? c.hp / c.maxHp : 0, alive: c.alive, team: c.team, you: c === p })),
      board,
      table: this.tableRows(), mineTeam: this.teams.player, elapsed: Math.max(0, Math.round(w.time - this.t0)), mapId: this.map.id, modeTimer: timer, humans: fighters.filter((c) => c.ctrl !== "bot").length,
      dps: M === "treino" ? { now: this.dpsLog.reduce((s, x) => s + x.a, 0) / 3, peak: this.dpsPeak, total: this.dpsTotal } : undefined,
      wave: M === "horda" ? this.wave : undefined, breakIn: M === "horda" && this.hs.phase === "break" ? Math.max(0, Math.ceil(this.hs.timer)) : undefined,
      enemiesLeft: foesLeft, kills: M === "horda" ? w.stat(p).kills : undefined,
      boss: bosses.length ? { nome: bosses.length > 1 ? `Variantes Sombrias x${bosses.length}` : this.names.get(bosses[0].id) ?? "Chefe", hp: bosses.reduce((s, b) => s + b.hp, 0), max: bosses.reduce((s, b) => s + b.maxHp, 0), fury: bosses.some((b) => this.furious.has(b.id)) } : undefined,
      portals: M === "horda" ? this.waveSpawn : undefined,
      objective: M === "horda" && this.obj ? { ...objectiveSnap(this.obj), rounds: (this.obj.endWave ?? this.wave) - (this.obj.startWave ?? this.wave) + 1, roundsLeft: Math.max(0, (this.obj.endWave ?? this.wave) - this.wave + (this.hs.phase === "wave" ? 1 : 0)) } : undefined,
      nextMission: M === "horda" && !this.obj ? this.nextMissionWave() : undefined,
      preview: M === "horda" ? this.wavePreview() : undefined,
      supremeIn: (() => { const o = this.orbs.find((q) => q.every && q.active && isFinite(q.readyAt) && q.readyAt - w.time > 0 && q.readyAt - w.time <= 5); return o ? Math.ceil(o.readyAt - w.time) : undefined; })(),
      control: M === "dominacao" ? { team: this.control.team, progress: this.control.capTeam ? this.control.cap : this.control.team ? 1 : 0, contested: this.control.contested, overtime: this.domOvertime || this.overtime, pctA: this.control.pctA, pctB: this.control.pctB } : undefined,
      beacons: this.beacons.map(bb),
      hitmarker: this.hitmarker, hitHeavy: this.hitHeavy, killmarker: this.killmarker, damageTaken: this.hurt,
    };
  }
}
