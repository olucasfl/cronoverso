/**
 * Modo Diretor da Arena (`/arena?director=1`): câmera cinematográfica scriptada, sem HUD, usada para gravar o trailer.
 * Só existe com o parâmetro na URL; sem ele `getDirector()` devolve null e o jogo não muda em nada.
 * Controle externo: `window.__director` (setShot, queue, slow, shake, release).
 */
export interface V3 { x: number; y: number; z: number }
/** Alvo da câmera: o jogador, o chefe, o primeiro herói vivo daquele tipo, um combatente por id ou um ponto fixo. */
export type TargetRef = "player" | "boss" | { hero: string } | { id: string } | V3;
export interface Anchor extends V3 { yaw: number; vx: number; vz: number; height: number }
export type Resolver = (t: TargetRef) => Anchor | null;
export type Ease = "linear" | "inOut" | "out" | "in";
export type Num2 = number | [number, number];

export interface Shot {
  /** orbit: gira em volta do alvo · dolly: dolly zoom (vertigo) · track: acompanha de lado · chase: atrás do alvo · crane/path: de um ponto a outro · static: parada olhando o alvo. */
  type: "orbit" | "dolly" | "track" | "chase" | "crane" | "path" | "static";
  target?: TargetRef;
  /** Duração em segundos de jogo (já na escala da câmera lenta). Depois dela a câmera segura o último quadro. */
  duration: number;
  /** Campo de visão em graus, fixo ou [início, fim]. */
  fov?: Num2;
  ease?: Ease;
  /** Tremor de câmera em metros. */
  shake?: number;
  /** Inclinação (rolagem) em graus, fixa ou [início, fim]. */
  roll?: Num2;
  /** Altura do ponto que a câmera mira, acima dos pés do alvo (m). */
  lookHeight?: number;
  // orbit / dolly / chase / track
  radius?: Num2; height?: Num2;
  /** Ângulo em graus em relação às costas do alvo (0 = atrás, 90 = à direita). */
  angle?: Num2;
  /** track: lado (m, negativo = esquerda) e recuo. */
  side?: number; back?: number;
  // crane / path / static
  from?: V3; to?: V3; lookFrom?: V3; lookTo?: V3;
}

const ease = (e: Ease | undefined, k: number) => {
  const x = Math.min(1, Math.max(0, k));
  switch (e) { case "inOut": return x * x * (3 - 2 * x); case "out": return 1 - (1 - x) * (1 - x); case "in": return x * x; default: return x; }
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const pair = (v: Num2 | undefined, d: number): [number, number] => (v === undefined ? [d, d] : Array.isArray(v) ? v : [v, v]);
const lerp3 = (a: V3, b: V3, k: number): V3 => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
const isPoint = (t: TargetRef): t is V3 => typeof t === "object" && "x" in t;

export interface CamFrame { pos: V3; look: V3; fov: number; roll: number }

export class Director {
  enabled = true;
  /** Verdadeiro enquanto há uma tomada rodando ou segurada: o Game usa a câmera daqui em vez da do jogador. */
  active = false;
  private shot: Shot | null = null;
  private q: Shot[] = [];
  private t = 0;
  private anchor0: Anchor | null = null;
  private slowLeft = 0; private slowScale = 1; private autoSlowOn = true;
  private shakeAmt = 0;
  private rnd = Math.random;

  setShot(s: Shot) { this.shot = s; this.q = []; this.t = 0; this.anchor0 = null; this.active = true; }
  queue(...s: Shot[]) { if (!this.shot) { const [a, ...r] = s; if (a) this.setShot(a); this.q.push(...r); } else this.q.push(...s); }
  release() { this.shot = null; this.q = []; this.active = false; }
  /** Câmera lenta: escala o tempo de jogo por `scale` durante `seconds` segundos reais de captura. */
  slow(scale: number, seconds: number) { this.slowScale = scale; this.slowLeft = seconds; }
  autoSlow(on: boolean) { this.autoSlowOn = on; }
  /** Chamado pelo Game quando uma Ultimate é disparada. */
  onUltimate() { if (this.autoSlowOn) this.slow(0.5, 1.4); }
  shake(amount: number) { this.shakeAmt = amount; }
  /** Avança o relógio da câmera lenta e devolve a escala de tempo para este quadro. */
  tick(dtRaw: number) {
    if (this.slowLeft > 0) { this.slowLeft -= dtRaw; return this.slowScale; }
    return 1;
  }
  seed(rnd: () => number) { this.rnd = rnd; }
  get current() { return this.shot; }
  get time() { return this.t; }

  /** Calcula a câmera deste quadro. `dt` já vem na escala de jogo. */
  frame(dt: number, resolve: Resolver): CamFrame | null {
    let s = this.shot;
    if (!s) return null;
    this.t += dt;
    if (this.t >= s.duration && this.q.length) { this.shot = s = this.q.shift()!; this.t = 0; this.anchor0 = null; }
    const k = ease(s.ease, s.duration > 0 ? this.t / s.duration : 1);
    const a = s.target ? resolve(s.target) : null;
    if (a && !this.anchor0) this.anchor0 = { ...a };
    const lh = s.lookHeight ?? 1.3;
    const aim: V3 = a ? { x: a.x, y: a.y + lh, z: a.z } : s.lookTo ? lerp3(s.lookFrom ?? s.lookTo, s.lookTo, k) : { x: 0, y: 1, z: 0 };
    const [f0, f1] = pair(s.fov, 60);
    let fov = lerp(f0, f1, k);
    const [r0, r1] = pair(s.roll, 0);
    const roll = lerp(r0, r1, k);
    let pos: V3 = { x: 0, y: 5, z: 10 };
    let look = aim;
    const orbitAt = (yaw: number, deg: number, rad: number, h: number): V3 => {
      // 0° = atrás do alvo; o ângulo cresce para a direita do alvo
      const ang = yaw + (deg * Math.PI) / 180;
      return { x: a!.x + Math.sin(ang) * rad, y: a!.y + h, z: a!.z + Math.cos(ang) * rad };
    };
    switch (s.type) {
      case "orbit": {
        if (!a) break;
        const [d0, d1] = pair(s.angle, 0); const [rr0, rr1] = pair(s.radius, 6); const [h0, h1] = pair(s.height, 2);
        pos = orbitAt(this.anchor0!.yaw, lerp(d0, d1, k), lerp(rr0, rr1, k), lerp(h0, h1, k));
        break;
      }
      case "dolly": {
        if (!a) break;
        // dolly zoom: a câmera recua/avança e o FOV compensa para o alvo manter o mesmo tamanho na tela
        const [rr0, rr1] = pair(s.radius, 6); const [h0, h1] = pair(s.height, 1.6); const ang = pair(s.angle, 15)[0];
        const d = lerp(rr0, rr1, k);
        pos = orbitAt(this.anchor0!.yaw, ang, d, lerp(h0, h1, k));
        fov = (2 * Math.atan(Math.tan((f0 * Math.PI) / 360) * (rr0 / d)) * 180) / Math.PI;
        break;
      }
      case "track": {
        if (!a) break;
        // acompanha de lado: posição relativa fixa à direção que o alvo olhava no começo da tomada
        const y0 = this.anchor0!.yaw; const side = s.side ?? 7; const back = s.back ?? 0; const [h0, h1] = pair(s.height, 1.6);
        const fx = -Math.sin(y0), fz = -Math.cos(y0); const rx = -fz, rz = fx;
        pos = { x: a.x + rx * side - fx * back, y: a.y + lerp(h0, h1, k), z: a.z + rz * side - fz * back };
        break;
      }
      case "chase": {
        if (!a) break;
        const [rr0, rr1] = pair(s.radius, 5); const [h0, h1] = pair(s.height, 2); const ang = pair(s.angle, 0);
        pos = orbitAt(a.yaw, lerp(ang[0], ang[1], k), lerp(rr0, rr1, k), lerp(h0, h1, k));
        break;
      }
      case "crane": case "path": {
        const from = s.from ?? { x: 0, y: 2, z: 10 }; pos = lerp3(from, s.to ?? from, k);
        if (!a && s.lookFrom) look = lerp3(s.lookFrom, s.lookTo ?? s.lookFrom, k);
        break;
      }
      case "static": {
        pos = s.from ?? { x: 0, y: 2, z: 10 };
        if (!a && s.lookTo) look = s.lookTo;
        break;
      }
    }
    if (this.shakeAmt > 0) {
      const m = this.shakeAmt;
      pos = { x: pos.x + (this.rnd() - 0.5) * m, y: pos.y + (this.rnd() - 0.5) * m, z: pos.z + (this.rnd() - 0.5) * m };
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.6);
    }
    if (s.shake) pos = { x: pos.x + (this.rnd() - 0.5) * s.shake, y: pos.y + (this.rnd() - 0.5) * s.shake, z: pos.z + (this.rnd() - 0.5) * s.shake };
    return { pos, look, fov, roll };
  }
}

let inst: Director | null | undefined;
/** Instância única, criada só quando a URL tem `director=1`. */
export function getDirector(): Director | null {
  if (inst !== undefined) return inst;
  if (typeof window === "undefined") return null;
  if (new URLSearchParams(window.location.search).get("director") !== "1") { inst = null; return null; }
  inst = new Director();
  (window as unknown as { __director?: Director }).__director = inst;
  return inst;
}
export { isPoint };
