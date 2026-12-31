import type { Box, Terrain } from "../terrain.ts";
import { FRUZER } from "./fruzer.data.ts";
import type { MapLayout, PedestalDef, Spawn } from "../maps.ts";

/** Teto de voo e limites do mundo da Cidade Fruzer (metros, origem no centro da área jogável). */
export const FRUZER_BOUNDS = FRUZER.bounds;

let cached: Terrain | null = null;
/** Colisão da cidade: as caixas geradas de malha (tools/mapa) decodificadas uma vez e compartilhadas por todas as partidas (só leitura). */
export function fruzerTerrain(): Terrain {
  if (cached) return cached;
  const { cell, vcell, ox, oz, boxes: flat } = FRUZER;
  const boxes: Box[] = new Array(flat.length / 6);
  for (let i = 0, k = 0; i < flat.length; i += 6, k++) {
    const x0 = ox + flat[i] * cell, z0 = oz + flat[i + 1] * cell, x1 = ox + (flat[i + 2] + 1) * cell, z1 = oz + (flat[i + 3] + 1) * cell;
    boxes[k] = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, y0: flat[i + 4] * vcell, top: (flat[i + 5] + 1) * vcell };
  }
  cached = { boxes, ramps: [], pads: [] };
  return cached;
}


/**
 * Pontos escolhidos por tools/mapa/spawns.mjs sobre a colisão real e o caminho a pé; test/fruzer.test.ts os valida
 * (chão livre, folga, sem teto, sem linha de visão entre times, distâncias iguais). Guinada em rad, de frente para o caminho do rival.
 */
const A: Spawn[] = [{ x: -4, y: 0, z: 35.5, yaw: -0.25 }, { x: -3, y: 0, z: 31.5, yaw: -0.11 }, { x: -5, y: 0, z: 39.5, yaw: -0.39 }];
const B: Spawn[] = [{ x: 12, y: 0, z: -19.5, yaw: 2.25 }, { x: 11, y: 0, z: -23.5, yaw: 2.33 }, { x: 9, y: 0, z: -15.5, yaw: 1.84 }];
/** Todos contra todos: os dois primeiros são os extremos do mapa, depois o mais longe de quem já foi escolhido (qualquer prefixo é bem espalhado). */
const FFA: Spawn[] = [
  { x: -4, y: 0, z: 35.5, yaw: 0 }, { x: 12, y: 0, z: -19.5, yaw: 2.26 }, { x: -34, y: 0, z: -1.5, yaw: -3.01 }, { x: 34, y: 0, z: 2.5, yaw: 2.87 },
  { x: 18, y: 0, z: 6.5, yaw: 1.44 }, { x: 7, y: 0, z: 34.5, yaw: -0.76 }, { x: -19, y: 0, z: -27.5, yaw: -1.57 }, { x: -17, y: 0, z: -8.5, yaw: -1.66 },
];
/** Recursos: o de Ultimate no ponto disputado (mesmo caminho para os dois times), curas e recargas em pares espelhados. */
/** Raio inicial do anel da Morte Súbita: cobre todos os pontos de nascimento (o mais longe fica a 40 m do centro). */
export const ZONE_RADIUS = 46;
export const FRUZER_SPOTS = { ult: { x: -4, z: 3.5 }, heal: [{ x: 5, z: 21.5 }, { x: -4, z: -15.5 }], cdr: [{ x: 31, z: 15.5 }, { x: 32, z: -10.5 }] } as const;

/** Cidade Fruzer: uma cidade de baixo poliedro (prédios, ruas, cercas), com colisão gerada da própria malha, para 1v1, 2v2 e todos contra todos. */
export function fruzerStructure(mode: "duelo" | "arena2v2" | "caos"): Partial<MapLayout> {
  const S = FRUZER_SPOTS;
  const pedestals: PedestalDef[] = mode === "duelo"
    ? [
      { kind: "health", x: S.heal[0].x, y: 0, z: S.heal[0].z, amount: 100, respawn: 20, lockFor: 15 },
      { kind: "health", x: S.heal[1].x, y: 0, z: S.heal[1].z, amount: 100, respawn: 20, lockFor: 15 },
      { kind: "ult", x: S.ult.x, y: 0, z: S.ult.z, amount: 25, respawn: 30, lockFor: 15 },
    ]
    : mode === "arena2v2"
      ? [
        { kind: "health", x: S.heal[0].x, y: 0, z: S.heal[0].z, amount: 100, respawn: 18 },
        { kind: "health", x: S.heal[1].x, y: 0, z: S.heal[1].z, amount: 100, respawn: 18 },
        { kind: "cdr", x: S.cdr[0].x, y: 0, z: S.cdr[0].z, amount: 3, respawn: 18 },
        { kind: "cdr", x: S.cdr[1].x, y: 0, z: S.cdr[1].z, amount: 3, respawn: 18 },
      ]
      : [
        { kind: "ult", x: S.ult.x, y: 0, z: S.ult.z, amount: 30, respawn: 30 },
        { kind: "health", x: S.heal[0].x, y: 0, z: S.heal[0].z, amount: 80, respawn: 16 },
        { kind: "health", x: S.heal[1].x, y: 0, z: S.heal[1].z, amount: 80, respawn: 16 },
        { kind: "cdr", x: S.cdr[0].x, y: 0, z: S.cdr[0].z, amount: 3, respawn: 24 },
        { kind: "cdr", x: S.cdr[1].x, y: 0, z: S.cdr[1].z, amount: 3, respawn: 24 },
      ];
  return {
    // `radius` só dita o anel da Morte Súbita (centro no meio da cidade); o limite do mundo é `bounds`
    radius: ZONE_RADIUS, viewRadius: FRUZER.cityRadius + 4, scenery: "fruzer", winding: true, bounds: { ...FRUZER_BOUNDS },
    spawnsA: A.map((p) => ({ ...p })), spawnsB: B.map((p) => ({ ...p })), ffa: FFA.map((p) => ({ ...p })),
    obstacles: [], decor: [], terrain: fruzerTerrain(), pedestals, highSpots: [], point: { x: S.ult.x, z: S.ult.z, r: 6 },
  };
}
