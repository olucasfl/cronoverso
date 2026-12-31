import type { Combatant, Input } from "../../core/kit.ts";
import { jsonSafe, type NetEv, type NetMatch } from "../../core/netstate.ts";

/** Pacotes da partida online. Só dados simples (JSON), para valer igual no DataChannel e no Realtime. */

/** Um comando = a entrada de UM passo de simulação (60 Hz), numerado pelo cliente. */
export interface InputCmd { seq: number; input: Input }
/** Cada pacote repete os últimos comandos ainda sem confirmação: uma perda isolada não custa nada. */
export interface InputPacket { t: "in"; from: string; cmds: InputCmd[]; /** Último evento (número de sequência) que este cliente já recebeu. */ evAck?: number }

export interface BodyState {
  id: string; hero: string; team: string; ctrl: string; cls?: string; boss?: boolean; elite?: boolean; scale?: number; /** Estado do kit (efeitos visuais dos outros jogadores leem daqui). */ k?: unknown; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number;
  hp: number; maxHp: number; alive: boolean; grounded: boolean; ult: number;
  cd: Record<string, number>;
  /** nome -> [segundos restantes, valor] */
  st: Record<string, [number, number] | [number, number, number]>;
}
export interface Snapshot {
  t: "snap"; tick: number; time: number;
  /** Falso na contagem inicial, entre rounds e depois do fim: o servidor ignora as entradas, então o cliente não prevê movimento. */
  act: boolean;
  /** Último comando de cada jogador que o servidor já aplicou. */
  ack: Record<string, number>;
  bodies: BodyState[];
  /** Estado da partida (placar, fase, pedestais...). */
  m?: NetMatch;
  /** Eventos novos desde o último que o destinatário confirmou. */
  ev?: NetEv[];
  /** Estado privado do kit do DESTINATÁRIO (necessário para prever habilidades com estado). */
  kit?: Record<string, unknown>;
}
export type NetMsg = InputPacket | Snapshot;

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function bodyOf(c: Combatant, now: number, withKit = false): BodyState {
  const st: BodyState["st"] = {};
  for (const [k, s] of Object.entries(c.status)) if (s.until > now) st[k] = s.decay ? [r3(s.until - now), r3(s.value), r3(s.decay)] : [r3(s.until - now), r3(s.value)];
  const cd: Record<string, number> = {};
  for (const [k, n] of Object.entries(c.cd)) cd[k] = r3(n);
  return { id: c.id, hero: c.hero, team: c.team, ctrl: c.ctrl, cls: c.cls, boss: c.boss, elite: c.elite, scale: c.scale, k: withKit ? jsonSafe(c.kit) : undefined, x: r3(c.pos.x), y: r3(c.pos.y), z: r3(c.pos.z), vx: r3(c.vel.x), vy: r3(c.vel.y), vz: r3(c.vel.z), yaw: r3(c.yaw), hp: Math.round(c.hp * 10) / 10, maxHp: c.maxHp, alive: c.alive, grounded: c.grounded, ult: r3(c.ult), cd, st };
}

/** Copia o estado de um corpo da rede para um Combatant (o que vem do servidor manda). */
export function applyBody(c: Combatant, b: BodyState, now: number) {
  c.pos = { x: b.x, y: b.y, z: b.z }; c.vel = { x: b.vx, y: b.vy, z: b.vz }; c.yaw = b.yaw;
  c.hp = b.hp; c.maxHp = b.maxHp; c.alive = b.alive; c.grounded = b.grounded; c.ult = b.ult;
  c.cd = { ...c.cd, ...b.cd } as Combatant["cd"];
  c.status = {};
  for (const [k, [left, value, decay]] of Object.entries(b.st) as [string, number[]][]) c.status[k] = decay ? { until: now + left, value, decay } : { until: now + left, value };
}

const CHAVES = ["Q", "E", "SHIFT", "V", "R", "RMB"] as const;
const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/**
 * Tudo o que chega pela rede é suspeito: um cliente adulterado (ou só com bug) pode mandar vetor gigante, NaN ou campos faltando.
 * Aqui a entrada vira uma entrada válida: movimento com no máximo comprimento 1, mira unitária e só os botões conhecidos.
 */
export function sanitizarInput(raw: unknown): Input {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const mv = (o.move && typeof o.move === "object" ? o.move : {}) as Record<string, unknown>;
  let mx = fin(mv.x) ? mv.x : 0, mz = fin(mv.z) ? mv.z : 0;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  const am = (o.aim && typeof o.aim === "object" ? o.aim : {}) as Record<string, unknown>;
  let ax = fin(am.x) ? am.x : 0, ay = fin(am.y) ? am.y : 0, az = fin(am.z) ? am.z : 0;
  const al = Math.hypot(ax, ay, az);
  if (al < 1e-6) { ax = 0; ay = 0; az = -1; } else { ax /= al; ay /= al; az /= al; }
  const marcas = (x: unknown) => {
    const out: Partial<Record<(typeof CHAVES)[number], boolean>> = {};
    if (x && typeof x === "object") for (const k of CHAVES) if ((x as Record<string, unknown>)[k] === true) out[k] = true;
    return out;
  };
  return {
    move: { x: mx, z: mz }, aim: { x: ax, y: ay, z: az },
    jump: o.jump === true, jumpPressed: o.jumpPressed === true, doubleJump: o.doubleJump === true,
    lmb: o.lmb === true, lmbPressed: o.lmbPressed === true, melee: o.melee === true, pressed: marcas(o.pressed), held: marcas(o.held),
    emote: fin(o.emote) && Number.isInteger(o.emote) && o.emote >= 0 && o.emote <= 16 ? o.emote : 0,
    emoteN: fin(o.emoteN) && Number.isInteger(o.emoteN) && o.emoteN >= 0 && o.emoteN < 1e9 ? o.emoteN : 0,
  };
}

/** Lista de comandos que veio da rede: descarta o que não for comando e limita o tamanho do pacote. */
export function sanitizarCmds(raw: unknown): InputCmd[] {
  if (!Array.isArray(raw)) return [];
  const out: InputCmd[] = [];
  for (const c of raw.slice(-30)) {
    if (!c || typeof c !== "object") continue;
    const seq = (c as { seq?: unknown }).seq;
    if (!fin(seq) || !Number.isInteger(seq) || seq <= 0) continue;
    out.push({ seq, input: sanitizarInput((c as { input?: unknown }).input) });
  }
  return out;
}

/** Um snapshot só entra no cliente se tiver o mínimo que o código assume. */
export function snapshotValido(m: unknown): m is Snapshot {
  const s = m as Partial<Snapshot> | null;
  return !!s && typeof s === "object" && s.t === "snap" && fin(s.time) && fin(s.tick) && Array.isArray(s.bodies) && !!s.ack && typeof s.ack === "object";
}

export const cloneInput = (i: Input): Input => ({ ...i, move: { ...i.move }, aim: { ...i.aim }, pressed: { ...i.pressed }, held: { ...i.held } });
