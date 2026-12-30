import { cellX, cellZ, frontages, makePlan, rect, rot180, solidRects, type Rect } from "../plan.ts";
import type { V } from "../math.ts";
import type { MapLayout, PedestalDef } from "../maps.ts";
import { at, box, padTo, WALL } from "./ajudas.ts";
import { emptyTerrain, type Terrain } from "../terrain.ts";

/** Dominação: cidade em planta simples e legível. Duas bases, duas ruas laterais, um túnel central que faz curva e uma praça com a zona. */
export function dominationStructure(): Partial<MapLayout> {
  // Planta (metade de cima; a de baixo é a mesma girada 180 graus e cada lado é espelho do outro):
  //   base nas pontas, com três saídas: porta oeste e porta leste (ruas laterais) e porta sul (túnel central);
  //   as ruas laterais descem até a praça e se ligam por uma galeria larga que também recebe o túnel (todo caminho leva a algum lugar);
  //   a galeria só desce para a praça pelas pontas, com um prédio no meio: não dá para ir reto da base ao centro nem enxergar a praça.
  const cols = 20, rows = 32, cell = 4, R = 76;
  const half: Rect[] = [
    rect(6, 0, 13, 3),                       // base
    rect(4, 2, 5, 3), rect(2, 2, 3, 14), rect(4, 13, 4, 14), // porta oeste, rua oeste e entrada na praça
    rect(9, 4, 10, 8), rect(4, 9, 15, 10),   // túnel central e galeria (antecâmara larga que também liga as duas ruas)
    rect(5, 11, 6, 12), rect(13, 11, 14, 12), // saídas da galeria para a praça, longe do túnel (o miolo é um prédio fechado)
    rect(5, 13, 14, 15),                     // praça
  ];
  const mirX = (r: Rect) => rect(cols - 1 - r.c1, r.r0, cols - 1 - r.c0, r.r1);
  const top = [...half, ...half.filter((r) => r.c0 < 9).map(mirX)];
  const plan = makePlan(cols, rows, cell, [...top, ...top.map((r) => rot180(r, cols, rows))]);
  const sbox = (x: number, z: number, hx: number, hz: number, topY: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, topY, y0), style });
  const boxes: ReturnType<typeof sbox>[] = [];
  const ROOF = 4.4;
  for (const b of solidRects(plan, R)) {
    const inner = b.c0 >= 4 && b.c1 <= 15 && b.r0 >= 4 && b.r1 <= 8 && b.c1 - b.c0 >= 3; // blocos entre rua e túnel: telhado baixo, dá para subir
    const inner2 = b.c0 >= 4 && b.c1 <= 15 && b.r0 >= 23 && b.r1 <= 27 && b.c1 - b.c0 >= 3;
    const k = (b.c0 * 7 + b.r0 * 13 + b.c1 * 3) % 4;
    boxes.push(inner || inner2 ? sbox(b.x, b.z, b.hx, b.hz, ROOF, 1) : sbox(b.x, b.z, b.hx, b.hz, 14 + k * 3, [0, 2, 3, 0][k]));
  }
  const pads: Terrain["pads"] = [];
  const obstacles: MapLayout["obstacles"] = [];
  const decor: NonNullable<MapLayout["decor"]> = [];
  const pedestals: PedestalDef[] = [];
  const highSpots: V[] = [];
  const LABELS = ["RAMEN", "BAR", "ARCADE", "HOTEL", "NOODLE", "SUSHI"];
  for (const sg of [1, -1]) for (const mx of [1, -1]) {
    const P = (x: number, z: number): [number, number] => [x * mx * sg, z * sg];
    const add = (x: number, z: number, hx: number, hz: number, topY: number, style: number, y0 = 0) => { const [px, pz] = P(x, z); boxes.push(sbox(px, pz, hx, hz, topY, style, y0)); };
    const pad = (x: number, z: number, tx: number, tz: number, rel: number) => { const [px, pz] = P(x, z), [qx, qz] = P(tx, tz); pads.push({ x: px, z: pz, r: 1.8, ...padTo(px, pz, qx, qz, rel) }); };
    // telhado do bloco: duas muretas de cobertura, vida no meio e subida por pad (da rua e da passagem)
    add(-12.5, -38, 0.6, 4, ROOF + 1.3, 2, ROOF); add(-18, -44.5, 3, 0.6, ROOF + 1.3, 2, ROOF);
    pad(-29.5, -40, -20.5, -40, ROOF); pad(-18, -21.5, -18, -31, ROOF);
    const [hx, hz] = P(-14, -33); pedestals.push({ kind: "health", x: hx, y: ROOF, z: hz, amount: 100, respawn: 20 }); highSpots.push({ x: hx, y: ROOF, z: hz });
    // plaza: muretas e jardineira
    add(-5, -4, 2.5, 0.6, WALL, 2); obstacles.push(((): { x: number; z: number; r: number; h: number } => { const [px, pz] = P(-16, -9); return { x: px, z: pz, r: 1.3, h: 1 }; })());
    for (const [x, z] of [[-10, -5]]) { const [px, pz] = P(x, z); obstacles.push({ x: px, z: pz, r: 1.2, h: 5 }); }
    const [tx, tz] = P(-16, -10.5); decor.push({ kind: "tree", x: tx, z: tz });
  }
  // letreiros e postes pelas fachadas (poucos, só para dar vida)
  frontages(plan).forEach((f, n) => {
    const h = (f.i * 31 + f.j * 17 + n * 7) % 29;
    if (h === 0) decor.push({ kind: "sign", x: f.x + f.nx * 0.06, z: f.z + f.nz * 0.06, y: 4.6, ry: Math.atan2(f.nx, f.nz), label: LABELS[(f.i + f.j + n) % LABELS.length], w: 4.2 });
    else if (h === 7 || h === 15) decor.push({ kind: "lamp", x: f.x + f.nx * 0.5, z: f.z + f.nz * 0.5 });
  });
  pedestals.push({ kind: "health", x: 17, y: 0, z: 0, amount: 100, respawn: 18 }, { kind: "health", x: -17, y: 0, z: 0, amount: 100, respawn: 18 }, { kind: "supreme", x: 0, y: 0, z: 0, amount: 35, respawn: 45, every: 45 });
  void cellX; void cellZ;
  return {
    radius: R, scenery: "cidade", winding: true, decor, obstacles,
    spawnsA: [at(0, 57), at(-6, 56), at(6, 56)], spawnsB: [at(0, -57), at(-6, -56), at(6, -56)],
    ffa: [at(0, -56), at(0, 56), at(-14, 4), at(14, -4), at(0, 6)],
    point: { x: 0, z: 0, r: 8 },
    terrain: { boxes, ramps: [], pads },
    pedestals, highSpots,
  };
}
