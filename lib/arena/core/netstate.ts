import type { KillEntry, Phase, Banner } from "./match.ts";

/** Estado da partida que o servidor manda aos clientes (além dos corpos). Tempos são do relógio do servidor. */
export interface NetOrb { x: number; y: number; z: number; kind: string; amount: number; respawn: number; readyAt: number | null; active: boolean; lockFor: number; every?: number; total: number; warned: boolean }
export interface NetMatch {
  ph: Phase; pt: number; sc: [number, number]; rd: number; wv: number; rt: number; ot: boolean; zr: number | null; ld: string | null;
  hs: { phase: "break" | "wave"; timer: number }; res: string; t0: number;
  ob: NetOrb[];
  bc: { id: number; victim: string; team: string; x: number; z: number; expires: number; progress: number }[];
  kl: KillEntry[];
  ctl: { team: string | null; capTeam: string | null; cap: number; contested: boolean; pctA: number; pctB: number }; dom: boolean; tie: boolean;
  rsp: Record<string, number>;
  /** kills, deaths, damage, blocked, heal, tentativas, acertos */
  st: Record<string, [number, number, number, number, number, number, number]>;
  ws: string[];
  /** objetivo da onda da Horda */
  ob2?: import("./objective.ts").Objective | null;
}
export interface NetEv { seq: number; k: string; o: string; t: number; d: Record<string, unknown> }

export const isCombatant = (x: unknown): x is { id: string; pos: unknown; ctrl: string } => !!x && typeof x === "object" && "ctrl" in x && "pos" in x && "id" in x;

/** Copia só dados simples: combatentes viram {__c: id}, Set/Map viram listas/objetos, funções somem. */
export function jsonSafe(x: unknown, depth = 0): unknown {
  if (x === null || typeof x === "number" || typeof x === "boolean" || typeof x === "string") return typeof x === "number" && !Number.isFinite(x) ? null : x;
  if (x === undefined || typeof x === "function" || typeof x === "symbol" || depth > 5) return undefined;
  if (isCombatant(x)) return { __c: x.id };
  if (x instanceof Set) return [...x].map((e) => jsonSafe(e, depth + 1));
  if (x instanceof Map) return Object.fromEntries([...x].map(([k, v]) => [String(k), jsonSafe(v, depth + 1)]));
  if (Array.isArray(x)) return x.map((e) => jsonSafe(e, depth + 1) ?? null);
  if (typeof x === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) { const s = jsonSafe(v, depth + 1); if (s !== undefined) out[k] = s; }
    return out;
  }
  return undefined;
}
/** Inverso de jsonSafe para combatentes: {__c: id} volta a apontar para o corpo daquele id. */
export function revive(x: unknown, byId: (id: string) => unknown, depth = 0): unknown {
  if (!x || typeof x !== "object" || depth > 6) return x;
  if (Array.isArray(x)) return x.map((e) => revive(e, byId, depth + 1));
  const o = x as Record<string, unknown>;
  if (typeof o.__c === "string") return byId(o.__c);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) out[k] = revive(v, byId, depth + 1);
  return out;
}
export type { Banner };
