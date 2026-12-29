import type { V } from "./math.ts";

/** Objetivo de uma onda da Horda. Ondas de chefe e a onda 1 não têm. */
export type ObjKind = "fountain" | "generators" | "tower";
export interface ObjNode { x: number; z: number; r: number; pct: number }
export interface Objective {
  kind: ObjKind; title: string; detail: string;
  nodes: ObjNode[];
  hp: number; maxHp: number;        // chafariz e torre
  done: boolean; failed: boolean;
  towerId: string | null;
}
export interface ObjSnap { kind: ObjKind; title: string; detail: string; pct: number; nodes: { x: number; z: number; r: number; pct: number }[]; failed: boolean }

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
  if (o.kind === "generators") return o.nodes.reduce((s, n) => s + n.pct, 0) / o.nodes.length;
  return o.maxHp > 0 ? Math.max(0, o.hp / o.maxHp) : 0;
}
export function objectiveSnap(o: Objective): ObjSnap {
  return { kind: o.kind, title: o.title, detail: o.detail, pct: objectivePct(o), nodes: o.nodes.map((n) => ({ x: n.x, z: n.z, r: n.r, pct: n.pct })), failed: o.failed };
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
