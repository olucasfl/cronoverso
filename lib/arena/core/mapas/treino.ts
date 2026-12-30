import type { MapLayout } from "../maps.ts";
import { ring, side, box, padTo, stairs } from "./ajudas.ts";

/** Treino: Terraço Celeste. Pátio livre no meio (os alvos ficam ali) cercado por um conjunto de pavilhões em vários andares, tudo ligado. */
export function treinoStructure(): Partial<MapLayout> {
  const R = 46, T = 4.4, W2 = 8.8;
  const sb = (x: number, z: number, hx: number, hz: number, top: number, style: number, y0 = 0) => ({ ...box(x, z, hx, hz, top, y0), style });
  const boxes = [
    sb(-14, -33, 7, 7, W2, 0), sb(14, -33, 7, 7, W2, 0),                 // salão norte: duas alas com telhado alto
    sb(0, -33, 7, 7, T, 2, 3.8),                                         // ponte coberta entre as alas (o vão embaixo é a passagem)
    sb(-32, -16, 6.5, 7.5, T, 2),                                        // terraço da torre oeste
    sb(30, 17, 5, 8, T, 2, 3.6), sb(30, 4, 5, 5, W2, 2, 7.9),            // mirantes leste, um sobre o outro (apoiados em colunas)
    sb(-14, -37, 3, 0.6, 10, 2, W2), sb(14, -37, 3, 0.6, 10, 2, W2),     // cobertura nos telhados
    sb(-17, 10, 1.4, 3, 1.1, 4), sb(17, -9, 1.4, 3, 1.1, 4),            // jardineiras do pátio
    ...stairs("z", -1, -17.9, 0, 8.1, 6, 0, T),                          // do pátio até a ponte
    ...stairs("x", -1, -0.7, -33, 6.3, 6, T, W2), ...stairs("x", 1, 0.7, -33, 6.3, 6, T, W2), // da ponte até cada telhado
    ...stairs("z", -1, -0.4, -32, 8.1, 6, 0, T),                         // até o terraço da torre
    ...stairs("x", 1, 16.9, 17, 8.1, 4, 0, T),                           // até o primeiro mirante
    ...stairs("z", -1, 17.1, 30, 8.1, 4, T, W2),                         // do primeiro ao segundo mirante
  ];
  const pil = (x: number, z: number, h: number) => ({ x, z, r: 0.8, h });
  const obstacles: MapLayout["obstacles"] = [
    { x: -33, z: -19, r: 4.5, h: 15 }, { x: -28, z: 26, r: 4.5, h: 12 }, { x: 34, z: -22, r: 4.5, h: 13 }, { x: -40, z: 6, r: 4, h: 11 }, // torres redondas
    pil(25.8, 9.8, 3.6), pil(34.2, 9.8, 3.6), pil(25.8, 24.2, 3.6), pil(34.2, 24.2, 3.6),
    pil(26, 0.8, 7.9), pil(34, 0.8, 7.9), pil(26, 8.2, 7.9), pil(34, 8.2, 7.9),
    ...[4, -6, -16].flatMap((z) => [{ x: -13.5, z, r: 0.7, h: 5.5 }, { x: 13.5, z, r: 0.7, h: 5.5 }]), // marcadores de distância: 10, 20 e 30 m
    { x: -17, z: 10, r: 1.4, h: 1.0 }, { x: 17, z: -9, r: 1.4, h: 1.0 },
  ];
  const decor: NonNullable<MapLayout["decor"]> = [
    ...[[4, "10M"], [-6, "20M"], [-16, "30M"]].flatMap(([z, label]) => [
      { kind: "sign" as const, x: -13.5 + 0.8, z: z as number, y: 3.4, ry: -Math.PI / 2, label: label as string, w: 1.6 },
      { kind: "sign" as const, x: 13.5 - 0.8, z: z as number, y: 3.4, ry: Math.PI / 2, label: label as string, w: 1.6 },
    ]),
    ...[[-17, 7], [-17, 13], [17, -12], [17, -6], [-24, 8], [24, -8]].map(([x, z]) => ({ kind: "tree" as const, x, z })),
  ];
  return {
    radius: R, scenery: "terraco", winding: true, decor, obstacles,
    spawnsA: side(14), spawnsB: side(-14), ffa: ring(5, 14, 0),
    point: { x: 0, z: 0, r: 8 },
    terrain: { boxes, ramps: [], pads: [{ x: -27, z: -21, r: 1.8, ...padTo(-27, -21, -19, -31, T) }] },
    pedestals: [{ kind: "health", x: 30, y: W2, z: 4, amount: 100, respawn: 20 }],
    highSpots: [{ x: -14, y: W2, z: -33 }, { x: 14, y: W2, z: -33 }, { x: 30, y: W2, z: 4 }, { x: -32, y: T, z: -11 }],
  };
}

/** Layout final de uma partida: o tema escolhido pinta, o modo define a geometria. */
