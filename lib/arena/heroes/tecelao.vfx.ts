import * as THREE from "three";
import type { Combatant, FxEvent } from "../core/kit";
import type { HeroVisual, VisualCtx, VisualPose } from "../render/visual";

/**
 * Camada visual do Tecelão: pose ágil, fios de teia (um InstancedMesh só), malhas de teia nos alvos,
 * discos das armadilhas, arcos do Sentido Aranha e as ondas da Rajada Sísmica.
 * Tudo em pools criados uma vez; nada de PointLight, nada de alocar por quadro.
 * Os eventos que ele entende estão listados no cabeçalho do kit (tecelao.ts).
 */

type V3 = [number, number, number];
const SEGS = ["upperArmL", "foreArmL", "upperArmR", "foreArmR", "thighL", "calfL", "footL", "thighR", "calfR", "footR"] as const;
type Seg = (typeof SEGS)[number];
type Table = Record<Seg, V3>;

const RED = new THREE.Color("#ff3355");
/** Fio de teia: branco-acinzentado fibroso, não branco puro. Branco puro sem tone mapping vira neon e entra no bloom; o brilho forte fica para energia de verdade (repulsor, raios). */
const FIBRA = "#d8e2ec";
const WHITE = new THREE.Color(FIBRA);
const DARK = new THREE.Color("#3a1424");
const DEEP = new THREE.Color("#e0203f");
const TAU = Math.PI * 2;
/** Clipe de balanço embutido no modelo novo (1,75 s): 0–0,85 s agacha e estica pendurado na teia; a partir de 0,95 s é a soltura. */
const SW_SIGN_P = 1, SW_SIGN_R = -1;
const SWING_CLIP = "Object_5Action", SWING_HOLD = 0.85, SWING_REL = 0.95, SWING_END = 1.7;
const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

// ---- poses base (espaço do personagem: +x esquerda, +y cima, +z frente) ----
const IDLE: Table = {
  upperArmL: [0.45, -0.72, 0.3], foreArmL: [0.1, 0.35, 0.93], upperArmR: [-0.45, -0.72, 0.3], foreArmR: [-0.1, 0.35, 0.93],
  thighL: [0.34, -0.82, 0.42], calfL: [0.12, -0.93, -0.35], footL: [0, -0.15, 1],
  thighR: [-0.3, -0.85, -0.3], calfR: [-0.1, -0.9, -0.4], footR: [0, -0.15, 1],
};
const AIR: Table = {
  upperArmL: [0.92, -0.25, 0.2], foreArmL: [0.9, 0.3, 0.3], upperArmR: [-0.92, -0.25, 0.2], foreArmR: [-0.9, 0.3, 0.3],
  thighL: [0.22, -0.55, 0.8], calfL: [0.1, -0.95, -0.3], footL: [0, -0.4, 1],
  thighR: [-0.2, -0.7, 0.68], calfR: [-0.1, -0.9, -0.42], footR: [0, -0.4, 1],
};
const TUCK: Table = {
  upperArmL: [0.3, -0.55, 0.78], foreArmL: [0.05, -0.5, 0.86], upperArmR: [-0.3, -0.55, 0.78], foreArmR: [-0.05, -0.5, 0.86],
  thighL: [0.15, -0.15, 0.98], calfL: [0.1, -0.55, -0.83], footL: [0, -0.3, 1],
  thighR: [-0.15, -0.15, 0.98], calfR: [-0.1, -0.55, -0.83], footR: [0, -0.3, 1],
};
const SPREAD: Table = {
  upperArmL: [0.97, 0.12, 0.2], foreArmL: [0.98, 0.15, 0.1], upperArmR: [-0.97, 0.12, 0.2], foreArmR: [-0.98, 0.15, 0.1],
  thighL: [0.25, -0.5, 0.82], calfL: [0.1, -0.9, -0.4], footL: [0, -0.4, 1],
  thighR: [-0.25, -0.5, 0.82], calfR: [-0.1, -0.9, -0.4], footR: [0, -0.4, 1],
};
const SLAM: Table = {
  upperArmL: [0.4, -0.85, 0.35], foreArmL: [0.25, -1, 0.35], upperArmR: [-0.4, -0.85, 0.35], foreArmR: [-0.25, -1, 0.35],
  thighL: [0.35, -0.45, 0.82], calfL: [0.12, -1, -0.2], footL: [0, -0.1, 1],
  thighR: [-0.35, -0.45, 0.82], calfR: [-0.12, -1, -0.2], footR: [0, -0.1, 1],
};
const ZIP_TRAIL: Table = {
  ...IDLE,
  thighL: [0.12, -0.85, -0.45], calfL: [0.05, -0.55, -0.83], footL: [0, -0.5, 0.9],
  thighR: [-0.12, -0.8, -0.55], calfR: [-0.05, -0.5, -0.86], footR: [0, -0.5, 0.9],
};

// ---- helpers sem alocação ----
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const Y = new THREE.Vector3(0, 1, 0);

/** Direção do mundo para o espaço do personagem (+x esquerda, +y cima, +z frente), normalizada. */
function toLocal(yaw: number, wx: number, wy: number, wz: number, out: V3) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  let x = -wx * cy + wz * sy, z = -wx * sy - wz * cy;
  const l = Math.hypot(x, wy, z) || 1;
  x /= l; z /= l; out[0] = x; out[1] = wy / l; out[2] = z;
}

const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };

/** Rede de teia ao redor do corpo: esfera em arame com os vértices bagunçados (igual nas emendas). */
function netGeometry() {
  const s = new THREE.SphereGeometry(0.62, 9, 7);
  const p = s.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = Math.round(p.getX(i) * 1000) / 1000, y = Math.round(p.getY(i) * 1000) / 1000, z = Math.round(p.getZ(i) * 1000) / 1000;
    const k = 1 + (hash(x, y, z) - 0.5) * 0.22;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  const wf = new THREE.WireframeGeometry(s);
  s.dispose();
  return wf;
}

/** Disco de teia no plano XZ com raio 1: raios + anéis que afundam entre um raio e outro. */
function discGeometry(spokes: number, rings: number[]) {
  const pts: number[] = [];
  const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < spokes; i++) { const [x, z] = at((i / spokes) * TAU, 1); pts.push(0, 0, 0, x, 0, z); }
  for (const r of rings) {
    for (let i = 0; i < spokes; i++) {
      const a0 = (i / spokes) * TAU, a1 = ((i + 1) / spokes) * TAU;
      const [x0, z0] = at(a0, r), [x1, z1] = at(a1, r), [xm, zm] = at((a0 + a1) / 2, r * 0.86);
      pts.push(x0, 0, z0, xm, 0, zm, xm, 0, zm, x1, 0, z1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

const SPOKES: V3[] = Array.from({ length: 12 }, (_, i) => {
  const y = 1 - (i / 11) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r] as V3;
});

/** Todos os fios finos da cena num InstancedMesh (uma chamada de desenho). */
class StrandPool {
  readonly mesh: THREE.InstancedMesh;
  /** Contorno escuro desenhado antes, sem escrever profundidade: o fio claro fica por cima (um cilindro dentro de outro ficaria escondido). */
  readonly outline: THREE.InstancedMesh;
  private n = 0;
  private n2 = 0;
  private readonly cap: number;
  constructor(cap: number) {
    this.cap = cap;
    const geo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, WHITE);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    const omat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthWrite: false });
    this.outline = new THREE.InstancedMesh(geo, omat, cap);
    this.outline.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.outline.setColorAt(0, DARK);
    this.outline.frustumCulled = false; this.outline.renderOrder = -1; this.outline.count = 0;
  }
  begin() { this.n = 0; this.n2 = 0; }
  seg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, col: THREE.Color, edge = false) {
    if ((edge ? this.n2 : this.n) >= this.cap || r <= 0) return;
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
    if (l < 1e-5) return;
    _v.set(dx / l, dy / l, dz / l);
    _q.setFromUnitVectors(Y, _v);
    _v2.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    _s.set(r, l, r);
    if (edge) { this.outline.setMatrixAt(this.n2, _m.compose(_v2, _q, _s)); this.outline.setColorAt(this.n2, col); this.n2++; return; }
    this.mesh.setMatrixAt(this.n, _m.compose(_v2, _q, _s));
    this.mesh.setColorAt(this.n, col);
    this.n++;
  }
  /** Fio elástico entre dois pontos: balança de lado com `amp` e cai um pouco com `sag`. */
  /** Fio com contorno escuro: o piso e o céu do palco são claros e a teia branca some. */
  rope(ax: number, ay: number, az: number, bx: number, by: number, bz: number, segs: number, amp: number, sag: number, phase: number, r: number, col: THREE.Color) {
    this.ropeRaw(ax, ay, az, bx, by, bz, segs, amp, sag, phase, r * 1.7, DARK, true);
    this.ropeRaw(ax, ay, az, bx, by, bz, segs, amp, sag, phase, r, col);
  }
  /**
   * Fio de teia de verdade: fio central + dois fios finos trançados em volta + fibras laterais e pontes de seda.
   * Perto da mão (`clear` metros) fica só o fio central, para o centro da tela continuar limpo; o trançado nasce logo depois e some de novo na âncora.
   */
  silk(ax: number, ay: number, az: number, bx: number, by: number, bz: number, segs: number, amp: number, phase: number, r: number, clear: number, twist: number) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
    if (len < 0.5) return;
    const fx = dx / len, fy = dy / len, fz = dz / len;
    // base do plano perpendicular ao fio: u = fio x cima, w = fio x u
    let ux = -fz; const uy = 0; let uz = fx; // fio x cima, com cima = (0,1,0)
    let ul = Math.hypot(ux, uz); if (ul < 1e-4) { ux = 1; uz = 0; ul = 1; }
    ux /= ul; uz /= ul;
    const wx = fy * uz - fz * uy, wy = fz * ux - fx * uz, wz = fx * uy - fy * ux;
    const at = (k: number, out: number[]) => { // ponto do fio central em k (vibra de leve com amp)
      const bell = Math.sin(Math.PI * k), off = amp * bell * Math.sin(phase + k * 7);
      out[0] = ax + dx * k + ux * off; out[1] = ay + dy * k + amp * 0.4 * bell * Math.cos(phase * 1.3 + k * 9); out[2] = az + dz * k + uz * off;
    };
    const P = [0, 0, 0], Q = [0, 0, 0];
    let tw1 = [0, 0, 0], tw2 = [0, 0, 0], have = false;
    at(0, P);
    for (let i = 1; i <= segs; i++) {
      const k = i / segs, dist = k * len;
      at(k, Q);
      this.seg(P[0], P[1], P[2], Q[0], Q[1], Q[2], r * 1.9, DARK, true);
      this.seg(P[0], P[1], P[2], Q[0], Q[1], Q[2], r, WHITE);
      // trançado: raio cresce depois de `clear` m e fecha na âncora
      const gain = Math.min(1, Math.max(0, (dist - clear) / 1.6)) * Math.min(1, Math.max(0, (len - dist) / 1.2));
      if (gain > 0.02) {
        const rad = 0.075 * gain, a = twist * dist + phase * 0.3;
        const c = Math.cos(a), sn = Math.sin(a);
        const n1 = [Q[0] + (ux * c + wx * sn) * rad, Q[1] + (uy * c + wy * sn) * rad, Q[2] + (uz * c + wz * sn) * rad];
        const n2 = [Q[0] - (ux * c + wx * sn) * rad, Q[1] - (uy * c + wy * sn) * rad, Q[2] - (uz * c + wz * sn) * rad];
        if (have) {
          this.seg(tw1[0], tw1[1], tw1[2], n1[0], n1[1], n1[2], r * 0.42, WHITE);
          this.seg(tw2[0], tw2[1], tw2[2], n2[0], n2[1], n2[2], r * 0.42, WHITE);
          // ponte de seda entre os dois fios a cada 3 segmentos (a "escada" da teia)
          if (i % 3 === 0) this.seg(n1[0], n1[1], n1[2], n2[0], n2[1], n2[2], r * 0.3, WHITE);
          // fibra solta para fora, alternando o lado
          if (i % 2 === 0) { const sg = (i / 2) % 2 ? 1 : -1, fl = 0.16 * gain; this.seg(Q[0], Q[1], Q[2], Q[0] + (wx * sg + ux * 0.4) * fl, Q[1] + (wy * sg + uy * 0.4) * fl, Q[2] + (wz * sg + uz * 0.4) * fl, r * 0.3, WHITE); }
        }
        tw1 = n1; tw2 = n2; have = true;
      } else have = false;
      P[0] = Q[0]; P[1] = Q[1]; P[2] = Q[2];
    }
  }
  private ropeRaw(ax: number, ay: number, az: number, bx: number, by: number, bz: number, segs: number, amp: number, sag: number, phase: number, r: number, col: THREE.Color, edge = false) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    // lado = dir x cima (se o fio for vertical, usa X)
    let sx = dz, sz = -dx; const sl = Math.hypot(sx, sz);
    if (sl < 1e-4) { sx = 1; sz = 0; } else { sx /= sl; sz /= sl; }
    let px = ax, py = ay, pz = az;
    for (let i = 1; i <= segs; i++) {
      const k = i / segs, bell = Math.sin(Math.PI * k);
      const off = amp * bell * Math.sin(phase + k * 7);
      const x = ax + dx * k + sx * off, y = ay + dy * k - sag * bell + amp * 0.4 * bell * Math.cos(phase * 1.3 + k * 9), z = az + dz * k + sz * off;
      this.seg(px, py, pz, x, y, z, r, col, edge);
      px = x; py = y; pz = z;
    }
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.outline.count = this.n2;
    this.outline.instanceMatrix.needsUpdate = true;
    if (this.outline.instanceColor) this.outline.instanceColor.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); (this.outline.material as THREE.Material).dispose(); this.mesh.dispose(); this.outline.dispose(); }
}

interface Ring { mesh: THREE.Mesh; on: boolean; t0: number; dur: number; x: number; y: number; z: number; r0: number; r1: number }
interface Splat { on: boolean; t0: number; dur: number; x: number; y: number; z: number; size: number; red: boolean }
/**
 * Fio do disparo: linha do pulso à ponta com um deslocamento por ponto (mola amortecida acoplada aos vizinhos = onda de corda).
 * A linha base segue a ponta sem estourar; o deslocamento é que balança, sacode e cai. Depois do acerto a ponta fica grudada,
 * a mão larga o fio, ele se recolhe até a ponta cedendo ao peso e some.
 */
const BN = 16;
interface Bolt { on: boolean; id: number; hand: number; mesh: THREE.Object3D; t0: number; live: boolean; drop: number; off: Float32Array; vel: Float32Array; head: THREE.Vector3; dir: THREE.Vector3; tail: THREE.Vector3 }
interface Web { net: THREE.LineSegments; disc: THREE.LineSegments; on: boolean; id: string; root: boolean; t0: number; fade: number }
interface FieldVis { group: THREE.Group; disc: THREE.LineSegments; fill: THREE.Mesh; on: boolean; id: number; t0: number; r: number; dur: number; dying: number }
interface Capsule { mesh: THREE.Mesh; on: boolean; t0: number; dur: number; from: THREE.Vector3; to: THREE.Vector3; hand: number }

interface TecKit { cling: boolean; clingDir: { x: number; z: number }; zip: { active: boolean; t: number; target: { x: number; y: number; z: number }; hand: number } | null; aim: { x: number; y: number; z: number }; fields: { id: number }[] }

export function createTecelaoVisualImpl(ctx: VisualCtx): HeroVisual {
  const { inst, fxRoot, world } = ctx;
  const root = new THREE.Group();
  root.name = "tecelao-vfx";
  fxRoot.add(root);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const mkMat = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };
  const mkGeo = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };

  const strands = new StrandPool(520);
  root.add(strands.outline, strands.mesh);

  // ---- pools ----
  const glow = (color: string, opacity = 1) => mkMat(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  const ringGeo = mkGeo(new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2));
  const rings: Ring[] = Array.from({ length: 6 }, () => {
    const mesh = new THREE.Mesh(ringGeo, glow(FIBRA, 0)); mesh.visible = false; mesh.frustumCulled = false; root.add(mesh);
    return { mesh, on: false, t0: 0, dur: 1, x: 0, y: 0, z: 0, r0: 0, r1: 1 };
  });
  const splats: Splat[] = Array.from({ length: 8 }, () => ({ on: false, t0: 0, dur: 0.4, x: 0, y: 0, z: 0, size: 1, red: false }));
  const bolts: Bolt[] = Array.from({ length: 5 }, () => {
    // ponta: uma teia de aranha pequena (raios e anéis finos) de frente para a direção do voo, girando
    const mesh = new THREE.LineSegments(mkGeo(discGeometry(10, [0.35, 0.65, 1])), mkMat(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })));
    mesh.visible = false; mesh.frustumCulled = false; mesh.scale.setScalar(0.34); root.add(mesh);
    return { on: false, id: 0, hand: 0, mesh, t0: 0, live: false, drop: -1, off: new Float32Array(BN * 3), vel: new Float32Array(BN * 3), head: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), tail: new THREE.Vector3() };
  });
  const netGeo = mkGeo(netGeometry());
  const web12 = mkGeo(discGeometry(12, [0.3, 0.55, 0.8, 1]));
  const lineMat = (opacity = 0.9, color = 0xffffff) => mkMat(new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  const webs: Web[] = Array.from({ length: 6 }, () => {
    const net = new THREE.LineSegments(netGeo, lineMat(0.3, 0xbfe3ff)); net.visible = false; net.frustumCulled = false; root.add(net);
    const disc = new THREE.LineSegments(web12, lineMat(0.95, 0xe0203f)); disc.visible = false; disc.frustumCulled = false; root.add(disc);
    return { net, disc, on: false, id: "", root: false, t0: 0, fade: 0 };
  });
  const fillGeo = mkGeo(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2));
  const fieldVis: FieldVis[] = Array.from({ length: 2 }, () => {
    const group = new THREE.Group(); group.visible = false; root.add(group);
    const disc = new THREE.LineSegments(web12, lineMat(0.95, 0xe8f2ff)); disc.position.y = 0.05; disc.frustumCulled = false;
    const fill = new THREE.Mesh(fillGeo, mkMat(new THREE.MeshBasicMaterial({ color: "#cfe6ff", transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }))); fill.position.y = 0.04;
    group.add(disc, fill);
    return { group, disc, fill, on: false, id: 0, t0: 0, r: 5, dur: 5, dying: -1 };
  });
  const capsules: Capsule[] = Array.from({ length: 2 }, () => {
    const mesh = new THREE.Mesh(mkGeo(new THREE.SphereGeometry(0.2, 10, 8)), mkMat(new THREE.MeshBasicMaterial({ color: "#f4f8ff", toneMapped: false })));
    mesh.visible = false; mesh.frustumCulled = false; root.add(mesh);
    return { mesh, on: false, t0: 0, dur: 0.2, from: new THREE.Vector3(), to: new THREE.Vector3(), hand: 0 };
  });
  const bigDisc = new THREE.LineSegments(mkGeo(discGeometry(24, [0.2, 0.4, 0.6, 0.8, 1])), lineMat(1, 0xe0203f));
  bigDisc.visible = false; bigDisc.frustumCulled = false; bigDisc.position.y = 0.05; root.add(bigDisc);

  // ---- estado ----
  const tmp: V3 = [0, 0, 1], tmp2: V3 = [0, 0, 1];
  const wrist = new THREE.Vector3();
  const act = {
    flipT: -9, flipDur: 0.55, flipDir: 1,
    dodgeT: -9, dodgeDur: 0.35, dodgeFwd: 0, dodgeSide: 0,
    strikeT: -9, strikeStep: 0,
    shotT: -9, shotHand: 0,
    quakeT: -9, quakeDur: 0.45, slamT: -9,
    zipEndT: -9, zipHand: 0, zipAnchor: new THREE.Vector3(),
    swing: false, swingT: -9, swingRel: -9, swP: 0, swR: 0,
    rWebT: -9, rx: 0, ry: 0, rz: 0, rRadius: 6.5,
  };

  const cur: Table = { upperArmL: [0, 0, 0], foreArmL: [0, 0, 0], upperArmR: [0, 0, 0], foreArmR: [0, 0, 0], thighL: [0, 0, 0], calfL: [0, 0, 0], footL: [0, 0, 0], thighR: [0, 0, 0], calfR: [0, 0, 0], footR: [0, 0, 0] };
  const out: VisualPose = { ...cur };
  const copy = (tb: Table) => { for (const k of SEGS) { cur[k][0] = tb[k][0]; cur[k][1] = tb[k][1]; cur[k][2] = tb[k][2]; } };
  const blend = (tb: Table, w: number) => { for (const k of SEGS) { const c = cur[k], b = tb[k]; c[0] += (b[0] - c[0]) * w; c[1] += (b[1] - c[1]) * w; c[2] += (b[2] - c[2]) * w; } };
  const aimSeg = (k: Seg, d: V3, w: number) => { const c = cur[k]; c[0] += (d[0] - c[0]) * w; c[1] += (d[1] - c[1]) * w; c[2] += (d[2] - c[2]) * w; };
  const aimArm = (hand: number, d: V3, w: number) => { aimSeg(hand === 0 ? "upperArmL" : "upperArmR", d, w); aimSeg(hand === 0 ? "foreArmL" : "foreArmR", d, w); };

  const findC = (id: string): Combatant | undefined => { const a = world.combatants; for (let i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return undefined; };
  const wristOf = (hand: number, self: Combatant, outV: THREE.Vector3) => {
    const b = hand === 0 ? inst.rig.handL : inst.rig.handR;
    if (b) b.getWorldPosition(outV); else outV.set(self.pos.x, self.pos.y + 1.3, self.pos.z);
    return outV;
  };

  const spawnRing = (t: number, x: number, y: number, z: number, r0: number, r1: number, dur: number, color: string, delay = 0) => {
    const r = rings.find((q) => !q.on) ?? rings[0];
    r.on = true; r.t0 = t + delay; r.dur = dur; r.x = x; r.y = y + 0.06; r.z = z; r.r0 = r0; r.r1 = r1;
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
  };
  const spawnSplat = (t: number, x: number, y: number, z: number, size: number, red: boolean, dur = 0.4) => {
    const s = splats.find((q) => !q.on) ?? splats[0];
    s.on = true; s.t0 = t; s.dur = dur; s.x = x; s.y = y; s.z = z; s.size = size; s.red = red;
  };
  const addWeb = (id: string, isRoot: boolean, t: number) => {
    let w = webs.find((q) => q.on && q.id === id);
    if (!w) w = webs.find((q) => !q.on) ?? webs[0];
    w.on = true; w.id = id; w.root = isRoot || (w.root && w.id === id); w.t0 = t; w.fade = 1;
  };

  /** Teia presa na âncora durante o balanço: raios e anéis num plano virado para o herói; cresce em 0,15 s. */
  const anchorWeb = (t: number, x: number, y: number, z: number, self: Combatant) => {
    const g = ease((t - act.swingT) / 0.15);
    if (g <= 0) return;
    let nx = self.pos.x - x, ny = self.pos.y + 1 - y, nz = self.pos.z - z; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    let ux = -nz, uz = nx; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const vx = ny * uz, vy = nz * ux - nx * uz, vz = -ny * ux; // n x u
    const R = Math.min(1.3, 0.5 + nl * 0.03) * g, N = 9; // cresce com a distância para continuar legível de longe
    const pt = (a: number, rr: number, o: number[]) => { const c = Math.cos(a) * rr, sn = Math.sin(a) * rr; o[0] = x + nx * 0.04 + ux * c + vx * sn; o[1] = y + ny * 0.04 + vy * sn; o[2] = z + nz * 0.04 + uz * c + vz * sn; };
    const A = [0, 0, 0], B = [0, 0, 0];
    for (let i = 0; i < N; i++) { pt((i / N) * TAU + 0.3, R, A); strands.seg(x, y, z, A[0], A[1], A[2], 0.012, WHITE); }
    for (const f of [0.35, 0.65, 1]) for (let i = 0; i < N; i++) {
      pt((i / N) * TAU + 0.3, R * f, A); pt(((i + 1) / N) * TAU + 0.3, R * f, B);
      // anel levemente frouxo entre os raios: a curva da teia de aranha
      strands.seg(A[0], A[1], A[2], B[0], B[1], B[2], 0.008, WHITE);
    }
  };

  function handle(self: Combatant, ev: FxEvent, t: number) {
    const d = ev.data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    switch (ev.kind) {
      case "webshot": {
        const b = bolts.find((q) => !q.on) ?? bolts[0];
        b.on = true; b.id = d.id; b.hand = d.hand; b.t0 = t; act.shotT = t; act.shotHand = d.hand;
        b.live = true; b.drop = -1;
        // o disparo sai com um chute lateral e um para cima/baixo: a corda chicoteia e acalma sozinha
        wristOf(d.hand, self, wrist);
        const f = d.dir as { x: number; y: number; z: number };
        b.head.set(wrist.x + f.x, wrist.y + f.y, wrist.z + f.z); b.dir.set(f.x, f.y, f.z); b.tail.copy(wrist);
        let sx = f.z, sz = -f.x; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
        const side = d.hand ? -1 : 1;
        for (let i = 0; i < BN; i++) {
          const bell = Math.sin(Math.PI * (i / (BN - 1)));
          b.off[i * 3] = sx * 0.35 * bell * side; b.off[i * 3 + 1] = 0.12 * bell; b.off[i * 3 + 2] = sz * 0.35 * bell * side;
          b.vel[i * 3] = sx * 2.2 * bell * side; b.vel[i * 3 + 1] = 0.9 * bell; b.vel[i * 3 + 2] = sz * 2.2 * bell * side;
        }
        break;
      }
      case "webhit": {
        const at = d.at;
        if (d.kind === "stack") { spawnSplat(t, at.x, at.y + 1.1, at.z, 0.45 + 0.1 * (d.n ?? 1), false, 0.3); if ((d.n ?? 1) >= 3) addWeb(d.target, false, t); }
        else { spawnSplat(t, at.x, at.y + 1.1, at.z, 0.9, false, 0.45); addWeb(d.target, d.kind === "root", t); }
        break;
      }
      case "strike": { act.strikeT = t; act.strikeStep = d.step; break; }
      case "dodge": {
        act.dodgeT = t; act.dodgeDur = d.dur;
        toLocal(self.yaw, d.dir.x, 0, d.dir.z, tmp);
        act.dodgeFwd = tmp[2]; act.dodgeSide = tmp[0];
        spawnRing(t, self.pos.x, self.pos.y, self.pos.z, 0.3, 1.5, 0.35, "#ff3355");
        break;
      }
      case "flip": { act.flipT = t; act.flipDur = d.dur; act.flipDir = d.dir; spawnRing(t, self.pos.x, self.pos.y, self.pos.z, 0.2, 1.1, 0.3, FIBRA); break; }
      case "zip": {
        act.zipHand = d.hand; act.zipAnchor.set(d.target.x, d.target.y, d.target.z); act.zipEndT = -9; spawnSplat(t, d.target.x, d.target.y, d.target.z, 0.7, false, 0.5);
        const clipSwing = !!inst.anim?.has("swing");
        if (d.swing && (clipSwing || inst.layer.has(SWING_CLIP))) {
          // balanço: com o clipe `swing` do Mixamo o animador manda no corpo (locoBrain); sem ele vale a animação do modelo por cima da pose
          act.swing = true; act.swingT = t; act.swingRel = -9; act.swP = 0; act.swR = 0;
          if (!clipSwing) inst.layer.play(SWING_CLIP, { from: 0, speed: 1.35, fade: 0.08 });
          // sem anel na âncora: durante o balanço o centro da tela fica limpo, só o fio
        }
        break;
      }
      case "webPop": { const at = d.at; spawnSplat(t, at.x, at.y, at.z, 1.1, false, 0.5); spawnRing(t, at.x, at.y, at.z, 0.2, 1.4, 0.3, FIBRA); break; }
      case "swingJump": { spawnRing(t, self.pos.x, self.pos.y + 1, self.pos.z, 0.2, 1.0, 0.25, FIBRA); break; }
      case "sling_kick": { spawnRing(t, d.at.x, d.at.y + 0.9, d.at.z, 0.6, d.radius, 0.4, "#ff3355"); spawnRing(t, d.at.x, d.at.y + 0.9, d.at.z, 0.3, d.radius * 0.7, 0.5, FIBRA); break; }
      case "zipEnd": {
        act.zipEndT = t;
        if (act.swing) {
          // soltou a corda: o resto do clipe (corpo estica, braços abertos) vira o lançamento
          act.swing = false; act.swingRel = t;
          if (inst.layer.playing === SWING_CLIP) inst.layer.resume(SWING_REL, 1.25);
        }
        break;
      }
      case "fieldShot": {
        const c = capsules.find((q) => !q.on) ?? capsules[0];
        c.on = true; c.t0 = t; c.dur = d.dur; c.from.set(d.from.x, d.from.y, d.from.z); c.to.set(d.to.x, d.to.y, d.to.z); c.hand = d.hand; act.shotT = t; act.shotHand = d.hand;
        break;
      }
      case "fieldSet": {
        const f = fieldVis.find((q) => !q.on) ?? fieldVis[0];
        f.on = true; f.id = d.id; f.t0 = t; f.r = d.radius; f.dur = d.dur; f.dying = -1; f.group.visible = true; f.group.position.set(d.at.x, d.at.y, d.at.z);
        spawnRing(t, d.at.x, d.at.y + 0.1, d.at.z, 0.5, d.radius * 1.15, 0.45, FIBRA);
        spawnSplat(t, d.at.x, d.at.y + 0.4, d.at.z, d.radius * 0.7, false, 0.55);
        break;
      }
      case "fieldExpire": { const f = fieldVis.find((q) => q.on && q.id === d.id); if (f) f.dying = t; break; }
      case "clingStart": { spawnSplat(t, d.at.x, d.at.y, d.at.z, 0.7, false, 0.35); break; }
      case "wallJump": { spawnRing(t, self.pos.x, self.pos.y + 1, self.pos.z, 0.2, 1.1, 0.3, FIBRA); break; }
      case "quake": { act.quakeT = t; act.quakeDur = d.dur; act.slamT = -9; spawnRing(t, self.pos.x, self.pos.y, self.pos.z, 3.2, 0.4, d.dur, "#ff3355"); break; }
      case "quakeBlast": {
        act.slamT = t; act.rWebT = t; act.rx = d.at.x; act.ry = 0; act.rz = d.at.z; act.rRadius = d.radius;
        spawnRing(t, d.at.x, 0, d.at.z, 0.5, d.radius, 0.5, FIBRA);
        spawnRing(t, d.at.x, 0, d.at.z, 0.3, d.radius * 0.8, 0.5, "#ff3355", 0.08);
        for (const id of d.targets as string[]) addWeb(id, true, t);
        break;
      }
      default: break;
    }
  }

  function updateEffects(self: Combatant, k: TecKit, t: number, dt: number) {
    strands.begin();

    // fio do disparo: linha do pulso à ponta + onda de corda (ver `BN`). A ponta é uma teia girando.
    const step = Math.min(dt, 0.05);
    for (const b of bolts) {
      if (!b.on) continue;
      const p = b.live ? world.projectiles.find((q) => q.id === b.id && !q.dead) : undefined;
      if (b.live && p) { b.head.set(p.pos.x, p.pos.y, p.pos.z); b.dir.set(p.vel.x, p.vel.y, p.vel.z).normalize(); }
      else if (b.live) { b.live = false; b.drop = t; wristOf(b.hand, self, b.tail); }
      const since = b.live ? 0 : t - b.drop;
      if (!b.live && since > 0.5) { b.on = false; b.mesh.visible = false; continue; }
      // ponta de trás: na mão enquanto voa e logo depois do acerto; depois larga e o fio se recolhe até a ponta
      const held = b.live || since < 0.1;
      if (held) wristOf(b.hand, self, b.tail);
      const rec = held ? 0 : Math.min(1, (since - 0.1) / 0.32), rk = rec * rec * (3 - 2 * rec);
      const tx = b.tail.x + (b.head.x - b.tail.x) * rk, ty = b.tail.y + (b.head.y - b.tail.y) * rk, tz = b.tail.z + (b.head.z - b.tail.z) * rk;
      const len = Math.hypot(b.head.x - tx, b.head.y - ty, b.head.z - tz);
      // mola amortecida acoplada aos vizinhos: sag (peso) pequeno no ar e maior depois que a mão solta
      const sag = (b.live ? 0.015 : 0.05 + 0.5 * rec) * Math.min(1, len / 6), K = 150, KC = 260, C = 5.5;
      const n = Math.max(1, Math.ceil(step / 0.006)), h = step / n;
      for (let it = 0; it < n; it++) for (let i = 1; i < BN - 1; i++) {
        const bell = Math.sin(Math.PI * (i / (BN - 1)));
        for (let c = 0; c < 3; c++) {
          const o = b.off[i * 3 + c], tgt = c === 1 ? -sag * bell : 0;
          const a = -K * (o - tgt) - C * b.vel[i * 3 + c] + KC * (b.off[(i - 1) * 3 + c] + b.off[(i + 1) * 3 + c] - 2 * o);
          b.vel[i * 3 + c] += a * h;
        }
        for (let c = 0; c < 3; c++) b.off[i * 3 + c] += b.vel[i * 3 + c] * h;
      }
      const fade = b.live ? 1 : Math.max(0, 1 - Math.max(0, since - 0.1) / 0.4), r = 0.0105 * (0.4 + 0.6 * fade);
      let px = tx, py = ty, pz = tz;
      for (let i = 1; i < BN; i++) {
        const k = i / (BN - 1), x = tx + (b.head.x - tx) * k + b.off[i * 3], y = ty + (b.head.y - ty) * k + b.off[i * 3 + 1], z = tz + (b.head.z - tz) * k + b.off[i * 3 + 2];
        strands.seg(px, py, pz, x, y, z, r * 1.9, DARK, true);
        strands.seg(px, py, pz, x, y, z, r, WHITE);
        px = x; py = y; pz = z;
      }
      // ponta: a teia gira de frente para o voo e some no acerto (o estouro de teia assume)
      b.mesh.visible = b.live;
      if (b.live) {
        b.mesh.position.copy(b.head);
        b.mesh.quaternion.setFromUnitVectors(Y, b.dir);
        b.mesh.rotateY((t - b.t0) * 14);
      }
    }

    // fio do web-zip: elástico, balança no começo e estica quando o corpo acelera
    const z = k.zip;
    if (z?.active && act.swing) {
      // balanço: UM fio fino e esticado do pulso até a âncora (nada de segundo fio trançado perto da câmera)
      const tw = Math.max(0, 1 - (t - act.swingT) / 0.25);
      wristOf(act.zipHand, self, wrist);
      strands.silk(wrist.x, wrist.y, wrist.z, z.target.x, z.target.y, z.target.z, 28, 0.02 + 0.08 * tw, t * 30, 0.017, 3.2, 5.5);
      anchorWeb(t, z.target.x, z.target.y, z.target.z, self);
      // linhas de vento: poucos riscos finos bem afastados do corpo (viram as bordas da tela), no sentido contrário ao movimento
      const spd = Math.hypot(self.vel.x, self.vel.y, self.vel.z);
      if (spd > 11) {
        const f = Math.min(1, (spd - 11) / 14), ux = -self.vel.x / spd, uy = -self.vel.y / spd, uz = -self.vel.z / spd;
        for (let i = 0; i < 4; i++) {
          const a = i * 1.571 + 0.8 + t * 0.6, ox = Math.cos(a) * 2.6, oy = Math.sin(a) * 1.7 + 1.3, oz = Math.sin(a * 1.7) * 1.2;
          const l = (1.2 + 1.8 * f) * (0.6 + 0.4 * Math.sin(t * 7 + i * 2));
          const bx = self.pos.x + ox - ux * 0.5, by = self.pos.y + oy, bz = self.pos.z + oz - uz * 0.5;
          strands.seg(bx, by, bz, bx + ux * l, by + uy * l, bz + uz * l, 0.007, WHITE);
        }
      }
    } else if (z?.active) {
      wristOf(act.zipHand, self, wrist);
      const amp = 0.28 * Math.max(0, 1 - z.t / 0.6) + 0.03;
      strands.rope(wrist.x, wrist.y, wrist.z, z.target.x, z.target.y, z.target.z, 14, amp, 0.25 * Math.max(0, 1 - z.t * 2), t * 38, 0.034, WHITE);
    } else if (act.zipEndT > 0 && t - act.zipEndT < 0.22) {
      // solta: a ponta presa na âncora volta ao pulso
      const p = (t - act.zipEndT) / 0.22;
      wristOf(act.zipHand, self, wrist);
      const ex = act.zipAnchor.x + (wrist.x - act.zipAnchor.x) * p, ey = act.zipAnchor.y + (wrist.y - act.zipAnchor.y) * p, ez = act.zipAnchor.z + (wrist.z - act.zipAnchor.z) * p;
      strands.rope(wrist.x, wrist.y, wrist.z, ex, ey, ez, 10, 0.35 * (1 - p), 0, t * 45, 0.03 * (1 - p), WHITE);
    }

    // estouros de teia (acerto, âncora, armadilha)
    for (const s of splats) {
      if (!s.on) continue;
      const p = (t - s.t0) / s.dur;
      if (p >= 1) { s.on = false; continue; }
      if (p < 0) continue;
      const g = ease(p * 1.6), th = 0.03 * (1 - p);
      for (let i = 0; i < SPOKES.length; i++) {
        const sp = SPOKES[i];
        strands.seg(s.x + sp[0] * s.size * g * 0.3, s.y + sp[1] * s.size * g * 0.3, s.z + sp[2] * s.size * g * 0.3, s.x + sp[0] * s.size * g, s.y + sp[1] * s.size * g, s.z + sp[2] * s.size * g, th, s.red ? RED : WHITE);
      }
    }

    // raios da Rajada Sísmica no chão
    const rp = (t - act.rWebT) / 1.7;
    if (rp >= 0 && rp < 1) {
      const g = ease(Math.min(1, rp * 6)), fade = rp < 0.6 ? 1 : 1 - (rp - 0.6) / 0.4;
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU, c = Math.cos(a), s = Math.sin(a);
        strands.seg(act.rx + c * 0.6, 0.05, act.rz + s * 0.6, act.rx + c * act.rRadius * g, 0.05, act.rz + s * act.rRadius * g, 0.045 * fade, i % 2 ? WHITE : DEEP);
      }
      bigDisc.visible = true; bigDisc.position.set(act.rx, 0.05, act.rz); bigDisc.scale.setScalar(Math.max(0.01, act.rRadius * g));
      (bigDisc.material as THREE.LineBasicMaterial).opacity = fade;
    } else bigDisc.visible = false;

    // cúpula do Campo de Teia: meridianos e anéis de fios finos (alguns metros, sem encher a tela)
    for (const f of fieldVis) {
      if (!f.on) continue;
      const age = t - f.t0, g = ease(age / 0.35), fade = f.dying >= 0 ? Math.max(0, 1 - (t - f.dying) / 0.3) : 1, left = f.dur - age;
      const bl = left < 1 && f.dying < 0 ? 0.6 + 0.4 * Math.sin(t * 24) : 1, th = 0.012 * fade * bl;
      if (th <= 0) continue;
      const cx = f.group.position.x, cy = f.group.position.y, cz = f.group.position.z, R = f.r * g, M = 10, S = 6, H = 3.2 * g;
      for (let i = 0; i < M; i++) {
        const a = (i / M) * TAU + 0.2; let px = cx + Math.cos(a) * R, py = cy + 0.05, pz = cz + Math.sin(a) * R;
        for (let j = 1; j <= S; j++) {
          const u = j / S, r2 = R * Math.cos(u * Math.PI / 2), y2 = cy + 0.05 + H * Math.sin(u * Math.PI / 2);
          const nx = cx + Math.cos(a) * r2, nz = cz + Math.sin(a) * r2;
          strands.seg(px, py, pz, nx, y2, nz, th, WHITE); px = nx; py = y2; pz = nz;
        }
      }
      for (const u of [0.35, 0.7]) {
        const r2 = R * Math.cos(u * Math.PI / 2), y2 = cy + 0.05 + H * Math.sin(u * Math.PI / 2);
        for (let i = 0; i < M; i++) {
          const a0 = (i / M) * TAU + 0.2, a1 = ((i + 1) / M) * TAU + 0.2;
          strands.seg(cx + Math.cos(a0) * r2, y2, cz + Math.sin(a0) * r2, cx + Math.cos(a1) * r2, y2, cz + Math.sin(a1) * r2, th * 0.8, WHITE);
        }
      }
    }
    for (const c of capsules) {
      if (!c.on) continue;
      wristOf(c.hand, self, wrist);
      strands.seg(wrist.x, wrist.y, wrist.z, c.mesh.position.x, c.mesh.position.y, c.mesh.position.z, 0.02, WHITE);
    }

    strands.end();

    // anéis de choque
    for (const r of rings) {
      if (!r.on) { r.mesh.visible = false; continue; }
      const p = (t - r.t0) / r.dur;
      if (p >= 1) { r.on = false; r.mesh.visible = false; continue; }
      if (p < 0) { r.mesh.visible = false; continue; }
      r.mesh.visible = true; r.mesh.position.set(r.x, r.y, r.z);
      r.mesh.scale.setScalar(Math.max(0.01, r.r0 + (r.r1 - r.r0) * ease(p)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - p) * 1.4) * 0.55; // pulso suave: aditivo forte demais estoura o bloom
    }

    // redes de teia nos alvos presos
    for (const w of webs) {
      if (!w.on) { w.net.visible = false; w.disc.visible = false; continue; }
      const c = findC(w.id);
      const live = !!c && c.alive && (world.hasStatus(c, "root") || (!w.root && world.hasStatus(c, "slow")));
      if (!live && t - w.t0 > 0.25) { w.fade -= dt * 5; }
      if (w.fade <= 0 || !c) { w.on = false; w.net.visible = false; w.disc.visible = false; continue; }
      const pop = ease((t - w.t0) / 0.2), pulse = 1 + Math.sin(t * 9) * 0.02;
      const rootNow = world.hasStatus(c, "root");
      w.net.visible = true; w.net.position.set(c.pos.x, c.pos.y + c.height / 2, c.pos.z);
      w.net.scale.set(pop * pulse * (rootNow ? 1.3 : 1), pop * 1.5 * pulse * (rootNow ? 1.12 : 1), pop * pulse * (rootNow ? 1.3 : 1));
      (w.net.material as THREE.LineBasicMaterial).opacity = Math.min(1, w.fade) * 0.32;
      w.disc.visible = rootNow;
      if (rootNow) { w.disc.position.set(c.pos.x, 0.05, c.pos.z); w.disc.scale.setScalar(1.7 * pop); (w.disc.material as THREE.LineBasicMaterial).opacity = Math.min(1, w.fade) * 0.45; }
    }

    // Campos de Teia: disco com raios no chão e uma cúpula de fios; a cápsula voa em arco até explodir
    for (const f of fieldVis) {
      if (!f.on) { f.group.visible = false; continue; }
      const age = t - f.t0;
      let a = 1;
      if (f.dying >= 0) { a = 1 - (t - f.dying) / 0.3; if (a <= 0) { f.on = false; f.group.visible = false; continue; } }
      else if (age > f.dur + 0.3) { f.on = false; f.group.visible = false; continue; }
      const pop = ease(age / 0.3) * f.r, left = f.dur - age, blink = left < 1 && f.dying < 0 ? 0.6 + 0.4 * Math.sin(t * 24) : 1;
      f.disc.scale.setScalar(pop); f.fill.scale.setScalar(pop);
      (f.disc.material as THREE.LineBasicMaterial).opacity = a * 0.9 * blink;
      (f.fill.material as THREE.MeshBasicMaterial).opacity = a * 0.16 * blink;
    }
    for (const c of capsules) {
      if (!c.on) { c.mesh.visible = false; continue; }
      const p = (t - c.t0) / c.dur;
      if (p >= 1) { c.on = false; c.mesh.visible = false; continue; }
      c.mesh.visible = true;
      c.mesh.position.lerpVectors(c.from, c.to, p); c.mesh.position.y += Math.sin(Math.PI * p) * 0.5;
    }
  }

  return {
    pose(self, t, dt) {
      const k = self.kit as unknown as TecKit;
      const sp = Math.hypot(self.vel.x, self.vel.z);
      let pitch = 0, roll = 0, spin = 0, flip = 0, lift = 0, arms = 0;

      // base: guarda agachada parado, corrida baixa em movimento, encolhido no ar
      if (!self.grounded) copy(AIR);
      else if (sp > 1) {
        const kk = Math.min(1, sp / 7), s = Math.sin(t * (5 + sp * 0.85)) * kk;
        const a = s * 0.85, b = -s * 0.85, bend = (x: number) => 0.45 + Math.max(0, -x) * 1.0;
        cur.thighL[0] = 0.1; cur.thighL[1] = -Math.cos(a); cur.thighL[2] = Math.sin(a);
        cur.calfL[0] = 0.05; cur.calfL[1] = -Math.cos(a - bend(a)); cur.calfL[2] = Math.sin(a - bend(a));
        cur.thighR[0] = -0.1; cur.thighR[1] = -Math.cos(b); cur.thighR[2] = Math.sin(b);
        cur.calfR[0] = -0.05; cur.calfR[1] = -Math.cos(b - bend(b)); cur.calfR[2] = Math.sin(b - bend(b));
        cur.footL[0] = 0; cur.footL[1] = -0.2; cur.footL[2] = 1; cur.footR[0] = 0; cur.footR[1] = -0.2; cur.footR[2] = 1;
        cur.upperArmL[0] = 0.4; cur.upperArmL[1] = -0.8; cur.upperArmL[2] = -b * 0.6; cur.foreArmL[0] = 0.12; cur.foreArmL[1] = -0.25; cur.foreArmL[2] = 0.9 - b * 0.2;
        cur.upperArmR[0] = -0.4; cur.upperArmR[1] = -0.8; cur.upperArmR[2] = -a * 0.6; cur.foreArmR[0] = -0.12; cur.foreArmR[1] = -0.25; cur.foreArmR[2] = 0.9 - a * 0.2;
        pitch = 0.2 * kk;
      } else {
        copy(IDLE);
        const sw = Math.sin(t * 2.2) * 0.06;
        cur.upperArmL[2] += sw; cur.upperArmR[2] -= sw; cur.foreArmL[1] += sw; cur.foreArmR[1] -= sw;
      }

      // mortal do salto duplo
      const fp = (t - act.flipT) / act.flipDur;
      if (fp >= 0 && fp < 1) { blend(TUCK, ease(Math.min(1, fp * 4)) * (1 - ease((fp - 0.8) * 5))); flip = act.flipDir * TAU * ease(fp); }

      // esquiva: rolamento para frente/trás ou parafuso lateral
      const dp = (t - act.dodgeT) / act.dodgeDur;
      if (dp >= 0 && dp < 1 && !inst.anim?.has("roll")) { // com o clipe `roll` o rolamento é do animador (locoBrain)
        blend(TUCK, 0.9);
        if (Math.abs(act.dodgeFwd) >= Math.abs(act.dodgeSide)) flip = Math.sign(act.dodgeFwd || 1) * TAU * ease(dp);
        else roll = -Math.sign(act.dodgeSide) * TAU * ease(dp);
      }

      // web-zip: um braço aponta para a âncora, o corpo se estica atrás
      const z = k.zip;
      const L = inst.layer;
      if (z?.active && act.swing && (inst.anim?.has("swing") || L.playing === SWING_CLIP)) {
        // o clipe manda nos ossos; aqui só inclina o corpo com a velocidade e segura a pose de pêndulo
        if (L.playing === SWING_CLIP && L.time >= SWING_HOLD) L.hold(SWING_HOLD + 0.03 * Math.sin(t * 2.6));
        // braços do balanço: o clipe subia as duas mãos juntas acima da cabeça e elas se cruzavam; agora só o braço da teia vai para a âncora e o outro fica solto ao lado
        if (inst.anim?.has("sw_hang")) {
          _v.set(z.target.x - self.pos.x, z.target.y - (self.pos.y + 1.4), z.target.z - self.pos.z);
          toLocal(self.yaw, _v.x, _v.y, _v.z, tmp);
          const lat = Math.max(-0.45, Math.min(0.45, tmp[0] / Math.max(1, Math.hypot(tmp[0], tmp[1], tmp[2])))); // a mão vai para cima e só um pouco para o lado da âncora
          tmp2[0] = (act.zipHand === 0 ? 0.2 : -0.2) + lat * 0.5; tmp2[1] = 1; tmp2[2] = 0.1;
          aimArm(act.zipHand, tmp2, 1);
          const o = act.zipHand === 0 ? "R" : "L", sg = o === "L" ? 1 : -1;
          tmp2[0] = sg * 0.42; tmp2[1] = -0.9; tmp2[2] = 0.05; aimSeg(("upperArm" + o) as Seg, tmp2, 1);
          tmp2[0] = sg * 0.3; tmp2[1] = -0.85; tmp2[2] = 0.35; aimSeg(("foreArm" + o) as Seg, tmp2, 1);
          arms = 1;
        }
        if (inst.anim?.has("sw_hang")) {
          // pendurado na corda: o corpo se alinha com ela (cabeça para a âncora), então o arco da física é o arco do corpo; entra devagar, logo depois do puxão
          _v.set(z.target.x - self.pos.x, z.target.y - (self.pos.y + 1.0), z.target.z - self.pos.z);
          toLocal(self.yaw, _v.x, _v.y, _v.z, tmp);
          const g = ease(Math.min(1, Math.max(0, (z.t - 0.12) / 0.3))), upv = Math.max(0.25, tmp[1]);
          const tp = Math.max(-1.25, Math.min(1.25, Math.atan2(tmp[2], upv))) * g * SW_SIGN_P, tr = Math.max(-1.0, Math.min(1.0, Math.atan2(tmp[0], upv))) * g * SW_SIGN_R;
          const kf = 1 - Math.exp(-9 * dt); act.swP += (tp - act.swP) * kf; act.swR += (tr - act.swR) * kf;
          pitch = act.swP; roll = act.swR;
        } else pitch = -0.3 * Math.max(-1, Math.min(1, self.vel.y / 14)) + 0.1;
      } else if (z?.active) {
        blend(ZIP_TRAIL, 0.9);
        _v.set(z.target.x - self.pos.x, z.target.y - (self.pos.y + 1.4), z.target.z - self.pos.z);
        toLocal(self.yaw, _v.x, _v.y, _v.z, tmp);
        aimArm(act.zipHand, tmp, 1);
        const other = act.zipHand === 0 ? "R" : "L";
        aimSeg(("upperArm" + other) as Seg, [other === "L" ? 0.6 : -0.6, -0.4, -0.7], 0.9); aimSeg(("foreArm" + other) as Seg, [other === "L" ? 0.4 : -0.4, -0.5, -0.75], 0.9);
        pitch = -0.35 * Math.max(-1, Math.min(1, self.vel.y / 14)) + 0.15;
        roll = (act.zipHand === 0 ? -1 : 1) * 0.18;
      }

      // fim do clipe de soltura (ou outra ação tomou a vez): volta para a pose procedural
      if (L.playing === SWING_CLIP && !act.swing) {
        const other = Math.max(act.flipT, act.dodgeT, act.strikeT, act.quakeT, act.slamT, act.shotT);
        if (L.time >= SWING_END || t - act.swingRel > 1.1) L.stop(0.28);
        else if (t - other < 0.3) L.stop(0.08);
      }

      // aderência na parede: mãos e pés na parede, corpo encolhido contra ela
      if (k.cling && !inst.anim?.has("wall_up")) { // sem os clipes da parede (clips.json ausente) vale a pose procedural
        toLocal(self.yaw, k.clingDir.x, 0.35, k.clingDir.z, tmp);
        aimArm(0, tmp, 1); aimArm(1, tmp, 1);
        blend(TUCK, 0.55);
      }

      // R: rodopio no ar com os braços abertos, depois pouso agachado batendo no chão
      const qp = (t - act.quakeT) / act.quakeDur;
      if (qp >= 0 && qp < 1) { blend(SPREAD, 0.95); spin = 2 * TAU * ease(qp); }
      const sl = (t - act.slamT) / 0.5;
      if (sl >= 0 && sl < 1) { blend(SLAM, 1 - ease((sl - 0.5) * 2)); lift = 0; }

      // golpes: soco direito, soco esquerdo cruzado, chute giratório
      const sp2 = (t - act.strikeT) / 0.32;
      if (sp2 >= 0 && sp2 < 1) {
        const w = Math.sin(Math.PI * sp2);
        if (act.strikeStep === 0) { tmp2[0] = -0.12; tmp2[1] = 0.1; tmp2[2] = 1; aimArm(1, tmp2, w); spin = 0.35 * w; }
        else if (act.strikeStep === 1) { tmp2[0] = 0.12; tmp2[1] = 0.1; tmp2[2] = 1; aimArm(0, tmp2, w); spin = -0.35 * w; }
        else {
          tmp2[0] = -0.05; tmp2[1] = 0.05; tmp2[2] = 1; aimSeg("thighR", tmp2, w); tmp2[1] = -0.1; aimSeg("calfR", tmp2, w);
          pitch = -0.2 * w; spin = TAU * 0.5 * ease(sp2);
        }
      }

      // disparo de teia: o braço da vez aponta exatamente para a mira, de onde sai o fio
      const hp = (t - act.shotT) / 0.5;
      if (hp >= 0 && hp < 1) {
        toLocal(self.yaw, k.aim.x, k.aim.y, k.aim.z, tmp);
        aimArm(act.shotHand, tmp, hp < 0.7 ? 1 : 1 - (hp - 0.7) / 0.3);
      }

      // o centro do corpo fica parado enquanto gira (a base do pivô é nos pés)
      if (Math.abs(pitch + flip) + Math.abs(roll) > 1e-3) {
        _e.set(pitch + flip, self.yaw + Math.PI + spin, roll, "YXZ");
        _q.setFromEuler(_e);
        _v3.set(0, 0.9, 0).applyQuaternion(_q);
        inst.pivot.position.x -= _v3.x; inst.pivot.position.y += 0.9 - _v3.y; inst.pivot.position.z -= _v3.z;
      }

      for (const s of SEGS) out[s] = cur[s];
      out.lift = lift; out.pitch = pitch; out.roll = roll; out.spin = spin; out.flip = flip; out.arms = arms;
      void dt;
      return out;
    },

    update(self, events, dt, t) {
      for (let i = 0; i < events.length; i++) if (events[i].owner === self.id) handle(self, events[i], t);
      updateEffects(self, self.kit as unknown as TecKit, t, dt);
    },

    dispose() {
      root.removeFromParent();
      strands.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
