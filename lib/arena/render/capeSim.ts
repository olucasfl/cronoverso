import * as THREE from "three";
import type { HeroInstance } from "./AssetPipeline.ts";

/**
 * Capa do Thor como tecido de verdade: uma grade pequena de partículas (verlet) presa nos ombros, com gravidade, arrasto do ar contra o
 * movimento, restrições de distância (estrutura, cisalhamento e dobra) e colisão com cápsulas do corpo (tronco, pernas e braços) e com o chão.
 * Os vértices da malha da capa (com as dobras do modelo) seguem a grade por interpolação, então a capa nunca atravessa o corpo e nunca
 * puxa nada: é só visual (não colide com o cenário nem com ninguém).
 * Custo: ~60 partículas e ~3 mil vértices por quadro, sem alocar nada.
 */
const C = 6, R = 10; // colunas x linhas da grade
const GRAV = 9.0, DAMP = 0.982, STEP = 1 / 60, ITER = 7;
const VMAX = 0.06; // m por passo (3,6 m/s)
const PIN_ROWS = 2; // linha 0 presa nos ombros; linha 1 presa de leve (ombros caem em curva em vez de a capa ficar em pé)

const CAPS: { a: string; b: string; r: number }[] = [
  { a: "mixamorighips", b: "mixamorigspine2", r: 0.2 }, { a: "mixamorigspine2", b: "mixamorigneck", r: 0.17 },
  { a: "mixamorigleftupleg", b: "mixamorigleftleg", r: 0.13 }, { a: "mixamorigleftleg", b: "mixamorigleftfoot", r: 0.095 }, { a: "mixamorigleftfoot", b: "mixamoriglefttoebase", r: 0.075 },
  { a: "mixamorigrightupleg", b: "mixamorigrightleg", r: 0.13 }, { a: "mixamorigrightleg", b: "mixamorigrightfoot", r: 0.095 }, { a: "mixamorigrightfoot", b: "mixamorigrighttoebase", r: 0.075 },
  { a: "mixamorigleftarm", b: "mixamorigleftforearm", r: 0.085 }, { a: "mixamorigleftforearm", b: "mixamoriglefthand", r: 0.07 },
  { a: "mixamorigrightarm", b: "mixamorigrightforearm", r: 0.085 }, { a: "mixamorigrightforearm", b: "mixamorigrighthand", r: 0.07 },
];

const idx = (i: number, j: number) => i * C + j;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class CapeSim {
  readonly mesh: THREE.Mesh;
  private readonly src: THREE.SkinnedMesh;
  private readonly inst: HeroInstance;
  private readonly n: number;
  // vínculo de cada vértice com a grade (célula, fração e deslocamento no quadro local da célula)
  private readonly cell: Uint16Array; private readonly fr: Float32Array; private readonly off: Float32Array; private readonly noff: Float32Array;
  private readonly rest: Float32Array;          // grade de repouso (espaço do modelo)
  private readonly attachBone: THREE.Bone; private readonly attachLocal: Float32Array; // posição de repouso de cada partícula no osso do peito
  private readonly pos = new Float32Array(C * R * 3); private readonly prev = new Float32Array(C * R * 3);
  private readonly tgt = new Float32Array(C * R * 3);
  private readonly links: { a: number; b: number; len: number; k: number }[] = [];
  private readonly caps: { a: THREE.Bone; b: THREE.Bone; r: number; pa: THREE.Vector3; pb: THREE.Vector3 }[] = [];
  private readonly pl = new Float32Array(C * R * 3); // grade no espaço do pivô
  private acc = 0; private t = 0; private primed = false;
  private readonly lastPiv = new THREE.Vector3();
  private readonly mat: THREE.Material;
  private fade = 1;
  private ws = 1; // escala do pivô no mundo (o lobby faz o herói "crescer" ao entrar): comprimentos e raios acompanham
  private readonly back = new THREE.Vector3(0, 0, -1); private readonly side = new THREE.Vector3(1, 0, 0); private readonly _pq = new THREE.Quaternion();
  /** Brisa: sempre há um vento leve (a capa nunca fica dura, nem parada no lobby); correndo, o arrasto do ar soma por cima. */
  private breeze = 1;

  constructor(inst: HeroInstance, cape: THREE.SkinnedMesh) {
    this.inst = inst; this.src = cape;
    const g = cape.geometry, P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array;
    const n = this.n = g.attributes.position.count;
    // ---- grade de repouso a partir dos vértices
    let ytop = -Infinity, ybot = Infinity;
    for (let k = 0; k < n; k++) { ytop = Math.max(ytop, P[k * 3 + 1]); ybot = Math.min(ybot, P[k * 3 + 1]); }
    const dy = (ytop - ybot) / (R - 1), rows: number[] = Array.from({ length: R }, (_, i) => ytop - i * dy);
    const xl = new Float32Array(R).fill(Infinity), xr = new Float32Array(R).fill(-Infinity);
    for (let k = 0; k < n; k++) { const y = P[k * 3 + 1]; for (let i = 0; i < R; i++) if (Math.abs(y - rows[i]) <= dy * 0.6) { xl[i] = Math.min(xl[i], P[k * 3]); xr[i] = Math.max(xr[i], P[k * 3]); } }
    for (let i = 0; i < R; i++) if (!isFinite(xl[i])) { const o = i > 0 ? i - 1 : i + 1; xl[i] = xl[o]; xr[i] = xr[o]; }
    const rest = this.rest = new Float32Array(C * R * 3);
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const x = xl[i] + ((xr[i] - xl[i]) * j) / (C - 1), cw = Math.max(0.02, (xr[i] - xl[i]) / (C - 1));
      let zs = 0, ws = 0;
      for (let k = 0; k < n; k++) { const ddx = Math.abs(P[k * 3] - x), ddy = Math.abs(P[k * 3 + 1] - rows[i]); if (ddx <= cw * 0.8 && ddy <= dy * 0.7) { const w = 1 / (0.01 + ddx + ddy); zs += P[k * 3 + 2] * w; ws += w; } }
      if (!ws) for (let k = 0; k < n; k++) { const w = 1 / (0.01 + Math.abs(P[k * 3 + 1] - rows[i]) * 3 + Math.abs(P[k * 3] - x)); zs += P[k * 3 + 2] * w; ws += w; }
      rest.set([x, rows[i], zs / ws], idx(i, j) * 3);
    }
    // ---- vínculo dos vértices
    this.cell = new Uint16Array(n * 2); this.fr = new Float32Array(n * 2); this.off = new Float32Array(n * 3); this.noff = new Float32Array(n * 3);
    const fp = new Float32Array(C * R * 3);
    for (let k = 0; k < n; k++) {
      const y = P[k * 3 + 1], x = P[k * 3];
      const vv = Math.min(R - 1.0001, Math.max(0, (ytop - y) / dy)), i = Math.floor(vv), fv = vv - i;
      const xa = xl[i] * (1 - fv) + xl[i + 1] * fv, xb = xr[i] * (1 - fv) + xr[i + 1] * fv;
      const uu = Math.min(C - 1.0001, Math.max(0, ((x - xa) / Math.max(1e-4, xb - xa)) * (C - 1))), j = Math.floor(uu), fu = uu - j;
      this.cell[k * 2] = i; this.cell[k * 2 + 1] = j; this.fr[k * 2] = fu; this.fr[k * 2 + 1] = fv;
      const f = this.frame(rest, i, j, fu, fv, fp);
      _v.set(P[k * 3] - fp[0], P[k * 3 + 1] - fp[1], P[k * 3 + 2] - fp[2]);
      this.off[k * 3] = _v.dot(f.tu); this.off[k * 3 + 1] = _v.dot(f.tv); this.off[k * 3 + 2] = _v.dot(f.n);
      _w.set(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]);
      this.noff[k * 3] = _w.dot(f.tu); this.noff[k * 3 + 1] = _w.dot(f.tv); this.noff[k * 3 + 2] = _w.dot(f.n);
    }
    // ---- restrições
    const add = (a: number, b: number, k: number) => { const dx = rest[a * 3] - rest[b * 3], dyy = rest[a * 3 + 1] - rest[b * 3 + 1], dz = rest[a * 3 + 2] - rest[b * 3 + 2]; this.links.push({ a, b, len: Math.hypot(dx, dyy, dz), k }); };
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      if (j + 1 < C) add(idx(i, j), idx(i, j + 1), 1);
      if (i + 1 < R) add(idx(i, j), idx(i + 1, j), 1);
      if (i + 1 < R && j + 1 < C) { add(idx(i, j), idx(i + 1, j + 1), 0.5); add(idx(i, j + 1), idx(i + 1, j), 0.5); }
      if (j + 2 < C) add(idx(i, j), idx(i, j + 2), 0.25);
      if (i + 2 < R) add(idx(i, j), idx(i + 2, j), 0.25);
    }
    // ---- osso do peito: onde a capa fica presa; posição de repouso de cada partícula no espaço desse osso
    const skel = cape.skeleton, findBone = (name: string) => skel.bones.find((b) => b.name.toLowerCase() === name);
    this.attachBone = findBone("mixamorigspine2") ?? skel.bones[0];
    const bi = skel.bones.indexOf(this.attachBone), bindInv = skel.boneInverses[bi];
    this.attachLocal = new Float32Array(C * R * 3);
    for (let p = 0; p < C * R; p++) { _v.set(rest[p * 3], rest[p * 3 + 1], rest[p * 3 + 2]).applyMatrix4(bindInv); this.attachLocal.set([_v.x, _v.y, _v.z], p * 3); }
    // ---- cápsulas do corpo; o raio encolhe se a capa de repouso já encosta (calibra pelo modelo, sem chute)
    for (const c of CAPS) {
      const a = findBone(c.a), b = findBone(c.b); if (!a || !b) continue;
      const ia = skel.bones.indexOf(a), ib = skel.bones.indexOf(b);
      const A = new THREE.Vector3().setFromMatrixPosition(skel.boneInverses[ia].clone().invert()), B = new THREE.Vector3().setFromMatrixPosition(skel.boneInverses[ib].clone().invert());
      let r = c.r;
      for (let i = PIN_ROWS; i < R; i++) for (let j = 0; j < C; j++) { _v.set(rest[idx(i, j) * 3], rest[idx(i, j) * 3 + 1], rest[idx(i, j) * 3 + 2]); r = Math.min(r, segDist(_v, A, B) - 0.012); }
      this.caps.push({ a, b, r: Math.max(0.03, r), pa: new THREE.Vector3(), pb: new THREE.Vector3() });
    }
    // ---- malha própria (sem pele), no espaço do pivô; a original some
    const geo = g.clone(); geo.deleteAttribute("skinIndex"); geo.deleteAttribute("skinWeight");
    (geo.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); (geo.attributes.normal as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.mat = (Array.isArray(cape.material) ? cape.material[0] : cape.material).clone();
    this.mat.transparent = true; this.mat.depthWrite = true;
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.name = "thor-cape-sim";
    inst.pivot.add(this.mesh); cape.visible = false;
  }

  /** Quadro local (tangentes e normal) e ponto da grade `g` na célula (i,j) com frações fu, fv. Escreve o ponto em `out[0..2]`. */
  private readonly _tu = new THREE.Vector3(); private readonly _tv = new THREE.Vector3(); private readonly _n = new THREE.Vector3();
  private frame(g: Float32Array, i: number, j: number, fu: number, fv: number, out: Float32Array) {
    const a = idx(i, j) * 3, b = idx(i, j + 1) * 3, c = idx(i + 1, j) * 3, d = idx(i + 1, j + 1) * 3;
    for (let k = 0; k < 3; k++) {
      const top = g[a + k] * (1 - fu) + g[b + k] * fu, bot = g[c + k] * (1 - fu) + g[d + k] * fu;
      out[k] = top * (1 - fv) + bot * fv;
    }
    const tu = this._tu.set((g[b] - g[a]) * (1 - fv) + (g[d] - g[c]) * fv, (g[b + 1] - g[a + 1]) * (1 - fv) + (g[d + 1] - g[c + 1]) * fv, (g[b + 2] - g[a + 2]) * (1 - fv) + (g[d + 2] - g[c + 2]) * fv).normalize();
    const tv = this._tv.set((g[c] - g[a]) * (1 - fu) + (g[d] - g[b]) * fu, (g[c + 1] - g[a + 1]) * (1 - fu) + (g[d + 1] - g[b + 1]) * fu, (g[c + 2] - g[a + 2]) * (1 - fu) + (g[d + 2] - g[b + 2]) * fu).normalize();
    const n = this._n.crossVectors(tu, tv).normalize();
    return { tu, tv, n };
  }

  private reset() {
    const m = this.attachBone.matrixWorld;
    for (let p = 0; p < C * R; p++) { _v.set(this.attachLocal[p * 3], this.attachLocal[p * 3 + 1], this.attachLocal[p * 3 + 2]).applyMatrix4(m); this.pos.set([_v.x, _v.y, _v.z], p * 3); this.prev.set([_v.x, _v.y, _v.z], p * 3); }
    this.primed = true;
  }

  /** `vel`: velocidade do personagem no mundo; `camDist`: distância da câmera (some a capa quando ela chega muito perto). */
  update(dt: number, vel: THREE.Vector3, camDist?: number) {
    if (dt <= 0) return;
    const inst = this.inst;
    inst.pivot.updateMatrixWorld(true);
    inst.pivot.getWorldPosition(_v);
    if (!this.primed || _v.distanceToSquared(this.lastPiv) > 25) this.reset(); // nasceu agora ou teleportou
    else {
      // o corpo andou: a capa vai junto, como corpo rígido. Sem isso a âncora (ombros) corria 12 cm por passo (7,5 m/s a 60 Hz), mais que um segmento da
      // capa (~11 cm), e as restrições não davam conta: a capa era arremessada para cima e para os lados a cada quadro ("pisca" em todas as direções).
      // O atraso do ar fica por conta do arrasto (-vel) abaixo, que é estável.
      const dx = _v.x - this.lastPiv.x, dy = _v.y - this.lastPiv.y, dz = _v.z - this.lastPiv.z;
      if (dx || dy || dz) for (let i = 1; i < R; i++) for (let j = 0; j < C; j++) {
        const p = idx(i, j) * 3;
        this.pos[p] += dx; this.pos[p + 1] += dy; this.pos[p + 2] += dz; this.prev[p] += dx; this.prev[p + 1] += dy; this.prev[p + 2] += dz;
      }
    }
    this.lastPiv.copy(_v);
    const ws = Math.abs(inst.pivot.matrixWorld.elements[0]) > 0 ? _w.setFromMatrixColumn(inst.pivot.matrixWorld, 0).length() : 1;
    if (Math.abs(ws / this.ws - 1) > 0.02) { this.ws = ws; this.reset(); } // escala mudando rápido: refaz a capa no lugar em vez de esticar
    inst.pivot.getWorldQuaternion(this._pq);
    this.back.set(0, 0, -1).applyQuaternion(this._pq); this.side.set(1, 0, 0).applyQuaternion(this._pq);
    const floor = _v.y + 0.03;
    const M = this.attachBone.matrixWorld;
    for (let p = 0; p < C * R; p++) { _w.set(this.attachLocal[p * 3], this.attachLocal[p * 3 + 1], this.attachLocal[p * 3 + 2]).applyMatrix4(M); this.tgt.set([_w.x, _w.y, _w.z], p * 3); }
    for (const c of this.caps) { c.a.getWorldPosition(c.pa); c.b.getWorldPosition(c.pb); }
    this.acc += Math.min(dt, 0.05); this.t += dt;
    const speed = Math.hypot(vel.x, vel.z);
    let steps = 0;
    while (this.acc >= STEP && steps < 3) { this.acc -= STEP; steps++; this.step(vel, speed, floor); }
    if (this.acc > STEP) this.acc = 0;
    this.write(camDist);
  }

  private step(vel: THREE.Vector3, speed: number, floor: number) {
    const pos = this.pos, prev = this.prev, h2 = STEP * STEP;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const p = idx(i, j) * 3;
      if (i === 0) { for (let k = 0; k < 3; k++) { prev[p + k] = pos[p + k]; pos[p + k] = this.tgt[p + k]; } continue; }
      const f = i / (R - 1);
      // brisa em rajadas que correm pela largura e pela altura da capa: empurra para trás e para os lados, mais forte na barra
      const gust = 0.5 + 0.5 * Math.sin(this.t * 0.55), wave = 0.5 + 0.5 * Math.sin(this.t * 1.9 + j * 1.15 + i * 0.6);
      const bk = (0.7 + 2.6 * gust * wave) * f * this.breeze, sd = Math.sin(this.t * 1.3 + i * 0.45 + j * 0.9) * 1.3 * f * this.breeze;
      const ax = -vel.x * (0.15 + 0.55 * f) + this.back.x * bk + this.side.x * sd, az = -vel.z * (0.15 + 0.55 * f) + this.back.z * bk + this.side.z * sd;
      const ay = -GRAV - vel.y * 0.2 * f + this.back.y * bk + this.side.y * sd;
      for (let k = 0; k < 3; k++) {
        const cur = pos[p + k], v = Math.max(-VMAX, Math.min(VMAX, (cur - prev[p + k]) * DAMP)); // velocidade por passo limitada: nunca "dispara"
        prev[p + k] = cur;
        pos[p + k] = cur + v + (k === 0 ? ax : k === 1 ? ay : az) * h2;
      }
    }
    for (let it = 0; it < ITER; it++) {
      for (const l of this.links) {
        const a = l.a * 3, b = l.b * 3, wa = l.a < C ? 0 : 1, wb = l.b < C ? 0 : 1; // linha 0 não se mexe
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6, diff = ((d - l.len) / d) * l.k, ws = wa + wb; if (!ws) continue;
        const fa = (wa / ws) * diff, fb = (wb / ws) * diff;
        pos[a] += dx * fa; pos[a + 1] += dy * fa; pos[a + 2] += dz * fa;
        pos[b] -= dx * fb; pos[b + 1] -= dy * fb; pos[b + 2] -= dz * fb;
      }
      // linha 1: puxada de leve para o lugar de repouso no peito (a capa cai em curva dos ombros)
      for (let i = 1; i < PIN_ROWS; i++) for (let j = 0; j < C; j++) { const p = idx(i, j) * 3; for (let k = 0; k < 3; k++) pos[p + k] += (this.tgt[p + k] - pos[p + k]) * 0.22; }
      // corpo e chão
      for (let i = 1; i < R; i++) for (let j = 0; j < C; j++) {
        const p = idx(i, j) * 3;
        if (pos[p + 1] < floor) pos[p + 1] = floor;
        if (i < PIN_ROWS) continue;
        for (const c of this.caps) {
          _v.set(pos[p], pos[p + 1], pos[p + 2]);
          const ab = _w.subVectors(c.pb, c.pa), t = Math.max(0, Math.min(1, _v.clone().sub(c.pa).dot(ab) / (ab.lengthSq() || 1)));
          const cx = c.pa.x + ab.x * t, cy = c.pa.y + ab.y * t, cz = c.pa.z + ab.z * t;
          const dx = pos[p] - cx, dy = pos[p + 1] - cy, dz = pos[p + 2] - cz, d = Math.hypot(dx, dy, dz);
          const cr = c.r * this.ws; if (d < cr) { const s = d > 1e-5 ? (cr - d) / d : 0; if (d > 1e-5) { pos[p] += dx * s; pos[p + 1] += dy * s; pos[p + 2] += dz * s; } else pos[p + 2] -= cr; }
        }
      }
    }
    // limite de segurança contra explosão numérica
    for (let p = 0; p < C * R; p++) {
      for (let k = 0; k < 3; k++) { const dd = pos[p * 3 + k] - this.tgt[p * 3 + k]; if (dd > 2.6) pos[p * 3 + k] = this.tgt[p * 3 + k] + 2.6; else if (dd < -2.6) pos[p * 3 + k] = this.tgt[p * 3 + k] - 2.6; if (!Number.isFinite(pos[p * 3 + k])) { this.reset(); return; } }
    }
  }

  private write(camDist?: number) {
    const piv = this.inst.pivot, inv = piv.matrixWorld.clone().invert();
    for (let p = 0; p < C * R; p++) { _v.set(this.pos[p * 3], this.pos[p * 3 + 1], this.pos[p * 3 + 2]).applyMatrix4(inv); this.pl[p * 3] = _v.x; this.pl[p * 3 + 1] = _v.y; this.pl[p * 3 + 2] = _v.z; }
    const k = this.inst.scale, geo = this.mesh.geometry, P = geo.attributes.position.array as Float32Array, N = geo.attributes.normal.array as Float32Array;
    const o = new Float32Array(3);
    const fl = Math.sin(this.t * 3.1) * 0.012;
    for (let v = 0; v < this.n; v++) {
      const i = this.cell[v * 2], j = this.cell[v * 2 + 1], fu = this.fr[v * 2], fv = this.fr[v * 2 + 1];
      const f = this.frame(this.pl, i, j, fu, fv, o);
      const a = this.off[v * 3] * k, b = this.off[v * 3 + 1] * k, c = this.off[v * 3 + 2] * k + fl * (i / (R - 1));
      P[v * 3] = o[0] + f.tu.x * a + f.tv.x * b + f.n.x * c; P[v * 3 + 1] = o[1] + f.tu.y * a + f.tv.y * b + f.n.y * c; P[v * 3 + 2] = o[2] + f.tu.z * a + f.tv.z * b + f.n.z * c;
      const na = this.noff[v * 3], nb = this.noff[v * 3 + 1], nc = this.noff[v * 3 + 2];
      const nx = f.tu.x * na + f.tv.x * nb + f.n.x * nc, ny = f.tu.y * na + f.tv.y * nb + f.n.y * nc, nz = f.tu.z * na + f.tv.z * nb + f.n.z * nc;
      const nl = Math.hypot(nx, ny, nz) || 1; N[v * 3] = nx / nl; N[v * 3 + 1] = ny / nl; N[v * 3 + 2] = nz / nl;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    // câmera colada: a capa fica translúcida para não tapar a tela
    const want = camDist === undefined ? 1 : Math.max(0.35, Math.min(1, (camDist - 1.5) / 1.6));
    this.fade += (want - this.fade) * 0.2;
    (this.mat as THREE.MeshStandardMaterial).opacity = this.fade;
  }

  dispose() {
    this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); this.src.visible = true;
  }
}

const _ab = new THREE.Vector3(), _ap = new THREE.Vector3();
function segDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  _ab.subVectors(b, a); _ap.subVectors(p, a);
  const t = Math.max(0, Math.min(1, _ap.dot(_ab) / (_ab.lengthSq() || 1)));
  return _ap.sub(_ab.multiplyScalar(t)).length();
}

/** Capa simulada do herói (só o Estrondo tem): uma por instância, criada na primeira vez que alguém pede (partida, lobby, perfil). */
export function capeSimDe(inst: HeroInstance): CapeSim | null {
  const ud = inst.pivot.userData as { capeSim?: CapeSim | null };
  if (ud.capeSim !== undefined) return ud.capeSim;
  let src: THREE.SkinnedMesh | null = null;
  inst.model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (src || !m.isSkinnedMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (mats.some((x) => x.name === "thor_cape")) src = m;
  });
  const sim = src ? new CapeSim(inst, src) : null;
  ud.capeSim = sim;
  if (sim) { const od = inst.dispose.bind(inst); inst.dispose = () => { sim.dispose(); od(); }; }
  return sim;
}
