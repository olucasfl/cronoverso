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
  scenery?: "praca" | "ilha" | "cidade";
  /** Enfeites sem colisão (árvores, postes). */
  decor?: { kind: "tree" | "lamp" | "sign"; x: number; z: number; /** Só placa: altura, direção da face (rad) e texto. */ y?: number; ry?: number; label?: string; w?: number }[];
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
  // Cruzamento Neon, cidade à noite: avenida norte-sul, rua leste-oeste e a zona na praça do cruzamento.
  // Cada quadrante é o mesmo desenho espelhado (justo para os dois times) com: loja de 2 andares, passagem coberta sob uma
  // ponte, galeria com marquise, prédio baixo com rampa para o telhado e uma torre de 15 m com jump-pad vindo do telhado.
  const R = 55, H = 7, DW = 4.4, DH = 3.6;
  const sbox = (x: number, z: number, hx: number, hz: number, top: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes: ReturnType<typeof sbox>[] = [];
  const ramps: Terrain["ramps"] = [];
  const pads: Terrain["pads"] = [];
  const obstacles: MapLayout["obstacles"] = [];
  const decor: NonNullable<MapLayout["decor"]> = [];
  const pedestals: PedestalDef[] = [];
  const highSpots: V[] = [];
  const LABELS = ["RAMEN", "BAR", "ARCADE", "HOTEL", "KARAOKE", "NOODLE", "TAXI", "SUSHI"];

  const quad = (sx: number, sz: number, qi: number) => {
    const P = (x: number, z: number): [number, number] => [x * sx, z * sz];
    const add = (x: number, z: number, hx: number, hz: number, top: number, style: number, y0 = 0) => { const [px, pz] = P(x, z); boxes.push(sbox(px, pz, hx, hz, top, style, y0)); };
    const ramp = (x: number, z: number, hx: number, hz: number, axis: "x" | "z", dir: 1 | -1, top: number) => {
      const [px, pz] = P(x, z); ramps.push({ x: px, z: pz, hx, hz, axis, dir: (dir * (axis === "x" ? sx : sz)) as 1 | -1, top });
    };
    const pad = (x: number, z: number, tx: number, tz: number, rel: number) => {
      const [px, pz] = P(x, z), [qx, qz] = P(tx, tz); pads.push({ x: px, z: pz, r: 1.8, ...padTo(px, pz, qx, qz, rel) });
    };
    const sign = (x: number, y: number, z: number, nx: number, nz: number, i: number, w = 5) => {
      const [px, pz] = P(x, z); decor.push({ kind: "sign", x: px, z: pz, y, ry: Math.atan2(nx * sx, nz * sz), label: LABELS[(i + qi * 3) % LABELS.length], w });
    };
    // prédio oco: 4 paredes com portas (vão de 4,4 m e verga a 3,6 m) e laje de teto
    const shell = (cx: number, cz: number, hx: number, hz: number, style: number, h: number, doors: { px?: number; mx?: number; pz?: number; mz?: number }) => {
      const t = 0.4;
      const side = (axis: "x" | "z", sg: 1 | -1, door: number | undefined) => {
        const fixed = axis === "x" ? cx + sg * (hx - t) : cz + sg * (hz - t), L = axis === "x" ? hz : hx, c0 = axis === "x" ? cz : cx;
        const put = (a0: number, a1: number, y0: number) => {
          if (a1 - a0 < 0.05) return; const mid = (a0 + a1) / 2, half = (a1 - a0) / 2;
          if (axis === "x") add(fixed, mid, t, half, h, style, y0); else add(mid, fixed, half, t, h, style, y0);
        };
        if (door === undefined) { put(c0 - L, c0 + L, 0); return; }
        const d0 = c0 + door - DW / 2, d1 = c0 + door + DW / 2;
        put(c0 - L, d0, 0); put(d1, c0 + L, 0); put(d0, d1, DH);
      };
      side("x", 1, doors.px); side("x", -1, doors.mx); side("z", 1, doors.pz); side("z", -1, doors.mz);
      add(cx, cz, hx, hz, h + 0.4, 5, h);
    };

    // S1: loja de dois andares (rampa interna junto à parede norte) com telhado e rota coberta pelo beco
    shell(22, 22, 8, 7, 0, H, { mx: 0, mz: -3, px: 0 });
    add(25.8, 22, 3.4, 6.6, 3.6, 5, 3.2);
    ramp(18.6, 27.5, 3.8, 1.1, "x", 1, 3.6);
    pedestals.push({ kind: "health", ...(() => { const [x, z] = P(26, 22); return { x, z }; })(), y: 3.6, amount: 100, respawn: 20 });
    // S2: loja com mezanino, ligada ao S1 pela ponte (beco coberto por baixo)
    shell(40, 22, 6, 7, 1, H, { mx: 0, mz: 0 });
    add(42.7, 22, 2.5, 6.6, 3.6, 5, 3.2);
    ramp(37.5, 27.5, 2.7, 1.1, "x", 1, 3.6);
    add(32, 22, 2, 3.5, H + 0.4, 5, H);
    // S3: prédio baixo junto à base, telhado por rampa externa
    shell(19, 42, 7, 5, 2, 5, { mx: 0, mz: 0 });
    ramp(29.5, 42, 3.5, 1.5, "x", -1, 5.4);
    // T1: torre sólida de 15 m, alcançada por jump-pad do telhado do S2
    add(35, 36, 3, 3, 15, 3);
    pad(38, 26.5, 35, 36, 15 - (H + 0.4));
    // galeria com marquise ao longo da rua leste-oeste e colunas
    add(19, 11.5, 10, 1.9, 3.8, 4, 3.4);
    for (const x of [11, 16, 21, 26]) { const [px, pz] = P(x, 9.8); obstacles.push({ x: px, z: pz, r: 0.35, h: 3.4 }); }
    // pad da calçada para o telhado do S1
    pad(8.5, 20, 18, 22, H + 0.4);
    // base: muros laterais e mureta de cobertura com abertura no centro
    add(8.6, 46, 0.6, 6, 3.4, 1);
    add(5.5, 40.5, 2.5, 0.6, WALL, 2);
    // rua: carros, barraca e jardineiras
    add(4.6, 27, 1, 2.2, 1.5, 6); add(28, 4.6, 2.2, 1, 1.5, 6);
    add(10.5, 33, 1.4, 1.4, 2.2, 6); add(10.5, 33, 2, 2, 2.8, 4, 2.5);
    for (const [x, z] of [[10, 26], [9, 9.5], [30, 33]]) { const [px, pz] = P(x, z); obstacles.push({ x: px, z: pz, r: 1.1, h: 1.1 }); }
    // decoração: palmeiras, postes e letreiros
    for (const [x, z] of [[9.5, 9.5], [8.5, 46], [30, 11], [30, 31]]) { const [px, pz] = P(x, z); decor.push({ kind: "tree", x: px, z: pz }); }
    for (const [x, z] of [[7.6, 20], [7.6, 38], [22, 8], [40, 8], [20, 34]]) { const [px, pz] = P(x, z); decor.push({ kind: "lamp", x: px, z: pz }); }
    sign(13.5, 4.9, 22, -1, 0, 0); sign(19, 4.9, 14.5, 0, -1, 1); sign(40, 4.9, 14.5, 0, -1, 2); sign(33.5, 4.9, 22, -1, 0, 3, 3.6);
    sign(11.5, 3.9, 42, -1, 0, 4); sign(19, 3.9, 36.5, 0, -1, 5); sign(35, 10.5, 32.4, 0, -1, 6, 7);
    if (sx === sz) pedestals.push({ kind: "supreme", ...(() => { const [x, z] = P(35, 36); return { x, z }; })(), y: 15, amount: 35, respawn: 45, every: 45 });
    else pedestals.push({ kind: "haste", ...(() => { const [x, z] = P(19, 42); return { x, z }; })(), y: 5.4, amount: 20, respawn: 24 });
    for (const [x, y, z] of [[22, H + 0.4, 22], [40, H + 0.4, 22], [35, 15, 36], [26, 3.6, 22], [19, 5.4, 42]]) { const [px, pz] = P(x, z); highSpots.push({ x: px, y, z: pz }); }
  };
  quad(1, 1, 0); quad(-1, 1, 1); quad(-1, -1, 2); quad(1, -1, 3);

  for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) obstacles.push({ x, z, r: 1.2, h: 5 });
  pedestals.push({ kind: "health", x: 12, y: 0, z: 0, amount: 100, respawn: 18 }, { kind: "health", x: -12, y: 0, z: 0, amount: 100, respawn: 18 });
  return {
    radius: R, scenery: "cidade", decor,
    spawnsA: side(47, 5), spawnsB: side(-47, 5), ffa: [at(0, 30), at(30, 0), at(-30, 0), at(0, -30), at(12, 0)], obstacles,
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
