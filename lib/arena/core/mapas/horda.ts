import { rotXZ } from "../plan.ts";
import type { V } from "../math.ts";
import type { MapLayout, PedestalDef } from "../maps.ts";
import { ring, box } from "./ajudas.ts";
import { emptyTerrain, type Terrain } from "../terrain.ts";

/**
 * Horda: a Praça Velha. Praça central com fonte e arcada, 4 ruas largas até os portais e 4 bairros:
 * NE Mercado (becos com toldos e barracas), NW Galeria (pórtico de colunas), SE Viaduto (passa por cima e por baixo),
 * SW Torre (telhados em degraus). Prédios com pátio interno, rotas cruzadas e telhados para quem sobe.
 */
export function hordeStructure(): Partial<MapLayout> {
  // Praça Velha aberta: quatro avenidas largas ligam os portões (N, L, S, O, a 50 m) à praça da fonte, onde os heróis começam. Quatro
  // quadras grandes nas diagonais fecham a praça; os heróis podem subir nos terraços junto delas (alvo fácil de proteger) e as ondas
  // vêm de frente pelas avenidas. Poucas paredes: o resto é cobertura baixa e colunas. O mesmo quarto girado 4 vezes.
  const R = 64, T = 4.4;
  const bx = (x: number, z: number, hx: number, hz: number, top: number, style = 0, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes: ReturnType<typeof bx>[] = [];
  const ramps: Terrain["ramps"] = [];
  const obstacles: MapLayout["obstacles"] = [{ x: 0, z: 0, r: 2.6, h: 1.1 }, { x: 0, z: 0, r: 0.6, h: 6 }];
  const decor: NonNullable<MapLayout["decor"]> = [];
  const supply: PedestalDef[] = [], health: PedestalDef[] = [];
  const highSpots: V[] = [];
  for (let k = 0; k < 4; k++) {
    const P = (x: number, z: number) => rotXZ(x, z, k), odd = k % 2 === 1;
    const [qx, qz] = P(-32, -32); boxes.push(bx(qx, qz, 10, 10, 11 + (k % 2) * 2, [0, 1, 2, 3][k]));                 // quadra da diagonal
    const [tx, tz] = P(-17, -17); boxes.push(bx(tx, tz, 5, 5, T, 2)); highSpots.push({ x: tx, y: T, z: tz });          // terraço junto da praça
    const [rx, rz] = P(-7.5, -17); ramps.push({ x: rx, z: rz, hx: odd ? 2.5 : 4.5, hz: odd ? 4.5 : 2.5, axis: odd ? "z" : "x", dir: ([-1, -1, 1, 1] as const)[k], top: T });
    const [hx, hz] = P(-17, -17); health.push({ kind: "health", x: hx, y: T, z: hz, amount: 100, respawn: 40 });
    const [sx, sz] = P(8, -5); supply.push({ kind: "supply", x: sx, y: 0, z: sz, amount: 100, respawn: Infinity });
    for (const [x, z] of [[-5, -30], [6, -36]]) { const [cx, cz] = P(x, z); boxes.push(bx(cx, cz, odd ? 0.8 : 1.4, odd ? 1.4 : 0.8, 1.2, 4)); }  // barracas na avenida
    for (const [x, z] of [[-10, -42], [10, -26], [-24, -10]]) { const [cx, cz] = P(x, z); obstacles.push({ x: cx, z: cz, r: 1, h: 5 }); }      // colunas
    const [ax, az] = P(-9.5, -9.5); obstacles.push({ x: ax, z: az, r: 1.2, h: 5 });                                                         // arcada da praça
    const [bx2, bz2] = P(0, -9); obstacles.push({ x: bx2, z: bz2, r: 1.2, h: 5 });
    for (const [x, z] of [[-12, -22], [-22, -28]]) { const [dx, dz] = P(x, z); decor.push({ kind: "tree", x: dx, z: dz }); }
    for (const [x, z] of [[-4, -4], [-20, -9]]) { const [dx, dz] = P(x, z); decor.push({ kind: "lamp", x: dx, z: dz }); }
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
