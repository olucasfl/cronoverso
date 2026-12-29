import type { V } from "./math.ts";
import { GRAVITY } from "./constants.ts";
import { emptyTerrain, type Terrain } from "./terrain.ts";
import type { ArenaMapId, GameModeId } from "./types";

export type PedestalKind = "health" | "ult" | "cdr" | "haste" | "supreme" | "supply";
/** Pedestal fixo: todo recurso do mapa nasce aqui, com anel de recarga visível. */
export interface PedestalDef {
  kind: PedestalKind; x: number; y: number; z: number; amount: number;
  /** Segundos de recarga depois de pego. */
  respawn: number;
  /** Fica bloqueado nos primeiros N segundos de cada round. */
  lockFor?: number;
  /** Só abre em eventos (Orbe Supremo): a cada N segundos, com aviso de 5 s. */
  every?: number;
}
export interface Portal { x: number; z: number; label: string }

/** Dados puros de cada arena: onde nascem os times, as orbes, os pilares com colisão e o ponto de Dominação. */
export interface MapLayout {
  id: ArenaMapId; nome: string; resumo: string;
  radius: number;
  spawnsA: V[]; spawnsB: V[]; ffa: V[];
  orbs: { pos: V; kind: "health" | "ult" }[];
  obstacles: { x: number; z: number; r: number; h?: number }[];
  point: { x: number; z: number; r: number };
  terrain: Terrain;
  pedestals: PedestalDef[];
  /** Portais de invasão da Horda (Norte, Sul, Leste, Oeste). */
  portals: Portal[];
  /** Pontos altos para a IA (atiradores, flancos). */
  highSpots: V[];
}

const at = (x: number, z: number): V => ({ x, y: 0, z });
const ring = (n: number, r: number, off = 0): V[] => Array.from({ length: n }, (_, i) => at(Math.cos(off + (i / n) * Math.PI * 2) * r, Math.sin(off + (i / n) * Math.PI * 2) * r));
const side = (z: number, spread = 3): V[] => [at(0, z), at(-spread, z + Math.sign(z) * 1.5), at(spread, z + Math.sign(z) * 1.5)];
const orbSet = (R: number): MapLayout["orbs"] => [
  { pos: at(-R * 0.62, 0), kind: "health" }, { pos: at(R * 0.62, 0), kind: "health" },
  { pos: at(0, R * 0.55), kind: "ult" }, { pos: at(0, -R * 0.55), kind: "ult" },
];

export const MAPS: Record<ArenaMapId, MapLayout> = {
  bifrost: {
    id: "bifrost", nome: "Ponte Bifrost", resumo: "Plataforma cósmica com pilares dourados sob a árvore Yggdrasil.", radius: 26,
    spawnsA: side(18), spawnsB: side(-18), ffa: ring(5, 17, 0.3),
    orbs: orbSet(26),
    obstacles: [at(-8, 4), at(8, -4), at(-8, -8), at(8, 8), at(0, 0)].map((p) => ({ x: p.x, z: p.z, r: 1.1 })),
    point: { x: 0, z: 0, r: 8 },
    terrain: emptyTerrain(), pedestals: [], portals: [], highSpots: [],
  },
  heliporto: {
    id: "heliporto", nome: "Heliporto da Torre", resumo: "Terraço de arranha-céu com heliponto central e muretas de cobertura.", radius: 22,
    spawnsA: side(15), spawnsB: side(-15), ffa: ring(5, 14, 0),
    orbs: orbSet(22),
    obstacles: [at(-6, 0), at(6, 0), at(0, 8), at(0, -8)].map((p) => ({ x: p.x, z: p.z, r: 1.4 })),
    point: { x: 0, z: 0, r: 8 },
    terrain: emptyTerrain(), pedestals: [], portals: [], highSpots: [],
  },
  neon: {
    id: "neon", nome: "Cruzamento Neon", resumo: "Tóquio 2099: cerejeiras, neon ciano e piso molhado à noite.", radius: 26,
    spawnsA: side(18), spawnsB: side(-18), ffa: ring(5, 17, 1),
    orbs: orbSet(26),
    obstacles: [at(-10, 6), at(10, 6), at(-10, -6), at(10, -6), at(0, 11), at(0, -11)].map((p) => ({ x: p.x, z: p.z, r: 1.3 })),
    point: { x: 0, z: 0, r: 8 },
    terrain: emptyTerrain(), pedestals: [], portals: [], highSpots: [],
  },
  santuario: {
    id: "santuario", nome: "Santuário Costeiro", resumo: "Pedra clara, marcações táticas azuis, arcos brancos e céu aberto.", radius: 28,
    spawnsA: side(20), spawnsB: side(-20), ffa: ring(5, 18, 0.6),
    orbs: orbSet(28),
    obstacles: [at(-9, 0), at(9, 0), at(0, 9), at(0, -9)].map((p) => ({ x: p.x, z: p.z, r: 1.2 })),
    point: { x: 0, z: 0, r: 8 },
    terrain: emptyTerrain(), pedestals: [], portals: [], highSpots: [],
  },
  simulacao: {
    id: "simulacao", nome: "Sala de Simulação", resumo: "Piso azul-ardósia com marcas de distância e bonecos de treino.", radius: 24,
    spawnsA: side(14), spawnsB: side(-14), ffa: ring(5, 14, 0),
    orbs: orbSet(24),
    obstacles: [],
    point: { x: 0, z: 0, r: 8 },
    terrain: emptyTerrain(), pedestals: [], portals: [], highSpots: [],
  },
};

for (const m of Object.values(MAPS)) { m.terrain = emptyTerrain(); m.pedestals = []; m.portals = []; m.highSpots = []; }

export const MAP_ORDER: ArenaMapId[] = ["bifrost", "heliporto", "neon", "santuario", "simulacao"];

export const DEFAULT_MAP: Record<GameModeId, ArenaMapId> = {
  treino: "simulacao", duelo: "santuario", arena2v2: "heliporto", dominacao: "neon", caos: "bifrost", horda: "santuario",
};


// ---------- estruturas por modo (o tema só pinta; a geometria é do modo) ----------
const mirror = <T extends { x: number; z: number }>(a: T[], fx: number, fz: number, f: (o: T) => T = (o) => o): T[] => a.map((o) => f({ ...o, x: o.x * fx, z: o.z * fz }));
const box = (x: number, z: number, hx: number, hz: number, top: number, y0 = 0) => ({ x, z, hx, hz, y0, top });
const PLAT_Y0 = 2.8, PLAT_TOP = 3.2, WALL = 1.35;

/** Velocidade de lançamento de um jump-pad até o centro de uma laje à altura `top`. */
function padTo(px: number, pz: number, tx: number, tz: number, top: number): { vy: number; vx: number; vz: number } {
  const vy = Math.sqrt(2 * GRAVITY * (top + 1.6));
  const t = (vy + Math.sqrt(vy * vy - 2 * GRAVITY * top)) / GRAVITY;
  return { vy, vx: (tx - px) / t, vz: (tz - pz) / t };
}

/** Duelo 1v1 e Arena 2v2: 66 m de diâmetro, pilares, duas lajes altas com rampas e muretas laterais. */
function duelStructure(mode: "duelo" | "arena2v2"): Partial<MapLayout> {
  const R = 33;
  const slabs = [-23, 23].map((x) => box(x, 0, 4, 11, PLAT_TOP, PLAT_Y0));
  const ramps: Terrain["ramps"] = [];
  for (const x of [-23, 23]) {
    ramps.push({ x, z: 15.5, hx: 3.2, hz: 4.5, axis: "z", dir: -1, top: PLAT_TOP });
    ramps.push({ x, z: -15.5, hx: 3.2, hz: 4.5, axis: "z", dir: 1, top: PLAT_TOP });
  }
  const walls = [
    ...[-17, 17].map((x) => box(x, 0, 0.5, 5, WALL)),
    ...[[-8, 22], [8, -22], [8, 22], [-8, -22]].map(([x, z]) => box(x, z, 4, 0.5, WALL)),
    box(0, 5, 2.5, 0.5, WALL), box(0, -5, 2.5, 0.5, WALL),
  ];
  const pil = [[-10, 14], [10, 14], [-10, -14], [10, -14]].map(([x, z]) => ({ x, z, r: 1.4, h: 5 }));
  const pedestals: PedestalDef[] = mode === "duelo"
    ? [
      { kind: "health", x: -22, y: 0, z: 6, amount: 100, respawn: 20, lockFor: 15 },
      { kind: "health", x: 22, y: 0, z: -6, amount: 100, respawn: 20, lockFor: 15 },
      { kind: "ult", x: -23, y: PLAT_TOP, z: 0, amount: 25, respawn: 30, lockFor: 15 },
    ]
    : [
      { kind: "health", x: -22, y: 0, z: 6, amount: 100, respawn: 18 },
      { kind: "health", x: 22, y: 0, z: -6, amount: 100, respawn: 18 },
      { kind: "cdr", x: -24, y: 0, z: -9, amount: 3, respawn: 18 },
      { kind: "cdr", x: 24, y: 0, z: 9, amount: 3, respawn: 18 },
    ];
  return {
    radius: R, spawnsA: side(27), spawnsB: side(-27), ffa: ring(5, 20, 0.3), obstacles: pil,
    terrain: { boxes: [...slabs, ...walls], ramps, pads: [] }, pedestals,
    highSpots: [at(-23, 0), at(23, 0)].map((p) => ({ ...p, y: PLAT_TOP })),
  };
}

/** Dominação: 110 m, 3 rotas (avenida central, galeria coberta à esquerda, ponte elevada à direita). */
function dominationStructure(): Partial<MapLayout> {
  const R = 55;
  const cover = [[-5, 22], [5, -22], [5, 22], [-5, -22], [0, 31], [0, -31], [-6, 37], [6, -37], [6, 37], [-6, -37]].map(([x, z]) => box(x, z, 2.8, 0.6, WALL));
  const gallery = [
    box(-42, 0, 0.7, 20, 3.4), box(-25, 15, 0.7, 5, 3.4), box(-25, -15, 0.7, 5, 3.4),
    box(-33.5, 0, 8.5, 20, 3.8, 3.4), // teto parcial
  ];
  const bridge = [box(32, 0, 6, 26, PLAT_TOP, PLAT_Y0)];
  const ramps: Terrain["ramps"] = [
    { x: 32, z: 31, hx: 3.5, hz: 5, axis: "z", dir: -1, top: PLAT_TOP },
    { x: 32, z: -31, hx: 3.5, hz: 5, axis: "z", dir: 1, top: PLAT_TOP },
  ];
  const pil = [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]].map(([x, z]) => ({ x, z, r: 1.2, h: 5 }));
  return {
    radius: R, spawnsA: side(47, 5), spawnsB: side(-47, 5), ffa: ring(5, 30, 0.2), obstacles: pil,
    point: { x: 0, z: 0, r: 8 },
    terrain: { boxes: [...cover, ...gallery, ...bridge], ramps, pads: [] },
    pedestals: [
      { kind: "health", x: -33, y: 0, z: 10, amount: 100, respawn: 18 }, { kind: "health", x: -33, y: 0, z: -10, amount: 100, respawn: 18 },
      { kind: "health", x: 32, y: 0, z: 12, amount: 100, respawn: 18 }, { kind: "health", x: 32, y: 0, z: -12, amount: 100, respawn: 18 },
      { kind: "supreme", x: 32, y: PLAT_TOP, z: 0, amount: 35, respawn: 45, every: 45 },
    ],
    highSpots: [at(32, 12), at(32, -12), at(32, 0)].map((p) => ({ ...p, y: PLAT_TOP })),
  };
}

/** Caos: 85 m, 4 jump-pads nos cantos levam a decks de 6 m ligados por passarelas cruzadas. */
function chaosStructure(): Partial<MapLayout> {
  const R = 42.5, TOP = 6, Y0 = 5.6;
  const decks = [[15, 15], [-15, 15], [-15, -15], [15, -15]];
  const boxes = [
    ...decks.map(([x, z]) => box(x, z, 5, 5, TOP, Y0)),
    box(0, 15, 10, 1.8, TOP, Y0), box(0, -15, 10, 1.8, TOP, Y0), box(15, 0, 1.8, 10, TOP, Y0), box(-15, 0, 1.8, 10, TOP, Y0),
    ...[[6, 0], [-6, 0], [0, 6], [0, -6]].map(([x, z]) => box(x, z, 1.8, 1.8, WALL)),
    ...[[28, 4], [-28, -4], [4, -28], [-4, 28]].map(([x, z]) => box(x, z, 0.6, 4, WALL)),
  ];
  const pads = [[26, 26], [-26, 26], [-26, -26], [26, -26]].map(([x, z]) => ({ x, z, r: 1.8, ...padTo(x, z, x * 0.58, z * 0.58, TOP) }));
  return {
    radius: R, spawnsA: ring(4, 32, 0.4), spawnsB: ring(4, 32, 0.4), ffa: ring(5, 32, 0.3),
    obstacles: [[-9, 9], [9, 9], [-9, -9], [9, -9]].map(([x, z]) => ({ x, z, r: 1.3, h: 5 })),
    terrain: { boxes, ramps: [], pads },
    pedestals: [
      { kind: "health", x: -33, y: 0, z: 0, amount: 80, respawn: 16 }, { kind: "health", x: 33, y: 0, z: 0, amount: 80, respawn: 16 },
      { kind: "health", x: -15, y: TOP, z: 15, amount: 80, respawn: 16 },
      { kind: "haste", x: 15, y: TOP, z: -15, amount: 20, respawn: 24 }, { kind: "haste", x: -15, y: TOP, z: -15, amount: 20, respawn: 24 },
      { kind: "ult", x: 15, y: TOP, z: 15, amount: 30, respawn: 30 },
    ],
    highSpots: decks.map(([x, z]) => ({ x, y: TOP, z })),
  };
}

/** Horda: 90 m, 4 portais (N/S/L/O), muralhas, rampas e lajes nos cantos para os atiradores. */
function hordeStructure(): Partial<MapLayout> {
  const R = 45;
  const slabs = [[24, 24], [-24, 24], [24, -24], [-24, -24]].map(([x, z]) => box(x, z, 5, 5, PLAT_TOP, PLAT_Y0));
  const ramps: Terrain["ramps"] = [[24, 24], [-24, 24], [24, -24], [-24, -24]].map(([x, z]) => ({ x: x * 0.6, z, hx: 4.5, hz: 3.2, axis: "x" as const, dir: (x > 0 ? 1 : -1) as 1 | -1, top: PLAT_TOP }));
  // a rampa fica entre o centro e a laje: x = ±14.4 com 9 m de comprimento termina em ±(14.4+4.5)=18.9 ≈ borda da laje (±19)
  const walls = [
    ...[-8, 8].flatMap((x) => [box(x, 24, 0.6, 9, 2.2), box(x, -24, 0.6, 9, 2.2)]),
    ...[-8, 8].flatMap((z) => [box(24, z, 9, 0.6, 2.2), box(-24, z, 9, 0.6, 2.2)]),
    ...[[0, 13], [0, -13], [13, 0], [-13, 0]].map(([x, z]) => box(x, z, 2.2, 0.6, WALL)),
  ];
  return {
    radius: R, spawnsA: [at(0, 0), at(-3, 2.5), at(3, 2.5), at(0, 5)], spawnsB: ring(4, 40, 0), ffa: ring(5, 30, 0),
    obstacles: [[-5, -5], [5, -5], [-5, 5], [5, 5]].map(([x, z]) => ({ x, z, r: 1.2, h: 5 })),
    terrain: { boxes: [...slabs, ...walls], ramps, pads: [] },
    portals: [{ x: 0, z: -41, label: "N" }, { x: 0, z: 41, label: "S" }, { x: 41, z: 0, label: "L" }, { x: -41, z: 0, label: "O" }],
    pedestals: [[-8, -8], [8, -8], [-8, 8], [8, 8]].map(([x, z]) => ({ kind: "supply" as const, x, y: 0, z, amount: 100, respawn: Infinity })),
    highSpots: slabs.map((b) => ({ x: b.x, y: PLAT_TOP, z: b.z })),
  };
}

/** Layout final de uma partida: o tema escolhido pinta, o modo define a geometria. */
export function layoutFor(mode: GameModeId, theme: ArenaMapId): MapLayout {
  const base = MAPS[theme];
  const s = mode === "duelo" || mode === "arena2v2" ? duelStructure(mode) : mode === "dominacao" ? dominationStructure() : mode === "caos" ? chaosStructure() : mode === "horda" ? hordeStructure() : null;
  if (!s) return { ...base, pedestals: [], orbs: [] };
  return { ...base, ...s, orbs: [] } as MapLayout;
}
