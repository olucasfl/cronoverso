import type { V } from "./math.ts";
import { GRAVITY } from "./constants.ts";
import { emptyTerrain, type Terrain } from "./terrain.ts";
import { cellX, cellZ, frontages, makePlan, rect, rot180, rotXZ, solidRects, type Rect } from "./plan.ts";
import type { ArenaMapId, GameModeId } from "./types";
import { duelStructure } from "./mapas/duelo.ts";
import { dominationStructure } from "./mapas/dominacao.ts";
import { chaosStructure } from "./mapas/caos.ts";
import { hordeStructure } from "./mapas/horda.ts";
import { treinoStructure } from "./mapas/treino.ts";
import { fruzerStructure } from "./mapas/fruzer.ts";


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
/** Ponto de nascimento; `yaw` (rad) é para onde o herói olha ao nascer (mapas de malha: de frente para o caminho do rival). */
export type Spawn = V & { yaw?: number };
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
  spawnsA: Spawn[]; spawnsB: Spawn[]; ffa: Spawn[];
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
  scenery?: "praca" | "ilha" | "cidade" | "palacio" | "terraco" | "fruzer";
  /** Limites retangulares do mundo (mapas de malha, que não são redondos): paredes invisíveis e teto de voo. Sem isto vale o círculo `radius`. */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number };
  /** Raio do desenho do minimapa quando ele precisa ser maior que o anel da Morte Súbita (`radius`). */
  viewRadius?: number;
  /** Enfeites sem colisão (árvores, postes). */
  decor?: { kind: "tree" | "lamp" | "sign" | "light"; x: number; z: number; /** Só placa: altura, direção da face (rad) e texto. */ y?: number; ry?: number; label?: string; w?: number }[];
}

import { at, ring, side, orbSet } from "./mapas/ajudas.ts";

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



/** Nome e resumo mostrados no menu: o mapa de cada modo tem identidade própria, não a do tema-base. */
const NOMES: Record<GameModeId, Pick<MapLayout, "nome" | "resumo">> = {
  treino: { nome: "Terraço Celeste", resumo: "Pavilhões de ardósia e bronze em vários andares, com um pátio de treino no meio." },
  duelo: { nome: "Cidade Fruzer", resumo: "Ruas, cercas e telhados de uma cidade pequena: um circuito em volta da igreja, com rotas largas e becos." },
  arena2v2: { nome: "Cidade Fruzer", resumo: "Ruas, cercas e telhados de uma cidade pequena: um circuito em volta da igreja, com rotas largas e becos." },
  dominacao: { nome: "Cidade Neon", resumo: "Ruas, túnel e galeria levam à praça da zona; telhados baixos por pad." },
  caos: { nome: "Cidade Fruzer", resumo: "Ruas, cercas e telhados de uma cidade pequena: todo mundo a uma esquina do próximo rival." },
  horda: { nome: "Praça Velha", resumo: "Quatro avenidas largas até a fonte, com terraços e cobertura baixa." },
};

/** Mapas antigos de duelo, 2v2 e caos (Palácio Dourado e Praça das Cúpulas): saíram dos modos, a estrutura continua testável e reativável. */
export function layoutLegacy(mode: "duelo" | "arena2v2" | "caos", theme: ArenaMapId): MapLayout {
  const base = MAPS[theme];
  const s = mode === "caos" ? chaosStructure() : duelStructure(mode);
  return { ...base, ...NOMES[mode], ...s, orbs: [] } as MapLayout;
}

/** Layout final de uma partida: o tema escolhido pinta, o modo define a geometria. */
export function layoutFor(mode: GameModeId, theme: ArenaMapId): MapLayout {
  const base = MAPS[theme];
  const s = mode === "duelo" || mode === "arena2v2" || mode === "caos" ? fruzerStructure(mode) : mode === "dominacao" ? dominationStructure() : mode === "horda" ? hordeStructure() : mode === "treino" ? treinoStructure() : null;
  if (!s) return { ...base, pedestals: [], orbs: [] };
  return { ...base, ...NOMES[mode], ...s, orbs: [] } as MapLayout;
}
