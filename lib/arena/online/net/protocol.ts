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
  st: Record<string, [number, number]>;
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
  for (const [k, s] of Object.entries(c.status)) if (s.until > now) st[k] = [r3(s.until - now), r3(s.value)];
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
  for (const [k, [left, value]] of Object.entries(b.st)) c.status[k] = { until: now + left, value };
}

export const cloneInput = (i: Input): Input => ({ ...i, move: { ...i.move }, aim: { ...i.aim }, pressed: { ...i.pressed }, held: { ...i.held } });
