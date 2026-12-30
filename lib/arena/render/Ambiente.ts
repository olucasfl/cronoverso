import * as THREE from "three";
import type { ArenaMapId } from "../core/types";

/** Partículas ambientais por mapa: leves (um único Points), aditivas, e paradas quando o jogador pede para reduzir movimento. */
interface Tema { add: boolean; n: number; cor: string[]; size: number; op: number; vy: number; vx: number; h: number; spread: number; wobble: number }
const TEMAS: Record<ArenaMapId, Tema> = {
  bifrost: { add: false, n: 140, cor: ["#2fb8ff", "#ff4fd0", "#ffb81f"], size: 0.16, op: 0.7, vy: 0.5, vx: 0, h: 14, spread: 30, wobble: 0.6 },   // poeira de arco-íris subindo
  heliporto: { add: false, n: 90, cor: ["#8a8578", "#6f7886"], size: 0.12, op: 0.4, vy: 0.15, vx: 2.6, h: 8, spread: 30, wobble: 0.3 },           // fiapos de poeira levados pelo vento
  neon: { add: true, n: 160, cor: ["#ff3df0", "#35e8ff", "#a06bff"], size: 0.1, op: 0.65, vy: -3.2, vx: 0.4, h: 14, spread: 30, wobble: 0.05 }, // chuva neon
  santuario: { add: false, n: 110, cor: ["#ff9d1f", "#ff6a1f", "#ffcf4d"], size: 0.14, op: 0.75, vy: 0.7, vx: 0.15, h: 12, spread: 28, wobble: 0.5 }, // brasas douradas
  simulacao: { add: true, n: 130, cor: ["#4dff9a", "#3df0ff", "#c6ffe0"], size: 0.13, op: 0.7, vy: 0.9, vx: 0, h: 12, spread: 30, wobble: 0.15 },   // bits digitais
};

export class Ambiente {
  private pts: THREE.Points; private pos: Float32Array; private seed: Float32Array; private t: Tema; private off: boolean;
  private mat: THREE.PointsMaterial; private geo: THREE.BufferGeometry; private tex: THREE.CanvasTexture;
  constructor(private scene: THREE.Scene, id: ArenaMapId, radius: number) {
    this.t = TEMAS[id];
    this.off = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const n = this.off ? Math.floor(this.t.n / 3) : this.t.n;
    this.pos = new Float32Array(n * 3); this.seed = new Float32Array(n);
    const col = new Float32Array(n * 3), c = new THREE.Color();
    const R = Math.min(this.t.spread, radius);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
      this.pos[i * 3] = Math.cos(a) * r; this.pos[i * 3 + 1] = Math.random() * this.t.h; this.pos[i * 3 + 2] = Math.sin(a) * r;
      this.seed[i] = Math.random() * 6.28;
      c.set(this.t.cor[i % this.t.cor.length]); col.set([c.r, c.g, c.b], i * 3);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const cv = document.createElement("canvas"); cv.width = cv.height = 32;
    const x = cv.getContext("2d")!, g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    this.tex = new THREE.CanvasTexture(cv);
    this.mat = new THREE.PointsMaterial({ size: this.t.size * (this.t.add ? 1 : 1.5), map: this.tex, vertexColors: true, transparent: true, opacity: this.t.add ? this.t.op : Math.min(1, this.t.op + 0.2), depthWrite: false, blending: this.t.add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, sizeAttenuation: true });
    this.pts = new THREE.Points(this.geo, this.mat); this.pts.frustumCulled = false; this.R = R; scene.add(this.pts);
  }
  private R: number;
  update(dt: number, t: number) {
    if (this.off) return;
    const T = this.t, n = this.seed.length;
    for (let i = 0; i < n; i++) {
      const k = i * 3, s = this.seed[i];
      this.pos[k] += (T.vx + Math.sin(t * 0.7 + s) * T.wobble) * dt;
      this.pos[k + 1] += T.vy * dt;
      this.pos[k + 2] += Math.cos(t * 0.6 + s) * T.wobble * dt;
      if (this.pos[k + 1] > T.h) this.pos[k + 1] = 0; else if (this.pos[k + 1] < 0) this.pos[k + 1] = T.h;
      const r = Math.hypot(this.pos[k], this.pos[k + 2]);
      if (r > this.R) { this.pos[k] *= -0.95; this.pos[k + 2] *= -0.95; }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.pts); this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); }
}

/** Marcas de nascimento no chão: anel e preenchimento na cor do time, visíveis na contagem e nos primeiros segundos. */
export class SpawnPads {
  private g = new THREE.Group(); private mats: THREE.MeshBasicMaterial[] = []; private geos: THREE.BufferGeometry[] = [];
  constructor(private scene: THREE.Scene, a: { x: number; z: number }[], b: { x: number; z: number }[], mine: "a" | "b" | null) {
    const mk = (p: { x: number; z: number }, color: string) => {
      const ring = new THREE.RingGeometry(0.9, 1.1, 40).rotateX(-Math.PI / 2), disc = new THREE.CircleGeometry(0.9, 32).rotateX(-Math.PI / 2);
      this.geos.push(ring, disc);
      const m1 = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
      const m2 = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false });
      this.mats.push(m1, m2);
      const r = new THREE.Mesh(ring, m1), d = new THREE.Mesh(disc, m2); r.position.set(p.x, 0.07, p.z); d.position.set(p.x, 0.065, p.z);
      r.renderOrder = d.renderOrder = 3; this.g.add(r, d);
    };
    for (const p of a) mk(p, mine === "b" ? "#e8301f" : "#1f7bff");
    for (const p of b) mk(p, mine === "b" ? "#1f7bff" : "#e8301f");
    scene.add(this.g);
  }
  /** 1 = tudo visível; vai a 0 depois que a partida começa. */
  setAlpha(k: number) { this.g.visible = k > 0.01; this.mats.forEach((m, i) => { m.opacity = (i % 2 ? 0.22 : 0.9) * k; }); }
  dispose() { this.scene.remove(this.g); this.geos.forEach((x) => x.dispose()); this.mats.forEach((m) => m.dispose()); }
}
