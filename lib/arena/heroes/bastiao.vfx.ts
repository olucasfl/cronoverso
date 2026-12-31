import * as THREE from "three";
import { HITSTOP_MS } from "../core/constants.ts";
import { contarParticulas } from "../vfxBudget.ts";
import type { Combatant, FxEvent } from "../core/kit";
import type { HeroVisual, VisualCtx, VisualPose } from "../render/visual";
import type { BastiaoState } from "./bastiao.ts";

/**
 * Camada visual do Bastião: poses de combate, escudo no antebraço (escondido quando arremessado ou no ar em
 * investida/impacto), escudo voador com rastro tricolor, anéis de choque e faíscas. Tudo em pools: nada é
 * alocado por quadro.
 *
 * Hitstop: a simulação não para; ao receber `fx("hitstop")` este visual congela por `ms` o próprio relógio
 * (pose, anéis e faíscas) e reaproveita a última pose.
 */

type V3 = [number, number, number];
/** Quadro-chave de braços e corpo (direções no espaço do personagem: +x esquerda, +y cima, +z frente). */
interface KF { uAL: V3; fAL: V3; uAR: V3; fAR: V3; face: V3; off: number; pitch: number; spin: number }

const READY: KF = { uAL: [0.3, -0.92, 0.12], fAL: [0.1, -0.4, 0.91], uAR: [-0.22, -0.95, 0.06], fAR: [-0.1, -0.6, 0.79], face: [0.45, 0.1, 0.89], off: 0.13, pitch: 0, spin: 0 };
const GUARD: KF = { uAL: [0.05, -0.4, 0.92], fAL: [-0.75, 0.25, 0.6], uAR: [-0.3, -0.7, 0.65], fAR: [-0.1, 0.65, 0.75], face: [0, 0.08, 1], off: 0.5, pitch: 0.12, spin: 0 };
const SW0_W: KF = { uAL: [0.25, -0.5, 0.82], fAL: [-0.2, 0.15, 0.97], uAR: [-0.4, -0.85, -0.35], fAR: [-0.1, 0.2, 0.97], face: [0.2, 0.05, 1], off: 0.2, pitch: 0, spin: 0.3 };
const SW0_S: KF = { uAL: [0.25, -0.5, 0.82], fAL: [-0.2, 0.15, 0.97], uAR: [-0.2, -0.2, 0.96], fAR: [-0.06, 0, 1], face: [0.2, 0.05, 1], off: 0.2, pitch: 0.1, spin: -0.3 };
const SW1_W: KF = { uAL: [0.85, -0.45, -0.3], fAL: [0.3, 0.1, 0.95], uAR: [-0.3, -0.7, 0.4], fAR: [-0.1, 0.6, 0.8], face: [0.5, 0, 0.87], off: 0.15, pitch: 0, spin: -0.25 };
const SW1_S: KF = { uAL: [0.1, -0.15, 0.98], fAL: [-0.05, 0.15, 1], uAR: [-0.3, -0.7, 0.4], fAR: [-0.1, 0.6, 0.8], face: [0, 0.05, 1], off: 0.28, pitch: 0.12, spin: 0.25 };
const SW2_W: KF = { uAL: [0.55, -0.65, -0.3], fAL: [0.3, 0.3, 0.9], uAR: [-0.45, -0.7, -0.3], fAR: [-0.2, 0.3, 0.9], face: [0.3, 0.2, 0.9], off: 0.18, pitch: -0.1, spin: 0 };
const SW2_S: KF = { uAL: [0.1, -0.1, 0.99], fAL: [-0.05, 0.1, 1], uAR: [-0.15, -0.2, 0.96], fAR: [-0.05, 0, 1], face: [0, 0.02, 1], off: 0.32, pitch: 0.32, spin: 0 };
const DASH: KF = { uAL: [0.1, -0.15, 0.99], fAL: [-0.05, 0.1, 1], uAR: [-0.55, -0.7, -0.35], fAR: [-0.3, -0.45, 0.25], face: [0, 0, 1], off: 0.36, pitch: 0.5, spin: 0 };
const SLAM_UP: KF = { uAL: [0.25, 0.9, 0.35], fAL: [0.1, 0.85, 0.5], uAR: [-0.3, 0.8, 0.3], fAR: [-0.1, 0.85, 0.5], face: [0.1, 0.9, 0.4], off: 0.18, pitch: -0.12, spin: 0 };
const SLAM_HIT: KF = { uAL: [0.15, -0.6, 0.8], fAL: [0, -0.9, 0.45], uAR: [-0.25, -0.55, 0.6], fAR: [-0.1, -0.8, 0.5], face: [0, -0.75, 0.66], off: 0.3, pitch: 0.4, spin: 0 };
const ULT_UP: KF = { uAL: [0.3, 0.95, 0.15], fAL: [0.1, 0.95, 0.3], uAR: [-0.3, 0.95, 0.15], fAR: [-0.1, 0.95, 0.3], face: [0.1, 0.9, 0.4], off: 0.18, pitch: -0.2, spin: 0 };
const ULT_HIT: KF = { uAL: [0.2, -0.65, 0.75], fAL: [0.05, -0.95, 0.3], uAR: [-0.2, -0.65, 0.75], fAR: [-0.05, -0.95, 0.3], face: [0, -0.85, 0.5], off: 0.3, pitch: 0.55, spin: 0 };
const THROW_W: KF = { uAL: [0.9, -0.2, -0.4], fAL: [0.5, 0.3, 0.8], uAR: [-0.3, -0.8, 0.2], fAR: [-0.1, 0.4, 0.9], face: [0.5, 0.1, 0.85], off: 0.15, pitch: 0, spin: 0.35 };
const THROW_S: KF = { uAL: [0.15, 0.05, 0.99], fAL: [0, 0.05, 1], uAR: [-0.3, -0.8, 0.2], fAR: [-0.1, 0.4, 0.9], face: [0, 0.05, 1], off: 0.3, pitch: 0.12, spin: -0.3 };

const set3 = (o: V3, x: number, y: number, z: number) => { o[0] = x; o[1] = y; o[2] = z; };
const CROUCH: V3[] = [[0.3, -0.7, 0.65], [0.1, -0.85, -0.5], [-0.3, -0.7, 0.55], [-0.1, -0.85, -0.45]];
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
const mix3 = (o: V3, a: V3, b: V3, u: number) => { o[0] = a[0] + (b[0] - a[0]) * u; o[1] = a[1] + (b[1] - a[1]) * u; o[2] = a[2] + (b[2] - a[2]) * u; };
const pull3 = (o: V3, t: V3, w: number) => { o[0] += (t[0] - o[0]) * w; o[1] += (t[1] - o[1]) * w; o[2] += (t[2] - o[2]) * w; };
const copyKF = (o: KF, a: KF) => { for (const k of ["uAL", "fAL", "uAR", "fAR", "face"] as const) { o[k][0] = a[k][0]; o[k][1] = a[k][1]; o[k][2] = a[k][2]; } o.off = a.off; o.pitch = a.pitch; o.spin = a.spin; };
const mixKF = (o: KF, a: KF, b: KF, u: number) => { for (const k of ["uAL", "fAL", "uAR", "fAR", "face"] as const) mix3(o[k], a[k], b[k], u); o.off = a.off + (b.off - a.off) * u; o.pitch = a.pitch + (b.pitch - a.pitch) * u; o.spin = a.spin + (b.spin - a.spin) * u; };
const newKF = (): KF => ({ uAL: [0, 0, 0], fAL: [0, 0, 0], uAR: [0, 0, 0], fAR: [0, 0, 0], face: [0, 0, 1], off: 0, pitch: 0, spin: 0 });

const SWINGS: [KF, KF][] = [[SW0_W, SW0_S], [SW1_W, SW1_S], [SW2_W, SW2_S]];
const SWING_DUR = [0.38, 0.38, 0.5];

// pools
const SPARKS = 36, RINGS = 8, TRAIL = 14;
const GEO = { full: 0, ult: 1, slam: 2, wave: 3 } as const;
const ULT_HALF = 1.15, SLAM_HALF = 0.6;

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// cores saturadas: o palco é claro, então brilho aditivo some; usamos mistura normal
const WHITE = new THREE.Color(0xf4faff), BLUE = new THREE.Color(0x1f5bff), GOLD = new THREE.Color(0xffc21a), RED = new THREE.Color(0xff3350), ICE = new THREE.Color(0x6cc4ff), VIOLET = new THREE.Color(0x8a5bff);

// temporários de módulo (reaproveitados)
const _pq = new THREE.Quaternion(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _n = new THREE.Vector3();
const _e = new THREE.Vector3(), _h = new THREE.Vector3(), _p = new THREE.Vector3(), _f = new THREE.Vector3();
/** Escudo no antebraço esquerdo, no espaço do osso (medido uma vez com o herói parado; tools/arena/locoSweep.cjs confere que não muda). */
const SHIELD_SOCKET = { p: new THREE.Vector3(0.0164, 0.1572, -0.1656), q: new THREE.Quaternion(-0.8255, 0.5622, -0.035, 0.036) };
const UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
const FLAT_Q = new THREE.Quaternion().setFromUnitVectors(Z, UP);

export function createBastiaoVisualImpl(ctx: VisualCtx): HeroVisual {
  const { inst, fxRoot, world } = ctx;
  const shield = inst.shield;
  const tex = glowTexture();

  // material próprio do escudo (não compartilhado com outra instância): a borda brilha azul-violeta conforme a Energia Cinética
  const shieldMats: THREE.MeshStandardMaterial[] = [];
  shield?.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && "emissive" in m) { const c = m.clone(); (o as THREE.Mesh).material = c; shieldMats.push(c); c.emissive.set(0x7a4dff); c.emissiveIntensity = 0; }
  });
  let glowK = 0;

  // ---- rachaduras: 3 estágios de fitas escuras com brilho, nos dois lados do escudo, reveladas conforme a Muralha perde integridade ----
  const crackMeshes: THREE.Mesh[] = [];
  const crackMats: THREE.Material[] = [];
  const crackGeos: THREE.BufferGeometry[] = [];
  if (shield) {
    shield.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(shield.matrixWorld).invert(), box = new THREE.Box3(), tmp = new THREE.Box3(), mm = new THREE.Matrix4();
    shield.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      mm.multiplyMatrices(inv, m.matrixWorld); tmp.copy(m.geometry.boundingBox!).applyMatrix4(mm); box.union(tmp);
    });
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const dims = [size.x, size.y, size.z], thin = dims.indexOf(Math.min(...dims));
    const ua = (thin + 1) % 3, va = (thin + 2) % 3;
    const R = Math.min(dims[ua], dims[va]) * 0.5, half = dims[thin] * 0.5;
    // caminhos em coordenadas do disco (-1..1); cada estágio acrescenta rachaduras novas partindo do ponto de impacto
    const STAGES: number[][][][] = [
      [[[-0.1, 0.9], [0.0, 0.55], [-0.15, 0.25], [0.1, 0.0]], [[0.0, 0.55], [0.3, 0.4], [0.5, 0.45]]],
      [[[0.1, 0.0], [0.35, -0.3], [0.3, -0.7], [0.55, -0.9]], [[-0.15, 0.25], [-0.5, 0.15], [-0.8, 0.3]], [[0.35, -0.3], [0.7, -0.25]]],
      [[[0.1, 0.0], [-0.25, -0.35], [-0.2, -0.8]], [[-0.5, 0.15], [-0.55, -0.2], [-0.85, -0.45]], [[0.3, 0.4], [0.45, 0.8]], [[0.5, 0.45], [0.9, 0.2]]],
    ];
    const strip = (paths: number[][][], w: number, off: number) => {
      const pos: number[] = [], idx: number[] = [];
      for (const path of paths) {
        for (let i = 0; i < path.length - 1; i++) {
          const [x0, y0] = path[i], [x1, y1] = path[i + 1];
          const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w, ny = (dx / l) * w;
          const b = pos.length / 3;
          for (const [x, y] of [[x0 + nx, y0 + ny], [x0 - nx, y0 - ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny]]) {
            const c = [0, 0, 0]; c[thin] = off; c[ua] = x * R; c[va] = y * R; pos.push(c[0], c[1], c[2]);
          }
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      return { pos, idx };
    };
    const matDark = new THREE.MeshBasicMaterial({ color: 0x04070d, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const matGlow = new THREE.MeshBasicMaterial({ color: 0x66d4ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    crackMats.push(matDark, matGlow);
    STAGES.forEach((paths, st) => {
      const g = new THREE.Group(); g.visible = false; g.position.copy(ctr); g.name = `crack${st}`;
      for (const face of [1, -1]) {
        const off = face * (half + 0.006);
        for (const [w, mat, sc] of [[0.028, matDark, 1], [0.07, matGlow, 1]] as const) {
          const { pos, idx } = strip(paths, w * sc, off);
          const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
          crackGeos.push(geo);
          const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; g.add(mesh);
        }
      }
      shield.add(g); crackMeshes.push(g as unknown as THREE.Mesh);
    });
  }
  const crackShown = (n: number) => crackMeshes.forEach((m, i) => { m.visible = i < n; });
  // ---- escudo voador (clone leve: compartilha geometria e material com o do braço) ----
  const fly = shield ? shield.clone(true) : null;
  if (fly) { fly.visible = false; fxRoot.add(fly); }
  const spinQ = new THREE.Quaternion();
  let spinA = 0;
  const shieldBase = shield ? shield.scale.clone() : null;
  const sQ = new THREE.Quaternion(), sQb = new THREE.Quaternion(), sP = new THREE.Vector3(), sPb = new THREE.Vector3(), sSmooth = new THREE.Quaternion();
  let sInit = false, blockVt = -9;

  // ---- rastro do escudo: sprites aditivos em tricolor (branco, azul, vermelho) ----
  const trail: THREE.Sprite[] = [];
  const hist = new Float32Array(TRAIL * 3);
  let histN = 0;
  for (let i = 0; i < TRAIL; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, color: i < 5 ? ICE : i < 10 ? BLUE : RED, depthWrite: false, transparent: true, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.visible = false; sp.frustumCulled = false; fxRoot.add(sp); trail.push(sp);
  }

  // ---- faíscas e clarões ----
  const sparks: THREE.Sprite[] = [];
  const sv = new Float32Array(SPARKS * 3), slife = new Float32Array(SPARKS), smax = new Float32Array(SPARKS), ssize = new Float32Array(SPARKS), sgrow = new Float32Array(SPARKS);
  for (let i = 0; i < SPARKS; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, color: WHITE, depthWrite: false, transparent: true, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.visible = false; sp.frustumCulled = false; fxRoot.add(sp); sparks.push(sp);
  }
  let sparkCursor = 0;
  function spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, grow = 0) {
    const i = sparkCursor; sparkCursor = (sparkCursor + 1) % SPARKS;
    const sp = sparks[i]; sp.position.set(x, y, z); sp.visible = true; (sp.material as THREE.SpriteMaterial).color.copy(color);
    sv[i * 3] = vx; sv[i * 3 + 1] = vy; sv[i * 3 + 2] = vz; slife[i] = life; smax[i] = life; ssize[i] = size; sgrow[i] = grow;
    sp.scale.setScalar(size);
  }
  function burst(x: number, y: number, z: number, n: number, speed: number, big = false) {
    n = contarParticulas(n); // orçamento por qualidade: o clarão central abaixo é essencial e nunca é cortado
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i * 0.7, up = 0.3 + ((i * 37) % 10) / 10;
      spark(x, y, z, Math.cos(a) * speed * (0.5 + ((i * 13) % 10) / 14), up * speed * 0.7, Math.sin(a) * speed * (0.5 + ((i * 7) % 10) / 14), 0.35 + ((i * 11) % 5) * 0.05, 0.28, i % 2 ? ICE : BLUE);
    }
    spark(x, y, z, 0, 0, 0, big ? 0.3 : 0.18, big ? 1.4 : 0.6, ICE, big ? 2.5 : 1.2);
  }

  // ---- anéis de choque no chão ----
  const geos = [
    new THREE.RingGeometry(0.72, 1, 72, 1, 0, Math.PI * 2),
    new THREE.RingGeometry(0.5, 1, 56, 1, -ULT_HALF, ULT_HALF * 2),
    new THREE.RingGeometry(0.7, 1, 40, 1, -SLAM_HALF, SLAM_HALF * 2),
    new THREE.RingGeometry(0.42, 1, 72, 1, 0, Math.PI * 2),
  ];
  const rings: THREE.Mesh[] = [];
  const rage = new Float32Array(RINGS), rdur = new Float32Array(RINGS), rr0 = new Float32Array(RINGS), rr1 = new Float32Array(RINGS), rop = new Float32Array(RINGS);
  for (let i = 0; i < RINGS; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: BLUE, depthWrite: false, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const m = new THREE.Mesh(geos[0], mat); m.rotation.order = "YXZ"; m.rotation.x = -Math.PI / 2; m.visible = false; m.frustumCulled = false; fxRoot.add(m); rings.push(m);
  }
  let ringCursor = 0;
  function ring(kind: number, color: THREE.Color, x: number, y: number, z: number, yaw: number, r0: number, r1: number, dur: number, op: number) {
    const i = ringCursor; ringCursor = (ringCursor + 1) % RINGS;
    const m = rings[i]; m.geometry = geos[kind]; (m.material as THREE.MeshBasicMaterial).color.copy(color);
    m.position.set(x, y + 0.06, z); m.rotation.y = yaw + Math.PI / 2; m.visible = true;
    rage[i] = 0; rdur[i] = dur; rr0[i] = r0; rr1[i] = r1; rop[i] = op; m.scale.set(r0, r0, 1);
  }

  // ---- relógios e estado do visual ----
  let vt = 0, freeze = 0;
  let throwVt = -9, slamVt = -9, ultVt = -9, guardW = 0, dashW = 0, quakeW = 0;
  const out: VisualPose & { upperArmL: V3; foreArmL: V3; upperArmR: V3; foreArmR: V3; thighL: V3; calfL: V3; thighR: V3; calfR: V3 } = {
    upperArmL: [0, 0, 0], foreArmL: [0, 0, 0], upperArmR: [0, 0, 0], foreArmR: [0, 0, 0],
    thighL: [0, -1, 0], calfL: [0, -1, 0], thighR: [0, -1, 0], calfR: [0, -1, 0], pitch: 0, spin: 0,
  };
  const acc = newKF(), tmp = newKF();
  const faceAcc: V3 = [0, 0, 1]; let offAcc = 0.13;

  function overlay(t: KF, w: number) {
    if (w <= 0) return;
    pull3(acc.uAL, t.uAL, w); pull3(acc.fAL, t.fAL, w); pull3(acc.uAR, t.uAR, w); pull3(acc.fAR, t.fAR, w);
    pull3(acc.face, t.face, w);
    acc.off += (t.off - acc.off) * w; acc.pitch += (t.pitch - acc.pitch) * w; acc.spin += (t.spin - acc.spin) * w;
  }
  /** Três fases: prepara (0..a), golpeia (a..b), volta (b..1). */
  function seq(wnd: KF, str: KF, p: number, a: number, b: number) {
    if (p >= 1) return;
    if (p < a) { overlay(wnd, ease(p / a)); return; }
    if (p < b) { mixKF(tmp, wnd, str, ease((p - a) / (b - a) * 1.6)); overlay(tmp, 1); return; }
    overlay(str, 1 - ease((p - b) / (1 - b)));
  }

  let last: VisualPose = out;
  function pose(self: Combatant, t: number, dt: number): VisualPose | null {
    if (freeze > 0) return last;
    const s = self.kit as unknown as BastiaoState;
    const now = world.time;
    const sp = Math.hypot(self.vel.x, self.vel.z), k = Math.min(1, sp / 7);
    copyKF(acc, READY);
    // pernas: ciclo de corrida com base firme de lutador
    const o = out;
    if (!self.grounded) {
      set3(o.thighL, 0.14, -1, 0.3); set3(o.calfL, 0.05, -0.8, -0.5); set3(o.thighR, -0.14, -1, 0.1); set3(o.calfR, -0.05, -0.9, -0.4);
    } else {
      const sn = Math.sin(t * (4 + sp * 0.9)) * k, a = sn * 0.7, b = -sn * 0.7;
      const bend = (x: number) => Math.max(0, -x) * 0.9;
      set3(o.thighL, 0.16, -Math.cos(a), Math.sin(a) - 0.05 * (1 - k)); set3(o.calfL, 0.08, -Math.cos(a - bend(a)), Math.sin(a - bend(a)) - 0.2 * (1 - k));
      set3(o.thighR, -0.14, -Math.cos(b), Math.sin(b) - 0.1 * (1 - k)); set3(o.calfR, -0.06, -Math.cos(b - bend(b)), Math.sin(b - bend(b)) - 0.15 * (1 - k));
    }
    acc.pitch = 0.06 * k;
    {
      // braços e tronco acompanham a passada: o braço livre balança contra a perna da frente, o do escudo só amortece,
      // o tronco torce um pouco e o corpo sobe e desce a cada passo; parado, o peso passa de um pé para o outro
      const ph = t * (4 + sp * 0.9), sn = Math.sin(ph) * k, idle = 1 - k;
      acc.uAR[2] += sn * 0.55; acc.fAR[2] += sn * 0.25; acc.fAR[1] += Math.abs(sn) * 0.12;
      acc.uAL[2] -= sn * 0.12; acc.uAL[1] += Math.abs(sn) * 0.05; acc.fAL[1] += Math.abs(sn) * 0.08;
      // com os clipes do Mixamo quem dá a torção, o balanço do peso e a subida e descida do corpo é o próprio clipe; estes ciclos
      // procedurais giravam o corpo todo uns 8 graus a cada passo, fora de fase com os pés (o "travado" do Capitão ao andar)
      if (inst.anim) o.lift = 0;
      else {
        acc.spin += sn * 0.14 + Math.sin(t * 1.1) * 0.05 * idle;
        acc.pitch += Math.abs(Math.cos(ph)) * 0.025 * k + Math.sin(t * 1.7) * 0.012 * idle;
        o.lift = self.grounded ? Math.abs(Math.cos(ph)) * 0.04 * k : 0;
      }
    }
    const kk = 1 - Math.exp(-16 * dt);
    guardW += ((s.guard ? 1 : 0) - guardW) * kk;
    dashW += ((s.dash || s.ultSeq?.phase === "charge" ? 1 : 0) - dashW) * kk;
    quakeW += (((s.quake && !s.quake.done) || s.ultSeq?.phase === "prep" ? 1 : 0) - quakeW) * kk;
    glowK += (s.kinetic / 100 - glowK) * kk;
    const eternal = s.eternalUntil > now;
    for (const m of shieldMats) { m.emissive.setHex(eternal ? 0xffc21a : 0x7a4dff); m.emissiveIntensity = eternal ? 1.4 + 0.3 * Math.sin(vt * 9) : glowK * (1.1 + 0.25 * Math.sin(vt * 7)); }
    overlay(GUARD, guardW);
    o.arms = guardW > 0.05 ? 1 : 0; // a guarda precisa dos braços procedurais por cima do clipe, senão o escudo não sobe
    if (s.swing) { const [w0, s0] = SWINGS[s.swing.step]; seq(w0, s0, (now - s.swing.t0) / SWING_DUR[s.swing.step], 0.3, 0.5); }
    const ts = vt - throwVt; if (ts < 0.45) seq(THROW_W, THROW_S, ts / 0.45, 0.25, 0.5);
    if (dashW > 0.01) {
      overlay(DASH, dashW);
      set3(o.thighL, 0.1, -0.5, 0.85); set3(o.calfL, 0.1, -0.9, -0.45); set3(o.thighR, -0.1, -0.75, -0.65); set3(o.calfR, -0.1, -0.5, -0.85);
    }
    if (quakeW > 0.01) overlay(THROW_W, quakeW); // salto do Golpe Sísmico: escudo erguido, preparado para a pancada
    if (s.ult) seq(THROW_W, THROW_S, (now - s.ult.t0) / 0.55, 0.2, 0.45);
    const ss = vt - slamVt; if (ss < 0.5) overlay(SLAM_HIT, 1 - ease(ss / 0.5));
    const us = vt - ultVt;
    if (us < 0.9) {
      const wgt = 1 - ease(us / 0.9);
      overlay(ULT_HIT, wgt);
      pull3(o.thighL, CROUCH[0], wgt); pull3(o.calfL, CROUCH[1], wgt); pull3(o.thighR, CROUCH[2], wgt); pull3(o.calfR, CROUCH[3], wgt);
    }
    for (const key of ["uAL", "fAL", "uAR", "fAR"] as const) {
      const dst = key === "uAL" ? o.upperArmL : key === "fAL" ? o.foreArmL : key === "uAR" ? o.upperArmR : o.foreArmR;
      dst[0] = acc[key][0]; dst[1] = acc[key][1]; dst[2] = acc[key][2];
    }
    faceAcc[0] = acc.face[0]; faceAcc[1] = acc.face[1]; faceAcc[2] = acc.face[2]; offAcc = acc.off;
    o.pitch = acc.pitch; o.spin = acc.spin;
    last = o;
    return o;
  }

  /**
   * O escudo acompanha o braço de verdade. Com o braço vindo do clipe (andar, correr, parado), ele fica no lado de FORA do antebraço,
   * longe do tronco, então nunca atravessa o corpo; com a guarda procedural, ele sobe à frente do peito. A transição é suave.
   */
  const _bq = new THREE.Quaternion();
  function placeShield(self: Combatant, dt: number) {
    if (!shield || !shieldBase || !inst.rig.foreArmL || !inst.rig.handL) return;
    const s = self.kit as unknown as BastiaoState;
    const airborne = !self.grounded && !!s.dash;
    shield.visible = !s.thrown && !airborne && !s.brokenUntil;
    crackShown(s.brokenUntil ? 0 : s.wallStage);
    if (!shield.visible) return;
    inst.pivot.getWorldQuaternion(_pq);
    inst.rig.foreArmL.getWorldPosition(_e); inst.rig.handL.getWorldPosition(_h);
    _p.copy(_e).add(_h).multiplyScalar(0.5);
    _f.copy(_h).sub(_e).normalize();

    // --- pose procedural (guarda, golpes, arremesso): direção e afastamento vindos dos keyframes ---
    _n.set(faceAcc[0], faceAcc[1], faceAcc[2]).normalize().applyQuaternion(_pq);
    _n.addScaledVector(_f, -_n.dot(_f));
    if (_n.lengthSq() < 1e-4) _n.set(0, 0, 1).applyQuaternion(_pq);
    _n.normalize();
    sPb.copy(_p).addScaledVector(_n, offAcc);
    _m.lookAt(_n, ZERO, UP); sQb.setFromRotationMatrix(_m);

    // --- pose do clipe: soquete fixo no osso do antebraço ---
    // Posição e giro LOCAIS do antebraço (SHIELD_SOCKET), iguais em qualquer direção, velocidade ou clipe: mão e escudo não se
    // desencontram. (A pose antiga era uma heurística de mundo, "para fora do tronco e inclinado para a frente", que quebrava na diagonal.)
    inst.rig.foreArmL.getWorldQuaternion(_bq);
    sP.copy(SHIELD_SOCKET.p).applyQuaternion(_bq).add(_e); sQ.copy(_bq).multiply(SHIELD_SOCKET.q);

    // mistura: w = quanto do braço está procedural agora
    const w = inst.anim ? inst.anim.armsBlend : 1;
    sP.lerp(sPb, w); sQ.slerp(sQb, w);
    // movimento secundário: o escudo segue com um pequeno atraso (mola amortecida) em vez de colar duro no osso
    // com o braço do clipe o escudo é colado ao soquete (sem atraso: qualquer atraso desencontra a mão no balanço da corrida); a mola só vale na pose procedural
    if (!sInit || w < 0.02) { sSmooth.copy(sQ); sInit = true; } else sSmooth.slerp(sQ, 1 - Math.exp(-dt * 40));
    // impacto de bloqueio: aperta o escudo para trás e dá um pulso de escala
    const bs = vt - blockVt, punch = bs < 0.25 ? Math.exp(-bs * 16) : 0;
    if (punch > 0.01) { _n.set(0, 0, 1).applyQuaternion(sSmooth); sP.addScaledVector(_n, -0.07 * punch); }
    shield.scale.copy(shieldBase).multiplyScalar(1 + 0.07 * punch + 0.16 * guardW); // maior na defesa: lê como escudo erguido
    inst.pivot.worldToLocal(sP);
    shield.position.copy(sP);
    shield.quaternion.copy(_pq).invert().multiply(sSmooth);
  }

  function handle(self: Combatant, e: FxEvent) {
    const d = e.data;
    const at = d.at as { x: number; y: number; z: number } | undefined;
    switch (e.kind) {
      case "hitstop": freeze = Math.max(freeze, ((d.ms as number) ?? HITSTOP_MS) / 1000); break;
      case "bastiao_throw": throwVt = vt; histN = 0; break;
      case "bastiao_bounce": if (at) { burst(at.x, at.y, at.z, 18, 9, true); ring(GEO.full, ICE, at.x, at.y, at.z, 0, 0.3, 2.4, 0.3, 0.9); } break; // cada ricochete: explosão e anel, para ler a trajetória
      case "bastiao_catch": if (at) burst(at.x, at.y, at.z, 6, 3); break;
      case "bastiao_dash": burst(self.pos.x, self.pos.y + 0.9, self.pos.z, 8, 4); break;
      case "bastiao_dashhit": if (at) { burst(at.x, at.y, at.z, 12, 7, true); ring(GEO.full, ICE, at.x, 0, at.z, 0, 0.5, 3.2, 0.35, 0.8); } break;
      case "bastiao_block": blockVt = vt; if (at) { burst(at.x, at.y, at.z, 10, 5, true); ring(GEO.full, ICE, at.x, at.y, at.z, 0, 0.2, 1.6, 0.22, 0.8); } break;
      case "bastiao_parry":
        if (at) { burst(at.x, at.y, at.z, 16, 7, true); ring(GEO.full, ICE, at.x, 0, at.z, 0, 0.6, 6, 0.45, 1); ring(GEO.full, BLUE, at.x, 0, at.z, 0, 0.4, 8, 0.6, 0.9); }
        break;
      case "bastiao_quake": burst(self.pos.x, self.pos.y + 0.3, self.pos.z, 8, 4); break;
      case "bastiao_discharge": {
        if (at) {
          const y = d.yaw as number, r = d.range as number, k = d.k as number;
          if (d.circle) {
            ring(GEO.full, VIOLET, at.x, at.y + 0.1, at.z, 0, 0.6, r, 0.45, 0.95); ring(GEO.full, ICE, at.x, at.y + 0.12, at.z, 0, 0.4, r * 0.8, 0.55, 0.9); ring(GEO.wave, BLUE, at.x, at.y + 0.9, at.z, 0, 0.5, r * 0.9, 0.4, 0.8);
            burst(at.x, at.y + 1.1, at.z, 24, 9, true);
            break;
          }
          ring(GEO.slam, ICE, at.x, at.y + 0.1, at.z, y, 0.6, r, 0.4, 0.6 + 0.4 * k); ring(GEO.slam, VIOLET, at.x, at.y + 0.1, at.z, y, 0.4, r * 0.85, 0.5, 0.5 + 0.5 * k);
          burst(at.x, at.y + 1.1, at.z, 10 + Math.round(18 * k), 9, true);
        }
        break;
      }
      case "bastiao_crack": if (at) { burst(at.x, at.y, at.z, 8, 5, true); ring(GEO.full, ICE, at.x, at.y, at.z, 0, 0.25, 2.2, 0.28, 0.9); } break;
      case "bastiao_shatter": if (at) {
        ring(GEO.full, ICE, at.x, at.y, at.z, 0, 0.3, 4.5, 0.4, 1); ring(GEO.full, BLUE, at.x, 0.1, at.z, 0, 0.4, 5.5, 0.55, 0.9);
        burst(at.x, at.y, at.z, 34, 11, true);
      } break;
      case "bastiao_wall_back": burst(self.pos.x, self.pos.y + 1.2, self.pos.z, 10, 5, true); ring(GEO.full, GOLD, self.pos.x, 0.1, self.pos.z, 0, 0.4, 2.6, 0.4, 0.9); break;
      case "bastiao_ult_start": ring(GEO.full, GOLD, self.pos.x, 0.1, self.pos.z, 0, 0.4, 3.4, 0.5, 1); ring(GEO.full, ICE, self.pos.x, 0.12, self.pos.z, 0, 0.3, 2.2, 0.35, 0.9); burst(self.pos.x, self.pos.y + 0.8, self.pos.z, 16, 6, true); break;
      case "bastiao_eternal": ring(GEO.full, GOLD, self.pos.x, 0.12, self.pos.z, 0, 0.6, 7, 0.7, 1); burst(self.pos.x, self.pos.y + 1.3, self.pos.z, 22, 8, true); break;
      case "bastiao_ult_hit":
        if (at) {
          ring(GEO.full, ICE, at.x, 0.1, at.z, 0, 0.5, 6, 0.5, 1); ring(GEO.full, GOLD, at.x, 0.12, at.z, 0, 0.3, 4, 0.4, 1);
          burst(at.x, at.y, at.z, 26, 10, true);
        }
        break;
      case "bastiao_slam":
        if (at) {
          slamVt = vt; const y = d.yaw as number, r = d.range as number;
          ring(GEO.full, ICE, at.x, 0.1, at.z, 0, 0.8, r, 0.5, 1); ring(GEO.full, BLUE, at.x, 0.12, at.z, 0, 0.5, r * 1.1, 0.65, 0.9); ring(GEO.full, GOLD, at.x, 0.14, at.z, 0, 0.3, r * 0.7, 0.4, 0.8);
          burst(at.x, at.y + 0.2, at.z, 16, 6, true);
        }
        break;
      case "bastiao_ult":
        if (at) {
          ultVt = vt; const y = d.yaw as number, r = d.range as number;
          ring(GEO.ult, ICE, at.x, at.y, at.z, y, 0.8, r, 0.7, 1);
          ring(GEO.ult, BLUE, at.x, at.y, at.z, y, 0.5, r * 1.12, 0.95, 0.95);
          ring(GEO.wave, ICE, at.x, at.y, at.z, 0, 0.5, r * 0.9, 0.85, 1);
          ring(GEO.wave, BLUE, at.x, at.y, at.z, 0, 0.3, r * 0.65, 0.65, 1);
          burst(at.x, at.y + 0.3, at.z, 24, 9, true);
        }
        break;
      case "bastiao_swing_hit":
        if (at) {
          const y = d.yaw as number, r = d.range as number;
          ring(GEO.ult, ICE, at.x, at.y + 0.1, at.z, y, 0.3, r, 0.28, 0.9);
          ring(GEO.ult, BLUE, at.x, at.y + 0.1, at.z, y, 0.2, r * 0.85, 0.36, 0.7);
          burst(at.x, at.y + 1, at.z, 6, 5);
          if (d.step === 2) { ring(GEO.wave, ICE, at.x, at.y + 0.9, at.z, y, 0.4, r * 1.1, 0.4, 0.9); burst(at.x, at.y + 1, at.z, 10, 8, true); } // 3º golpe: onda de ar azul-prateada
        }
        break;
      case "bastiao_cry": {
        const rr = d.radius as number;
        ring(GEO.full, GOLD, self.pos.x, 0.1, self.pos.z, 0, 0.5, rr, 0.55, 1);
        ring(GEO.full, ICE, self.pos.x, 0.12, self.pos.z, 0, 0.4, rr * 0.8, 0.8, 0.9);
        ring(GEO.full, BLUE, self.pos.x, 0.14, self.pos.z, 0, 0.3, rr * 0.55, 1.1, 0.8);
        burst(self.pos.x, self.pos.y + 1.2, self.pos.z, 30, 7, true);
        cryT = (d.seconds as number) || 3; cryPulse = 0; // aura dourada e azul acompanha o herói enquanto o bônus vale
        break;
      }
      case "hit": if (at) burst(at.x, at.y + 1, at.z, 5, 4); break;
      default: break;
    }
  }

  let cryT = 0, cryPulse = 0;
  function update(self: Combatant, events: FxEvent[], dt: number, t: number) {
    void t;
    for (const e of events) if (e.owner === self.id) handle(self, e);
    if (freeze > 0) { freeze = Math.max(0, freeze - dt); dt = 0; }
    vt += dt;
    if (cryT > 0) {
      cryT -= dt; cryPulse -= dt;
      if (cryPulse <= 0) { // anel dourado que sobe pelo corpo, e faíscas subindo
        cryPulse = 0.28;
        ring(GEO.full, GOLD, self.pos.x, 0.1, self.pos.z, 0, 0.4, 2.2, 0.45, 0.75);
        for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28; spark(self.pos.x + Math.cos(a) * 0.9, self.pos.y + 0.2, self.pos.z + Math.sin(a) * 0.9, 0, 2.6 + Math.random(), 0, 0.7, 0.22, i % 2 ? GOLD : ICE); }
      }
    }
    placeShield(self, dt);
    const s = self.kit as unknown as BastiaoState;

    // escudo voador + rastro
    const pr = s.thrown ? s.proj : null;
    const fp: { x: number; y: number; z: number } | null = pr && !pr.dead ? pr.pos : null;
    if (fly && fp) {
      fly.visible = true; fly.position.set(fp.x, fp.y, fp.z);
      spinA += dt * 30;
      spinQ.setFromAxisAngle(UP, spinA); fly.quaternion.copy(spinQ).multiply(FLAT_Q);
      if (dt > 0 || histN === 0) {
        hist.copyWithin(3, 0, (TRAIL - 1) * 3); hist[0] = fp.x; hist[1] = fp.y; hist[2] = fp.z;
        histN = Math.min(TRAIL, histN + 1);
      }
      for (let i = 0; i < TRAIL; i++) {
        const sp = trail[i];
        if (i >= histN) { sp.visible = false; continue; }
        const f = 1 - i / TRAIL;
        sp.visible = true; sp.position.set(hist[i * 3], hist[i * 3 + 1], hist[i * 3 + 2]); sp.scale.setScalar(0.3 + f * 0.8);
        (sp.material as THREE.SpriteMaterial).opacity = f * 0.85;
      }
    } else {
      if (fly) fly.visible = false;
      histN = 0;
      for (let i = 0; i < TRAIL; i++) trail[i].visible = false;
    }

    // faíscas
    for (let i = 0; i < SPARKS; i++) {
      const sp = sparks[i]; if (!sp.visible) continue;
      slife[i] -= dt;
      if (slife[i] <= 0) { sp.visible = false; continue; }
      const f = slife[i] / smax[i];
      sv[i * 3 + 1] -= 9 * dt * (sgrow[i] > 0 ? 0 : 1);
      sp.position.x += sv[i * 3] * dt; sp.position.y += sv[i * 3 + 1] * dt; sp.position.z += sv[i * 3 + 2] * dt;
      sp.scale.setScalar(ssize[i] * (f * 0.8 + 0.2) + sgrow[i] * (1 - f));
      (sp.material as THREE.SpriteMaterial).opacity = Math.min(0.9, f * 1.6);
    }
    // anéis
    for (let i = 0; i < RINGS; i++) {
      const m = rings[i]; if (!m.visible) continue;
      rage[i] += dt;
      const k = rage[i] / rdur[i];
      if (k >= 1) { m.visible = false; continue; }
      const r = rr0[i] + (rr1[i] - rr0[i]) * (1 - (1 - k) * (1 - k));
      m.scale.set(r, r, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = rop[i] * Math.pow(1 - k, 1.2);
    }
  }

  return {
    pose,
    update,
    dispose() {
      if (shield) shield.visible = true;
      if (fly) fxRoot.remove(fly);
      for (const sp of [...trail, ...sparks]) { fxRoot.remove(sp); (sp.material as THREE.Material).dispose(); }
      for (const m of rings) { fxRoot.remove(m); (m.material as THREE.Material).dispose(); }
      for (const g of crackGeos) g.dispose();
      for (const m of crackMats) m.dispose();
      for (const m of shieldMats) m.dispose();
      for (const g of geos) g.dispose();
      tex.dispose();
    },
  };
}
