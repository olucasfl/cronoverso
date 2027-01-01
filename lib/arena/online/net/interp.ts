import type { BodyState, Snapshot } from "./protocol.ts";

/** Atraso de exibição dos outros jogadores: sempre desenhamos ~100 ms no passado, entre dois snapshots reais. */
export const INTERP_DELAY = 0.1;
/** Se faltarem snapshots, projeta no máximo isto à frente antes de congelar (evita "voar" com perda longa). */
export const MAX_EXTRAPOLATE = 0.15;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

/** Quantos snapshots recentes entram na medição de ritmo e de jitter (40 = 2 s a 20/s). */
const JANELA = 40;
/** Teto do atraso adaptativo: acima disso o outro jogador já parece lento demais. */
export const MAX_DELAY = 0.5;

export class SnapshotBuffer {
  private snaps: Snapshot[] = [];
  private lastTime = -1;
  /** Chegadas recentes (relógio local) e o tempo do servidor de cada uma: base da estimativa de ritmo e de jitter. */
  private arr: number[] = [];
  /**
   * Ritmo do relógio do servidor em relação ao real (1 = normal). O anfitrião limita o passo da simulação (50 ms): num aparelho fraco, ou com efeitos
   * pesados, o jogo dele anda em câmera lenta (0,5x, por exemplo). Com relógio de exibição a 1x o buffer secava e o corpo remoto travava e teleportava,
   * enquanto as pernas (animadas pela velocidade) seguiam correndo normal. Medir o ritmo e andar nele mantém tudo fluido.
   */
  private rate = 1;
  /** Relógio local em que o servidor estava em t=0, pelo caminho mais rápido visto na janela: S(agora) = (agora - base) * rate. */
  private base = 0; private hasBase = false;
  /**
   * Jitter da rede: quanto o pior snapshot da janela chegou atrasado em relação ao caminho mais rápido. Em rajadas (Supabase como reserva, celular, Wi-Fi
   * ruim) vários snapshots chegam juntos depois de um silêncio; o atraso de exibição cresce para cobrir o silêncio e volta quando a rede melhora.
   */
  private jit = 0;
  private dly = INTERP_DELAY;
  get delay() { return this.dly; }
  /** Chegada em ordem errada ou repetida é descartada. */
  push(s: Snapshot, arrival: number) {
    if (s.time <= this.lastTime) return false;
    this.snaps.push(s); this.lastTime = s.time; this.arr.push(arrival);
    if (this.snaps.length > 80) { this.snaps.shift(); this.arr.shift(); }
    const n = this.snaps.length;
    if (n >= 8) {
      const da = arrival - this.arr[0], dt = s.time - this.snaps[0].time;
      if (da > 0.3 && dt > 0) { const r = Math.max(0.3, Math.min(1.5, dt / da)); this.rate += (r - this.rate) * (n < 30 ? 0.4 : 0.15); }
    }
    // caminho mais rápido e pior atraso na janela, já descontado o ritmo
    let mn = Infinity, mx = -Infinity;
    for (let i = Math.max(0, n - JANELA); i < n; i++) { const x = this.arr[i] - this.snaps[i].time / this.rate; if (x < mn) mn = x; if (x > mx) mx = x; }
    this.base = mn; this.hasBase = true; this.jit = mx - mn;
    return true;
  }
  get latest() { return this.snaps[this.snaps.length - 1]; }
  /** Relógio de exibição (tempo do servidor) e o instante local do último avanço. */
  private cur = 0; private lastNow = -Infinity; private primed = false;
  /** Relógio do servidor estimado agora, no ponto mais avançado que temos (exibimos `delay` atrás dele). */
  serverNow(now: number) {
    const last = this.latest;
    if (!last || !this.hasBase) return now;
    if (now > this.lastNow) {
      const dt = this.lastNow === -Infinity ? 0 : now - this.lastNow;
      const alvo = Math.min(MAX_DELAY, INTERP_DELAY + this.jit * 1.15);
      // sobe rápido (0,3 s por s: o outro corpo anda um pouco mais devagar por instantes, sem congelar) e desce devagar (0,05 s por s)
      this.dly += Math.max(-0.05 * dt, Math.min(0.3 * dt, alvo - this.dly));
      const want = (now - this.base) * this.rate - this.dly; // onde o servidor está agora, menos o atraso
      if (!this.primed) { this.cur = Math.min(want, last.time); this.primed = true; }
      else {
        // anda no ritmo do servidor e corrige até 25% do tempo que passou para cair em cima do alvo; nunca passa do último snapshot
        this.cur += dt * this.rate + Math.max(-0.25 * dt, Math.min(0.25 * dt, want - this.cur - dt * this.rate));
        if (this.cur > last.time) this.cur = last.time;
      }
      this.lastNow = now;
    }
    return this.cur + this.dly;
  }
  /** Estado de `id` no instante `now - INTERP_DELAY` (tempo local). */
  sample(id: string, now: number): BodyState | null {
    const t = this.serverNow(now) - this.dly;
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
    return { ...B, x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), z: lerp(A.z, B.z, k), vx: lerp(A.vx, B.vx, k), vy: lerp(A.vy, B.vy, k), vz: lerp(A.vz, B.vz, k), grounded: k < 0.5 ? A.grounded : B.grounded, yaw: lerpAngle(A.yaw, B.yaw, k) };
  }
}
