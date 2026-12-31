import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Combatant } from "../core/kit";
import { Crowd } from "./Crowd.ts";

const CAP = 40;

/* ---------- texturas procedurais PBR (canvas, geradas uma vez) ---------- */
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Altura de chapa metálica: placas com junta, rebites e riscos de escova. Vira normalMap e roughnessMap. */
function plateHeight(size: number, seed: number) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d")!; const r = rng(seed);
  g.fillStyle = "#808080"; g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 14; i++) { const x = r() * size, y = r() * size, l = 6 + r() * 26, v = r() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${0.04 + r() * 0.06})`; g.fillRect(x, y, l, 1); } // escova
  const n = 4, step = size / n;
  for (let i = 0; i <= n; i++) { const k = i * step; g.fillStyle = "#1c1c1c"; g.fillRect(k - 2, 0, 4, size); g.fillRect(0, k - 2, size, 4); g.fillStyle = "#b8b8b8"; g.fillRect(k + 2, 0, 1.5, size); g.fillRect(0, k + 2, size, 1.5); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const [dx, dy] of [[10, 10], [step - 10, 10], [10, step - 10], [step - 10, step - 10]]) {
    g.fillStyle = "#e0e0e0"; g.beginPath(); g.arc(i * step + dx, j * step + dy, 2.6, 0, 7); g.fill(); g.fillStyle = "#303030"; g.beginPath(); g.arc(i * step + dx + 1, j * step + dy + 1, 1.4, 0, 7); g.fill();
  }
  return c;
}
function heightToNormal(src: HTMLCanvasElement, strength: number) {
  const s = src.width, d = src.getContext("2d")!.getImageData(0, 0, s, s).data;
  const out = document.createElement("canvas"); out.width = out.height = s; const og = out.getContext("2d")!; const im = og.createImageData(s, s);
  const h = (x: number, y: number) => d[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
    im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  og.putImageData(im, 0, 0); return out;
}
/** Rugosidade: lisa no meio da placa, áspera nas juntas e riscos (altura invertida). */
function heightToRough(src: HTMLCanvasElement, base: number, spread: number) {
  const s = src.width, d = src.getContext("2d")!.getImageData(0, 0, s, s).data;
  const out = document.createElement("canvas"); out.width = out.height = s; const og = out.getContext("2d")!; const im = og.createImageData(s, s);
  for (let i = 0; i < s * s; i++) { const v = Math.max(0, Math.min(1, base + (0.5 - d[i * 4] / 255) * spread)) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  og.putImageData(im, 0, 0); return out;
}
function hexTexture() {
  const s = 256, c = document.createElement("canvas"); c.width = c.height = s; const g = c.getContext("2d")!; g.fillStyle = "rgba(255,90,20,0.16)"; g.fillRect(0, 0, s, s);
  g.strokeStyle = "#ff7a2a"; g.lineWidth = 3; g.shadowColor = "#ff4a00"; g.shadowBlur = 8;
  const r = 22, w = Math.sqrt(3) * r;
  for (let row = -1; row < s / (r * 1.5) + 1; row++) for (let col = -1; col < s / w + 1; col++) {
    const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * r * 1.5;
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3, x = cx + r * 0.92 * Math.cos(a), y = cy + r * 0.92 * Math.sin(a); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.stroke();
  }
  return c;
}
const tex = (c: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

/* ---------- geometria composta ---------- */
type Xf = { p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] };
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E4 = new THREE.Euler(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(1, 1, 1);
function put(g: THREE.BufferGeometry, x: Xf = {}) {
  const c = g.index ? g.toNonIndexed() : g.clone();
  M4.compose(V3.set(...(x.p ?? [0, 0, 0])), Q4.setFromEuler(E4.set(...(x.r ?? [0, 0, 0]))), S3.set(...(x.s ?? [1, 1, 1]))); c.applyMatrix4(M4);
  g.dispose(); return c;
}
const box = (w: number, h: number, d: number, x: Xf = {}) => put(new THREE.BoxGeometry(w, h, d), x);
const cyl = (rt: number, rb: number, h: number, x: Xf = {}, seg = 8) => put(new THREE.CylinderGeometry(rt, rb, h, seg), x);
const sph = (r: number, x: Xf = {}) => put(new THREE.SphereGeometry(r, 14, 10), x);
const tor = (R: number, r: number, x: Xf = {}) => put(new THREE.TorusGeometry(R, r, 8, 24), x);
const merge = (parts: THREE.BufferGeometry[]) => { const g = mergeGeometries(parts, false)!; parts.forEach((p) => p.dispose()); return g; };

interface Slot { mesh: THREE.InstancedMesh; n: number }

/**
 * Inimigos comuns da Horda: robôs articulados com chapas de aço texturizadas (normal, rugosidade e veios emissivos gerados por código).
 * Cada peça é um InstancedMesh: ~15 chamadas de desenho para até 40 inimigos, não importa quantos.
 * Frente do modelo = +Z; o corpo gira com yaw + PI como no resto do jogo.
 */
export class Minions {
  private dsp: { dispose(): void }[] = [];
  private parent: THREE.Object3D;
  private m = new THREE.Matrix4(); private base = new THREE.Matrix4(); private tmp = new THREE.Matrix4(); private rot = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1); private e = new THREE.Euler(0, 0, 0, "YXZ");
  private col = new THREE.Color();
  private phase = new Map<string, number>(); private lastT = 0;
  private slots = new Map<string, Slot>();
  /** Personagens com pele (zumbis, palhaço, Warrok...) dos inimigos corpo a corpo; os robôs abaixo cobrem o resto e quem ainda não carregou. */
  readonly crowd: Crowd;

  constructor(parent: THREE.Object3D) {
    this.crowd = new Crowd(parent);
    this.parent = parent;
    const hc = plateHeight(256, 7);
    const normal = tex(heightToNormal(hc, 3.2), false), rough = tex(heightToRough(hc, 0.34, 0.5), false);
    this.dsp.push(normal, rough);
    const steel = (color: string, _em?: THREE.Texture, _emColor?: string, metal = 0.85) => {
      const mat = new THREE.MeshStandardMaterial({ color, metalness: Math.min(metal, 0.45), roughness: 1, roughnessMap: rough, normalMap: normal, normalScale: new THREE.Vector2(0.9, 0.9), emissive: new THREE.Color(color).multiplyScalar(0.35), emissiveIntensity: 0.6 });
      this.dsp.push(mat); return mat;
    };
    const glow = (color: string) => { const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false }); this.dsp.push(mat); return mat; };
    const add = (key: string, geo: THREE.BufferGeometry, mat: THREE.Material, per = 1) => {
      const im = new THREE.InstancedMesh(geo, mat, CAP * per); im.castShadow = true; im.frustumCulled = false; im.count = 0;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * per * 3).fill(1), 3);
      parent.add(im); this.dsp.push(geo, im); this.slots.set(key, { mesh: im, n: 0 }); return im;
    };

    // BATEDOR / SALTADOR: espectro magro e alto (corpo seco com costelas, crânio, braços longos de garras), pele escura de couro
    add("scout.body", merge([
      cyl(0.13, 0.17, 0.6, { p: [0, 1.12, 0], s: [1, 1, 0.62] }, 8), sph(0.15, { p: [0, 0.78, 0], s: [1, 0.7, 0.7] }),
      tor(0.145, 0.014, { p: [0, 1.3, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.65, 1] }), tor(0.15, 0.014, { p: [0, 1.2, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.65, 1] }),
      tor(0.145, 0.014, { p: [0, 1.1, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.65, 1] }), tor(0.135, 0.014, { p: [0, 1.0, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.65, 1] }),
      cyl(0.045, 0.06, 0.22, { p: [0, 1.5, 0.02], r: [0.25, 0, 0] }, 7), sph(0.13, { p: [0, 1.68, 0.07], s: [0.85, 1.18, 1] }), box(0.1, 0.07, 0.12, { p: [0, 1.57, 0.14], r: [0.2, 0, 0] }),
      sph(0.075, { p: [0.27, 1.4, 0] }), sph(0.075, { p: [-0.27, 1.4, 0] }), cyl(0.03, 0.06, 0.3, { p: [0, 1.28, -0.12], r: [0.5, 0, 0] }, 5),
    ]), steel("#6f5d58", undefined, undefined, 0.2));
    add("scout.glow", merge([box(0.05, 0.025, 0.03, { p: [0.05, 1.7, 0.18] }), box(0.05, 0.025, 0.03, { p: [-0.05, 1.7, 0.18] }), box(0.09, 0.02, 0.03, { p: [0, 1.58, 0.2] }), sph(0.03, { p: [0, 1.2, 0.1] })]), glow("#ff3a3a"));
    add("scout.leg", merge([cyl(0.065, 0.045, 0.42, { p: [0, -0.21, 0] }, 7), sph(0.05, { p: [0, -0.43, 0] }), cyl(0.04, 0.03, 0.44, { p: [0, -0.64, 0.05], r: [-0.2, 0, 0] }, 7), box(0.08, 0.05, 0.22, { p: [0, -0.86, 0.1] })]), steel("#5c4d4a", undefined, undefined, 0.2), 2);
    add("scout.arm", merge([cyl(0.04, 0.032, 0.44, { p: [0, -0.22, 0] }, 7), sph(0.04, { p: [0, -0.45, 0] }), cyl(0.032, 0.022, 0.5, { p: [0, -0.7, 0.05], r: [-0.2, 0, 0] }, 7), cyl(0.012, 0.02, 0.2, { p: [0.03, -1.02, 0.08], r: [-0.35, 0, 0.25] }, 4), cyl(0.012, 0.02, 0.22, { p: [0, -1.04, 0.09], r: [-0.35, 0, 0] }, 4), cyl(0.012, 0.02, 0.2, { p: [-0.03, -1.02, 0.08], r: [-0.35, 0, -0.25] }, 4)]), steel("#6f5d58", undefined, undefined, 0.2), 2);
    add("scout.blade", merge([cyl(0.006, 0.014, 0.12, { p: [0.03, -1.14, 0.12], r: [-0.35, 0, 0.25] }, 4), cyl(0.006, 0.014, 0.14, { p: [0, -1.16, 0.13], r: [-0.35, 0, 0] }, 4), cyl(0.006, 0.014, 0.12, { p: [-0.03, -1.14, 0.12], r: [-0.35, 0, -0.25] }, 4)]), glow("#ff6a55"), 2);

    // FRANCO-ATIRADOR: cavaleiro de armadura azul-aço com capa rasgada, elmo, visor e viseira brilhando, fuzil-lâmina longo
    add("sniper.body", merge([
      cyl(0.22, 0.2, 0.62, { p: [0, 1.12, 0], s: [1.15, 1, 0.75] }, 8), cyl(0.2, 0.28, 0.5, { p: [0, 0.74, 0], s: [1, 1, 0.8] }, 8),
      sph(0.3, { p: [0.36, 1.45, 0], s: [1, 0.55, 1.1] }), sph(0.3, { p: [-0.36, 1.45, 0], s: [1, 0.55, 1.1] }),
      sph(0.15, { p: [0, 1.72, 0.02], s: [0.95, 1.2, 1] }), cyl(0, 0.07, 0.28, { p: [0, 1.95, -0.02] }, 5),
      cyl(0.05, 0.3, 0.7, { p: [0, 0.55, -0.12], r: [0.12, 0, 0] }, 5), cyl(0.04, 0.2, 0.6, { p: [0.18, 0.58, 0.02] }, 4), cyl(0.04, 0.2, 0.6, { p: [-0.18, 0.58, 0.02] }, 4),
      box(0.5, 0.06, 0.3, { p: [0, 0.98, 0] }),
    ]), steel("#53647c", undefined, undefined, 0.9));
    add("sniper.glow", merge([box(0.16, 0.035, 0.03, { p: [0, 1.72, 0.17] }), box(0.1, 0.18, 0.03, { p: [0, 1.17, 0.18] }), box(0.4, 0.025, 0.03, { p: [0, 1.4, 0.19] })]), glow("#37b6ff"));
    add("sniper.leg", merge([cyl(0.1, 0.075, 0.42, { p: [0, -0.21, 0] }, 7), sph(0.09, { p: [0, -0.43, 0] }), cyl(0.07, 0.06, 0.42, { p: [0, -0.64, 0.04], r: [-0.15, 0, 0] }, 7), box(0.14, 0.08, 0.3, { p: [0, -0.86, 0.1] })]), steel("#46566c", undefined, undefined, 0.9), 2);
    add("sniper.arm", merge([cyl(0.075, 0.06, 0.34, { p: [0, -0.17, 0] }, 7), sph(0.075, { p: [0, -0.36, 0] }), cyl(0.07, 0.055, 0.36, { p: [0, -0.54, 0.05], r: [-0.3, 0, 0] }, 7), sph(0.08, { p: [0, -0.74, 0.1] })]), steel("#53647c", undefined, undefined, 0.9), 2);
    add("sniper.blade", merge([box(0.05, 0.05, 1.1, { p: [0, -0.74, 0.62] }), box(0.09, 0.09, 0.2, { p: [0, -0.74, 0.06] })]), glow("#37b6ff"), 2);

    // ATIRADOR: drone com núcleo blindado, anel giroscópico, estabilizadores e lente
    add("gunner.body", merge([sph(0.42), cyl(0.2, 0.3, 0.2, { p: [0, -0.4, 0] }), cyl(0.07, 0.09, 0.34, { p: [0, -0.02, 0.5], r: [Math.PI / 2, 0, 0] }), cyl(0.12, 0.12, 0.2, { p: [0, -0.02, 0.68], r: [Math.PI / 2, 0, 0] }), box(0.34, 0.06, 0.2, { p: [0, 0.4, -0.1] }), tor(0.3, 0.04, { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0] })]), steel("#7a8399", undefined, undefined, 0.8));
    add("gunner.glow", merge([sph(0.1, { p: [0, -0.02, 0.8] }), sph(0.07, { p: [0, -0.52, 0] })]), glow("#ff2a2a"));
    add("gunner.ring", merge([tor(0.78, 0.045, { r: [Math.PI / 2, 0, 0] }), tor(0.66, 0.03)]), steel("#8f98ae", undefined, undefined, 0.9));
    add("gunner.wing", merge([box(0.62, 0.05, 0.3, { p: [0.31, 0, 0] }), box(0.16, 0.1, 0.4, { p: [0.62, 0, 0] })]), steel("#7a8399", undefined, undefined, 0.8), 2);

    // BLINDADO: colosso largo, torso octogonal, ombreiras monumentais, núcleo laranja, escudo hexagonal
    add("tank.body", merge([
      cyl(0.64, 0.52, 0.96, { p: [0, 1.55, 0], s: [1.1, 1, 0.66] }), cyl(0.44, 0.38, 0.42, { p: [0, 0.98, 0], s: [1, 1, 0.8] }), sph(0.25, { p: [0, 2.12, 0.04], s: [1, 0.85, 1] }),
      sph(0.44, { p: [0.88, 1.96, 0], s: [1, 0.8, 1.1] }), sph(0.44, { p: [-0.88, 1.96, 0], s: [1, 0.8, 1.1] }), cyl(0.54, 0.5, 0.16, { p: [0.92, 2.2, 0] }, 10), cyl(0.54, 0.5, 0.16, { p: [-0.92, 2.2, 0] }, 10),
      box(0.9, 0.6, 0.12, { p: [0, 1.62, 0.36] }), cyl(0.3, 0.3, 0.5, { p: [0, 1.6, -0.45], r: [0, 0, 0] }, 8), tor(0.46, 0.06, { p: [0, 1.1, 0], r: [Math.PI / 2, 0, 0] }), tor(0.5, 0.05, { p: [0, 1.9, 0], r: [Math.PI / 2, 0, 0], s: [1.15, 1, 1] }),
      cyl(0, 0.13, 0.5, { p: [1.0, 2.5, 0.05], r: [0, 0, -0.35] }, 5), cyl(0, 0.1, 0.38, { p: [0.78, 2.46, -0.1], r: [0.2, 0, 0.1] }, 5), cyl(0, 0.13, 0.5, { p: [-1.0, 2.5, 0.05], r: [0, 0, 0.35] }, 5), cyl(0, 0.1, 0.38, { p: [-0.78, 2.46, -0.1], r: [0.2, 0, -0.1] }, 5),
    ]), steel("#4f586b", undefined, undefined, 0.9));
    add("tank.glow", merge([put(new THREE.CircleGeometry(0.2, 18), { p: [0, 1.62, 0.425] }), box(0.34, 0.05, 0.04, { p: [0, 2.14, 0.27] }), box(0.5, 0.03, 0.03, { p: [0, 1.28, 0.38] })]), glow("#ff7a1a"));
    add("tank.leg", merge([cyl(0.22, 0.2, 0.58, { p: [0, -0.29, 0] }), sph(0.24, { p: [0, -0.6, 0] }), cyl(0.2, 0.17, 0.5, { p: [0, -0.85, 0.03] }), box(0.4, 0.14, 0.6, { p: [0, -1.1, 0.12] })]), steel("#767f95", undefined, undefined, 0.9), 2);
    add("tank.arm", merge([cyl(0.17, 0.15, 0.6, { p: [0, -0.3, 0] }), sph(0.19, { p: [0, -0.62, 0] }), cyl(0.21, 0.17, 0.5, { p: [0, -0.88, 0.04] }), sph(0.28, { p: [0, -1.25, 0.06], s: [1, 1.1, 1] })]), steel("#8f98ae", undefined, undefined, 0.9), 2);
    const hexT = tex(hexTexture(), true); hexT.repeat.set(3, 2); this.dsp.push(hexT);
    const shieldMat = new THREE.MeshBasicMaterial({ map: hexT, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.dsp.push(shieldMat);
    const shield = add("tank.shield", new THREE.CylinderGeometry(1.32, 1.32, 1.9, 26, 1, true, -(50 * Math.PI) / 180, (100 * Math.PI) / 180), shieldMat);
    shield.castShadow = false; shield.renderOrder = 5;
  }

  private put(k: string, color?: THREE.Color) {
    const s = this.slots.get(k)!; const i = s.n;
    if (i >= s.mesh.instanceMatrix.count) return;
    s.n++; s.mesh.setMatrixAt(i, this.m); if (color) s.mesh.setColorAt(i, color);
  }
  /** corpo * pivô * rotação X (peças articuladas com a origem no pivô) */
  private limb(k: string, px: number, py: number, pz: number, ax: number, color?: THREE.Color) {
    this.tmp.makeTranslation(px, py, pz); this.rot.makeRotationX(ax); this.m.multiplyMatrices(this.base, this.tmp).multiply(this.rot);
    this.put(k, color);
  }

  /** `t` = relógio de tela, `sim` = relógio da simulação (golpes e aviso de tiro). */
  update(list: Combatant[], t: number, sim = 0, cam?: THREE.Camera) {
    this.crowd.update(list, t, sim, cam);
    const dt = Math.min(0.1, Math.max(0, t - this.lastT)); this.lastT = t;
    for (const s of this.slots.values()) s.n = 0;
    const white = new THREE.Color(1, 1, 1), tintC = new THREE.Color(), fx = new THREE.Color();
    for (const o of list) {
      if (!o.alive || !o.cls || this.crowd.owned.has(o.id)) continue;
      const k = o.kit as { next?: number; winding?: boolean } | undefined;
      const speed = Math.hypot(o.vel.x, o.vel.z);
      const ph = (this.phase.get(o.id) ?? o.pos.x * 3) + dt * (2 + speed * (o.cls === "scout" ? 1.5 : 1.1)); this.phase.set(o.id, ph);
      const hp = Math.max(0, Math.min(1, o.hp / o.maxHp)), tint = 0.62 + 0.38 * hp;
      tintC.setRGB(tint, tint, tint);
      this.q.setFromEuler(this.e.set(0, o.yaw + Math.PI, 0));
      if (o.cls === "scout" || o.cls === "leaper" || o.cls === "sniper") {
        const px = o.cls === "sniper" ? "sniper" : "scout", leaper = o.cls === "leaper", sniper = o.cls === "sniper", air = !!(k as { air?: boolean } | undefined)?.air, wind = k?.winding ? 1 : 0;
        // saltador: roxo; franco-atirador: azul-aço mais alto e magro (as mesmas peças do batedor)
        if (leaper) tintC.setRGB(tint * 1.25, tint * 1.0, tint * 0.6); // saltador: armadura metálica dourada com veias azuis
        const lean = sniper ? -0.08 : leaper && wind && !air ? 0.75 : 0.18 + Math.min(0.3, speed * 0.03), sw = leaper && air ? 1.25 : sniper ? 0 : Math.sin(ph * 1.6);
        const swingT = k?.next !== undefined ? sim - (k.next - 0.8) : 9, slash = !sniper && swingT >= 0 && swingT < 0.28 ? Math.sin((swingT / 0.28) * Math.PI) : 0;
        const sc = sniper ? 1.12 : 1;
        this.s.set(sniper ? 0.9 : 1, sc, sniper ? 0.9 : 1);
        this.p.set(o.pos.x, o.pos.y - (leaper && wind && !air ? 0.22 : 0), o.pos.z); this.base.compose(this.p, this.q, this.s).multiply(this.rot.makeRotationX(lean));
        this.s.set(1, 1, 1);
        this.m.copy(this.base); this.put(`${px}.body`, tintC);
        fx.setRGB(sniper ? 0.4 + wind * 3 : leaper ? 0.3 : 1, sniper ? 0.2 + (1 - wind) * 0.6 : leaper ? 1.1 : 1, sniper ? 0.2 + (1 - wind) * 1.6 : leaper ? 2.2 : 1);
        this.put(`${px}.glow`, fx);
        this.limb(`${px}.leg`, 0.14, 0.82, 0, sw * 0.9, tintC); this.limb(`${px}.leg`, -0.14, 0.82, 0, -sw * 0.9, tintC);
        const aR = sniper ? -1.45 : leaper && air ? -2.6 : -sw * 0.8 - slash * 1.5, aL = sniper ? -1.35 : leaper && air ? -2.6 : sw * 0.8 - slash * 1.5;
        this.limb(`${px}.arm`, 0.36, 1.4, 0, aR, tintC); this.limb(`${px}.arm`, -0.36, 1.4, 0, aL, tintC);
        fx.setRGB(1 + slash * 2.5, 1 + slash, 1 + slash);
        if (sniper) fx.setRGB(0.3 + wind * 3, 0.8 - wind * 0.5, 1.6 - wind * 1.2);
        this.limb(`${px}.blade`, 0.36, 1.4, 0, aR, fx); this.limb(`${px}.blade`, -0.36, 1.4, 0, aL, fx);
      } else if (o.cls === "gunner" || o.cls === "drone") {
        const drone = o.cls === "drone";
        if (drone) { tintC.setRGB(tint * 1.1, tint * 0.6, tint * 0.35); this.s.set(0.65, 0.65, 0.65); }
        const bob = Math.sin(t * 2 + o.pos.x) * 0.1, charge = k?.winding ? 1 : 0, pulse = 0.5 + 0.5 * Math.sin(t * 24);
        this.p.set(o.pos.x, o.pos.y + 0.9 + bob, o.pos.z); this.base.compose(this.p, this.q, this.s);
        if (drone) this.s.set(1, 1, 1);
        this.m.copy(this.base); this.put("gunner.body", tintC);
        this.put("gunner.glow", fx.setRGB(charge ? 2.5 + pulse * 2.5 : 0.7, charge ? 0.25 : 0.1, charge ? 0.25 : 0.1));
        this.tmp.makeRotationY(t * 2.4 + ph * 0.1); this.rot.makeRotationZ(Math.sin(t * 1.3) * 0.35); this.m.multiplyMatrices(this.base, this.tmp).multiply(this.rot); this.put("gunner.ring", tintC);
        const flap = Math.sin(t * 5 + o.pos.z) * 0.12;
        this.rot.makeRotationZ(flap); this.m.multiplyMatrices(this.base, this.rot); this.put("gunner.wing", tintC);
        this.tmp.makeRotationY(Math.PI); this.rot.makeRotationZ(flap); this.m.multiplyMatrices(this.base, this.tmp).multiply(this.rot); this.put("gunner.wing", tintC);
      } else if (o.cls === "tank" || o.cls === "tower") {
        const tower = o.cls === "tower";
        if (tower) { tintC.setRGB(tint * 0.55, tint * 0.22, tint * 0.28); this.s.set(1.5, 2.7, 1.5); }
        const wind = k?.winding ? 1 : 0, sw = Math.sin(ph * 1.1) * Math.min(1, 0.25 + speed * 0.2), bob = Math.abs(Math.sin(ph * 1.1)) * 0.05 * Math.min(1, speed);
        this.p.set(o.pos.x, o.pos.y + bob, o.pos.z); this.base.compose(this.p, this.q, this.s);
        if (tower) this.s.set(1, 1, 1);
        this.m.copy(this.base); this.put("tank.body", tintC);
        const core = 0.9 + 0.6 * (0.5 + 0.5 * Math.sin(t * 4 + o.pos.x)) + wind * 1.2 + (tower ? 1.6 : 0); this.put("tank.glow", fx.setRGB(core, core * 0.5, core * 0.1));
        this.limb("tank.leg", 0.28, 1.02, 0, sw * 0.5, tintC); this.limb("tank.leg", -0.28, 1.02, 0, -sw * 0.5, tintC);
        const up = -Math.PI * 0.93;
        this.limb("tank.arm", 0.9, 1.9, 0, wind ? up : -sw * 0.3 - 0.15, tintC); this.limb("tank.arm", -0.9, 1.9, 0, wind ? up : sw * 0.3 - 0.15, tintC);
        // escudo energético: cobre exatamente o arco frontal de 100° da regra de dano
        this.tmp.makeTranslation(0, 1.25, 0); this.m.multiplyMatrices(this.base, this.tmp);
        const flick = 0.85 + 0.15 * Math.sin(t * 9 + o.pos.z); if (!tower) this.put("tank.shield", fx.setRGB(flick, flick, flick));
      }
    }
    for (const s of this.slots.values()) { s.mesh.count = s.n; s.mesh.instanceMatrix.needsUpdate = true; if (s.mesh.instanceColor) s.mesh.instanceColor.needsUpdate = true; }
  }

  dispose() { this.crowd.dispose(); for (const s of this.slots.values()) this.parent.remove(s.mesh); for (const d of this.dsp) d.dispose(); }
}
