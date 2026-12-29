import type { BodyState, Snapshot } from "./protocol.ts";

/** Atraso de exibição dos outros jogadores: sempre desenhamos ~100 ms no passado, entre dois snapshots reais. */
export const INTERP_DELAY = 0.1;
/** Se faltarem snapshots, projeta no máximo isto à frente antes de congelar (evita "voar" com perda longa). */
export const MAX_EXTRAPOLATE = 0.15;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

export class SnapshotBuffer {
  private snaps: Snapshot[] = [];
  private lastTime = -1;
  /** serverTime - relógio local: acompanha rápido quando a rede melhora e devagar quando piora, para o jitter não sacudir o desenho. */
  private offset = 0; private hasOffset = false;
  /** Chegada em ordem errada ou repetida é descartada. */
  push(s: Snapshot, arrival: number) {
    if (s.time <= this.lastTime) return false;
    this.snaps.push(s); this.lastTime = s.time;
    const sample = s.time - arrival;
    if (!this.hasOffset) { this.offset = sample; this.hasOffset = true; }
    else this.offset += (sample - this.offset) * (sample > this.offset ? 0.3 : 0.02);
    if (this.snaps.length > 40) this.snaps.shift();
    return true;
  }
  get latest() { return this.snaps[this.snaps.length - 1]; }
  /** Relógio do servidor estimado agora (suavizado). */
  private cur = 0; private lastNow = -Infinity;
  serverNow(now: number) {
    if (this.lastNow === -Infinity) this.cur = this.offset;
    else if (now > this.lastNow) {
      // o relógio de desenho corrige no máximo 10% do tempo que passou: sem saltos visíveis, mesmo com jitter
      const dt = now - this.lastNow, diff = this.offset - this.cur;
      this.cur += Math.max(-0.1 * dt, Math.min(0.1 * dt, diff));
    }
    this.lastNow = Math.max(this.lastNow, now);
    return now + this.cur;
  }
  /** Estado de `id` no instante `now - INTERP_DELAY` (tempo local). */
  sample(id: string, now: number): BodyState | null {
    const t = this.serverNow(now) - INTERP_DELAY;
    let a: Snapshot | undefined, b: Snapshot | undefined;
    for (let i = this.snaps.length - 1; i >= 0; i--) {
      if (this.snaps[i].time <= t) { a = this.snaps[i]; b = this.snaps[i + 1]; break; }
    }
    if (!a) { const first = this.snaps[0]; return first?.bodies.find((x) => x.id === id) ?? null; }
    const A = a.bodies.find((x) => x.id === id);
    if (!A) return null;
    const B = b?.bodies.find((x) => x.id === id);
    if (!b || !B) {
      // sem próximo snapshot: projeta pela velocidade por até MAX_EXTRAPOLATE
      const dt = Math.min(MAX_EXTRAPOLATE, Math.max(0, t - a.time));
      return A.alive ? { ...A, x: A.x + A.vx * dt, y: A.y + A.vy * dt, z: A.z + A.vz * dt } : A;
    }
    const k = (t - a.time) / Math.max(1e-6, b.time - a.time);
    // teleporte (renascer, impulso instantâneo): não interpola por cima do mapa
    if (Math.hypot(B.x - A.x, B.z - A.z) > 6) return k < 0.5 ? A : B;
    return { ...B, x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), z: lerp(A.z, B.z, k), vx: lerp(A.vx, B.vx, k), vz: lerp(A.vz, B.vz, k), yaw: lerpAngle(A.yaw, B.yaw, k) };
  }
}
