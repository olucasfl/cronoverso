/** Vetores simples (sem three) para a simulação rodar igual no navegador e nos testes. Eixos: +y cima, yaw 0 olha para -z. */
export interface V { x: number; y: number; z: number }
export const v = (x = 0, y = 0, z = 0): V => ({ x, y, z });
export const add = (a: V, b: V): V => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: V, k: number): V => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: V) => Math.hypot(a.x, a.y, a.z);
export const dist = (a: V, b: V) => len(sub(a, b));
export const dist2D = (a: V, b: V) => Math.hypot(a.x - b.x, a.z - b.z);
export const norm = (a: V): V => { const l = len(a); return l > 1e-9 ? scale(a, 1 / l) : v(0, 0, -1); };
export const flat = (a: V): V => norm({ x: a.x, y: 0, z: a.z });
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Direção horizontal para onde o yaw aponta (yaw 0 = -z, cresce no sentido anti-horário visto de cima). */
export const yawDir = (yaw: number): V => v(-Math.sin(yaw), 0, -Math.cos(yaw));
export const yawOf = (d: V) => Math.atan2(-d.x, -d.z);
/** Menor distância de um ponto ao segmento a-b. */
export function distToSegment(p: V, a: V, b: V): number {
  const ab = sub(b, a); const l2 = dot(ab, ab);
  const t = l2 < 1e-9 ? 0 : clamp(dot(sub(p, a), ab) / l2, 0, 1);
  return dist(p, add(a, scale(ab, t)));
}
/** Gerador pseudoaleatório determinístico (mulberry32). */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
