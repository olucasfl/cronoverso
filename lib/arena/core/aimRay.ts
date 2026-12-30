/**
 * Convergência da mira (puro): com a câmera sobre o ombro, o centro da tela e a cabeça do herói não estão na mesma linha.
 * O tiro tem que sair da cabeça rumo ao ponto que a MIRA está cobrindo: raio central da câmera contra o cenário e os corpos.
 */
import type { V } from "./math.ts";

export interface RayBody { id: string; alive: boolean; pos: V; radius: number; height: number }
export interface RayWorld {
  rayEnd(a: V, b: V): { end: V; blocked: boolean };
  combatants: RayBody[];
}
export const AIM_RAY = {
  /** Alcance do raio da mira (m). Sem nada no caminho o tiro sai quase paralelo. */
  max: 60,
  /** O ponto precisa estar pelo menos isto (m) à frente da cabeça; mais perto que isso o desvio seria exagerado, então vale a direção da câmera. */
  minAhead: 3,
} as const;

const norm = (a: V): V => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

/** Distância até a esfera (centro `c`, raio `r`) ao longo do raio, ou -1. */
function sphereT(o: V, d: V, c: V, r: number): number {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, k = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - k; if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : k <= 0 ? 0 : -1;
}

/** Primeira coisa que o raio da câmera cobre: cenário (paredes, lajes, pilares) ou o corpo de alguém (3 esferas por corpo). */
export function rayDistance(w: RayWorld, origin: V, dir: V, ignoreId: string, max: number = AIM_RAY.max): number {
  const end = { x: origin.x + dir.x * max, y: origin.y + dir.y * max, z: origin.z + dir.z * max };
  const hit = w.rayEnd(origin, end);
  let best = hit.blocked ? Math.hypot(hit.end.x - origin.x, hit.end.y - origin.y, hit.end.z - origin.z) : max;
  for (const c of w.combatants) {
    if (!c.alive || c.id === ignoreId) continue;
    const r = Math.max(c.radius, 0.35) * 1.1;
    for (const f of [0.28, 0.55, 0.82]) {
      const t = sphereT(origin, dir, { x: c.pos.x, y: c.pos.y + c.height * f, z: c.pos.z }, r);
      if (t >= 0 && t < best) best = t;
    }
  }
  return best;
}

/**
 * Direção (unitária) do tiro: da cabeça `eye` até onde o raio central da câmera (`camPos`, `camDir`) bate.
 * `smoothT` (opcional) é a distância já suavizada pelo chamador, para a mira não "pular" ao passar na quina de uma parede.
 */
export function convergedAim(w: RayWorld, camPos: V, camDir: V, eye: V, ignoreId: string, smoothT?: number): { dir: V; t: number } {
  const d = norm(camDir);
  const t = rayDistance(w, camPos, d, ignoreId);
  const ts = smoothT === undefined ? t : smoothT;
  const target = { x: camPos.x + d.x * ts, y: camPos.y + d.y * ts, z: camPos.z + d.z * ts };
  const ahead = (target.x - eye.x) * d.x + (target.y - eye.y) * d.y + (target.z - eye.z) * d.z;
  if (ahead < AIM_RAY.minAhead) return { dir: d, t };
  return { dir: norm({ x: target.x - eye.x, y: target.y - eye.y, z: target.z - eye.z }), t };
}
