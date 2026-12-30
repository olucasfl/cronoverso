import { makePlan, rect, rot180, solidRects, type Rect } from "../plan.ts";
import type { MapLayout, PedestalDef } from "../maps.ts";
import { ring, side, box, PLAT_TOP, WALL } from "./ajudas.ts";
import { emptyTerrain, type Terrain } from "../terrain.ts";

/** Duelo 1v1 e Arena 2v2: 66 m de diâmetro, pilares, duas lajes altas com rampas e muretas laterais. */
export function duelStructure(mode: "duelo" | "arena2v2"): Partial<MapLayout> {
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
