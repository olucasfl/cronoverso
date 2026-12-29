import type { V } from "./math.ts";
import { GRAVITY } from "./constants.ts";
import { emptyTerrain, type Terrain } from "./terrain.ts";
import { cellX, cellZ, frontages, makePlan, rect, rot180, rot90, rotXZ, solidRects, type Rect } from "./plan.ts";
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
  scenery?: "praca" | "ilha" | "cidade" | "palacio";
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
  // Santuário Costeiro em planta sinuosa: ninhos de nascimento nas pontas, uma rota por cada lado (viela oeste, viela leste com
  // dobra) e uma sala do meio com pilares, todas dando na praça central com plataforma. O 2x2 é a mesma planta, só maior.
  const k = mode === "duelo" ? 0 : 1, n = 14 + 4 * k, cc = n / 2, rr = n / 2, cell = 4, R = mode === "duelo" ? 40 : 50;
  const top: Rect[] = [
    rect(cc - 2, 0, cc + 1, 1),                                                          // ninho
    rect(cc - 5 - k, 1, cc - 3, 1), rect(cc - 5 - k, 2, cc - 4 - k, rr - 2),              // rota oeste
    rect(cc + 2, 1, cc + 4 + k, 1), rect(cc + 3 + k, 2, cc + 4 + k, rr - 3), rect(cc + 2 + k, rr - 3, cc + 4 + k, rr - 3), // rota leste, com dobra
    rect(cc - 1, 2, cc, 2), rect(cc - 2, 3, cc, rr - 3),                                  // sala do meio
    rect(cc - 3 - k, rr - 2, cc + 2 + k, rr - 1),                                         // praça
  ];
  const plugsTop: Rect[] = [rect(cc - 1, 3, cc - 1, 3), rect(cc, rr - 3, cc, rr - 3), rect(cc - 5 - k, 3 + k, cc - 5 - k, 3 + k), rect(cc + 4 + k, 2 + k, cc + 4 + k, 2 + k)];
  if (k) plugsTop.push(rect(cc - 2, 4, cc - 2, 4), rect(cc, 5, cc, 5), rect(cc - 1, 2, cc, 2)); // no 2x2 a sala do meio só abre pela praça: o caminho obriga a usar as vielas
  const mir = (r: Rect) => rot180(r, n, n);
  const plan = makePlan(n, n, cell, [...top, ...top.map(mir)], [...plugsTop, ...plugsTop.map(mir)]);
  const sbox = (x: number, z: number, hx: number, hz: number, topY: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, topY, y0), style });
  const boxes: ReturnType<typeof sbox>[] = [];
  for (const b of solidRects(plan, R)) { const q = (b.c0 * 5 + b.r0 * 11 + b.c1) % 4; boxes.push(sbox(b.x, b.z, b.hx, b.hz, 8 + q * 1.5, [0, 1, 0, 3][q])); }
  const ramps: Terrain["ramps"] = [];
  const P = 3 + k; // meia-largura da plataforma central
  boxes.push(sbox(0, 0, P, P, PLAT_TOP, 2));
  ramps.push({ x: P + 3, z: 0, hx: 3, hz: 2, axis: "x", dir: -1, top: PLAT_TOP }, { x: -(P + 3), z: 0, hx: 3, hz: 2, axis: "x", dir: 1, top: PLAT_TOP });
  for (const sg of [1, -1]) boxes.push(sbox(sg * (P + 5), sg * 4.5, 0.6, 2.2, WALL, 2));  // muretas de cobertura
  const hlx = -(n * cell) / 2 + (cc - 4 - k) * cell + cell / 2, hlz = -14 - k * 2; // meio da viela oeste
  const pedestals: PedestalDef[] = mode === "duelo"
    ? [
      { kind: "health", x: hlx, y: 0, z: hlz, amount: 100, respawn: 20, lockFor: 15 },
      { kind: "health", x: -hlx, y: 0, z: -hlz, amount: 100, respawn: 20, lockFor: 15 },
      { kind: "ult", x: 0, y: PLAT_TOP, z: 0, amount: 25, respawn: 30, lockFor: 15 },
    ]
    : [
      { kind: "health", x: hlx, y: 0, z: hlz, amount: 100, respawn: 18 },
      { kind: "health", x: -hlx, y: 0, z: -hlz, amount: 100, respawn: 18 },
      { kind: "cdr", x: -13, y: 0, z: -5, amount: 3, respawn: 18 },
      { kind: "cdr", x: 13, y: 0, z: 5, amount: 3, respawn: 18 },
    ];
  const nz = -(n * cell) / 2 + cell; // centro do ninho (rows 0-1)
  return {
    radius: R, scenery: "palacio", winding: true, spawnsA: side(-nz, 3), spawnsB: side(nz, 3),
    ffa: ring(5, 12, 0.3), obstacles: [], decor: [{ kind: "tree", x: 6, z: -6 }, { kind: "tree", x: -6, z: 6 }],
    terrain: { boxes, ramps, pads: [] }, pedestals,
    highSpots: [{ x: 0, y: PLAT_TOP, z: 0 }],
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
  // Vila grega em planta sinuosa, 4 vezes a mesma (giro de 90 graus): bolsões de nascimento nos cantos, vielas com chicanes,
  // casas com duas portas que ligam vielas, e a praça central com uma plataforma, rampas e quatro torres-moinho (pads).
  const n = 24, cell = 4, R = 66, T = 4.4, W = 15;
  const nw: Rect[] = [
    rect(1, 1, 4, 4), rect(5, 2, 9, 3), rect(8, 4, 9, 8), rect(2, 5, 3, 9), rect(2, 10, 8, 11),   // bolsão, viela leste, descida, viela sul, volta
    rect(5, 5, 6, 7), rect(4, 6, 4, 6), rect(7, 6, 7, 6),                                           // casa com portas para as duas vielas
  ];
  const plugsNW: Rect[] = [rect(6, 3, 6, 3), rect(8, 2, 8, 2), rect(2, 7, 2, 7), rect(4, 10, 4, 10), rect(6, 11, 6, 11), rect(3, 3, 3, 3)];
  const open: Rect[] = [rect(9, 9, 14, 14)], plugs: Rect[] = [];
  let a = nw, p = plugsNW;
  for (let k = 0; k < 4; k++) { open.push(...a); plugs.push(...p); a = a.map((r) => rot90(r, n)); p = p.map((r) => rot90(r, n)); }
  const plan = makePlan(n, n, cell, open, plugs);
  const sbox = (x: number, z: number, hx: number, hz: number, top: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes: ReturnType<typeof sbox>[] = [];
  for (const b of solidRects(plan, R)) { const k = (b.c0 * 5 + b.r0 * 11 + b.c1) % 4; boxes.push(sbox(b.x, b.z, b.hx, b.hz, 8 + k * 1.5, [0, 1, 0, 3][k])); }
  const ramps: Terrain["ramps"] = [];
  const pads: Terrain["pads"] = [];
  const pedestals: PedestalDef[] = [];
  const highSpots: V[] = [];
  const decor: NonNullable<MapLayout["decor"]> = [];
  boxes.push(sbox(0, 0, 5, 5, T, 2)); highSpots.push({ x: 0, y: T, z: 0 });
  pedestals.push({ kind: "haste", x: 0, y: T, z: 0, amount: 20, respawn: 24 });
  for (let k = 0; k < 4; k++) {
    const P = (x: number, z: number) => rotXZ(x, z, k);
    const [rx, rz] = P(9, 0);                                     // rampa até a plataforma (sobe no sentido da plataforma)
    ramps.push({ x: rx, z: rz, hx: k % 2 ? 2.5 : 4, hz: k % 2 ? 4 : 2.5, axis: k % 2 ? "z" : "x", dir: ([-1, -1, 1, 1] as const)[k], top: T });
    const [tx, tz] = P(-9.5, -9.5), [px, pz] = P(3, -3);           // torre-moinho (15 m) e pad da plataforma
    boxes.push(sbox(tx, tz, 2.5, 2.5, W, 0)); pads.push({ x: px, z: pz, r: 1.8, ...padTo(px, pz, tx, tz, W - T) }); highSpots.push({ x: tx, y: W, z: tz });
    if (k % 2 === 0) pedestals.push({ kind: "ult", x: tx, y: W, z: tz, amount: 30, respawn: 30 });
    const [hx, hz] = P(-24, -22); pedestals.push({ kind: "health", x: hx, y: 0, z: hz, amount: 80, respawn: 16 }); // dentro da casa
    const [ax, az] = P(-36, -24); boxes.push(sbox(ax, az, 4, 4, 7.4, 5, 7));                                         // viela coberta
    const [cx, cz] = P(-24, -22); boxes.push(sbox(cx, cz, k % 2 ? 6 : 4, k % 2 ? 4 : 6, 7.4, 5, 7));                                         // telhado da casa
    for (const [x, z] of [[-6, -6], [-30, -34]]) { const [dx, dz] = P(x, z); decor.push({ kind: "tree", x: dx, z: dz }); }
  }
  return {
    radius: R, scenery: "ilha", winding: true, decor, spawnsA: ring(4, 40, 0.4), spawnsB: ring(4, 40, 0.4),
    ffa: [at(-42, -42), at(42, -42), at(42, 42), at(-42, 42), at(0, -14), at(14, 0), at(0, 14), at(-14, 0)],
    obstacles: [], terrain: { boxes, ramps, pads }, pedestals, highSpots,
  };
}

/**
 * Horda: a Praça Velha. Praça central com fonte e arcada, 4 ruas largas até os portais e 4 bairros:
 * NE Mercado (becos com toldos e barracas), NW Galeria (pórtico de colunas), SE Viaduto (passa por cima e por baixo),
 * SW Torre (telhados em degraus). Prédios com pátio interno, rotas cruzadas e telhados para quem sobe.
 */
export function hordeStructure(): Partial<MapLayout> {
  // Praça Velha em cruz: quatro portões (N, L, S, O) a 50 m do centro; cada braço é uma avenida que vira duas vezes e se bifurca
  // em dois caminhos (direto e pela volta do beco) até a praça da fonte, onde os heróis começam. O mesmo braço, girado 4 vezes.
  const n = 28, cell = 4, R = 72;
  const arm: Rect[] = [rect(11, 0, 16, 2), rect(10, 3, 11, 6), rect(10, 6, 15, 7), rect(14, 8, 15, 9), rect(6, 6, 9, 7), rect(5, 8, 7, 10), rect(8, 10, 9, 11)];
  const armPlugs: Rect[] = [rect(12, 1, 12, 1), rect(11, 4, 11, 4), rect(12, 7, 12, 7), rect(7, 6, 7, 6)];
  const open: Rect[] = [rect(10, 10, 17, 17)], plugs: Rect[] = [];
  let a = arm, p = armPlugs;
  for (let k = 0; k < 4; k++) { open.push(...a); plugs.push(...p); a = a.map((r) => rot90(r, n)); p = p.map((r) => rot90(r, n)); }
  const plan = makePlan(n, n, cell, open, plugs);
  const bx = (x: number, z: number, hx: number, hz: number, top: number, style = 0, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes: ReturnType<typeof bx>[] = [];
  for (const b of solidRects(plan, R)) { const k = (b.c0 * 7 + b.r0 * 13 + b.c1 * 3) % 5; boxes.push(bx(b.x, b.z, b.hx, b.hz, 9 + k * 1.8, [0, 1, 2, 3, 0][k])); }
  const ramps: Terrain["ramps"] = [];
  const obstacles: MapLayout["obstacles"] = [{ x: 0, z: 0, r: 2.6, h: 1.1 }, { x: 0, z: 0, r: 0.6, h: 6 }];
  const decor: NonNullable<MapLayout["decor"]> = [];
  const supply: PedestalDef[] = [], health: PedestalDef[] = [];
  const highSpots: V[] = [];
  for (let k = 0; k < 4; k++) {
    const P = (x: number, z: number) => rotXZ(x, z, k);
    const [sx, sz] = P(8, -5); supply.push({ kind: "supply", x: sx, y: 0, z: sz, amount: 100, respawn: Infinity });
    const [hx, hz] = P(-30, -22); health.push({ kind: "health", x: hx, y: 0, z: hz, amount: 100, respawn: 40 });
    const odd = k % 2 === 1, [ax, az] = P(-24, -28); boxes.push(bx(ax, az, odd ? 4 : 8, odd ? 8 : 4, 7.4, 1, 7));                                   // alameda coberta do beco
    const [tx, tz] = P(-12, -12); boxes.push(bx(tx, tz, odd ? 2.4 : 4, odd ? 4 : 2.4, 4.6, 2)); highSpots.push({ x: tx, y: 4.6, z: tz }); // terraço do canto da praça
    const [rx, rz] = P(-4, -12); ramps.push({ x: rx, z: rz, hx: odd ? 2.4 : 4, hz: odd ? 4 : 2.4, axis: odd ? "z" : "x", dir: ([-1, -1, 1, 1] as const)[k], top: 4.6 });
    const [fx, fz] = P(-10, 10); boxes.push(bx(fx, fz, odd ? 0.8 : 1.2, odd ? 1.2 : 0.8, 1.1, 4));                                    // barracas de cobertura
    for (const [x, z] of [[-14, -6], [-6, -14]]) { const [dx, dz] = P(x, z); decor.push({ kind: "tree", x: dx, z: dz }); }
    for (const [x, z] of [[-4, -4], [-13, -2]]) { const [dx, dz] = P(x, z); decor.push({ kind: "lamp", x: dx, z: dz }); }
  }
  return {
    radius: R, scenery: "praca", winding: true, decor, obstacles,
    spawnsA: ring(4, 6.5, Math.PI / 4), spawnsB: ring(4, 50, 0), ffa: ring(5, 30, 0),
    point: { x: 0, z: 0, r: 8 },
    terrain: { boxes, ramps, pads: [] },
    portals: [{ x: 0, z: -50, label: "N" }, { x: 50, z: 0, label: "L" }, { x: 0, z: 50, label: "S" }, { x: -50, z: 0, label: "O" }],
    pedestals: [...supply, ...health], highSpots,
  };
}

/** Layout final de uma partida: o tema escolhido pinta, o modo define a geometria. */
export function layoutFor(mode: GameModeId, theme: ArenaMapId): MapLayout {
  const base = MAPS[theme];
  const s = mode === "duelo" || mode === "arena2v2" ? duelStructure(mode) : mode === "dominacao" ? dominationStructure() : mode === "caos" ? chaosStructure() : mode === "horda" ? hordeStructure() : null;
  if (!s) return { ...base, pedestals: [], orbs: [] };
  return { ...base, ...s, orbs: [] } as MapLayout;
}
