import { contarParticulas } from "../vfxBudget.ts";
import * as THREE from "three";
import { HAMMER_SOCKET, prenderMartelo, socketDe } from "../render/hammerGrip.ts";
import type { Combatant, FxEvent } from "../core/kit";
import type { HeroVisual, VisualCtx, VisualFactory, VisualPose } from "../render/visual.ts";
import type { V3 } from "../render/Rig";
import type { EstrondoState } from "./estrondo.ts";

/**
 * Camada visual do Estrondo. Tudo que aparece é pré-alocado (pools) na criação e reaproveitado:
 * relâmpagos em fitas cruzadas, indicadores no chão, anéis, colunas de luz, centelhas, campo elétrico.
 * Sem PointLight e sem pós-processamento (o palco é claro: os efeitos usam cor saturada com contorno, não aditivo).
 */

const BLUE = 0x1f86ff, CYAN = 0x2fd0ff, GOLD = 0xffb81c, WHITE = 0xffffff;
const HEAD_C = new THREE.Vector3(0, 0.4, 0); // centro da cabeça do martelo (espaço local do Mjolnir); o GLB sobrescreve em createEstrondoVisual
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _m = new THREE.Matrix4();
/** Martelo na mão direita, no espaço do osso (medido uma vez com o herói parado; tools/arena/locoSweep.cjs confere que não muda). */
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

function fxMat(color: number, opacity = 1, side: THREE.Side = THREE.DoubleSide) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side, depthWrite: false, toneMapped: false, fog: false });
}

// ---------------------------------------------------------------- relâmpagos
const MAX_SEG = 22;
/** Relâmpago em ramos: duas fitas cruzadas (brilho azul + núcleo branco) com o caminho regerado em flicker. */
class Bolt {
  readonly glow: THREE.Mesh; readonly core: THREE.Mesh;
  private gGlow: THREE.BufferGeometry; private gCore: THREE.BufferGeometry;
  private pts: THREE.Vector3[] = Array.from({ length: MAX_SEG + 1 }, () => new THREE.Vector3());
  private from = new THREE.Vector3(); private to = new THREE.Vector3();
  private segs = 8; private jitter = 0.4; private width = 0.1; private flick = 0;
  life = 0; private max = 1; private bias = 1;
  private mGlow: THREE.MeshBasicMaterial; private mCore: THREE.MeshBasicMaterial;

  constructor(parent: THREE.Object3D) {
    const mk = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_SEG * 8 * 3), 3));
      const idx: number[] = [];
      for (let i = 0; i < MAX_SEG; i++) { const o = i * 8; idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 4, o + 5, o + 6, o + 4, o + 6, o + 7); }
      g.setIndex(idx);
      return g;
    };
    this.gGlow = mk(); this.gCore = mk();
    this.mGlow = fxMat(BLUE, 0.9); this.mCore = fxMat(WHITE, 1);
    this.glow = new THREE.Mesh(this.gGlow, this.mGlow); this.core = new THREE.Mesh(this.gCore, this.mCore);
    this.glow.frustumCulled = this.core.frustumCulled = false;
    this.glow.renderOrder = 20; this.core.renderOrder = 21;
    this.glow.visible = this.core.visible = false;
    parent.add(this.glow, this.core);
  }
  get active() { return this.life > 0; }
  start(from: THREE.Vector3, to: THREE.Vector3, segs: number, jitter: number, width: number, life: number, color = BLUE) {
    this.from.copy(from); this.to.copy(to);
    this.segs = Math.min(MAX_SEG, segs); this.jitter = jitter; this.width = width;
    this.life = this.max = life; this.flick = 0; this.bias = 1;
    this.mGlow.color.setHex(color);
    this.glow.visible = this.core.visible = true;
    this.regen();
  }
  /** Ponto i do caminho atual (para nascer ramos a partir do tronco). */
  point(i: number, out: THREE.Vector3) { return out.copy(this.pts[Math.min(i, this.segs)]); }
  private regen() {
    const { pts, from, to, segs } = this;
    _a.subVectors(to, from);
    const len = _a.length();
    _a.divideScalar(len || 1);
    _b.crossVectors(_a, Math.abs(_a.y) < 0.9 ? Y : X).normalize();
    _c.crossVectors(_a, _b);
    pts[0].copy(from); pts[segs].copy(to);
    for (let i = 1; i < segs; i++) {
      const t = i / segs, amp = this.jitter * Math.pow(Math.sin(Math.PI * t), 0.7);
      pts[i].lerpVectors(from, to, t).addScaledVector(_b, rnd(-amp, amp)).addScaledVector(_c, rnd(-amp, amp));
    }
    this.write(this.gGlow, this.width); this.write(this.gCore, this.width * 0.32);
  }
  private write(g: THREE.BufferGeometry, w: number) {
    const arr = (g.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
    for (let i = 0; i < this.segs; i++) {
      const a = this.pts[i], b = this.pts[i + 1];
      _a.subVectors(b, a).normalize();
      _b.crossVectors(_a, Math.abs(_a.y) < 0.9 ? Y : X).normalize().multiplyScalar(w);
      _c.crossVectors(_a, _b).normalize().multiplyScalar(w);
      let o = i * 24;
      const put = (p: THREE.Vector3, s: THREE.Vector3, k: number) => { arr[o++] = p.x + s.x * k; arr[o++] = p.y + s.y * k; arr[o++] = p.z + s.z * k; };
      put(a, _b, -1); put(a, _b, 1); put(b, _b, 1); put(b, _b, -1);
      put(a, _c, -1); put(a, _c, 1); put(b, _c, 1); put(b, _c, -1);
    }
    g.setDrawRange(0, this.segs * 12);
    (g.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }
  tick(dt: number) {
    if (this.life <= 0) return;
    this.life -= dt;
    if (this.life <= 0) { this.glow.visible = this.core.visible = false; return; }
    this.flick -= dt;
    if (this.flick <= 0) { this.flick = 0.05; this.regen(); this.bias = 0.75 + Math.random() * 0.25; }
    const o = Math.min(1, (this.life / this.max) * 1.8) * this.bias;
    this.mGlow.opacity = 0.9 * o; this.mCore.opacity = o;
  }
  dispose() { this.gGlow.dispose(); this.gCore.dispose(); this.mGlow.dispose(); this.mCore.dispose(); this.glow.removeFromParent(); this.core.removeFromParent(); }
}

// ---------------------------------------------------------------- indicador no chão
const RING = new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2);
const RING_THIN = new THREE.RingGeometry(0.97, 1, 72).rotateX(-Math.PI / 2);
const DISC = new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2);
const COLUMN = new THREE.CylinderGeometry(1, 1, 40, 28, 1, true);

/** Círculo de aviso: borda fixa, anel que encolhe e disco que enche até o instante do impacto. */
class Tele {
  readonly g = new THREE.Group();
  private fill = new THREE.Mesh(DISC, fxMat(GOLD, 0.3));
  private ring = new THREE.Mesh(RING, fxMat(BLUE, 0.95));
  private shrink = new THREE.Mesh(RING_THIN, fxMat(CYAN, 0.95));
  private base = new THREE.Mesh(DISC, fxMat(BLUE, 0.1));
  t = 0; dur = 1; r = 1; active = false;
  constructor(parent: THREE.Object3D) {
    for (const m of [this.base, this.fill, this.ring, this.shrink]) {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
      this.g.add(m); m.renderOrder = 5;
    }
    this.fill.renderOrder = 6; this.ring.renderOrder = 7; this.shrink.renderOrder = 7;
    this.g.visible = false; parent.add(this.g);
  }
  start(c: { x: number; z: number }, r: number, dur: number) {
    this.g.position.set(c.x, 0.04, c.z); this.t = 0; this.dur = dur; this.r = r; this.active = true; this.g.visible = true;
  }
  tick(dt: number) {
    if (!this.active) return;
    this.t += dt;
    if (this.t >= this.dur) { this.hide(); return; }
    const p = this.t / this.dur;
    this.base.scale.setScalar(this.r);
    this.ring.scale.setScalar(this.r * (1 + Math.sin(this.t * 22) * 0.012));
    this.fill.scale.setScalar(Math.max(0.001, this.r * p));
    this.shrink.scale.setScalar(Math.max(0.001, this.r * (1.35 - 0.35 * p)));
    (this.fill.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.4 * p;
    (this.shrink.material as THREE.MeshBasicMaterial).opacity = p > 0.85 ? 0.95 : 0.55 + 0.4 * Math.sin(this.t * 14) ** 2;
  }
  hide() { this.active = false; this.g.visible = false; }
  dispose() {
    for (const m of [this.base, this.fill, this.ring, this.shrink]) (m.material as THREE.Material).dispose();
    this.g.removeFromParent();
  }
}

// ---------------------------------------------------------------- anéis de choque e colunas de luz
class Shock {
  readonly m: THREE.Mesh; t = 0; dur = 0.5; r = 1; active = false;
  constructor(parent: THREE.Object3D) {
    this.m = new THREE.Mesh(RING, fxMat(BLUE, 1)); this.m.visible = false; this.m.renderOrder = 8;
    const mat = this.m.material as THREE.MeshBasicMaterial; mat.polygonOffset = true; mat.polygonOffsetFactor = -3; mat.polygonOffsetUnits = -3;
    parent.add(this.m);
  }
  start(c: { x: number; z: number }, r: number, dur: number, color = BLUE) {
    this.m.position.set(c.x, 0.06, c.z); this.r = r; this.dur = dur; this.t = 0; this.active = true; this.m.visible = true;
    (this.m.material as THREE.MeshBasicMaterial).color.setHex(color);
  }
  tick(dt: number) {
    if (!this.active) return;
    this.t += dt;
    const p = this.t / this.dur;
    if (p >= 1) { this.active = false; this.m.visible = false; return; }
    const e = 1 - (1 - p) ** 3;
    this.m.scale.setScalar(Math.max(0.01, this.r * (0.2 + 1.1 * e)));
    (this.m.material as THREE.MeshBasicMaterial).opacity = (1 - p) ** 1.5;
  }
  dispose() { (this.m.material as THREE.Material).dispose(); this.m.removeFromParent(); }
}
class Column {
  readonly m = new THREE.Mesh(COLUMN, fxMat(0x7fd8ff, 0.5)); t = 0; dur = 0.4; active = false;
  constructor(parent: THREE.Object3D) { this.m.visible = false; this.m.renderOrder = 9; parent.add(this.m); }
  start(c: { x: number; z: number }, r: number, dur: number) {
    this.m.position.set(c.x, 20, c.z); this.m.scale.set(r, 1, r); this.t = 0; this.dur = dur; this.active = true; this.m.visible = true;
  }
  tick(dt: number) {
    if (!this.active) return;
    this.t += dt;
    const p = this.t / this.dur;
    if (p >= 1) { this.active = false; this.m.visible = false; return; }
    (this.m.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - p) ** 2;
    this.m.scale.x = this.m.scale.z = this.m.scale.x * (1 - dt * 1.2);
  }
  dispose() { (this.m.material as THREE.Material).dispose(); this.m.removeFromParent(); }
}

// ---------------------------------------------------------------- centelhas
const SPARKS = 220;
class Sparks {
  readonly pts: THREE.Points; private pos = new Float32Array(SPARKS * 3); private col = new Float32Array(SPARKS * 3);
  private vel = new Float32Array(SPARKS * 3); private life = new Float32Array(SPARKS); private head = 0;
  private cols = [new THREE.Color(BLUE), new THREE.Color(CYAN), new THREE.Color(GOLD), new THREE.Color(0x0a5cd8)];
  private dot: THREE.CanvasTexture;
  constructor(parent: THREE.Object3D) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    for (let i = 0; i < SPARKS; i++) this.pos[i * 3 + 1] = -100;
    // ponto redondo (senão o GL desenha quadrados)
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.beginPath(); x.arc(16, 16, 14, 0, Math.PI * 2); x.fill();
    this.dot = new THREE.CanvasTexture(c);
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, map: this.dot, alphaTest: 0.5, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, sizeAttenuation: true, fog: false }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 22; parent.add(this.pts);
  }
  emit(p: { x: number; y: number; z: number }, n: number, speed: number, up = 0.5) {
    n = contarParticulas(n); // orçamento por qualidade
    for (let k = 0; k < n; k++) {
      const i = this.head; this.head = (this.head + 1) % SPARKS;
      _a.set(rnd(-1, 1), rnd(-0.2, 1) + up, rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.4, 1));
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.vel[i * 3] = _a.x; this.vel[i * 3 + 1] = _a.y; this.vel[i * 3 + 2] = _a.z;
      this.life[i] = rnd(0.3, 0.7);
      const c = this.cols[(Math.random() * this.cols.length) | 0];
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
    }
  }
  tick(dt: number) {
    let any = false;
    for (let i = 0; i < SPARKS; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -100; continue; }
      this.vel[i * 3 + 1] -= 14 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.03) { this.pos[i * 3 + 1] = 0.03; this.vel[i * 3 + 1] *= -0.3; }
    }
    if (any) { (this.pts.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; (this.pts.geometry.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true; }
  }
  dispose() { this.pts.geometry.dispose(); (this.pts.material as THREE.Material).dispose(); this.dot.dispose(); this.pts.removeFromParent(); }
}

// ---------------------------------------------------------------- texturas desenhadas por código
function makeRuneTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const x = c.getContext("2d")!;
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const glyph = (cx: number, cy: number, h: number) => {
    x.beginPath();
    x.moveTo(cx, cy - h / 2); x.lineTo(cx, cy + h / 2);
    for (let i = 0; i < 3; i++) {
      const y0 = cy - h / 2 + r() * h, dx = (r() - 0.5) * h * 0.9, dy = (r() - 0.3) * h * 0.5;
      x.moveTo(cx, y0); x.lineTo(cx + dx, y0 + dy);
    }
    x.stroke();
  };
  x.lineCap = "round"; x.lineJoin = "round";
  for (const [lw, col] of [[16, "#06255e"], [8, "#27c9ff"], [3, "#ffffff"]] as const) {
    x.lineWidth = lw; x.strokeStyle = col; s = 7;
    for (let i = 0; i < 4; i++) glyph(34 + i * 62, 64, 76);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** Cratera da Ultimate: brilho azul no fundo, anel duplo e runas ao redor (desenhado por código, sem arquivo). */
function makeCraterTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(128, 128, 4, 128, 128, 126);
  g.addColorStop(0, "rgba(180,235,255,0.75)"); g.addColorStop(0.55, "rgba(39,201,255,0.28)"); g.addColorStop(0.9, "rgba(20,90,200,0.12)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.lineCap = "round";
  for (const [lw, col] of [[7, "rgba(6,37,94,0.9)"], [3, "#27c9ff"], [1.2, "#ffffff"]] as const) {
    x.lineWidth = lw; x.strokeStyle = col;
    x.beginPath(); x.arc(128, 128, 118, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.arc(128, 128, 84, 0, Math.PI * 2); x.stroke();
    for (let i = 0; i < 12; i++) { // runas entre os dois anéis
      const a = (i / 12) * Math.PI * 2, r0 = 92, r1 = 110, mx = 128 + Math.cos(a) * ((r0 + r1) / 2), my = 128 + Math.sin(a) * ((r0 + r1) / 2);
      x.beginPath(); x.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); x.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
      x.moveTo(mx, my); x.lineTo(mx + Math.cos(a + 1.2) * 7, my + Math.sin(a + 1.2) * 7); x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeCrackTexture() {
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d")!;
  const grd = x.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  grd.addColorStop(0, "rgba(20,14,40,0.2)"); grd.addColorStop(0.55, "rgba(20,14,40,0.07)"); grd.addColorStop(1, "rgba(20,14,40,0)");
  x.fillStyle = grd; x.fillRect(0, 0, S, S);
  let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const paths: [number, number][][] = [];
  const grow = (px: number, py: number, ang: number, len: number, depth: number) => {
    const pts: [number, number][] = [[px, py]];
    let a = ang, cx = px, cy = py;
    const steps = Math.max(4, Math.round(len / 14));
    for (let i = 0; i < steps; i++) {
      a += (r() - 0.5) * 0.7; cx += Math.cos(a) * 14; cy += Math.sin(a) * 14; pts.push([cx, cy]);
      if (depth < 2 && r() < 0.22) grow(cx, cy, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.5, depth + 1);
    }
    paths.push(pts);
  };
  for (let i = 0; i < 13; i++) grow(S / 2, S / 2, (i / 13) * Math.PI * 2 + r() * 0.3, S * (0.28 + r() * 0.16), 0);
  x.lineCap = "round"; x.lineJoin = "round";
  for (const [lw, col] of [[7, "rgba(16,10,34,0.75)"], [3.4, "#2fd0ff"], [1.3, "#ffffff"]] as const) {
    x.lineWidth = lw; x.strokeStyle = col;
    for (const p of paths) { x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (const q of p) x.lineTo(q[0], q[1]); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- poses
const V3_KEYS = ["upperArmL", "foreArmL", "upperArmR", "foreArmR", "thighL", "calfL", "thighR", "calfR"] as const;
type PK = (typeof V3_KEYS)[number];
const REST_H: V3 = [-0.12, -0.93, 0.3];
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const seg = (t: number, a: number, b: number) => sm((t - a) / (b - a));
const mix3 = (o: V3, a: V3, b: V3, s: number) => { o[0] = a[0] + (b[0] - a[0]) * s; o[1] = a[1] + (b[1] - a[1]) * s; o[2] = a[2] + (b[2] - a[2]) * s; };

// golpe: repouso -> preparo (martelo atrás e alto) -> varrida -> repouso
const SW = {
  urR: [[-0.26, -0.95, 0.06], [-0.85, 0.4, -0.35], [0.2, -0.05, 0.98]] as V3[],
  frR: [[-0.1, -0.85, 0.5], [-0.6, 0.75, -0.3], [0.4, -0.1, 0.9]] as V3[],
  h: [REST_H, [-0.55, 0.78, -0.3], [0.9, -0.1, 0.42]] as V3[],
  urL: [[0.26, -0.95, 0.1], [0.55, -0.3, 0.7], [0.65, 0.05, 0.7]] as V3[],
};
const tmpA: V3 = [0, 0, 0], tmpB: V3 = [0, 0, 0];

type Pt = { x: number; y: number; z: number };

export const createEstrondoVisual: VisualFactory = (ctx: VisualCtx): HeroVisual => {
  const { inst, fxRoot, noise } = ctx;
  const hammer = inst.hammer;
  // tamanho da cabeça gravado pelo conversor (tools/thor/convert.mjs); sem ele valem as medidas do martelo antigo
  const hd0 = hammer?.userData.head as { centerY: number; halfX: number; halfY: number; halfZ: number } | undefined;
  const HEAD = hd0 ?? { centerY: 0.4, halfX: 0.103, halfY: 0.16, halfZ: 0.162 };
  HEAD_C.set(0, HEAD.centerY, 0);
  const root = new THREE.Group(); root.name = "estrondo-fx"; fxRoot.add(root);
  const own: { dispose(): void }[] = [];

  // ---- pools
  const bolts = Array.from({ length: 52 }, () => new Bolt(root));
  const teles = Array.from({ length: 12 }, () => new Tele(root));
  const shocks = Array.from({ length: 10 }, () => new Shock(root));
  const columns = Array.from({ length: 8 }, () => new Column(root));
  const sparks = new Sparks(root);
  const crackTex = makeCrackTexture();
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  crack.visible = false; crack.renderOrder = 4; root.add(crack);
  let crackT = -1;
  // cratera: disco rúnico que fica sobre o chão enquanto `k.crater` existe
  const craterTex = makeCraterTexture();
  const craterMat = new THREE.MeshBasicMaterial({ map: craterTex, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const crater = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), craterMat);
  crater.visible = false; crater.renderOrder = 5; root.add(crater);
  let craterT = -1, craterDur = 3, craterArc = 0;
  const lastTrail = { x: 0, z: 0, has: false };
  /** Antecipação do Golpe Trovão: faíscas e arcos convergem para o círculo durante o aviso. */
  let charge: { c: Pt; r: number; until: number; dur: number } | null = null;
  const grab = <T extends { active: boolean }>(pool: T[]) => pool.find((p) => !p.active) ?? null;

  // ---- helpers de efeito
  const P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), P3 = new THREE.Vector3();
  const arc = (from: THREE.Vector3, to: THREE.Vector3, w = 0.07, life = 0.18, jit = 0.35, color = BLUE) => {
    const b = grab(bolts); if (!b) return null;
    const len = from.distanceTo(to);
    // o desvio é proporcional ao comprimento: arcos curtos não viram zigue-zague de barras
    b.start(from, to, Math.max(5, Math.min(18, Math.round(len * 3.2))), Math.min(jit, len * 0.16), w, life, color);
    return b;
  };
  const branches = (main: Bolt, n: number, len: number, w: number) => {
    for (let i = 0; i < n; i++) {
      main.point(2 + ((Math.random() * 6) | 0), P1);
      P2.set(rnd(-1, 1), rnd(-1.2, 0.1), rnd(-1, 1)).normalize().multiplyScalar(len * rnd(0.5, 1)).add(P1);
      if (P2.y < 0.1) P2.y = 0.1;
      arc(P1, P2, w, rnd(0.18, 0.3), len * 0.12);
    }
  };
  const skyBolt = (cx: number, cz: number, wide = 1, life = 0.45) => {
    P1.set(cx + rnd(-2.5, 2.5), 36, cz + rnd(-2.5, 2.5)); P2.set(cx, 0.08, cz);
    const b = arc(P1, P2, 0.2 * wide, life, 1.6 * wide);
    if (b) branches(b, 3, 5 * wide, 0.08 * wide);
  };
  const burst = (x: number, y: number, z: number, n = 10, speed = 6) => sparks.emit({ x, y, z }, n, speed);

  // ---- runas e aura do martelo (camada extra sobre o modelo)
  const runeTex = hammer ? makeRuneTexture() : null;
  const runeMats: THREE.MeshBasicMaterial[] = [];
  let hammerMesh: THREE.Mesh | null = null;
  hammer?.traverse((o) => { if (!hammerMesh && (o as THREE.Mesh).isMesh) hammerMesh = o as THREE.Mesh; });
  const outlineMat = new THREE.MeshBasicMaterial({ color: CYAN, side: THREE.BackSide, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, fog: false });
  if (hammer && runeTex) {
    const runeGroup = new THREE.Group(); runeGroup.name = "mjolnir-runes";
    const runeMat = () => { const m = new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, toneMapped: false, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); runeMats.push(m); return m; };
    const side = new THREE.PlaneGeometry(HEAD.halfZ * 1.66, Math.min(0.135, HEAD.halfY * 1.4)), end = new THREE.PlaneGeometry(HEAD.halfX * 1.65, Math.min(0.085, HEAD.halfY * 0.9));
    const addPlane = (g: THREE.PlaneGeometry, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(g, runeMat()); m.position.set(x, HEAD_C.y, z); m.rotation.y = ry; m.renderOrder = 3; runeGroup.add(m);
    };
    addPlane(side, HEAD.halfX + 0.003, 0, Math.PI / 2); addPlane(side, -HEAD.halfX - 0.003, 0, -Math.PI / 2);
    addPlane(end, 0, HEAD.halfZ + 0.003, 0); addPlane(end, 0, -HEAD.halfZ - 0.003, Math.PI);
    // anéis rúnicos no cabo
    const ringMat = new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false, fog: false });
    const tor = new THREE.TorusGeometry(1, 0.2, 6, 20).rotateX(Math.PI / 2);
    for (const [y, r] of [[-0.1, 0.024], [HEAD.centerY - HEAD.halfY - 0.025, 0.016], [-0.28, 0.022]] as const) {
      const m = new THREE.Mesh(tor, ringMat); m.position.y = y; m.scale.set(r * 1.15, r * 1.4, r * 1.15); runeGroup.add(m);
    }
    // contorno luminoso da cabeça: a mesma malha, de costas e um pouco maior
    if (hammerMesh) {
      const shell = new THREE.Mesh((hammerMesh as THREE.Mesh).geometry, outlineMat);
      shell.scale.setScalar(1.1); shell.position.copy(HEAD_C).multiplyScalar(1 - 1.1);
      runeGroup.add(shell);
    }
    hammer.add(runeGroup);
    own.push({ dispose() { side.dispose(); end.dispose(); tor.dispose(); ringMat.dispose(); runeTex.dispose(); runeMats.forEach((m) => m.dispose()); runeGroup.removeFromParent(); } });
  }
  own.push({ dispose() { outlineMat.dispose(); } });
  // martelo que voa no Q: cópia solta no mundo (compartilha geometria e materiais com o original)
  let flyer: THREE.Group | null = null;
  if (hammer) {
    flyer = new THREE.Group(); flyer.visible = false;
    const c = hammer.clone(true); c.position.copy(HEAD_C).multiplyScalar(-hammer.scale.x); c.quaternion.identity(); c.visible = true;
    flyer.add(c); root.add(flyer);
  }

  // ---- capa: deslocamento de vértices na GPU (nada de simulação de tecido na CPU)
  const capeU = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() }, uTop: { value: 1.8 }, uBot: { value: 0.1 }, uAmp: { value: 0.02 } };
  // a capa ganha uma cópia própria do material para o shader não alterar outras peças
  let capeMesh: THREE.Mesh | null = null, capeOrig: THREE.Material | THREE.Material[] | null = null, capeMat: THREE.Material | null = null;
  inst.model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (capeMesh || !m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (mats.some((x) => x.name === "thor_cape")) capeMesh = m;
  });
  if (capeMesh) {
    const mesh = capeMesh as THREE.Mesh;
    capeOrig = mesh.material;
    const swap = (x: THREE.Material) => {
      if (x.name !== "thor_cape") return x;
      const mat = x.clone();
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, capeU);
        sh.vertexShader = `uniform float uTime; uniform vec3 uWind; uniform float uTop; uniform float uBot; uniform float uAmp;\n` + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        float hw = clamp((uTop - position.y) / max(0.001, uTop - uBot), 0.0, 1.0);
        hw = hw * hw;
        float ph = uTime * 3.2 + position.x * 7.0 + position.y * 3.5;
        float fl = sin(ph) * 0.6 + sin(ph * 2.3 + position.z * 5.0) * 0.4;
        transformed += uWind * hw * (0.65 + 0.35 * fl);
        transformed += normal * hw * uAmp * fl;`);
      };
      mat.customProgramCacheKey = () => "estrondo-cape";
      capeMat = mat;
      return mat;
    };
    mesh.geometry.computeBoundingBox();
    capeU.uTop.value = mesh.geometry.boundingBox!.max.y; capeU.uBot.value = mesh.geometry.boundingBox!.min.y;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  }

  // ---- campo elétrico
  const field = new THREE.Group(); field.visible = false; root.add(field);
  const domeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uNoise: { value: noise } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform float uAlpha; uniform sampler2D uNoise; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float n = texture2D(uNoise, vP.xz * 0.25 + vec2(uTime * 0.1, vP.y * 0.1)).r;
        float lines = smoothstep(0.96, 1.0, sin(vP.y * 9.0 - uTime * 3.0 + n * 1.5)) * 0.6;
        float a = (f * 0.5 + lines * 0.22 + 0.02) * uAlpha;
        gl_FragColor = vec4(mix(vec3(0.05, 0.45, 1.0), vec3(0.2, 0.85, 1.0), f + lines), clamp(a, 0.0, 0.85));
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); dome.renderOrder = 10; field.add(dome);
  const floorMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uAlpha; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard;
        float a = atan(p.y, p.x);
        float ring = smoothstep(0.92, 0.96, r) * (1.0 - smoothstep(0.985, 1.0, r));
        float dash = step(0.45, fract(a * 0.95493 * 1.5 + uTime * 0.35));
        float inner = smoothstep(0.58, 0.6, r) * (1.0 - smoothstep(0.62, 0.64, r)) * step(0.5, fract(a * 0.95493 * 2.0 - uTime * 0.5));
        float fill = (1.0 - r) * 0.16 + 0.05;
        float al = (ring * (0.55 + 0.45 * dash) + inner * 0.8 + fill) * uAlpha;
        gl_FragColor = vec4(mix(vec3(0.1, 0.55, 1.0), vec3(0.0, 0.3, 0.9), ring), clamp(al, 0.0, 0.9));
      }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), floorMat); floor.position.y = 0.05; floor.renderOrder = 6; field.add(floor);
  own.push({ dispose() { dome.geometry.dispose(); floor.geometry.dispose(); domeMat.dispose(); floorMat.dispose(); field.removeFromParent(); } });
  let fieldT = 0, fieldR = 5.5, fieldAlpha = 0, fieldArc = 0, spinT = 0;

  // ---- estado visual
  let clock = 0;
  const hd = new THREE.Vector3(...REST_H);
  const tgt: V3 = [...REST_H];
  const T: Record<PK, V3> = { upperArmL: [0, 0, 0], foreArmL: [0, 0, 0], upperArmR: [0, 0, 0], foreArmR: [0, 0, 0], thighL: [0, 0, 0], calfL: [0, 0, 0], thighR: [0, 0, 0], calfR: [0, 0, 0] };
  const pose: VisualPose = {};
  const put = (k: PK, x: number, y: number, z: number) => { T[k][0] = x; T[k][1] = y; T[k][2] = z; pose[k] = T[k]; };
  const putV = (k: PK, a: V3) => put(k, a[0], a[1], a[2]);
  let trailT = 0, headArcT = 0, flightEndT = 9, catchFlash = 0, hitFlash = 0, runePulse = 0;
  const kOf = (c: Combatant) => c.kit as unknown as EstrondoState;
  /**
   * Movimento próprio do Mjölnir, em cima da pegada na mão: molas angulares (inclina para trás ao correr, coice a cada raio,
   * balanço parado), giro em torno do cabo (barreira, voo, ultimate, campo, e um giro raro parado) e giro no ar quando arremessado.
   * Só depende da velocidade, nunca da direção: a varredura de 16 direções do Thor continua com o martelo no mesmo lugar.
   */
  const hm = { p: 0, pv: 0, r: 0, rv: 0, sa: 0, sv: 0, t: 0, next: 9 + Math.random() * 6, twirl: 0, fa: 0 };
  const mQp = new THREE.Quaternion(), mQr = new THREE.Quaternion(), mQs = new THREE.Quaternion(), mQw = new THREE.Quaternion(), mQh = new THREE.Quaternion();
  const mH = new THREE.Vector3(), mP = new THREE.Vector3();
  const AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);
  const TAU = Math.PI * 2;
  const setTgt = (h: V3) => { tgt[0] = h[0]; tgt[1] = h[1]; tgt[2] = h[2]; };
  /** Em repouso/andando o martelo acompanha o antebraço de verdade (balança com o braço, vai para trás ao correr) em vez de ficar travado. */
  let carry = false;
  // capa como mola: reage à velocidade, à virada e ao pouso com um pouco de sobra, e ondula de leve mesmo parado
  const capeW = new THREE.Vector3(), capeV = new THREE.Vector3(), capeT = new THREE.Vector3();
  let lastYaw = 0, yawRate = 0;

  function handle(e: FxEvent, self: Combatant) {
    const d = e.data;
    switch (e.kind) {
      case "telegraph": {
        grab(teles)?.start(d.center as Pt, d.radius as number, d.duration as number);
        if (d.kind === "V") charge = { c: d.center as Pt, r: d.radius as number, until: performance.now() / 1000 + (d.duration as number), dur: d.duration as number };
        break;
      }
      case "ultCancel": teles.forEach((t) => t.hide()); break;
      case "thunder": {
        const c = d.center as Pt, r = d.radius as number;
        skyBolt(c.x, c.z, 1.2);
        grab(columns)?.start(c, r * 0.7, 0.4);
        grab(shocks)?.start(c, r, 0.5);
        burst(c.x, 0.3, c.z, 26, 8);
        for (let i = 0; i < 4; i++) { const a = rnd(0, 6.28), rr = rnd(0.6, r); P1.set(c.x, 0.1, c.z); P2.set(c.x + Math.cos(a) * rr, 0.1, c.z + Math.sin(a) * rr); arc(P1, P2, 0.05, 0.25, 0.4); }
        break;
      }
      case "ultCast": burst(self.pos.x, self.pos.y + 0.5, self.pos.z, 16, 7); break;
      case "ultImpact": {
        const c = d.center as Pt, r = d.radius as number;
        skyBolt(c.x, c.z, 1.8, 0.6); skyBolt(c.x + 0.5, c.z - 0.4, 1.3, 0.5);
        grab(columns)?.start(c, r, 0.6);
        grab(shocks)?.start(c, r * 1.4, 0.7); grab(shocks)?.start(c, r * 2.6, 0.9, CYAN);
        burst(c.x, 0.4, c.z, 60, 11);
        crack.position.set(c.x, 0.035, c.z); crack.scale.setScalar(r * 2 * 2.1); crack.visible = true; crackT = 0;
        for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + rnd(0, 1), rr = rnd(r, r * 2.4); P1.set(c.x, 0.15, c.z); P2.set(c.x + Math.cos(a) * rr, 0.15, c.z + Math.sin(a) * rr); arc(P1, P2, 0.07, 0.4, 0.8); }
        break;
      }
      case "bolt": {
        const c = d.center as Pt;
        skyBolt(c.x, c.z, 0.9, 0.35);
        grab(columns)?.start(c, 1.4, 0.3); grab(shocks)?.start(c, 2.2, 0.4);
        burst(c.x, 0.3, c.z, 12, 6);
        break;
      }
      case "swingHit": {
        const at = d.at as Pt;
        burst(at.x, 1.0, at.z, 12, 6);
        if (hammer) { hammer.localToWorld(P1.copy(HEAD_C)); P2.set(P1.x + rnd(-1, 1), P1.y + rnd(-0.4, 0.8), P1.z + rnd(-1, 1)); arc(P1, P2, 0.05, 0.14, 0.3); }
        break;
      }
      case "hit": {
        const at = d.at as Pt;
        hitFlash = 0.2;
        burst(at.x, at.y + 1, at.z, 8, 5);
        break;
      }
      case "chain": {
        hm.sv += 8;
        const pts = d.points as Pt[];
        for (let i = 0; i + 1 < pts.length; i++) {
          P1.set(pts[i].x, pts[i].y, pts[i].z); P2.set(pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
          const b = arc(P1, P2, 0.14, 0.45, 0.9, CYAN);
          if (b) branches(b, 2, 1.6, 0.05);
          burst(P2.x, P2.y, P2.z, 14, 7);
        }
        if (pts.length === 1) { P1.set(pts[0].x, pts[0].y, pts[0].z); P2.copy(P1); P2.y += 5; arc(P1, P2, 0.12, 0.35, 0.7, CYAN); }
        if (pts.length) burst(pts[0].x, pts[0].y, pts[0].z, 18, 7);
        break;
      }
      case "boltShot": {
        hm.pv -= 3.2; hm.rv += (Math.random() < 0.5 ? -1 : 1) * 1.4; // coice do martelo a cada raio
        const f = d.from as Pt, to = d.to as Pt;
        P1.set(f.x, f.y, f.z); P2.set(to.x, to.y, to.z);
        const b = arc(P1, P2, 0.1, 0.22, 0.5, CYAN);
        if (b) branches(b, 2, 1.2, 0.04);
        burst(to.x, to.y, to.z, d.hit ? 10 : 4, 6);
        break;
      }
      case "barrier": fieldT = d.duration as number; fieldR = 2.4; fieldArc = 0; break;
      case "barrierEnd": fieldT = 0; break;
      case "charged": {
        if (hammer) { hammer.localToWorld(P1.copy(HEAD_C)); burst(P1.x, P1.y, P1.z, 22, 6); for (let i = 0; i < 3; i++) { P2.set(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize().multiplyScalar(1.3).add(P1); arc(P1, P2, 0.05, 0.25, 0.3, CYAN); } }
        break;
      }
      case "hammerThrow": burst(self.pos.x, self.pos.y + 1.3, self.pos.z, 10, 6); break;
      case "hammerTurn": {
        const at = d.at as Pt;
        burst(at.x, at.y, at.z, 22, 8); grab(shocks)?.start(at, 1.6, 0.35);
        break;
      }
      case "hammerCatch": catchFlash = 0.25; hm.sv += 14; hm.pv -= 2.4; break;
      case "detonate": {
        // a carga acumulada estoura em volta do alvo: anel, faíscas e arcos radiais
        const at = d.at as Pt, r = d.radius as number;
        const stk = (d.stacks as number) || 1; hm.sv += 12; hm.pv -= 2;
        grab(shocks)?.start(at, r * (0.7 + 0.2 * stk), 0.4, CYAN); burst(at.x, at.y, at.z, 14 + 8 * stk, 8);
        for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + rnd(0, 1); P1.set(at.x, at.y, at.z); P2.set(at.x + Math.cos(a) * r, Math.max(0.2, at.y + rnd(-0.6, 0.6)), at.z + Math.sin(a) * r); arc(P1, P2, 0.06, 0.28, 0.5, CYAN); }
        break;
      }
      case "barrierWave": {
        const dir = d.dir as Pt, rg = d.range as number;
        for (let i = 0; i < 6; i++) { const sp = rnd(-0.7, 0.7), c = Math.cos(sp), sn = Math.sin(sp); P1.set(self.pos.x, self.pos.y + 1.1, self.pos.z); P2.set(self.pos.x + (dir.x * c - dir.z * sn) * rg, self.pos.y + rnd(0.2, 1.6), self.pos.z + (dir.x * sn + dir.z * c) * rg); arc(P1, P2, 0.07, 0.3, 0.7, CYAN); }
        grab(shocks)?.start({ x: self.pos.x + dir.x * rg * 0.5, z: self.pos.z + dir.z * rg * 0.5 }, rg * 0.6, 0.3);
        burst(self.pos.x + dir.x * 2, self.pos.y + 1, self.pos.z + dir.z * 2, 16, 8);
        break;
      }
      case "trailPoint": {
        const at = d.at as Pt;
        burst(at.x, at.y + 0.15, at.z, 3, 3);
        if (lastTrail.has) { P1.set(lastTrail.x, 0.12, lastTrail.z); P2.set(at.x, 0.12, at.z); arc(P1, P2, 0.05, 0.5, 0.25, CYAN); }
        lastTrail.x = at.x; lastTrail.z = at.z; lastTrail.has = true;
        break;
      }
      case "crater": {
        const c = d.center as Pt, r = d.radius as number;
        crater.position.set(c.x, 0.04, c.z); crater.scale.setScalar(r * 2.3); crater.visible = true; craterT = 0; craterDur = d.duration as number; craterArc = 0;
        break;
      }
      case "field": fieldT = d.duration as number; fieldR = d.radius as number; fieldArc = 0; break;
      case "fieldEnd": fieldT = 0; break;
      case "fieldPulse": burst(self.pos.x + rnd(-2, 2), 0.3, self.pos.z + rnd(-2, 2), 3, 4); break;
      case "flight": flightEndT = 9; trailT = 0; lastTrail.has = false; burst(self.pos.x, self.pos.y + 0.9, self.pos.z, 18, 8); break;
      case "flightEnd": flightEndT = 0; burst(self.pos.x, self.pos.y + 0.9, self.pos.z, 10, 5); break;
    }
  }

  const api: HeroVisual = {
    pose(self) {
      const k = kOf(self);
      carry = false;
      for (const key of V3_KEYS) pose[key] = undefined;
      pose.pitch = pose.roll = pose.spin = pose.flip = pose.lift = undefined;
      setTgt(REST_H);
      // Ultimate: martelo erguido, salto, mergulho de meteoro e agachada no impacto
      if (k.ultT >= 0) {
        if (k.ultLanded >= 0) {
          const e = seg(k.ultLanded, 0, 0.12) * (1 - seg(k.ultLanded, 0.55, 0.9));
          put("upperArmR", -0.2, -0.45 * e - 0.5 * (1 - e), 0.8); put("foreArmR", -0.1, -0.8, 0.55);
          put("upperArmL", 0.4, -0.5, 0.75); put("foreArmL", 0.2, -0.7, 0.6);
          put("thighL", 0.5 * e, -0.75, 0.45 * e + 0.05); put("calfL", 0.25 * e, -0.95, -0.2 * e);
          put("thighR", -0.5 * e, -0.75, 0.45 * e + 0.05); put("calfR", -0.25 * e, -0.95, -0.2 * e);
          setTgt([0.05, -0.97, 0.25]);
          pose.pitch = 0.35 * e;
          return pose;
        }
        const dive = seg(k.ultT / 0.6, 0.42, 0.62);
        put("upperArmR", -0.12, 1, 0.05); put("foreArmR", -0.08, 1, 0.05);
        put("upperArmL", 0.14, 1, 0.1); put("foreArmL", 0.1, 1, 0.1);
        put("thighL", 0.08, -1, 0.1 + 0.5 * (1 - dive)); put("calfL", 0.05, -0.8 - 0.1 * dive, -0.6 * (1 - dive));
        put("thighR", -0.08, -1, 0.0); put("calfR", -0.05, -0.85, -0.5 * (1 - dive));
        setTgt([-0.05, 1, 0.12]);
        pose.pitch = -0.25 * (1 - dive) + 2.45 * dive;
        return pose;
      }
      // Voo do Martelo: corpo deitado na direção do voo, martelo à frente
      if (k.flightT >= 0 || flightEndT < 0.14) {
        const d = k.flightDir, el = Math.asin(Math.max(-1, Math.min(1, d.y)));
        const f = k.flightT >= 0 ? 1 : 1 - flightEndT / 0.14;
        put("upperArmR", -0.08, 1, 0.06); put("foreArmR", -0.05, 1, 0.04);
        put("upperArmL", 0.18, -0.9, -0.3); put("foreArmL", 0.12, -0.95, -0.2);
        put("thighL", 0.08, -1, 0); put("calfL", 0.05, -1, 0.05); put("thighR", -0.08, -1, 0); put("calfR", -0.05, -1, 0.05);
        setTgt([-0.04, 1, 0.08]);
        pose.pitch = (Math.PI / 2 - el) * f;
        return pose;
      }
      // Golpe de Mjölnir: preparo, varrida da direita para a esquerda, recuperação
      if (k.swingT >= 0) {
        const t = k.swingT, a = seg(t, 0, 0.17), b = seg(t, 0.17, 0.26), c = seg(t, 0.4, 0.55);
        const blend = (s: V3[], key: PK | "h") => {
          mix3(tmpA, s[0], s[1], a); mix3(tmpB, tmpA, s[2], b); mix3(tmpA, tmpB, s[0], c);
          if (key === "h") setTgt(tmpA); else putV(key, tmpA);
        };
        blend(SW.urR, "upperArmR"); blend(SW.frR, "foreArmR"); blend(SW.h, "h"); blend(SW.urL, "upperArmL");
        put("foreArmL", 0.3, -0.5, 0.8);
        put("thighL", 0.2, -0.95, 0.25 * b); put("calfL", 0.1, -0.95, -0.25);
        put("thighR", -0.25, -0.9, -0.3 * (1 - c)); put("calfR", -0.1, -0.95, -0.2);
        pose.spin = (-0.55 * a + 1.0 * b) * (1 - c) * 0.9;
        return pose;
      }
      // Golpe Trovão: martelo ao alto chamando o raio, desce junto com o impacto
      if (k.castVT >= 0) {
        const up = seg(k.castVT, 0, 0.18), down = seg(k.castVT, 0.46, 0.6), e = up * (1 - down);
        put("upperArmR", -0.15, -0.9 + 1.9 * e, 0.1 + 0.2 * down); put("foreArmR", -0.08, -0.85 + 1.85 * e, 0.1 + 0.4 * down);
        put("upperArmL", 0.3, -0.9 + 1.5 * e, 0.15); put("foreArmL", 0.2, -0.6 + 1.2 * e, 0.4);
        setTgt([0, -0.93 + 1.93 * e - 0.6 * down, 0.12 + 0.6 * down]);
        return pose;
      }
      // Arremesso: puxa para trás e lança com o braço esticado
      if (k.throwT >= 0) {
        const wnd = seg(k.throwT, 0, 0.11), thr = seg(k.throwT, 0.11, 0.2), out = seg(k.throwT, 0.38, 0.5);
        const e = wnd * (1 - thr), f = thr * (1 - out);
        put("upperArmR", -0.3, -0.95 + 1.35 * e + 1.1 * f, 0.06 - 0.96 * e + 0.9 * f);
        put("foreArmR", -0.1, -0.85 + 1.0 * e + 1.0 * f, 0.5 - 0.8 * e + 0.5 * f);
        put("upperArmL", 0.4, -0.9 + 0.7 * f, 0.1 + 0.6 * f); put("foreArmL", 0.2, -0.6, 0.7);
        setTgt([-0.05, -0.93 + 1.03 * e + 1.03 * f, 0.3 - 1.2 * e + 0.9 * f]);
        pose.spin = -0.4 * e + 0.25 * f;
        return pose;
      }
      // Martelo fora: braço esticado na direção do voo, mão vazia
      if (k.hammerOut) {
        put("upperArmR", -0.2, -0.15, 0.95); put("foreArmR", -0.1, -0.1, 0.98);
        return pose;
      }
      // Campo ligado: postura firme, braços afastados do corpo
      if (k.fieldT > 0) {
        put("upperArmL", 0.55, -0.8, 0.1); put("foreArmL", 0.4, -0.8, 0.45);
        put("upperArmR", -0.55, -0.8, 0.1); put("foreArmR", -0.35, -0.75, 0.5);
        setTgt([-0.3, -0.9, 0.3]);
        return pose;
      }
      carry = true;
      return null;
    },

    update(self, events, dt) {
      clock += dt;
      const k = kOf(self);
      flightEndT += dt; catchFlash = Math.max(0, catchFlash - dt); hitFlash = Math.max(0, hitFlash - dt);
      if (k.flightT >= 0) flightEndT = 9;

      for (const e of events) if (e.owner === self.id) handle(e, self);

      // recentra o corpo inclinado (o pivô gira nos pés; o centro do corpo deve seguir a simulação)
      const piv = inst.pivot;
      _a.set(0, 0.9, 0); _b.copy(_a).applyQuaternion(piv.quaternion); piv.position.add(_a.sub(_b));
      piv.updateMatrixWorld(true);

      // ---- martelo na mão (mesma lógica do lobby), com direção suavizada
      if (hammer) {
        const kk = 1 - Math.exp(-16 * dt);
        hd.x += (tgt[0] - hd.x) * kk; hd.y += (tgt[1] - hd.y) * kk; hd.z += (tgt[2] - hd.z) * kk;
        hd.normalize();
        hammer.visible = !k.hammerOut;
        if (carry && prenderMartelo(inst)) {
          // parado, andando ou correndo: o martelo está preso ao punho, acompanha o braço do clipe
          hammer.updateWorldMatrix(true, true);
        } else if (carry && inst.rig.handR) {
          // soquete fixo na mão: posição e giro LOCAIS do osso, iguais em qualquer direção, velocidade ou clipe
          piv.getWorldQuaternion(_pq);
          inst.rig.handR.getWorldQuaternion(_hq); inst.rig.handR.getWorldPosition(_c);
          _c.add(_hp.copy(socketDe(inst).p).applyQuaternion(_hq));
          _q.copy(_hq).multiply(socketDe(inst).q);
          piv.worldToLocal(_c);
          hammer.position.copy(_c);
          hammer.quaternion.copy(_pq).invert().multiply(_q);
          hammer.updateWorldMatrix(true, true);
        } else if (inst.rig.handR) {
          // pose procedural (ataque, voo, campo): a direção do martelo vem dos keyframes, suavizada
          piv.getWorldQuaternion(_pq);
          inst.rig.handR.getWorldPosition(_c);
          _d.copy(hd).applyQuaternion(_pq);
          _q.setFromUnitVectors(Y, _d);
          _c.addScaledVector(_d, 0.2);
          piv.worldToLocal(_c);
          hammer.position.copy(_c);
          hammer.quaternion.copy(_pq).invert().multiply(_q);
          hammer.updateWorldMatrix(true, true);
        }
        // ---- movimento próprio do martelo (mola em torno da mão + giro no cabo)
        {
          hm.t += dt;
          const speed = Math.hypot(self.vel.x, self.vel.z), sp01 = Math.min(1, speed / 2); // satura cedo: andar de frente, de lado ou de costas dá a mesma inclinação
          const flying = k.flightT >= 0, ultUp = k.ultT >= 0 && k.ultLanded < 0, casting = k.castVT >= 0;
          const busy = flying || ultUp || casting || k.barrier || k.fieldT > 0 || k.boltT >= 0 || speed > 0.3;
          const pitchT = -0.3 * sp01 + (flying ? -0.55 : 0) + Math.sin(hm.t * 1.3) * 0.02;
          const rollT = Math.sin(hm.t * 0.9 + 1) * 0.02 + k.stacksNear * 0.015;
          hm.pv += ((pitchT - hm.p) * 70 - hm.pv * 9) * dt; hm.p += hm.pv * dt;
          hm.rv += ((rollT - hm.r) * 70 - hm.rv * 9) * dt; hm.r += hm.rv * dt;
          if (!busy && hm.twirl <= 0 && hm.t >= hm.next) { hm.twirl = 0.9; hm.next = hm.t + 10 + Math.random() * 8; } // gesto raro: giro do martelo parado
          if (hm.twirl > 0) hm.twirl -= dt;
          const rate = k.barrier ? 14 : flying ? 22 : ultUp ? 7 : casting ? 5 : k.fieldT > 0 ? 3.5 : hm.twirl > 0 ? 9 : 0;
          hm.sv += (rate - hm.sv) * Math.min(1, 6 * dt); hm.sa += hm.sv * dt;
          if (rate === 0 && Math.abs(hm.sv) < 0.6) hm.sa -= (hm.sa - Math.round(hm.sa / TAU) * TAU) * Math.min(1, 8 * dt); // volta ao ângulo da mão
          if (inst.rig.handR && (Math.abs(hm.p) + Math.abs(hm.r) > 0.002 || Math.abs(hm.sa) > 0.002)) {
            hammer.updateWorldMatrix(true, false);
            hammer.getWorldPosition(mP); hammer.getWorldQuaternion(mQw); inst.rig.handR.getWorldPosition(mH); inst.pivot.getWorldQuaternion(mQh);
            // eixos do próprio martelo (cabo = Y): a inclinação é medida na mão, então é igual em qualquer direção e clipe
            mQp.setFromAxisAngle(AX, hm.p); mQr.setFromAxisAngle(AZ, hm.r); mQs.setFromAxisAngle(Y, hm.sa);
            mQp.multiply(mQr).multiply(mQs);                // giro local Rl
            mQr.copy(mQw).multiply(mQp).multiply(mQs.copy(mQw).invert()); // Rw = Qw * Rl * Qw^-1
            mP.sub(mH).applyQuaternion(mQr).add(mH); mQw.multiply(mQp);
            inst.pivot.worldToLocal(mP);
            hammer.position.copy(mP);
            hammer.quaternion.copy(mQh).invert().multiply(mQw);
            hammer.updateWorldMatrix(true, true);
          }
        }
        // runas pulsando: mais fortes com as pilhas por perto, ofuscantes quando a cadeia está pronta
        const cargo = k.stacksNear;
        runePulse += dt * (k.charged || cargo >= 3 ? 14 : 4 + cargo * 3);
        const base = k.charged || cargo >= 3 ? 0.8 : 0.3 + cargo * 0.17 + (hitFlash > 0 ? 0.3 : 0);
        const pulse = Math.min(1, base + 0.2 * Math.sin(runePulse) + (k.charged || k.stacksNear >= 3 ? 0.15 * Math.random() : 0));
        for (const m of runeMats) m.color.setRGB(0.55 + 0.45 * pulse, 0.7 + 0.3 * pulse, 1);
        outlineMat.color.setHex(k.charged ? WHITE : CYAN); outlineMat.opacity = 0.35 + 0.6 * pulse;
        if ((k.charged || k.stacksNear >= 2) && !k.hammerOut) {
          headArcT -= dt;
          if (headArcT <= 0) {
            headArcT = rnd(0.06, 0.14);
            hammer.localToWorld(P1.copy(HEAD_C));
            P2.set(rnd(-1, 1), rnd(-0.4, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.6, 1.2)).add(P1);
            arc(P1, P2, 0.035, 0.12, 0.2);
          }
        }
        if (catchFlash > 0 && inst.rig.handR) { inst.rig.handR.getWorldPosition(P1); burst(P1.x, P1.y, P1.z, 2, 3); }
      }

      // ---- martelo voando (Q): cópia solta que gira de ponta a ponta, com rastro de relâmpago
      let proj: { pos: Pt; vel: Pt; data: unknown } | null = null;
      if (k.hammerOut) for (const p of ctx.world.projectiles) if (p.owner === self && p.tag === "Q" && !p.dead) { proj = p; break; }
      if (flyer) {
        flyer.visible = !!proj;
        if (proj) {
          flyer.position.set(proj.pos.x, proj.pos.y, proj.pos.z);
          _a.set(proj.vel.x, proj.vel.y, proj.vel.z).normalize();
          _b.crossVectors(_a, Y).normalize();
          _c.crossVectors(_b, _a);
          hm.fa += ((proj.data as { phase?: string }).phase === "back" ? -26 : 20) * dt; // vai girando para um lado e volta girando para o outro
          const ang = hm.fa;
          _d.copy(_a).multiplyScalar(Math.cos(ang)).addScaledVector(_c, Math.sin(ang));
          flyer.quaternion.setFromUnitVectors(Y, _d);
          trailT -= dt;
          if (trailT <= 0) {
            trailT = 0.03;
            P1.copy(flyer.position);
            P2.copy(P1).addScaledVector(_a, -rnd(1.2, 2.4)).addScaledVector(_b, rnd(-0.5, 0.5));
            arc(P1, P2, 0.04, 0.16, 0.3);
            if (Math.random() < 0.5) burst(P1.x, P1.y, P1.z, 1, 2);
          }
        }
      }

      // ---- trilha elétrica do Voo do Martelo
      if (k.flightT >= 0) {
        trailT -= dt;
        if (trailT <= 0) {
          trailT = 0.04;
          const d = k.flightDir;
          P1.set(self.pos.x, self.pos.y + 0.9, self.pos.z);
          for (let i = 0; i < 1; i++) {
            P2.set(P1.x - d.x * rnd(1.5, 3.5) + rnd(-0.8, 0.8), P1.y - d.y * rnd(1.5, 3.5) + rnd(-0.8, 0.8), P1.z - d.z * rnd(1.5, 3.5) + rnd(-0.8, 0.8));
            P3.set(P1.x + rnd(-0.4, 0.4), P1.y + rnd(-0.4, 0.4), P1.z + rnd(-0.4, 0.4));
            arc(P3, P2, 0.035, 0.2, 0.4);
          }
          burst(P1.x, P1.y, P1.z, 2, 3);
        }
      }

      // barreira: o raio elétrico acompanha o dano absorvido
      if (k.barrier) fieldR = Math.min(4.5, 2.2 + k.absorbed * 0.025) + 0.2; // espelha EST.rmbRadius/rmbGrow/rmbMaxRadius (sem importar o kit: evita ciclo)
      // cratera da Ultimate: pulsa e solta arcos enquanto a área está eletrificada
      if (craterT >= 0) {
        craterT += dt;
        const fade = craterT < 0.15 ? craterT / 0.15 : Math.max(0, 1 - (craterT - craterDur) / 0.6);
        craterMat.opacity = fade * (0.7 + 0.3 * Math.sin(clock * 6));
        if (craterT < craterDur) {
          craterArc -= dt;
          if (craterArc <= 0) { craterArc = 0.11; const a = rnd(0, 6.28), rr = rnd(0.4, 4.2); P1.set(crater.position.x + Math.cos(a) * rr, 0.1, crater.position.z + Math.sin(a) * rr); P2.set(P1.x + rnd(-0.6, 0.6), rnd(0.8, 1.8), P1.z + rnd(-0.6, 0.6)); arc(P1, P2, 0.03, 0.15, 0.3, CYAN); }
        }
        if (craterT > craterDur + 0.6) { craterT = -1; crater.visible = false; }
      }

      // ---- campo elétrico
      if (fieldT > 0 || fieldAlpha > 0.01) {
        fieldT -= dt;
        const on = fieldT > 0;
        fieldAlpha += ((on ? 1 : 0) - fieldAlpha) * (1 - Math.exp(-(on ? 10 : 6) * dt));
        field.visible = fieldAlpha > 0.01;
        field.position.set(self.pos.x, 0, self.pos.z);
        const sc = fieldR * (0.35 + 0.65 * Math.min(1, fieldAlpha * 1.4));
        dome.scale.setScalar(sc); floor.scale.setScalar(sc);
        domeMat.uniforms.uTime.value = clock; domeMat.uniforms.uAlpha.value = fieldAlpha;
        floorMat.uniforms.uTime.value = clock; floorMat.uniforms.uAlpha.value = fieldAlpha;
        if (on) {
          fieldArc -= dt;
          if (fieldArc <= 0) {
            fieldArc = 0.07;
            const a1 = rnd(0, Math.PI * 2), a2 = a1 + rnd(-0.7, 0.7), h2 = rnd(0.2, 3.2);
            P1.set(self.pos.x + Math.cos(a1) * rnd(0.6, 1.4), self.pos.y + rnd(0.3, 1.5), self.pos.z + Math.sin(a1) * rnd(0.6, 1.4));
            const rr = fieldR * Math.sqrt(Math.max(0.05, 1 - (h2 / fieldR) ** 2));
            P2.set(self.pos.x + Math.cos(a2) * rr, h2, self.pos.z + Math.sin(a2) * rr);
            arc(P1, P2, 0.03, 0.14, 0.7);
          }
          // barreira giratória: dois arcos de raio orbitam o herói, o que dá o efeito de rotação
          spinT -= dt;
          if (spinT <= 0 && fieldR < 4) {
            spinT = 0.05;
            const sa = clock * 7;
            for (let q = 0; q < 2; q++) {
              const b0 = sa + q * Math.PI, b1 = b0 + 0.75;
              P1.set(self.pos.x + Math.cos(b0) * 1.9, self.pos.y + 1.1, self.pos.z + Math.sin(b0) * 1.9);
              P2.set(self.pos.x + Math.cos(b1) * 1.9, self.pos.y + 1.1 + Math.sin(clock * 9 + q) * 0.35, self.pos.z + Math.sin(b1) * 1.9);
              arc(P1, P2, 0.02, 0.08, 0.35);
            }
          }
        }
      }

      // ---- capa: mola em espaço do mundo (vento oposto à velocidade + virada + brisa), depois levada ao espaço do mesh
      if (capeMesh) {
        capeU.uTime.value = clock;
        let dy = self.yaw - lastYaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
        lastYaw = self.yaw; yawRate += ((dt > 0 ? dy / dt : 0) - yawRate) * Math.min(1, dt * 10);
        const fx = Math.sin(self.yaw), fz = Math.cos(self.yaw); // frente do personagem (xz)
        const turn = Math.max(-6, Math.min(6, yawRate)) * 0.035; // a capa fica para trás de quem vira
        capeT.set(-self.vel.x * 0.06 + fz * turn - fx * 0.02 * Math.sin(clock * 1.3), -self.vel.y * 0.04 + 0.02, -self.vel.z * 0.06 - fx * turn - fz * 0.02 * Math.sin(clock * 1.3));
        const step = Math.min(dt, 1 / 30);
        capeV.x += ((capeT.x - capeW.x) * 70 - capeV.x * 7.5) * step; capeV.y += ((capeT.y - capeW.y) * 70 - capeV.y * 7.5) * step; capeV.z += ((capeT.z - capeW.z) * 70 - capeV.z * 7.5) * step;
        capeW.addScaledVector(capeV, step);
        _m.copy((capeMesh as THREE.Mesh).matrixWorld).invert();
        _a.copy(capeW);
        const l = _a.length();
        if (l > 1e-5) _a.transformDirection(_m).multiplyScalar(l / Math.max(0.2, inst.scale));
        capeU.uWind.value.copy(_a);
        capeU.uAmp.value = 0.026 + Math.min(0.06, Math.hypot(self.vel.x, self.vel.z) * 0.007);
      }

      for (const b of bolts) b.tick(dt);
      for (const t of teles) t.tick(dt);
      for (const s of shocks) s.tick(dt);
      for (const c of columns) c.tick(dt);
      sparks.tick(dt);
      if (charge) {
        const left = charge.until - performance.now() / 1000;
        if (left <= 0) charge = null;
        else {
          const p = 1 - left / charge.dur;                       // 0 -> 1: cada vez mais intenso
          if (rnd(0, 1) < 0.25 + 0.7 * p) {
            const a = rnd(0, 6.28), rr = charge.r * rnd(0.3, 1);
            P1.set(charge.c.x + Math.cos(a) * rr, 0.1, charge.c.z + Math.sin(a) * rr); P2.set(charge.c.x, 0.1 + 6 * p, charge.c.z);
            arc(P1, P2, 0.03 + 0.04 * p, 0.12, 0.3);
            burst(P1.x, 0.2, P1.z, 2, 3);
          }
        }
      }
      if (crackT >= 0) {
        crackT += dt;
        (crack.material as THREE.MeshBasicMaterial).opacity = crackT < 0.08 ? crackT / 0.08 : Math.max(0, 1 - (crackT - 3.5) / 1.5);
        if (crackT > 5) { crackT = -1; crack.visible = false; }
      }
    },

    dispose() {
      if (hammer) hammer.visible = true;
      if (capeMesh && capeOrig) (capeMesh as THREE.Mesh).material = capeOrig;
      (capeMat as THREE.Material | null)?.dispose();
      bolts.forEach((b) => b.dispose()); teles.forEach((t) => t.dispose()); shocks.forEach((s) => s.dispose()); columns.forEach((c) => c.dispose());
      sparks.dispose();
      crack.geometry.dispose(); (crack.material as THREE.Material).dispose(); crackTex.dispose();
      crater.geometry.dispose(); craterMat.dispose(); craterTex.dispose();
      own.forEach((o) => o.dispose());
      root.removeFromParent();
    },
  };
  return api;
};
  const _hq = new THREE.Quaternion(), _hp = new THREE.Vector3();
