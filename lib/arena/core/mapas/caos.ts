import { rotXZ } from "../plan.ts";
import type { V } from "../math.ts";
import type { MapLayout, PedestalDef } from "../maps.ts";
import { at, ring, box, padTo, WALL } from "./ajudas.ts";
import { emptyTerrain, type Terrain } from "../terrain.ts";

/** Caos: 85 m, 4 jump-pads nos cantos levam a decks de 6 m ligados por passarelas cruzadas. */
export function chaosStructure(): Partial<MapLayout> {
  // Praça das Cúpulas: terreno aberto e compacto (todo mundo a poucos passos de todo mundo), sem paredões. No meio, uma plataforma
  // com rampa nos quatro lados; nas diagonais, quatro torres-moinho isoladas (pad até o topo); nos eixos, quatro casas pequenas.
  // Entre elas, muretas, colunas e pódios baixos fazem cobertura. Tudo é o mesmo quarto girado 4 vezes (nenhum canto é pior).
  const R = 46, T = 4.4, W = 15, H = 8;
  const sbox = (x: number, z: number, hx: number, hz: number, top: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes: ReturnType<typeof sbox>[] = [];
  const ramps: Terrain["ramps"] = [];
  const pads: Terrain["pads"] = [];
  const pedestals: PedestalDef[] = [];
  const highSpots: V[] = [];
  const decor: NonNullable<MapLayout["decor"]> = [];
  const obstacles: MapLayout["obstacles"] = [];
  boxes.push(sbox(0, 0, 6, 6, T, 2)); highSpots.push({ x: 0, y: T, z: 0 });
  pedestals.push({ kind: "haste", x: 0, y: T, z: 0, amount: 20, respawn: 24 });
  for (let k = 0; k < 4; k++) {
    const P = (x: number, z: number) => rotXZ(x, z, k), odd = k % 2 === 1;
    // rampa até a plataforma central (sobe em direção ao centro)
    const [rx, rz] = P(10.5, 0);
    ramps.push({ x: rx, z: rz, hx: odd ? 2.5 : 4.5, hz: odd ? 4.5 : 2.5, axis: odd ? "z" : "x", dir: ([-1, -1, 1, 1] as const)[k], top: T });
    // torre-moinho isolada na diagonal, com pad a 8 m do centro dela
    const [tx, tz] = P(19, -19), [px, pz] = P(13.3, -13.3);
    boxes.push(sbox(tx, tz, 2.5, 2.5, W, 0)); pads.push({ x: px, z: pz, r: 1.8, ...padTo(px, pz, tx, tz, W) }); highSpots.push({ x: tx, y: W, z: tz });
    pedestals.push({ kind: k % 2 === 0 ? "ult" : "cdr", x: tx, y: W, z: tz, amount: k % 2 === 0 ? 30 : 3, respawn: 30 });
    // casa pequena (cúpula azul) no eixo
    const [hx, hz] = P(31, 0); boxes.push(sbox(hx, hz, 4, 4, H, k % 2 ? 1 : 0));
    // pódio baixo com rampa por trás
    const [qx, qz] = P(27, -14); boxes.push(sbox(qx, qz, 3, 3, T, 2));
    const [qrx, qrz] = P(27, -6.5); ramps.push({ x: qrx, z: qrz, hx: odd ? 4.5 : 2, hz: odd ? 2 : 4.5, axis: odd ? "x" : "z", dir: ([-1, 1, 1, -1] as const)[k], top: T });
    highSpots.push({ x: qx, y: T, z: qz });
    // muretas de cobertura (formam arcos em volta da plataforma) e colunas
    const [wx, wz] = P(18, 7); boxes.push(sbox(wx, wz, odd ? 0.6 : 3, odd ? 3 : 0.6, WALL, 2));
    const [w2x, w2z] = P(7, -20); boxes.push(sbox(w2x, w2z, odd ? 0.6 : 3, odd ? 3 : 0.6, WALL, 2));
    for (const [x, z] of [[12, -27], [26, 20], [-6, 24]]) { const [cx, cz] = P(x, z); obstacles.push({ x: cx, z: cz, r: 1.1, h: 5 }); }
    const [fx, fz] = P(17, -5); pedestals.push({ kind: "health", x: fx, y: 0, z: fz, amount: 80, respawn: 16 });
    for (const [x, z] of [[24, -3], [10, 14]]) { const [dx, dz] = P(x, z); decor.push({ kind: "tree", x: dx, z: dz }); }
  }
  return {
    radius: R, scenery: "ilha", winding: true, decor, spawnsA: ring(4, 36, 0.4), spawnsB: ring(4, 36, 0.4),
    ffa: Array.from({ length: 8 }, (_, i) => at(Math.cos(Math.PI / 8 + (i * Math.PI) / 4) * 36, Math.sin(Math.PI / 8 + (i * Math.PI) / 4) * 36)),
    obstacles, terrain: { boxes, ramps, pads }, pedestals, highSpots,
  };
}
