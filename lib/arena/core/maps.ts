import type { V } from "./math.ts";
import { GRAVITY } from "./constants.ts";
import { emptyTerrain, type Terrain } from "./terrain.ts";
import { cellX, cellZ, frontages, makePlan, rect, rot180, solidRects, type Rect } from "./plan.ts";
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
/** Identidade de cada portão da Horda: nome, cor e o tipo de inimigo que mais sai dele. */
export const PORTAL_INFO: Record<string, { nome: string; cor: string; prefere: string }> = {
  N: { nome: "Portão Norte", cor: "#ff5a3c", prefere: "scout" },
  S: { nome: "Portão Sul", cor: "#ffc21a", prefere: "tank" },
  L: { nome: "Portão Leste", cor: "#2fc4ff", prefere: "sniper" },
  O: { nome: "Portão Oeste", cor: "#b36bff", prefere: "leaper" },
};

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
  /** Cenário próprio (substitui o visual do tema): a Praça Velha da Horda. */
  /** Planta sinuosa (ruas e salas, sem linha reta entre as bases): os bots seguem caminhos de verdade. */
  winding?: boolean;
  scenery?: "praca" | "ilha" | "cidade";
  /** Enfeites sem colisão (árvores, postes). */
  decor?: { kind: "tree" | "lamp" | "sign" | "light"; x: number; z: number; /** Só placa: altura, direção da face (rad) e texto. */ y?: number; ry?: number; label?: string; w?: number }[];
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
  // Cruzamento Neon, cidade à noite, em planta alongada (norte-sul). As bases ficam nas pontas e só se enxergam depois de
  // três rotas diferentes: a Rota Oeste (viela longa com chicanes), o Salão (prédio com pilar, mezanino e telhado) e o Mercado
  // (praça coberta pela metade). As três desembocam na praça da zona, com uma ponte elevada por cima. A metade de baixo é a de
  // cima girada em 180 graus: os dois times têm exatamente as mesmas rotas.
  const cols = 18, rows = 34, cell = 4, R = 76;
  const top: Rect[] = [
    rect(6, 1, 11, 4),                                              // base
    rect(4, 2, 5, 3), rect(2, 2, 3, 3), rect(2, 4, 3, 9), rect(2, 8, 5, 9), rect(4, 10, 5, 13), // rota oeste (sai pela esquerda da base)
    rect(7, 5, 8, 6), rect(7, 7, 10, 10), rect(6, 8, 6, 8), // saída sul da base -> salão (só sai pelas portas oeste e leste); porta oeste do salão
    rect(12, 2, 15, 3), rect(14, 4, 15, 8), rect(12, 8, 16, 11), rect(11, 8, 11, 9), rect(12, 12, 13, 13), // rota leste: mercado
    rect(4, 14, 13, 16),                                            // praça
  ];
  const plugsTop: Rect[] = [rect(2, 6, 2, 7), rect(3, 5, 3, 5), rect(7, 8, 8, 9), rect(13, 9, 13, 9), rect(15, 10, 15, 10)];
  const mir = (r: Rect) => rot180(r, cols, rows);
  const plan = makePlan(cols, rows, cell, [...top, ...top.map(mir)], [...plugsTop, ...plugsTop.map(mir)]);
  const sbox = (x: number, z: number, hx: number, hz: number, topY: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, topY, y0), style });
  const boxes: ReturnType<typeof sbox>[] = [];
  for (const b of solidRects(plan, R)) { // massas sólidas: altura e fachada variam por posição (só visual)
    const k = (b.c0 * 7 + b.r0 * 13 + b.c1 * 3) % 5;
    boxes.push(sbox(b.x, b.z, b.hx, b.hz, 13 + k * 2.5, [0, 1, 2, 3, 1][k]));
  }
  const ramps: Terrain["ramps"] = [];
  const pads: Terrain["pads"] = [];
  const obstacles: MapLayout["obstacles"] = [];
  const decor: NonNullable<MapLayout["decor"]> = [];
  const pedestals: PedestalDef[] = [];
  const highSpots: V[] = [];
  const LABELS = ["RAMEN", "BAR", "ARCADE", "HOTEL", "KARAOKE", "NOODLE", "TAXI", "SUSHI"];
  const SLAB = 0.4;

  // elementos feitos à mão na metade de cima; sg = -1 gira 180 graus (x,z) -> (-x,-z)
  for (const sg of [1, -1]) {
    const P = (x: number, z: number): [number, number] => [x * sg, z * sg];
    const add = (x: number, z: number, hx: number, hz: number, topY: number, style: number, y0 = 0) => { const [px, pz] = P(x, z); boxes.push(sbox(px, pz, hx, hz, topY, style, y0)); };
    const pad = (x: number, z: number, tx: number, tz: number, rel: number) => { const [px, pz] = P(x, z), [qx, qz] = P(tx, tz); pads.push({ x: px, z: pz, r: 1.8, ...padTo(px, pz, qx, qz, rel) }); };
    // salão: teto, mezanino (laje a 3,6 m) e pad do chão até ele
    add(0, -32, 8, 8, 7.4, 5, 7); add(4, -30, 4, 6, 3.6, 5, 3.2); pad(-2, -25.5, 4, -30, 3.6);
    pedestals.push({ kind: "health", ...(() => { const [x, z] = P(4, -30); return { x, z }; })(), y: 3.6, amount: 100, respawn: 20 });
    highSpots.push({ ...(() => { const [x, z] = P(4, -30); return { x, z }; })(), y: 3.6 });
    // mercado: metade leste coberta, mezanino e pad
    add(26, -28, 6, 8, 7.4, 5, 7); add(28, -30, 4, 6, 3.6, 5, 3.2); pad(21, -33, 28, -31, 3.6);
    pedestals.push({ kind: "health", ...(() => { const [x, z] = P(28, -30); return { x, z }; })(), y: 3.6, amount: 100, respawn: 20 });
    highSpots.push({ ...(() => { const [x, z] = P(28, -30); return { x, z }; })(), y: 3.6 });
    // vielas cobertas por lajes (túnel de sombra) e marquise sobre a calçada da praça
    add(-24, -44, 4, 4, 7.4, 5, 7); add(24, -44, 4, 4, 7.4, 5, 7);
    add(-16, -10, 4, 2, 3.8, 4, 3.4);
    // cobertura baixa: carros, caixas e jardineiras
    add(-24, -30, 1.1, 2.4, 1.5, 6); add(24, -52, 2.4, 1.1, 1.5, 6); add(-6, -50.5, 2.5, 0.6, WALL, 2); add(6, -50.5, 2.5, 0.6, WALL, 2);
    add(14, -8, 1.4, 1.4, 2.2, 6); add(14, -8, 2, 2, 2.8, 4, 2.5);
    for (const [x, z] of [[-14, -12], [10, -26], [6, -52]]) { const [px, pz] = P(x, z); obstacles.push({ x: px, z: pz, r: 1.1, h: 1.1 }); }
    // ponte elevada sobre a zona (um lado; o outro vem da rotação), subida por pads nos cantos da praça
    add(-9, 0, 9, 1.6, 7, 5, 6.6); pad(-10, -8, -9, -1, 7); pad(-3, -9, -3, -1, 7);
    // luzes e decoração
    for (const [x, y, z, c] of [[0, 8, -56, "#ff4fa3"], [0, 9, -32, "#ffb23a"], [26, 8, -26, "#35e0ff"]] as const) { const [px, pz] = P(x, z); decor.push({ kind: "light", x: px, z: pz, y, label: c }); }
    for (const [x, z] of [[-10, -60], [10, -60], [14, -12], [-14, -12]]) { const [px, pz] = P(x, z); decor.push({ kind: "tree", x: px, z: pz }); }
  }
  // letreiros e postes pelas fachadas da planta (escolha estável por posição)
  frontages(plan).forEach((f, n) => {
    const h = (f.i * 31 + f.j * 17 + n * 7) % 23;
    if (h === 0 || h === 11) decor.push({ kind: "sign", x: f.x + f.nx * 0.06, z: f.z + f.nz * 0.06, y: 4.4 + (n % 3) * 0.7, ry: Math.atan2(f.nx, f.nz), label: LABELS[(f.i + f.j + n) % LABELS.length], w: h === 0 ? 5 : 3.6 });
    else if (h === 5) decor.push({ kind: "lamp", x: f.x + f.nx * 0.5, z: f.z + f.nz * 0.5 });
  });
  void SLAB; void cellX; void cellZ;
  decor.push({ kind: "light", x: 0, z: 0, y: 9, label: "#ff4fa3" });
  for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) obstacles.push({ x, z, r: 1.2, h: 5 });
  pedestals.push({ kind: "health", x: 14, y: 0, z: 0, amount: 100, respawn: 18 }, { kind: "health", x: -14, y: 0, z: 0, amount: 100, respawn: 18 }, { kind: "supreme", x: 0, y: 7, z: 0, amount: 35, respawn: 45, every: 45 });
  return {
    radius: R, scenery: "cidade", winding: true, decor, obstacles,
    spawnsA: [at(0, 58), at(-6, 56), at(6, 56)], spawnsB: [at(0, -58), at(-6, -56), at(6, -56)],
    ffa: [at(0, -56), at(0, 56), at(-14, 4), at(14, -4), at(0, 6)],
    point: { x: 0, z: 0, r: 8 },
    terrain: { boxes, ramps, pads },
    pedestals, highSpots,
  };
}

/** Caos: 85 m, 4 jump-pads nos cantos levam a decks de 6 m ligados por passarelas cruzadas. */
function chaosStructure(): Partial<MapLayout> {
  // Ilha grega em 4 níveis: praça (0), terraços (4,4), casas (9) e torres-moinho (15), ligados por rampas e jump-pads.
  // Simetria de rotação de 90 graus: (x,z) -> (-z,x), então ninguém nasce com vantagem de altura.
  const R = 50, T = 4.4, H = 9, W = 15;
  const rot = (x: number, z: number, k: number): [number, number] => { let a = x, b = z; for (let i = 0; i < k; i++) [a, b] = [-b, a]; return [a, b]; };
  const sbox = (x: number, z: number, hx: number, hz: number, top: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes: ReturnType<typeof sbox>[] = [];
  const ramps: Terrain["ramps"] = [];
  const pads: Terrain["pads"] = [];
  const pedestals: PedestalDef[] = [];
  const obstacles: MapLayout["obstacles"] = [{ x: 0, z: 0, r: 2.4, h: 1.1 }];
  const highSpots: V[] = [];
  for (let k = 0; k < 4; k++) {
    const [tx, tz] = rot(18, 0, k), horiz = k % 2 === 0;
    boxes.push(sbox(tx, tz, horiz ? 5 : 7, horiz ? 7 : 5, T, 2));                       // terraço
    const [rx, rz] = rot(18, 11, k);
    ramps.push({ x: rx, z: rz, hx: horiz ? 2.5 : 4, hz: horiz ? 4 : 2.5, axis: horiz ? "z" : "x", dir: ([-1, 1, 1, -1] as const)[k], top: T });
    const [hx, hz] = rot(28, -14, k);
    boxes.push(sbox(hx, hz, 4, 4, H, k % 2));                                            // casa
    const [px, pz] = rot(21, -4, k);
    pads.push({ x: px, z: pz, r: 1.8, ...padTo(px, pz, hx, hz, H - T) });                    // terraço -> casa
    const [wx, wz] = rot(37, -3, k), [qx, qz] = rot(30.2, -11.8, k), [dx, dz] = rot(25.6, -16.4, k);
    obstacles.push({ x: dx, z: dz, r: 1.3, h: H + 2.3 });                                // cúpula da casa (sólida)
    boxes.push(sbox(wx, wz, 3.2, 3.2, W, 0));                                            // torre-moinho
    pads.push({ x: qx, z: qz, r: 1.8, ...padTo(qx, qz, wx, wz, W - H) });                    // casa -> torre
    highSpots.push({ x: tx, y: T, z: tz }, { x: hx, y: H, z: hz }, { x: wx, y: W, z: wz });
    const [fx, fz] = rot(20, 20, k);
    boxes.push(sbox(fx, fz, 1.6, 1.6, 2.4, 4));                                           // barraca de cobertura
    const [cx, cz] = rot(30, 30, k);
    boxes.push(sbox(cx, cz, 2.2, 0.6, WALL, 2));
  }
  boxes.push(sbox(9, 9, 2.2, 0.6, WALL, 2), sbox(-9, -9, 2.2, 0.6, WALL, 2), sbox(9, -9, 0.6, 2.2, WALL, 2), sbox(-9, 9, 0.6, 2.2, WALL, 2));
  pedestals.push(
    { kind: "health", x: 18, y: T, z: 0, amount: 80, respawn: 16 }, { kind: "health", x: -18, y: T, z: 0, amount: 80, respawn: 16 },
    { kind: "haste", x: 28, y: H, z: -14, amount: 20, respawn: 24 }, { kind: "haste", x: -28, y: H, z: 14, amount: 20, respawn: 24 },
    { kind: "ult", x: 37, y: W, z: -3, amount: 30, respawn: 30 }, { kind: "ult", x: -37, y: W, z: 3, amount: 30, respawn: 30 },
    { kind: "health", x: 0, y: 0, z: 30, amount: 80, respawn: 16 }, { kind: "health", x: 0, y: 0, z: -30, amount: 80, respawn: 16 },
  );
  const decor: NonNullable<MapLayout["decor"]> = [[-6, -6], [6, 6], [6, -6], [-6, 6], [0, 13], [0, -13], [13, 0], [-13, 0]].map(([x, z]) => ({ kind: "tree" as const, x, z }));
  return {
    radius: R, scenery: "ilha", decor, spawnsA: ring(4, 44, 0.4), spawnsB: ring(4, 44, 0.4), ffa: ring(5, 44, 0.3),
    obstacles,
    terrain: { boxes, ramps, pads },
    pedestals, highSpots,
  };
}

/**
 * Horda: a Praça Velha. Praça central com fonte e arcada, 4 ruas largas até os portais e 4 bairros:
 * NE Mercado (becos com toldos e barracas), NW Galeria (pórtico de colunas), SE Viaduto (passa por cima e por baixo),
 * SW Torre (telhados em degraus). Prédios com pátio interno, rotas cruzadas e telhados para quem sobe.
 */
export function hordeStructure(): Partial<MapLayout> {
  const R = 45;
  const bx = (x: number, z: number, hx: number, hz: number, top: number, style = 0, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const quad = (sx: number, sz: number, f: (m: (x: number, z: number) => [number, number]) => void) => f((x, z) => [x * sx, z * sz]);
  const boxes: ReturnType<typeof bx>[] = [];
  const ramps: Terrain["ramps"] = [];
  const obstacles: MapLayout["obstacles"] = [];
  const decor: NonNullable<MapLayout["decor"]> = [];

  // blocos comuns aos 4 quadrantes (espelhados); cada bairro troca ou soma o que o torna único
  const common = (sx: number, sz: number, skip: string[] = []) => {
    const P = (x: number, z: number) => [x * sx, z * sz] as const;
    const add = (name: string, x: number, z: number, hx: number, hz: number, top: number, style: number, y0 = 0) => { if (!skip.includes(name)) { const [px, pz] = P(x, z); boxes.push(bx(px, pz, hx, hz, top, style, y0)); } };
    add("B1", 10.25, 21, 4.75, 5, 10, 0);
    add("B2", 24, 9.75, 6, 4.25, 12, 1);
    add("B4", 9.25, 34.5, 3.75, 5.5, 9, 3);
    add("B5", 36.5, 12.5, 3.5, 6.5, 10, 0);
    if (!skip.includes("B3")) {
      // prédio com pátio: 4 muros com portas e uma galeria elevada no lado oeste (rampa interna)
      const W = 8, st = 2;
      add("B3", 20.5, 18.6, 2.5, 0.6, W, st); add("B3", 27.5, 18.6, 2.5, 0.6, W, st);
      add("B3", 24, 29.4, 6, 0.6, W, st);
      add("B3", 18.6, 21.1, 0.6, 1.9, W, st); add("B3", 18.6, 26.9, 0.6, 1.9, W, st);
      add("B3", 29.4, 24, 0.6, 5.4, W, st);
      add("B3", 21.6, 24, 2.4, 4.8, 4.6, 1, 4.2);
      const [rx, rz] = P(26.4, 21);
      ramps.push({ x: rx, z: rz, hx: 2.4, hz: 1.6, axis: "x", dir: sx > 0 ? -1 : 1, top: 4.6 });
    }
  };
  common(1, 1);                                  // SE Viaduto
  common(1, -1, []);                             // NE Mercado
  common(-1, -1, ["B2"]);                        // NW Galeria (o B2 vira pórtico)
  common(-1, 1, ["B3"]);                         // SW Torre (o pátio vira torre)

  // NE Mercado: toldos sobre o beco e barracas de cobertura na rua
  boxes.push(bx(24, -16, 6, 2, 3.2, 4, 2.9));
  for (const [x, z, hx, hz] of [[13, -9, 1.1, 0.7], [13.5, -13.5, 0.8, 1.2], [16.2, -6.6, 1.2, 0.6]] as const) boxes.push(bx(x, z, hx, hz, 1.1, 4));
  // NW Galeria: miolo alto, colunata na frente, teto da colunata e degraus
  boxes.push(bx(-26, -9.75, 4.5, 4.25, 12, 2), bx(-19.4, -9.75, 1.9, 4.25, 8.6, 2, 8));
  for (const z of [-12.6, -9.75, -6.9]) obstacles.push({ x: -18.3, z, r: 0.8, h: 8 });
  ramps.push({ x: -16.2, z: -9.75, hx: 1.6, hz: 4, axis: "x", dir: 1, top: 1.2 });
  // SE Viaduto: laje sobre a rua do leste (passa por baixo) com rampa de subida pelo lado
  boxes.push(bx(35, 0, 5, 4, 5, 2, 4.4));
  ramps.push({ x: 26, z: 2.5, hx: 4, hz: 1.5, axis: "x", dir: 1, top: 5 });
  // SW Torre: miolo alto + telhado em degrau com rampa
  boxes.push(bx(-24, 24, 4, 4, 20, 2), bx(-15.5, 22, 1.6, 2.5, 5, 1));
  ramps.push({ x: -15.5, z: 27, hx: 1.6, hz: 2.5, axis: "z", dir: -1, top: 5 });

  // praça: fonte baixa (dá para pular) com estátua no centro e a arcada do anfiteatro ao sul
  obstacles.push({ x: 0, z: 0, r: 2.6, h: 1.1 }, { x: 0, z: 0, r: 0.6, h: 6 });
  for (const deg of [35, 47.6, 60.2]) for (const flip of [1, -1]) {
    const a = (deg * Math.PI) / 180; obstacles.push({ x: Math.cos(a) * 15.5 * flip, z: Math.sin(a) * 15.5, r: 0.9, h: 9 });
  }
  for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9], [0, -13], [0, 13], [-13, 0], [13, 0]]) decor.push({ kind: "tree", x, z });
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [0, -25], [0, 25], [25, 0], [-25, 0]]) decor.push({ kind: "lamp", x, z });

  const supply = [[16.5, 16.5], [-16.5, 16.5], [16.5, -16.5], [-16.5, -16.5]].map(([x, z]) => ({ kind: "supply" as const, x, y: 0, z, amount: 100, respawn: Infinity }));
  const health = [[24, 24], [24, -24], [-24, -24]].map(([x, z]) => ({ kind: "health" as const, x, y: 0, z, amount: 100, respawn: 40 }));
  return {
    radius: R, scenery: "praca", decor,
    spawnsA: ring(4, 6.5, Math.PI / 4), spawnsB: ring(4, 40, 0), ffa: ring(5, 30, 0),
    obstacles, point: { x: 0, z: 0, r: 8 },
    terrain: { boxes, ramps, pads: [] },
    portals: [{ x: 0, z: -41, label: "N" }, { x: 0, z: 41, label: "S" }, { x: 41, z: 0, label: "L" }, { x: -41, z: 0, label: "O" }],
    pedestals: [...supply, ...health, { kind: "health", x: -15.5, y: 5, z: 22, amount: 100, respawn: 40 }],
    highSpots: [at(21.6, 24), at(21.6, -24), at(-21.6, -24), at(35, 0), at(-15.5, 22), at(-19.4, -9.75)].map((p, i) => ({ ...p, y: i === 0 || i === 1 || i === 2 ? 4.6 : i === 3 ? 5 : i === 4 ? 5 : 8.6 })),
  };
}

/** Layout final de uma partida: o tema escolhido pinta, o modo define a geometria. */
export function layoutFor(mode: GameModeId, theme: ArenaMapId): MapLayout {
  const base = MAPS[theme];
  const s = mode === "duelo" || mode === "arena2v2" ? duelStructure(mode) : mode === "dominacao" ? dominationStructure() : mode === "caos" ? chaosStructure() : mode === "horda" ? hordeStructure() : null;
  if (!s) return { ...base, pedestals: [], orbs: [] };
  return { ...base, ...s, orbs: [] } as MapLayout;
}
