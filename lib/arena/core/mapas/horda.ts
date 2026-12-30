import { rotXZ } from "../plan.ts";
import type { V } from "../math.ts";
import type { MapLayout, PedestalDef } from "../maps.ts";
import { ring, box } from "./ajudas.ts";
import type { Terrain } from "../terrain.ts";

/**
 * Horda: a Praça Velha, versão 2. Praça central com a fonte (onde os heróis começam), quatro portões a 50 m e dois bairros bem
 * diferentes, cada um repetido girado 180°:
 *   NO (e SE): Mercado. Casarões com becos de 4 a 6 m, pátio dos geradores e barracas; o caminho se parte em becos e ruas de volta.
 *   NE (e SO): Viaduto. Sobrados, um viaduto (passa-se por cima e por baixo) ligando um terraço à rua, colunas e um quiosque no meio da avenida.
 * As quatro avenidas continuam existindo, mas cada uma tem obstáculos no meio e ao lado há pelo menos duas ruas alternativas até a praça:
 * o Match calcula essas rotas pela grade de navegação, então batedores e saltadores chegam por lados diferentes.
 * Pontos fixos que o resto do jogo espera livres: geradores (30,-18) (-30,18) (18,30) (-18,-30), torres (0,±27) (±27,0) e o chafariz.
 */
export function hordeStructure(): Partial<MapLayout> {
  const R = 64, T = 4.4;
  const bx = (x: number, z: number, hx: number, hz: number, top: number, style = 0, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes: ReturnType<typeof bx>[] = [];
  const ramps: Terrain["ramps"] = [];
  const obstacles: MapLayout["obstacles"] = [{ x: 0, z: 0, r: 2.6, h: 1.1 }, { x: 0, z: 0, r: 0.6, h: 6 }];
  const decor: NonNullable<MapLayout["decor"]> = [];
  const supply: PedestalDef[] = [], health: PedestalDef[] = [];
  const highSpots: V[] = [];
  const P = (x: number, z: number, k: number) => rotXZ(x, z, k * 2); // gira 180° quando k = 1
  for (let k = 0; k < 2; k++) {
    const add = (x: number, z: number, hx: number, hz: number, top: number, style = 0, y0 = 0) => { const [a, b] = P(x, z, k); boxes.push(bx(a, b, hx, hz, top, style, y0)); };
    const col = (x: number, z: number, r = 1, h = 5) => { const [a, b] = P(x, z, k); obstacles.push({ x: a, z: b, r, h }); };
    // ---- Mercado (NO) ----
    add(-42, -44, 9, 7, 9.5, 0); add(-21, -46, 6, 6, 7.5, 1); add(-44, -24, 6, 8, 8.5, 2);
    add(-30, -8, 4, 2.5, 3.6, 3);                                             // fachada de loja junto à avenida oeste
    add(-22, -20, 9, 6, T, 2);                                                // sobrado de terraço que fecha a praça por esse lado
    { const [rx, rz] = P(-10.5, -20, k); ramps.push({ x: rx, z: rz, hx: 2.5, hz: 4, axis: "x", dir: k === 0 ? -1 : 1, top: T }); }
    { const [hx, hz] = P(-22, -20, k); health.push({ kind: "health", x: hx, y: T, z: hz, amount: 100, respawn: 40 }); highSpots.push({ x: hx, y: T, z: hz }); }
    for (const [x, z, a, b] of [[-26, -37, 4, 0.5], [-36, -40, 0.5, 2.5], [-40, -9, 2, 0.6]] as const) add(x, z, a, b, 1.5, 4);   // muretas de cobertura
    for (const [x, z] of [[-31, -29], [-12, -34]] as const) add(x, z, 1.5, 0.9, 1.2, 4);                                          // barracas
    col(-9, -48); col(-32, -22);
    // ---- Viaduto (NE) ----
    add(44, -44, 8, 7, 10, 1); add(22, -46, 5, 5, 6, 0);
    add(30, -32, 12, 2.2, 4.2, 5, 3.0);                                       // viaduto: passa por baixo (vão de 3 m) e por cima
    add(22, -19, 4.5, 6.5, T, 2);                                             // sobrado de terraço do lado leste
    { const [rx, rz] = P(14.5, -19, k); ramps.push({ x: rx, z: rz, hx: 2.5, hz: 4, axis: "x", dir: k === 0 ? 1 : -1, top: T }); }
    { const [rx, rz] = P(14, -32, k); ramps.push({ x: rx, z: rz, hx: 4, hz: 2.2, axis: "x", dir: k === 0 ? 1 : -1, top: 4.2 }); }
    { const [hx, hz] = P(22, -19, k); health.push({ kind: "health", x: hx, y: T, z: hz, amount: 100, respawn: 40 }); highSpots.push({ x: hx, y: T, z: hz }); }
    { const [hx, hz] = P(30, -32, k); highSpots.push({ x: hx, y: 4.2, z: hz }); }
    add(47, -22, 4, 5, 4, 3);                                                 // armazém junto ao portão leste
    for (const [x, z, a, b] of [[24, -8, 3, 0.5], [34, -42, 0.5, 2]] as const) add(x, z, a, b, 1.5, 4);
    col(-8, -50); col(9, -48); col(37, -24); col(12, -10, 1, 4.5);
    // ---- canteiro no meio de cada avenida: divide a rua em duas faixas (norte/sul na vertical, leste/oeste na horizontal) ----
    add(0, -38, 2.2, 7, 3.2, 3);
    add(37.5, 0, 7.5, 2.2, 3.2, 3);
    // ---- pontos comuns ----
    { const [a, b] = P(8, -5, k); supply.push({ kind: "supply", x: a, y: 0, z: b, amount: 100, respawn: Infinity }); }
    { const [a, b] = P(-5, 8, k); supply.push({ kind: "supply", x: a, y: 0, z: b, amount: 100, respawn: Infinity }); }
    { const [a, b] = P(-42, -44, k); highSpots.push({ x: a, y: 9.5, z: b }); }
    { const [a, b] = P(44, -44, k); highSpots.push({ x: a, y: 10, z: b }); }
    for (const [x, z] of [[-12, -22], [-34, -34], [28, -24]] as const) { const [a, b] = P(x, z, k); decor.push({ kind: "tree", x: a, z: b }); }
    for (const [x, z] of [[-4, -4], [-20, -9], [14, -24], [-6, -30]] as const) { const [a, b] = P(x, z, k); decor.push({ kind: "lamp", x: a, z: b }); }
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
