/** Peças comuns das plantas de cada modo: pontos, espelhos, caixas, jump-pads e escadas. */
import { GRAVITY } from "../constants.ts";
import type { V } from "../math.ts";
import type { MapLayout } from "../maps.ts";

export const at = (x: number, z: number): V => ({ x, y: 0, z });
export const ring = (n: number, r: number, off = 0): V[] => Array.from({ length: n }, (_, i) => at(Math.cos(off + (i / n) * Math.PI * 2) * r, Math.sin(off + (i / n) * Math.PI * 2) * r));
export const side = (z: number, spread = 3): V[] => [at(0, z), at(-spread, z + Math.sign(z) * 1.5), at(spread, z + Math.sign(z) * 1.5)];
export const orbSet = (R: number): MapLayout["orbs"] => [
  { pos: at(-R * 0.62, 0), kind: "health" }, { pos: at(R * 0.62, 0), kind: "health" },
  { pos: at(0, R * 0.55), kind: "ult" }, { pos: at(0, -R * 0.55), kind: "ult" },
];


export const mirror = <T extends { x: number; z: number }>(a: T[], fx: number, fz: number, f: (o: T) => T = (o) => o): T[] => a.map((o) => f({ ...o, x: o.x * fx, z: o.z * fz }));
export const box = (x: number, z: number, hx: number, hz: number, top: number, y0 = 0) => ({ x, z, hx, hz, y0, top });
export const PLAT_Y0 = 2.8, PLAT_TOP = 3.2, WALL = 1.35;

/** Velocidade de lançamento de um jump-pad até o centro de uma laje à altura `top`. */
export function padTo(px: number, pz: number, tx: number, tz: number, top: number): { vy: number; vx: number; vz: number } {
  const vy = Math.sqrt(2 * GRAVITY * (top + 1.6));
  const t = (vy + Math.sqrt(vy * vy - 2 * GRAVITY * top)) / GRAVITY;
  return { vy, vx: (tx - px) / t, vz: (tz - pz) / t };
}

/** Degraus (caixas de 0,49 m) subindo de `base` até `top` ao longo de um eixo; `from` é o pé da escada e `dir` o sentido da subida. */
export function stairs(axis: "x" | "z", dir: 1 | -1, from: number, across: number, len: number, wid: number, base: number, top: number) {
  const n = Math.ceil((top - base) / 0.49), depth = len / n, out: (ReturnType<typeof box> & { style: number })[] = [];
  for (let i = 0; i < n; i++) {
    const along = from + dir * (i + 0.5) * depth, h = base + ((i + 1) * (top - base)) / n;
    out.push(axis === "z" ? { ...box(across, along, wid / 2, depth / 2 + 0.01, h, base), style: 5 } : { ...box(along, across, depth / 2 + 0.01, wid / 2, h, base), style: 5 });
  }
  return out;
}
