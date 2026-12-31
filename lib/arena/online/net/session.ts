import { emptyInput, type Combatant, type HeroKit, type Input } from "../../core/kit.ts";
import { SimWorld, makeCombatant } from "../../core/world.ts";
import type { Team } from "../../core/kit.ts";
import type { HeroId } from "../../core/types";
import { SnapshotBuffer } from "./interp.ts";
import type { NetEv, NetMatch } from "../../core/netstate.ts";
import { applyBody, bodyOf, cloneInput, sanitizarCmds, snapshotValido, type InputCmd, type NetMsg, type Snapshot } from "./protocol.ts";

/** Quem leva e traz mensagens. Cada implementação decide o canal (DataChannel, Realtime, ou o link simulado dos testes). */
export interface Transport {
  readonly kind: string;
  send(to: string, msg: NetMsg): void;
  onMessage(cb: (from: string, msg: NetMsg) => void): void;
  close(): void;
}

/** O que o servidor precisa saber da simulação (SimWorld puro, ou a Match inteira). */
export interface Authority {
  /** Avança UM passo (1/60 s) usando a entrada de cada humano remoto. */
  tick(inputs: Map<string, Input>): void;
  time(): number;
  bodies(): Combatant[];
  kitState(id: string): Record<string, unknown> | undefined;
  /** Entradas valem agora? (padrão: sim) */
  acting?(): boolean;
  /** Estado da partida e eventos para os clientes (a Match fornece; o SimWorld puro dos testes não). */
  netState?(): NetMatch;
  netEvents?(): NetEv[];
  /** Corpos que os clientes precisam ver o kit (efeitos visuais). Padrão: todos os heróis. */
}

export const TICK = 1 / 60;
/** Um snapshot a cada 3 passos = 20/s: leve para o DataChannel e para o Realtime. */
export const SNAP_EVERY = 3;
const REDUNDANCY = 10;
/** Quantos comandos o servidor guarda por jogador antes de descartar os mais velhos (corta atraso acumulado). */
const MAX_QUEUE = 12;

interface Client { id: string; cmds: InputCmd[]; lastSeq: number; last: Input; evAck: number }

/** Servidor autoritativo: roda no host. Aplica as entradas dos clientes, simula e manda os snapshots. */
export class HostSession {
  private clients = new Map<string, Client>();
  private tickN = 0;
  private auth: Authority; private net: Transport;
  constructor(auth: Authority, net: Transport) {
    this.auth = auth; this.net = net;
    net.onMessage((from, msg) => {
      if (!msg || typeof msg !== "object" || (msg as { t?: unknown }).t !== "in") return;
      const m = msg as { cmds?: unknown; evAck?: unknown };
      this.onInput(from, sanitizarCmds(m.cmds), typeof m.evAck === "number" && Number.isFinite(m.evAck) ? m.evAck : undefined);
    });
  }
  addClient(id: string) { if (!this.clients.has(id)) this.clients.set(id, { id, cmds: [], lastSeq: 0, last: emptyInput(), evAck: 0 }); }
  removeClient(id: string) { this.clients.delete(id); }
  private onInput(from: string, cmds: InputCmd[], evAck?: number) {
    const c = this.clients.get(from); if (!c) return;
    if (evAck !== undefined && evAck > c.evAck) c.evAck = evAck;
    for (const m of cmds) {
      if (m.seq <= c.lastSeq || c.cmds.some((x) => x.seq === m.seq)) continue;
      c.cmds.push(m);
    }
    c.cmds.sort((a, b) => a.seq - b.seq);
    if (c.cmds.length > MAX_QUEUE) c.cmds.splice(0, c.cmds.length - MAX_QUEUE);
  }
  /** Chamado 60 vezes por segundo. */
  tick() {
    const inputs = new Map<string, Input>();
    for (const c of this.clients.values()) {
      const next = c.cmds.shift();
      if (next) { c.lastSeq = next.seq; c.last = next.input; }
      // sem comando novo (atraso/perda): repete o último, mas sem "apertou agora" para não disparar duas vezes
      const inp = cloneInput(c.last);
      if (!next) { inp.jumpPressed = false; inp.lmbPressed = false; inp.melee = false; inp.doubleJump = false; inp.pressed = {}; }
      inputs.set(c.id, inp);
    }
    this.auth.tick(inputs);
    this.tickN++;
    if (this.tickN % SNAP_EVERY !== 0) return;
    const now = this.auth.time();
    const bodies = this.auth.bodies().map((b) => bodyOf(b, now, b.hero !== "dummy" || !!b.cls));
    const m = this.auth.netState?.(); const evs = this.auth.netEvents?.();
    const ack: Record<string, number> = {};
    for (const c of this.clients.values()) ack[c.id] = c.lastSeq;
    for (const c of this.clients.values()) {
      const snap: Snapshot = { t: "snap", tick: this.tickN, time: now, act: this.auth.acting?.() ?? true, ack, bodies, m, ev: evs?.filter((e) => e.seq > c.evAck).slice(-60), kit: this.auth.kitState(c.id) };
      this.net.send(c.id, snap);
    }
  }
}

export interface ClientWorldSpec {
  seed?: number;
  obstacles: SimWorld["obstacles"]; terrain: SimWorld["terrain"]; arenaRadius: number; bounds?: SimWorld["bounds"];
}

/**
 * Cliente: prevê o próprio corpo (resposta imediata ao teclado) e mostra os outros ~100 ms no passado.
 * Quando chega um snapshot, volta ao estado do servidor e reaplica os comandos ainda não confirmados.
 */
export class ClientSession {
  readonly buffer = new SnapshotBuffer();
  /** Mundo privado só com o meu corpo: roda o mesmo kit e a mesma física do servidor. */
  readonly pred: SimWorld;
  readonly me: Combatant;
  private pending: InputCmd[] = [];
  private seq = 0;
  private sentAt = new Map<number, number>();
  /** Ping estimado (s): do envio de um comando até o snapshot que o confirma. */
  rtt = 0;
  /** Maior evento recebido (confirmação para o servidor). */
  evAck = 0;
  /** Até o primeiro snapshot não sabemos se o servidor já aceita entradas: não prevê (na partida real começa em falso). */
  private act: boolean;
  /** Diferença (previsto - servidor) que o desenho ainda precisa absorver; some em ~100 ms. */
  private err = { x: 0, y: 0, z: 0 };
  lastCorrection = 0; maxCorrection = 0; snapsApplied = 0;
  /** Quando chegou o último snapshot (relógio local, s). Sem snapshot ainda: 0. */
  private lastSnapAt = 0;
  readonly myId: string; private net: Transport; private hostId: string;
  constructor(myId: string, hero: HeroId, team: Team, kit: HeroKit, spec: ClientWorldSpec, net: Transport, hostId = "host", actFirst = false) {
    this.act = actFirst; this.myId = myId; this.net = net; this.hostId = hostId;
    this.pred = new SimWorld(spec.seed ?? 1);
    this.pred.obstacles = spec.obstacles.map((o) => ({ ...o }));
    this.pred.terrain = spec.terrain; this.pred.arenaRadius = spec.arenaRadius; this.pred.bounds = spec.bounds ?? null;
    this.me = this.pred.add(makeCombatant(myId, hero, team, 1, { x: 0, y: 0, z: 0 }, "player"), kit);
    net.onMessage((_from, msg) => { if (snapshotValido(msg)) this.onSnapshot(msg, this.nowFn()); });
  }
  private nowFn: () => number = () => 0;
  /** O relógio local (segundos) vem de fora: o navegador usa performance.now, os testes usam tempo virtual. */
  setClock(fn: () => number) { this.nowFn = fn; }

  /** Um passo de 1/60 s: guarda o comando, prevê localmente e manda (com os anteriores ainda não confirmados). */
  step(input: Input) {
    const cmd: InputCmd = { seq: ++this.seq, input: cloneInput(input) };
    this.pending.push(cmd); this.sentAt.set(cmd.seq, this.nowFn());
    this.pred.setInput(this.myId, this.act && this.me.alive ? cmd.input : emptyInput());
    this.pred.step();
    this.net.send(this.hostId, { t: "in", from: this.myId, cmds: this.pending.slice(-REDUNDANCY), evAck: this.evAck });
  }

  private onSnapshot(s: Snapshot, arrival: number) {
    if (!this.buffer.push(s, arrival)) return;
    this.lastSnapAt = arrival;
    for (const e of s.ev ?? []) if (e.seq > this.evAck) this.evAck = e.seq;
    const mine = s.bodies.find((b) => b.id === this.myId);
    if (!mine) return;
    const before = { ...this.me.pos };
    const acked = s.ack[this.myId] ?? 0;
    const sent = this.sentAt.get(acked);
    if (sent !== undefined) { const r = Math.max(0, arrival - sent); this.rtt = this.rtt ? this.rtt + (r - this.rtt) * 0.1 : r; }
    for (const k of this.sentAt.keys()) if (k <= acked) this.sentAt.delete(k);
    this.pending = this.pending.filter((c) => c.seq > acked);
    // volta ao estado do servidor e reaplica o que ele ainda não viu
    this.pred.time = s.time;
    applyBody(this.me, mine, s.time);
    this.syncGhosts(s);
    if (s.kit) this.me.kit = JSON.parse(JSON.stringify(s.kit)) as Record<string, unknown>;
    this.act = s.act;
    for (const c of this.pending) { this.pred.setInput(this.myId, this.act && this.me.alive ? c.input : emptyInput()); this.pred.step(); }
    const d = { x: before.x - this.me.pos.x, y: before.y - this.me.pos.y, z: before.z - this.me.pos.z };
    const mag = Math.hypot(d.x, d.y, d.z);
    this.lastCorrection = mag; this.maxCorrection = Math.max(this.maxCorrection, mag); this.snapsApplied++;
    // erro pequeno: o corpo desenhado desliza até o certo; erro grande (teleporte, empurrão forte): vai direto
    if (mag > 2) this.err = { x: 0, y: 0, z: 0 }; else { this.err.x += d.x; this.err.y += d.y; this.err.z += d.z; }
  }

  /** Os outros corpos entram no meu mundo de previsão como "fantasmas" parados: eu esbarro neles como no servidor, mas não os controlo. */
  private syncGhosts(s: Snapshot) {
    const seen = new Set<string>();
    for (const b of s.bodies) {
      if (b.id === this.myId) continue;
      seen.add(b.id);
      let g = this.pred.combatants.find((c) => c.id === b.id);
      if (!g) g = this.pred.add(makeCombatant(b.id, "dummy", b.team as Team, 1, { x: b.x, y: b.y, z: b.z }, "dummy"));
      g.pos = { x: b.x, y: b.y, z: b.z }; g.vel = { x: 0, y: 0, z: 0 }; g.alive = b.alive; g.hp = Math.max(1, b.hp); g.maxHp = Math.max(1, b.maxHp);
    }
    for (const c of [...this.pred.combatants]) if (c.id !== this.myId && !seen.has(c.id)) this.pred.remove(c.id);
  }

  /** Há quantos segundos o servidor não manda nada (0 até o primeiro snapshot). Serve para avisar "sem sinal do anfitrião". */
  silencio(now = this.nowFn()) { return this.lastSnapAt > 0 ? Math.max(0, now - this.lastSnapAt) : 0; }

  /** Espectador: não joga, mas precisa receber snapshots e confirmar os eventos. */
  keepalive() { this.net.send(this.hostId, { t: "in", from: this.myId, cmds: [], evAck: this.evAck }); }

  /** Decaimento do erro visual; chamar com o dt de cada quadro. */
  decay(dt: number) { const k = Math.exp(-dt / 0.08); this.err.x *= k; this.err.y *= k; this.err.z *= k; }
  /** Posição para desenhar o meu corpo: prevista, com a correção suavizada. */
  renderPos() { return { x: this.me.pos.x + this.err.x, y: this.me.pos.y + this.err.y, z: this.me.pos.z + this.err.z }; }
  /** Quantos comandos ainda esperam confirmação (≈ ping em passos de 1/60 s). */
  get inFlight() { return this.pending.length; }
}
