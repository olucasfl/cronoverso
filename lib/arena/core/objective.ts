import type { V } from "./math.ts";
import { partyScale, wavePlan, planTotal } from "./horde.ts";

/** Objetivo de uma onda da Horda. Ondas de chefe e a onda 1 não têm. */
export type ObjKind = "fountain" | "generators" | "tower" | "purge";
export interface ObjNode { x: number; z: number; r: number; pct: number }
export interface Objective {
  kind: ObjKind; title: string; detail: string;
  nodes: ObjNode[];
  hp: number; maxHp: number;        // chafariz e torre
  done: boolean; failed: boolean;
  towerId: string | null;
  /** Missões da Horda: ondas em que vale (início e fim, inclusive), número de ordem e, na caçada, quantos faltam abater. */
  idx?: number; startWave?: number; endWave?: number; count?: number; target?: number;
}
export interface ObjSnap {
  kind: ObjKind; title: string; detail: string; pct: number; nodes: { x: number; z: number; r: number; pct: number }[]; failed: boolean;
  idx?: number; startWave?: number; endWave?: number; count?: number; target?: number;
  /** Rodadas que ainda restam (contando a atual) e o total da missão. */
  roundsLeft?: number; rounds?: number;
}

export const FOUNTAIN = { x: 0, z: 0, r: 3.6 };
/** Pares de distritos opostos: dois geradores sempre longe um do outro. */
export const GEN_SPOTS: { x: number; z: number }[] = [{ x: 30, z: -18 }, { x: -30, z: 18 }, { x: 18, z: 30 }, { x: -18, z: -30 }];
export const TOWER_SPOTS: { x: number; z: number }[] = [{ x: 0, z: -27 }, { x: 0, z: 27 }, { x: 27, z: 0 }, { x: -27, z: 0 }];
export const GEN = { r: 3.4, seconds: 7, decay: 0.5 };
/** Vida do chafariz drenada por segundo por inimigo encostado nele. */
export const FOUNTAIN_DRAIN: Record<string, number> = { scout: 14, leaper: 22, tank: 32 };

/** Qual objetivo cada onda sorteia: nada na 1 nem nas de chefe; depois chafariz, geradores e torre em rodízio. */
export function objectiveKindFor(wave: number): ObjKind | null {
  if (wave <= 1 || wave % 5 === 0) return null;
  return (["fountain", "generators", "tower"] as const)[(wave - 2) % 3];
}

export function makeObjective(wave: number, rng: () => number, partyN: number, hpScale: number): Objective | null {
  const kind = objectiveKindFor(wave);
  if (!kind) return null;
  const base = { done: false, failed: false, towerId: null as string | null };
  if (kind === "fountain") {
    const maxHp = Math.round(700 * (0.8 + 0.2 * partyN));
    return { ...base, kind, title: "Defenda o chafariz", detail: "Inimigos no chafariz o destroem", nodes: [{ ...FOUNTAIN, pct: 1 }], hp: maxHp, maxHp };
  }
  if (kind === "generators") {
    const i = Math.floor(rng() * 2);
    const nodes = [GEN_SPOTS[i], GEN_SPOTS[i + 2]].map((p) => ({ x: p.x, z: p.z, r: GEN.r, pct: 0 }));
    return { ...base, kind, title: "Ative os 2 geradores", detail: "Fique em cima de cada um", nodes, hp: 0, maxHp: 0 };
  }
  const t = TOWER_SPOTS[Math.floor(rng() * TOWER_SPOTS.length)];
  const maxHp = Math.round(1100 * hpScale * (0.8 + 0.25 * partyN));
  return { ...base, kind, title: "Derrube a torre sombria", detail: "Ela atira de longe", nodes: [{ x: t.x, z: t.z, r: 2, pct: 1 }], hp: maxHp, maxHp };
}

export function objectivePct(o: Objective): number {
  if (o.kind === "purge") return o.target ? Math.min(1, (o.count ?? 0) / o.target) : 0;
  if (o.kind === "generators") return o.nodes.reduce((s, n) => s + n.pct, 0) / o.nodes.length;
  return o.maxHp > 0 ? Math.max(0, o.hp / o.maxHp) : 0;
}
export function objectiveSnap(o: Objective): ObjSnap {
  return { kind: o.kind, title: o.title, detail: o.detail, pct: objectivePct(o), nodes: o.nodes.map((n) => ({ x: n.x, z: n.z, r: n.r, pct: n.pct })), failed: o.failed, idx: o.idx, startWave: o.startWave, endWave: o.endWave, count: o.count, target: o.target };
}

/** Avança os geradores: aliados vivos em cima enchem a barra; inimigos em cima travam e a esvaziam. Devolve true quando os dois completam. */
export function tickGenerators(o: Objective, allies: V[], foes: V[], dt: number): boolean {
  for (const n of o.nodes) {
    if (n.pct >= 1) continue;
    const near = (p: V, extra = 0) => Math.hypot(p.x - n.x, p.z - n.z) <= n.r + extra;
    const a = allies.filter((p) => near(p)).length, f = foes.filter((p) => near(p, 1)).length;
    if (f > 0) n.pct = Math.max(0, n.pct - (GEN.decay / GEN.seconds) * dt);
    else if (a > 0) n.pct = Math.min(1, n.pct + ((1 + 0.5 * (Math.min(a, 3) - 1)) / GEN.seconds) * dt);
  }
  return o.nodes.every((n) => n.pct >= 1);
}
/** Chafariz: dano por segundo dos inimigos encostados (por classe). */
export function fountainDrain(foes: { cls?: string; pos: V }[], dt: number): number {
  let d = 0;
  for (const f of foes) if (f.cls && FOUNTAIN_DRAIN[f.cls] && Math.hypot(f.pos.x - FOUNTAIN.x, f.pos.z - FOUNTAIN.z) <= FOUNTAIN.r + 0.8) d += FOUNTAIN_DRAIN[f.cls];
  return d * dt;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Missões com prazo (Horda): cumpriu, ganha a recompensa; estourou o prazo, a partida acaba
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * Calendário das missões. Ciclos de 5 ondas, a 5ª é do chefe e não tem missão:
 *  ciclo par   (ondas 1-5, 11-15...): missão de 3 rodadas na onda 1 e missão de 1 rodada na onda 4;
 *  ciclo ímpar (ondas 6-10, 16-20...): duas missões de 2 rodadas, nas ondas 6 e 8.
 */
export function missionStartingAt(wave: number): { start: number; rounds: number } | null {
  if (wave < 1 || wave % 5 === 0) return null;
  const cycle = Math.floor((wave - 1) / 5), pos = (wave - 1) % 5;
  if (cycle % 2 === 0) { if (pos === 0) return { start: wave, rounds: 3 }; if (pos === 3) return { start: wave, rounds: 1 }; }
  else { if (pos === 0) return { start: wave, rounds: 2 }; if (pos === 2) return { start: wave, rounds: 2 }; }
  return null;
}
/** Os tipos giram: geradores, caçada, torre. */
export const missionKindFor = (n: number): "generators" | "purge" | "tower" => (["generators", "purge", "tower"] as const)[((n % 3) + 3) % 3];

export function makeMission(slot: { start: number; rounds: number }, n: number, rng: () => number, partyN: number, hpScale: number): Objective {
  const kind = missionKindFor(n), endWave = slot.start + slot.rounds - 1;
  const base = { done: false, failed: false, towerId: null as string | null, idx: n, startWave: slot.start, endWave };
  if (kind === "generators") {
    const count = n >= 3 ? 3 : 2, i0 = Math.floor(rng() * GEN_SPOTS.length);
    const nodes = Array.from({ length: count }, (_, k) => GEN_SPOTS[(i0 + k * (GEN_SPOTS.length > 3 ? 1 : 2)) % GEN_SPOTS.length]).map((p) => ({ x: p.x, z: p.z, r: GEN.r, pct: 0 }));
    return { ...base, kind, title: `Ative os ${count} geradores`, detail: "Fique em cima de cada um até encher", nodes, hp: 0, maxHp: 0 };
  }
  if (kind === "purge") {
    const party = partyScale(Math.max(1, Math.round(partyN)), 0);
    let total = 0; for (let w = slot.start; w <= endWave; w++) total += planTotal(wavePlan(w, party));
    const target = Math.max(5, Math.round(total * 0.7));
    return { ...base, kind, title: `Abata ${target} inimigos`, detail: "Só contam inimigos comuns", nodes: [], hp: 0, maxHp: 0, count: 0, target };
  }
  const t = TOWER_SPOTS[Math.floor(rng() * TOWER_SPOTS.length)];
  const maxHp = Math.round(1100 * hpScale * (0.8 + 0.25 * partyN) * (0.55 + 0.25 * slot.rounds));
  return { ...base, kind, title: "Derrube a torre sombria", detail: "Ela atira de longe: use as coberturas", nodes: [{ x: t.x, z: t.z, r: 2, pct: 1 }], hp: maxHp, maxHp };
}
