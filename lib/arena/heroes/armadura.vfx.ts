import * as THREE from "three";
import type { Combatant, FxEvent } from "../core/kit";
import type { V } from "../core/math";
import { contarParticulas } from "../vfxBudget.ts";
import type { V3 } from "../render/Rig";
import type { HeroVisual, VisualCtx, VisualFactory, VisualPose } from "../render/visual";
import type { ArmaduraState } from "./armadura";

/**
 * Camada visual da Armadura. Tudo é pré-alocado (pools de sprites, malhas fixas): nenhum objeto novo por quadro,
 * sem PointLight e sem pós-processamento. O estado de combate vem de `self.kit` (escrito pelo kit).
 */

const CYAN = 0x45d8ff;
const WHITE = 0xeaffff;
/** Centro quente das partículas: o cenário é claro, então nada de branco puro com mistura aditiva (sumiria). */
const HOT = 0xa6f0ff;
const ORANGE = 0xffa040;
const DOME_R = 1.2;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const st = (c: Combatant) => c.kit as unknown as ArmaduraState;

// ---- texturas procedurais (canvas pequeno, criado uma vez) ----
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = () => canvasTex(64, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});
const ringTex = () => canvasTex(128, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, s * 0.28, s / 2, s / 2, s / 2);
  r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.72, "rgba(255,255,255,0.95)"); r.addColorStop(0.86, "rgba(255,255,255,0.35)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});
const smokeTex = () => canvasTex(64, (g, s) => {
  for (let i = 0; i < 6; i++) {
    const x = s / 2 + (i % 3 - 1) * 8, y = s / 2 + (Math.floor(i / 3) - 0.5) * 10, rr = 20 + (i % 2) * 6;
    const r = g.createRadialGradient(x, y, 0, x, y, rr);
    r.addColorStop(0, "rgba(255,255,255,0.5)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  }
});

/** Pool de sprites em anel: o mais antigo é reaproveitado. Cor, tamanho e opacidade variam com a idade. */
class Pool {
  private sprites: THREE.Sprite[] = [];
  private mats: THREE.SpriteMaterial[] = [];
  private cur = 0;
  private age: Float32Array; private life: Float32Array; private s0: Float32Array; private s1: Float32Array; private a0: Float32Array;
  private p: Float32Array; private vel: Float32Array; private drag: Float32Array; private grav: Float32Array; private col: Float32Array;
  private n: number; private deco: boolean;
  /** Enfeite (fumaça, brilho): sujeito ao corte do orçamento. Anéis de aviso (`deco = false`) passam sempre. */
  constructor(parent: THREE.Object3D, tex: THREE.Texture, n: number, additive: boolean, deco = true) {
    this.n = n; this.deco = deco;
    this.age = new Float32Array(n).fill(9); this.life = new Float32Array(n).fill(1);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.a0 = new Float32Array(n);
    this.p = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.drag = new Float32Array(n); this.grav = new Float32Array(n); this.col = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false });
      const s = new THREE.Sprite(m); s.visible = false; s.frustumCulled = false;
      this.mats.push(m); this.sprites.push(s); parent.add(s);
    }
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, a0: number, c0: number, c1 = c0, drag = 0, grav = 0) {
    if (this.deco && contarParticulas(1) === 0) return; // orçamento por qualidade: só enfeite é cortado
    const i = this.cur; this.cur = (this.cur + 1) % this.n;
    this.age[i] = 0; this.life[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0; this.drag[i] = drag; this.grav[i] = grav;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    const o = i * 6;
    this.col[o] = ((c0 >> 16) & 255) / 255; this.col[o + 1] = ((c0 >> 8) & 255) / 255; this.col[o + 2] = (c0 & 255) / 255;
    this.col[o + 3] = ((c1 >> 16) & 255) / 255; this.col[o + 4] = ((c1 >> 8) & 255) / 255; this.col[o + 5] = (c1 & 255) / 255;
    this.sprites[i].visible = true;
  }
  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      const s = this.sprites[i];
      if (this.age[i] >= this.life[i]) { if (s.visible) s.visible = false; continue; }
      this.age[i] += dt;
      const k = Math.min(1, this.age[i] / this.life[i]);
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      const j = i * 3;
      this.vel[j] *= dr; this.vel[j + 1] = this.vel[j + 1] * dr - this.grav[i] * dt; this.vel[j + 2] *= dr;
      this.p[j] += this.vel[j] * dt; this.p[j + 1] += this.vel[j + 1] * dt; this.p[j + 2] += this.vel[j + 2] * dt;
      s.position.set(this.p[j], this.p[j + 1], this.p[j + 2]);
      s.scale.setScalar(lerp(this.s0[i], this.s1[i], k));
      const m = this.mats[i]; const o = i * 6;
      m.opacity = this.a0[i] * (1 - k) * (1 - k * 0.3);
      m.color.setRGB(lerp(this.col[o], this.col[o + 3], k), lerp(this.col[o + 1], this.col[o + 4], k), lerp(this.col[o + 2], this.col[o + 5], k));
    }
  }
  dispose() { for (const m of this.mats) m.dispose(); for (const s of this.sprites) s.removeFromParent(); }
}

// ---- shaders ----
const DOME_VERT = `varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){ vP = normalize(position); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const DOME_FRAG = `varying vec3 vN; varying vec3 vV; varying vec3 vP;
uniform float uTime; uniform float uOn; uniform float uHit; uniform vec3 uColor;
float hexD(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.0,1.73))), p.x); }
float hexEdge(vec2 uv){
  vec2 r = vec2(1.0,1.73); vec2 h = r*0.5;
  vec2 a = mod(uv, r) - h; vec2 b = mod(uv - h, r) - h;
  vec2 g = dot(a,a) < dot(b,b) ? a : b;
  return 0.5 - hexD(g);
}
void main(){
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  vec2 uv = vec2(atan(vP.x, vP.z) / 6.2831853 + 0.5, acos(clamp(vP.y,-1.0,1.0)) / 3.14159265);
  float e = hexEdge(uv * vec2(14.0, 7.0));
  float line = 1.0 - smoothstep(0.02, 0.09, e);
  float sweep = smoothstep(0.12, 0.0, abs(fract(vP.y * 0.5 - uTime * 0.45) - 0.5)) ;
  float cell = 0.5 + 0.5 * sin(uTime * 2.0 + floor(uv.x * 14.0) * 1.7 + floor(uv.y * 7.0) * 2.3);
  float a = fres * 0.7 + line * (0.35 + 0.4 * cell) + sweep * 0.18 + 0.07 + uHit * (0.35 + line);
  gl_FragColor = vec4(uColor * (0.9 + fres * 1.4 + uHit), clamp(a, 0.0, 1.0) * uOn);
}`;
const BEAM_VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const BEAM_FRAG = `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
uniform float uTime; uniform float uAlpha; uniform float uPow; uniform float uLen; uniform vec3 uColor; uniform sampler2D uNoise;
void main(){
  float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), uPow);
  float n1 = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * uLen * 0.07 - uTime * 2.6)).r;
  float n2 = texture2D(uNoise, vec2(vUv.x * 3.0 + 0.37, vUv.y * uLen * 0.18 - uTime * 5.2)).r;
  float streak = smoothstep(0.35, 1.0, n1 * 0.6 + n2 * 0.6);
  float fade = smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
  float a = uAlpha * (f * 0.85 + streak * (0.25 + 0.5 * f)) * fade;
  gl_FragColor = vec4(uColor * (1.0 + streak * 0.5), clamp(a, 0.0, 1.0));
}`;
const FLAME_VERT = `varying float vZ; void main(){ vZ = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FLAME_FRAG = `varying float vZ; uniform float uInt; uniform float uTime; uniform float uSeed;
void main(){
  float a = pow(1.0 - vZ, 1.5) * uInt;
  float fl = 0.78 + 0.22 * sin(uTime * 58.0 + vZ * 9.0 + uSeed);
  vec3 c = mix(vec3(0.05, 0.6, 1.0), vec3(1.0), (1.0 - vZ) * 0.85);
  gl_FragColor = vec4(c * 1.4, clamp(a * fl, 0.0, 1.0));
}`;

interface Slot {
  id: number; kind: 0 | 1 | 2; g: THREE.Group; core: THREE.Mesh; coreMat: THREE.MeshBasicMaterial; glow: THREE.Sprite; glowMat: THREE.SpriteMaterial; body: THREE.Mesh;
  age: number; ox: number; oy: number; oz: number; seen: boolean; smoke: number;
}

const Z = new THREE.Vector3(0, 0, 1);
const _a = new THREE.Vector3(); const _b = new THREE.Vector3(); const _c = new THREE.Vector3(); const _d = new THREE.Vector3();

export const createArmaduraVisual: VisualFactory = (ctx: VisualCtx): HeroVisual => {
  const { inst, fxRoot, world } = ctx;
  const rig = inst.rig;
  const root = new THREE.Group(); root.name = "armadura-fx"; fxRoot.add(root);
  const tGlow = glowTex(), tRing = ringTex(), tSmoke = smokeTex();
  const glowP = new Pool(root, tGlow, 120, false);
  const ringP = new Pool(root, tRing, 14, false, false); // anéis são aviso de área: nunca cortados
  const smokeP = new Pool(root, tSmoke, 56, false);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const rs = () => rnd() * 2 - 1;

  const disposables: { dispose(): void }[] = [tGlow, tRing, tSmoke];
  const track = <T extends { dispose(): void }>(o: T) => { disposables.push(o); return o; };

  // ---- propulsores: cone de chama + brilho em cada mão e pé ----
  const flameGeo = track(new THREE.ConeGeometry(1, 1, 14, 1, true)); flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, 0.5);
  const thrBones = [rig.handL, rig.handR, rig.footL, rig.footR];
  const flames: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; glow: THREE.Sprite; gm: THREE.SpriteMaterial }[] = [];
  for (let i = 0; i < 4; i++) {
    const mat = track(new THREE.ShaderMaterial({
      vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uInt: { value: 0 }, uTime: { value: 0 }, uSeed: { value: i * 1.9 } },
    }));
    const mesh = new THREE.Mesh(flameGeo, mat); mesh.visible = false; mesh.frustumCulled = false; root.add(mesh);
    const gm = track(new THREE.SpriteMaterial({ map: tGlow, color: CYAN, transparent: true, depthWrite: false, blending: THREE.NormalBlending, toneMapped: false }));
    const glow = new THREE.Sprite(gm); glow.visible = false; glow.frustumCulled = false; root.add(glow);
    flames.push({ mesh, mat, glow, gm });
  }

  // ---- projéteis (tiro, Rajada, míssil) ----
  const coreGeo = track(new THREE.SphereGeometry(1, 10, 8));
  const bodyGeo = track(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8)); bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.8, roughness: 0.35 }));
  const slots: Slot[] = [];
  for (let i = 0; i < 28; i++) {
    const g = new THREE.Group(); g.visible = false; root.add(g);
    const coreMat = track(new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, blending: THREE.NormalBlending, depthWrite: false, toneMapped: false }));
    const core = new THREE.Mesh(coreGeo, coreMat); g.add(core);
    const glowMat = track(new THREE.SpriteMaterial({ map: tGlow, color: CYAN, transparent: true, depthWrite: false, blending: THREE.NormalBlending, toneMapped: false }));
    const glow = new THREE.Sprite(glowMat); g.add(glow);
    const body = new THREE.Mesh(bodyGeo, bodyMat); body.position.z = 0.1; g.add(body);
    slots.push({ id: 0, kind: 0, g, core, coreMat, glow, glowMat, body, age: 0, ox: 0, oy: 0, oz: 0, seen: false, smoke: 0 });
  }

  // ---- cúpula do Escudo de Energia ----
  const domeMat = track(new THREE.ShaderMaterial({
    vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uHit: { value: 0 }, uColor: { value: new THREE.Color(0.05, 0.62, 1.0) } },
  }));
  const dome = new THREE.Mesh(track(new THREE.SphereGeometry(DOME_R, 40, 24)), domeMat); dome.visible = false; dome.frustumCulled = false; root.add(dome);
  let domeOn = 0, domeHit = 0;

  // ---- Unibeam: três cascas (núcleo branco, meio e borda ciano) + orbe de carga + brilho no ponto de impacto ----
  const beamGeo = track(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true)); beamGeo.rotateX(Math.PI / 2); beamGeo.translate(0, 0, 0.5);
  const beamG = new THREE.Group(); beamG.visible = false; root.add(beamG);
  const shellDefs = [
    { r: 0.24, pow: 0, alpha: 1.0, color: new THREE.Color(1, 1, 1) },
    { r: 0.42, pow: 1.1, alpha: 0.9, color: new THREE.Color(0.35, 0.88, 1.0) },
    { r: 0.72, pow: 1.8, alpha: 0.8, color: new THREE.Color(0.0, 0.5, 1.0) },
  ];
  const shells = shellDefs.map((d) => {
    const mat = track(new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: d.alpha }, uPow: { value: d.pow }, uLen: { value: 40 }, uColor: { value: d.color }, uNoise: { value: ctx.noise } },
    }));
    const mesh = new THREE.Mesh(beamGeo, mat); mesh.frustumCulled = false; beamG.add(mesh);
    return { mesh, mat, r: d.r };
  });
  const orbMat = track(new THREE.SpriteMaterial({ map: tGlow, color: HOT, transparent: true, depthWrite: false, blending: THREE.NormalBlending, toneMapped: false }));
  const orb = new THREE.Sprite(orbMat); orb.visible = false; orb.frustumCulled = false; root.add(orb);
  const hitMat = track(new THREE.SpriteMaterial({ map: tGlow, color: CYAN, transparent: true, depthWrite: false, blending: THREE.NormalBlending, toneMapped: false }));
  const hitFlare = new THREE.Sprite(hitMat); hitFlare.visible = false; hitFlare.frustumCulled = false; root.add(hitFlare);
  const chestMat = track(new THREE.SpriteMaterial({ map: tGlow, color: CYAN, transparent: true, depthWrite: false, blending: THREE.NormalBlending, toneMapped: false }));
  const chest = new THREE.Sprite(chestMat); chest.frustumCulled = false; root.add(chest);

  // ---- estado de animação ----
  const P: VisualPose = {
    upperArmL: [0, -1, 0], foreArmL: [0, -1, 0], upperArmR: [0, -1, 0], foreArmR: [0, -1, 0],
    thighL: [0, -1, 0], calfL: [0, -1, 0], footL: [0, 0, 1], thighR: [0, -1, 0], calfR: [0, -1, 0], footR: [0, 0, 1],
    lift: 0, pitch: 0, roll: 0,
  };
  const arr = (a: V3 | undefined) => a as V3;
  let pitchS = 0, rollS = 0, fbR = 0, fbL = 0, phase = 0, prevYaw = 0, yawRate = 0;
  /** Último tiro comum: mão (-1 esquerda, 1 direita), se foi duplo e quando. Faz o braço certo apontar e o clarão sair da mão certa. */
  let shotSide = 1, shotDouble = false, odT = 0;
  let thrHand = 0, thrFoot = 0;
  const rest = { ul: [0, 0, 0] as V3, fl: [0, 0, 0] as V3 };
  const hand = [new THREE.Vector3(), new THREE.Vector3()];
  const feet = [new THREE.Vector3(), new THREE.Vector3()];
  const chestP = new THREE.Vector3();
  const down = new THREE.Vector3();
  const hasBone = (b: THREE.Object3D | undefined): b is THREE.Object3D => !!b;
  // O HeroPoser mede os pés em coordenadas do mundo, então no ar (ou inclinado) ele afundaria o corpo no chão.
  // Aqui refaço essa medida no espaço do pivô (independe de altura e inclinação) e reaplico a altura do modelo.
  const baseY = inst.model.position.y;
  const footBones = [rig.footL, rig.footR, rig.toeL, rig.toeR].filter((b): b is THREE.Bone => !!b);
  const lowestLocal = () => {
    let m = Infinity;
    for (const b of footBones) { b.getWorldPosition(_a); inst.pivot.worldToLocal(_a); m = Math.min(m, _a.y); }
    return m;
  };
  inst.pivot.updateMatrixWorld(true);
  const rel0 = lowestLocal() - baseY;
  let dropS = 0, liftS = 0;

  const setV = (a: V3, x: number, y: number, z: number) => { a[0] = x; a[1] = y; a[2] = z; };
  const both = (l: V3, r: V3, x: number, y: number, z: number) => { setV(l, x, y, z); setV(r, -x, y, z); };

  const toLocalY = (k: ArmaduraState, pitch: number) => {
    const f = Math.hypot(k.ax, k.az);
    return { y: k.ay * Math.cos(pitch) + f * Math.sin(pitch), z: -k.ay * Math.sin(pitch) + f * Math.cos(pitch) };
  };

  let wasFly = false, landFlare = 0;
  function pose(self: Combatant, t: number, dt: number): VisualPose {
    const k = st(self); const now = world.time;
    const sp = Math.hypot(self.vel.x, self.vel.z);
    const fly = k.flying || k.dashing;
    const beam = k.beam > 0;
    const airborne = !self.grounded;
    // estados do voo: decolagem (0,25 s agachado com propulsão), pairar (parado no ar), cruzeiro, arrancada, combustível acabando e pouso (flare)
    const speed3 = Math.hypot(self.vel.x, self.vel.y, self.vel.z);
    const takeoff = k.flying && !k.dashing && k.flightT < 0.25;
    const hover = k.flying && !k.dashing && !takeoff && speed3 < 3;
    const lowFuel = k.flying && k.fuel < 0.8;
    if (!fly && wasFly) landFlare = 0.45;
    wasFly = fly;
    landFlare = Math.max(0, landFlare - dt);
    const flare = landFlare > 0 && !fly;

    // inclinação do corpo
    let pT = 0.04 + Math.sin(t * 1.6) * 0.02;
    if (takeoff) pT = 0.25;
    else if (hover) pT = 0.06 + Math.sin(t * 1.7) * 0.03;
    else if (beam) pT = clamp(-Math.asin(clamp(k.ay, -1, 1)) * 0.9 - 0.06, -0.9, 0.9);
    else if (fly) {
      const vl = Math.hypot(self.vel.x, self.vel.y, self.vel.z) || 1;
      pT = 1.3 - 0.83 * Math.asin(clamp(self.vel.y / vl, -1, 1));
    } else if (flare) pT = -0.1;
    else if (airborne) pT = 0.14;
    else if (sp > 1) pT = clamp(sp * 0.014, 0, 0.12);
    pitchS += (pT - pitchS) * Math.min(1, (fly ? 6 : 9) * dt);

    let dy = self.yaw - prevYaw; prevYaw = self.yaw;
    if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
    yawRate += ((dt > 0 ? dy / dt : 0) - yawRate) * Math.min(1, 8 * dt);
    const rT = fly ? clamp(yawRate * 0.18, -0.55, 0.55) + (lowFuel ? Math.sin(t * 58) * 0.07 * (1 - k.fuel / 0.8) : 0) : 0; // tremor quando o combustível está acabando
    rollS += (rT - rollS) * Math.min(1, 6 * dt);

    // braços de descanso por estado
    const shieldPose = now - k.lastET < 0.5;
    if (beam) { setV(rest.ul, 0.2, -0.93, -0.22); setV(rest.fl, 0.1, 0.12, 0.98); } // cotovelos dobrados rente ao tronco, antebraços e palmas para a frente
    else if (shieldPose) { setV(rest.ul, 0.25, -0.8, 0.5); setV(rest.fl, -0.6, -0.1, 0.8); }
    else if (takeoff) { setV(rest.ul, 0.3, -0.9, -0.35); setV(rest.fl, 0.2, -0.9, -0.2); }
    else if (hover) { setV(rest.ul, 0.85, -0.25, 0.12); setV(rest.fl, 0.5, -0.45, 0.3); }
    else if (flare) { setV(rest.ul, 0.8, -0.35, 0.2); setV(rest.fl, 0.4, -0.6, 0.4); }
    else if (fly) { setV(rest.ul, 0.1, -1, -0.12); setV(rest.fl, 0.08, -1, -0.1); }
    else if (airborne) { setV(rest.ul, 0.5, -0.8, 0.1); setV(rest.fl, 0.35, -0.65, 0.55); }
    else { setV(rest.ul, 0.3, -0.93, 0.05); setV(rest.fl, 0.2, -0.9, 0.35); }

    // braços de tiro: apontam para onde a câmera mira (no espaço do corpo, já descontando a inclinação)
    const recent = now - k.lastShotT < 0.3, charging = !!k.qc;
    const tR = (((recent && (shotSide > 0 || shotDouble)) || now - k.lastQT < 0.55 || now - k.lastVT < 0.3) || charging) && !beam ? 1 : 0;
    const tL = (((recent && (shotSide < 0 || shotDouble)) || now - k.lastQT < 0.55) || charging) && !beam ? 1 : 0;
    fbR += (tR - fbR) * Math.min(1, 14 * dt); fbL += (tL - fbL) * Math.min(1, 14 * dt);
    const al = toLocalY(k, pitchS);
    const ul = arr(P.upperArmL), fl = arr(P.foreArmL), ur = arr(P.upperArmR), fr = arr(P.foreArmR);
    const mixArm = (out: V3, rx: number, ry: number, rz: number, fb: number, sx: number, ay: number, az: number, ax: number) => {
      out[0] = lerp(rx, ax * sx, fb); out[1] = lerp(ry, ay, fb); out[2] = lerp(rz, az, fb);
    };
    mixArm(ul, rest.ul[0], rest.ul[1], rest.ul[2], fbL, 1, al.y, al.z, 0.12);
    mixArm(fl, rest.fl[0], rest.fl[1], rest.fl[2], fbL, 1, al.y, al.z, 0.05);
    mixArm(ur, -rest.ul[0], rest.ul[1], rest.ul[2], fbR, 1, al.y, al.z, -0.12);
    mixArm(fr, -rest.fl[0], rest.fl[1], rest.fl[2], fbR, 1, al.y, al.z, -0.05);
    if (shieldPose && !beam) { fr[0] = -rest.fl[0]; fl[0] = rest.fl[0]; }
    // repulsor: o braço da palma fica apontado e treme de leve enquanto atira (um movimento só, sem repetir clipe); cada disparo dá um
    // recuo curtíssimo do cotovelo. O HeroPoser suaviza o alvo (~70 ms), então a vibração é lenta e larga para ainda aparecer.
    if (!beam) {
      const kickT = Math.exp(-Math.max(0, now - k.lastShotT) / 0.07);
      for (const [fb, u, f, ph] of [[fbR, ur, fr, 0], [fbL, ul, fl, 2.3]] as const) {
        if (fb <= 0.02) continue;
        const shake = fb * 0.2, kick = fb * kickT;
        const sx = Math.sin(t * 74 + ph) * 0.6 + Math.sin(t * 51 + 1.7 + ph) * 0.4, sy = Math.sin(t * 66 + 0.6 + ph) * 0.6 + Math.sin(t * 43 + ph) * 0.4;
        u[0] += sx * shake * 0.6; u[1] += sy * shake * 0.6;
        f[0] += sx * shake; f[1] += sy * shake;
        f[1] -= kick * 0.5; f[2] -= kick * 0.5;
      }
    }

    // pernas e altura
    const tl = arr(P.thighL), tr = arr(P.thighR), cl = arr(P.calfL), cr = arr(P.calfR), ftl = arr(P.footL), ftr = arr(P.footR);
    let lift = 0;
    if (beam) { both(tl, tr, 0.16, -1, -0.04); both(cl, cr, 0.1, -1, -0.2); both(ftl, ftr, 0, -0.85, 0.5); lift = 0.08 + Math.sin(t * 5) * 0.03; }
    else if (takeoff) { both(tl, tr, 0.1, -0.72, 0.62); both(cl, cr, 0.06, -0.72, -0.62); both(ftl, ftr, 0, -0.8, 0.55); lift = -0.1; }
    else if (hover) { both(tl, tr, 0.07, -1, -0.04); both(cl, cr, 0.05, -1, -0.2); both(ftl, ftr, 0, -0.85, 0.5); lift = Math.sin(t * 2.2) * 0.05; }
    else if (flare) { both(tl, tr, 0.07, -1, 0.08); both(cl, cr, 0.05, -1, -0.12); both(ftl, ftr, 0, -0.95, 0.2); }
    else if (fly) { both(tl, tr, 0.05, -1, -0.04); both(cl, cr, 0.04, -1, -0.04); both(ftl, ftr, 0, -0.9, 0.35); if (lowFuel) lift = Math.sin(t * 50) * 0.02; }
    else if (airborne) { both(tl, tr, 0.1, -1, 0.3); both(cl, cr, 0.06, -0.8, -0.5); both(ftl, ftr, 0, -0.75, 0.6); }
    else if (sp > 1.2) {
      const kk = clamp(sp / 7, 0, 1);
      phase += dt * (4 + sp * 0.9);
      const s = Math.sin(phase) * kk; const a = s * 0.7, b = -s * 0.7;
      const bend = (x: number) => Math.max(0, -x) * 0.9;
      setV(tl, 0.08, -Math.cos(a), Math.sin(a)); setV(cl, 0.05, -Math.cos(a - bend(a)), Math.sin(a - bend(a)));
      setV(tr, -0.08, -Math.cos(b), Math.sin(b)); setV(cr, -0.05, -Math.cos(b - bend(b)), Math.sin(b - bend(b)));
      setV(ftl, 0, -0.15, 1); setV(ftr, 0, -0.15, 1);
    } else {
      // hover parado: paira 12 cm acima do chão, joelhos soltos e pés apontados para baixo
      both(tl, tr, 0.07, -1, -0.04); both(cl, cr, 0.05, -1, -0.24); both(ftl, ftr, 0, -0.85, 0.5);
      lift = 0.14 + Math.sin(t * 1.9) * 0.04;
    }
    P.lift = lift; P.pitch = pitchS; P.roll = rollS;
    return P;
  }

  // ---- projéteis: atribui slots por id; o primeiro quadro sai exatamente do osso (palma/ombro) e converge para o ponto real ----
  function syncProjectiles(self: Combatant, dt: number) {
    for (const s of slots) s.seen = false;
    for (const p of world.projectiles) {
      if (p.dead || p.owner.id !== self.id) continue;
      const kind = p.tag === "basic" ? 0 : p.tag === "Q" || p.tag === "pierce" ? 1 : p.tag === "V" ? 2 : -1;
      if (kind < 0) continue;
      let s: Slot | undefined;
      for (const x of slots) if (x.id === p.id) { s = x; break; }
      if (!s) {
        for (const x of slots) if (!x.seen && x.id === 0) { s = x; break; }
        if (!s) for (const x of slots) if (!x.seen && !x.g.visible) { s = x; break; }
        if (!s) continue;
        s.id = p.id; s.kind = kind as 0 | 1 | 2; s.age = 0; s.smoke = 0;
        // ponto de saída real: palma direita (tiro), meio das duas palmas (Rajada), ombro do lado que disparou (míssil)
        if (kind === 0) { // a bala sai da palma mais próxima do ponto de saída da simulação (mãos alternadas)
          if (hasBone(rig.handR) && hasBone(rig.handL)) { const dl = hand[0].distanceToSquared(_b.set(p.pos.x, p.pos.y, p.pos.z)), dr = hand[1].distanceToSquared(_b); _a.copy(dl < dr ? hand[0] : hand[1]); }
          else if (hasBone(rig.handR)) _a.copy(hand[1]); else _a.set(p.pos.x, p.pos.y, p.pos.z);
        }
        else if (kind === 1) _a.copy(hand[0]).add(hand[1]).multiplyScalar(0.5);
        else {
          const side = (p.data as { side?: number }).side ?? 1;
          const sh = side < 0 ? rig.upperArmL : rig.upperArmR;
          if (sh) sh.getWorldPosition(_a); else _a.set(p.pos.x, p.pos.y, p.pos.z);
        }
        s.ox = _a.x - p.pos.x; s.oy = _a.y - p.pos.y; s.oz = _a.z - p.pos.z;
        s.g.visible = true;
        s.core.visible = kind !== 2; s.body.visible = kind === 2;
        if (kind === 0) { s.core.scale.set(0.07, 0.07, 0.6); s.coreMat.color.setHex(WHITE); s.glowMat.color.setHex(CYAN); s.glow.scale.setScalar(0.85); }
        else if (kind === 1) { s.core.scale.set(0.2, 0.2, 1.5); s.coreMat.color.setHex(WHITE); s.glowMat.color.setHex(CYAN); s.glow.scale.setScalar(2.4); }
        else { s.glowMat.color.setHex(ORANGE); s.glow.scale.setScalar(0.9); }
        // clarão na boca
        glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.12, kind === 1 ? 0.9 : 0.45, 0.1, 1, HOT, CYAN);
        if (kind === 1) ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.25, 0.3, 1.6, 0.8, CYAN);
      }
      s.seen = true; s.age += dt;
      const f = Math.max(0, 1 - s.age / (kind === 2 ? 0.25 : 0.1));
      s.g.position.set(p.pos.x + s.ox * f, p.pos.y + s.oy * f, p.pos.z + s.oz * f);
      _b.set(p.vel.x, p.vel.y, p.vel.z);
      if (_b.lengthSq() > 1e-6) { _b.normalize(); s.g.quaternion.setFromUnitVectors(Z, _b); }
      if (kind === 2) {
        s.smoke += dt;
        while (s.smoke > 0.028) {
          s.smoke -= 0.028;
          smokeP.emit(s.g.position.x - _b.x * 0.3 + rs() * 0.04, s.g.position.y - _b.y * 0.3 + rs() * 0.04, s.g.position.z - _b.z * 0.3 + rs() * 0.04, rs() * 0.4, 0.3 + rnd() * 0.3, rs() * 0.4, 0.7, 0.18, 0.8, 0.5, 0xd8d8dc, 0x8a8a90, 1.5);
          glowP.emit(s.g.position.x - _b.x * 0.25, s.g.position.y - _b.y * 0.25, s.g.position.z - _b.z * 0.25, 0, 0, 0, 0.12, 0.3, 0.05, 0.9, 0xffd080, ORANGE);
        }
      }
    }
    for (const s of slots) if (!s.seen && s.g.visible) { s.g.visible = false; s.id = 0; }
  }

  function burst(x: number, y: number, z: number, n: number, speed: number, big: boolean, col: number) {
    for (let i = 0; i < n; i++) {
      _c.set(rs(), rs(), rs()).normalize().multiplyScalar(speed * (0.4 + rnd() * 0.8));
      glowP.emit(x, y, z, _c.x, _c.y + 1, _c.z, 0.25 + rnd() * 0.25, 0.14, 0.02, 1, HOT, col, 2, 9);
    }
    glowP.emit(x, y, z, 0, 0, 0, 0.14, big ? 1.8 : 0.9, 0.1, 1, HOT, col);
    if (big) ringP.emit(x, y, z, 0, 0, 0, 0.35, 0.4, 3.4, 0.8, col);
  }

  // materiais com emissão: o traje tem seu próprio clone por herói (ver AssetPipeline), então pode pulsar sem afetar os outros
  const emMats: THREE.MeshStandardMaterial[] = [];
  inst.model.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && m.emissiveMap) emMats.push(m); });

  function handleEvents(self: Combatant, events: FxEvent[]) {
    const k = st(self);
    for (const e of events) {
      if (e.kind === "hit") {
        if (e.data.target === self.id && domeOn > 0.1) { domeHit = 1; continue; }
        if (e.owner !== self.id) continue;
        const at = e.data.at as V | undefined; if (!at) continue;
        const tag = e.data.tag as string;
        if (tag === "Q") burst(at.x, at.y + 1, at.z, 14, 6, true, CYAN);
        else if (tag === "basic") burst(at.x, at.y + 1, at.z, 5, 4, false, CYAN);
        else if (tag === "R") { if (rnd() < 0.35) burst(at.x, at.y + 1, at.z, 4, 5, false, CYAN); }
        continue;
      }
      if (e.owner !== self.id) continue;
      switch (e.kind) {
        case "boom": {
          const at = e.data.at as V;
          burst(at.x, at.y, at.z, 10, 5, true, ORANGE);
          for (let i = 0; i < 5; i++) smokeP.emit(at.x + rs() * 0.4, at.y + rs() * 0.3, at.z + rs() * 0.4, rs() * 1.2, 0.8 + rnd(), rs() * 1.2, 1.1, 0.5, 1.8, 0.55, 0xd0d0d6, 0x707078, 1.2);
          break;
        }
        case "pulse": {
          _a.set(self.pos.x, self.pos.y + 0.9, self.pos.z);
          const pr = (e.data.radius as number) || 6;
          // três ondas de choque escalonadas até o raio real do Pulso + clarão e faíscas
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.55, 1, pr * 1.05, 1, HOT);
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.75, 1, pr, 0.9, CYAN);
          ringP.emit(_a.x, _a.y - 0.7, _a.z, 0, 0, 0, 0.95, 0.6, pr * 0.8, 0.8, CYAN);
          glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.25, 4, 0.5, 0.9, HOT, CYAN);
          burst(_a.x, _a.y, _a.z, 40, 13, true, CYAN);
          break;
        }
        case "shield": {
          _a.set(self.pos.x, self.pos.y + 0.9, self.pos.z);
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.4, 0.8, 4.5, 0.9, CYAN);
          glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.2, 2.6, 0.5, 0.7, HOT, CYAN);
          break;
        }
        case "dash": {
          chestPos(self, _a);
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.3, 0.5, 3.2, 0.9, HOT);
          glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.18, 2.2, 0.4, 0.9, HOT, CYAN);
          break;
        }
        case "flightStart": {
          chestPos(self, _a);
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.45, 0.6, 7, 0.9, HOT);
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.6, 0.3, 4, 0.6, CYAN);
          glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.25, 3.5, 0.5, 0.9, HOT, CYAN);
          break;
        }
        case "flightEnd": break;
        case "beamStart": {
          chestPos(self, _a);
          // anéis de choque concêntricos saindo do peito, cada um um pouco maior e mais lento que o anterior
          for (let i = 0; i < 3; i++) ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.5 + i * 0.18, 0.8, 8 + i * 3, 0.95 - i * 0.15, i === 1 ? CYAN : HOT);
          glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.3, 4, 0.5, 1, HOT, CYAN);
          break;
        }
        case "beamCharge": { chestPos(self, _a); ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.6, 3, 0.3, 0.8, CYAN); break; }
        case "lockOn": {
          // marca no alvo travado: anel que fecha sobre ele
          const tg = world.combatants.find((c) => c.id === e.data.target);
          if (tg) ringP.emit(tg.pos.x, tg.pos.y + tg.height * 0.55, tg.pos.z, 0, 0, 0, 0.55, 2.2, 0.5, 0.9, ORANGE);
          break;
        }
        case "pierceShot": { chestPos(self, _a); glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.18, 1.6, 0.2, 1, HOT, CYAN); ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.35, 0.4, 2.2, 0.9, HOT); break; }
        case "pierceHit": { const at = e.data.at as V; burst(at.x, at.y, at.z, 8, 6, false, HOT); break; }
        case "shieldPulse": {
          _a.set(self.pos.x, self.pos.y + 0.9, self.pos.z);
          const pr = (e.data.radius as number) || 3.5;
          const pw = (e.data.power as number) || 0;
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.45 + 0.2 * pw, 1, pr, 0.9, CYAN); ringP.emit(_a.x, _a.y - 0.6, _a.z, 0, 0, 0, 0.6, 0.6, pr * 0.8, 0.7, HOT);
          burst(_a.x, _a.y, _a.z, 14 + Math.round(22 * pw), 8 + 5 * pw, pw > 0.5, CYAN);
          break;
        }
        case "crash": {
          const at = e.data.at as V, r = (e.data.radius as number) || 3.5;
          ringP.emit(at.x, at.y + 0.1, at.z, 0, 0, 0, 0.6, 0.6, r * 1.2, 1, ORANGE); ringP.emit(at.x, at.y + 0.1, at.z, 0, 0, 0, 0.8, 0.3, r, 0.8, HOT);
          burst(at.x, at.y + 0.3, at.z, 22, 9, true, ORANGE);
          for (let i = 0; i < 6; i++) smokeP.emit(at.x + rs() * 0.8, at.y + 0.2, at.z + rs() * 0.8, rs() * 2, 0.8 + rnd(), rs() * 2, 1.3, 0.6, 2.2, 0.5, 0xb0b0b8, 0x606068, 1.1);
          break;
        }
        case "shot": {
          if (e.data.tag === "basic") { shotSide = (e.data.side as number) || 1; shotDouble = !!e.data.double; for (const h of e.data.double ? [0, 1] : [shotSide < 0 ? 0 : 1]) glowP.emit(hand[h].x, hand[h].y, hand[h].z, 0, 0, 0, 0.1, 0.55, 0.15, 1, HOT, CYAN); }
          else if (e.data.tag === "Q") { const f = (e.data.charge as number) || 0; chestPos(self, _a); _a.copy(hand[1]); glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.2, 1.2 + 2 * f, 0.2, 1, HOT, CYAN); ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.35, 0.4, 2 + 2.5 * f, 0.9, CYAN); }
          break;
        }
        case "shotBoom": { const at = e.data.at as V; burst(at.x, at.y, at.z, 6, 5, false, ORANGE); glowP.emit(at.x, at.y, at.z, 0, 0, 0, 0.16, 1.4, 0.2, 0.9, HOT, ORANGE); break; }
        case "overdrive": {
          chestPos(self, _a);
          ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.6, 0.6, 6, 0.95, ORANGE); ringP.emit(_a.x, _a.y - 0.6, _a.z, 0, 0, 0, 0.8, 0.4, 4.5, 0.8, HOT);
          glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.3, 4.5, 0.5, 1, HOT, ORANGE); burst(_a.x, _a.y, _a.z, 30, 10, true, ORANGE);
          break;
        }
        case "overdriveKill": { chestPos(self, _a); ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.4, 0.4, 3.2, 0.9, ORANGE); break; }
        case "beamBoom": {
          const at = e.data.at as V, r = (e.data.r as number) || 5;
          ringP.emit(at.x, at.y + 0.1, at.z, 0, 0, 0, 0.7, 0.6, r * 1.2, 1, HOT); ringP.emit(at.x, at.y + 0.1, at.z, 0, 0, 0, 0.9, 0.4, r, 0.85, CYAN);
          glowP.emit(at.x, at.y + 0.5, at.z, 0, 0, 0, 0.3, 6, 0.5, 1, HOT, CYAN); burst(at.x, at.y + 0.4, at.z, 36, 12, true, ORANGE);
          for (let i = 0; i < 6; i++) smokeP.emit(at.x + rs(), at.y + 0.3, at.z + rs(), rs() * 2, 0.8 + rnd(), rs() * 2, 1.2, 0.7, 2.6, 0.5, 0xc0c0c8, 0x606068, 1.1);
          break;
        }
        case "palmCharge": break; // o brilho da palma é contínuo e sai do update (enquanto k.qc existir)
        case "overcharge": { chestPos(self, _a); ringP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.3, 0.3, 1.6, 0.8, ORANGE); void k; break; }
        default: break;
      }
    }
  }

  function chestPos(self: Combatant, out: THREE.Vector3) {
    const sp = rig.spine[Math.max(0, rig.spine.length - 2)];
    if (sp) sp.getWorldPosition(out); else out.set(self.pos.x, self.pos.y + 1.35, self.pos.z);
    return out;
  }

  function updateThrusters(self: Combatant, t: number, dt: number) {
    const k = st(self); const now = world.time;
    const fly = k.flying || k.dashing;
    const beamC = k.beam === 1;
    const tH = k.beam === 2 ? 0.55 : beamC ? 0.8 : fly ? (k.dashing ? 1.3 : 1) : !self.grounded ? 0.55 : 0.32;
    const tF = k.beam > 0 ? 0.7 : fly ? 1 : !self.grounded ? 0.5 : 0.32 + (Math.hypot(self.vel.x, self.vel.z) > 1.2 ? -0.2 : 0);
    thrHand += (tH - thrHand) * Math.min(1, 10 * dt); thrFoot += (tF - thrFoot) * Math.min(1, 10 * dt);
    down.set(0, -1, 0).applyQuaternion(inst.pivot.quaternion);
    // com a mão atirando, a chama dela some (a boca de tiro assume)
    const fireR = (now - k.lastShotT < 0.42 || now - k.lastQT < 0.55) ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      const f = flames[i]; const b = thrBones[i];
      if (!b) { f.mesh.visible = false; f.glow.visible = false; continue; }
      const isHand = i < 2;
      let it = isHand ? thrHand : thrFoot;
      if (i === 1) it *= 1 - fbR * (fireR ? 1 : 0.6);
      if (i === 0) it *= 1 - fbL;
      const p = isHand ? hand[i] : feet[i - 2];
      const len = (isHand ? 0.18 : 0.22) + it * (isHand ? 1.0 : 1.3) * (fly ? 1.6 : 1);
      const rad = 0.05 + it * 0.04;
      f.mesh.visible = it > 0.02; f.glow.visible = it > 0.02;
      f.mesh.position.copy(p).addScaledVector(down, 0.04);
      f.mesh.quaternion.setFromUnitVectors(Z, down);
      f.mesh.scale.set(rad, rad, len);
      f.mat.uniforms.uInt.value = clamp(it, 0, 1.6); f.mat.uniforms.uTime.value = t;
      f.glow.position.copy(p).addScaledVector(down, 0.1);
      f.glow.scale.setScalar(0.25 + it * 0.55 + Math.sin(t * 40 + i) * 0.03);
      f.gm.opacity = clamp(it, 0, 1) * 0.9;
      // rastro de plasma atrás dos propulsores em voo e arrancada
      if (fly && it > 0.5 && rnd() < 0.7) {
        glowP.emit(p.x, p.y, p.z, down.x * 2 + rs() * 0.3, down.y * 2 + rs() * 0.3, down.z * 2 + rs() * 0.3, 0.32, 0.3, 0.02, 0.8, HOT, CYAN, 1);
      }
    }
    if (k.dashing) {
      chestPos(self, _a);
      for (let i = 0; i < 3; i++) glowP.emit(_a.x + rs() * 0.15, _a.y + rs() * 0.25, _a.z + rs() * 0.15, 0, 0, 0, 0.45, 0.8, 0.05, 0.7, 0xb8f0ff, 0x1a8cff, 0.5);
    }
    if (k.flying && k.fuel < 0.8 && rnd() < 0.8) { // combustível acabando: fumaça escura sai dos propulsores
      chestPos(self, _a);
      smokeP.emit(_a.x + rs() * 0.25, _a.y - 0.35, _a.z + rs() * 0.25, -self.vel.x * 0.05 + rs() * 0.3, -0.4, -self.vel.z * 0.05 + rs() * 0.3, 0.8, 0.3, 1.1, 0.4, 0x3a3a3a, 0x151515, 1);
    }
    if (k.flying && rnd() < 0.5) {
      chestPos(self, _a);
      smokeP.emit(_a.x + rs() * 0.3, _a.y + rs() * 0.3, _a.z + rs() * 0.3, -self.vel.x * 0.04, 0, -self.vel.z * 0.04, 0.6, 0.25, 0.9, 0.18, 0xffffff, 0xcfe8ff, 1);
    }
    // brilho do reator no peito: cresce com a Sobrecarga e com o Unibeam
    chestPos(self, chestP);
    const heat = k.over / 3;
    chest.position.copy(chestP).addScaledVector(_d.set(k.ax, 0, k.az).normalize(), 0.18);
    chest.scale.setScalar(0.5 + heat * 0.5 + (k.beam > 0 ? 0.8 : 0) + Math.sin(t * 6) * 0.04);
    chestMat.opacity = 0.35 + heat * 0.35 + (k.beam > 0 ? 0.3 : 0);
    chestMat.color.setHex(heat > 0.5 ? 0xffc27a : CYAN);
    // emissão ciano limpa do traje (reator, palmas, olhos): pulsa mais forte a cada carga de Sobrecarga
    const em = 1.6 * (0.85 + 0.18 * k.over + (0.08 + 0.05 * k.over) * Math.sin(t * (3 + k.over * 2)) + (k.beam > 0 ? 0.5 : 0));
    for (const m of emMats) m.emissiveIntensity = em;
  }

  function updateDome(self: Combatant, t: number, dt: number) {
    const k = st(self); const now = world.time;
    const left = k.shieldUntil - now;
    const target = left > 0 ? (left < 0.5 ? 0.45 + 0.4 * Math.sin(t * 40) : 1) : 0;
    domeOn += (target - domeOn) * Math.min(1, 14 * dt);
    domeHit = Math.max(0, domeHit - dt * 4);
    dome.visible = domeOn > 0.01;
    if (!dome.visible) return;
    dome.position.set(self.pos.x, self.pos.y + 0.95, self.pos.z);
    const s = 0.6 + 0.4 * clamp(domeOn, 0, 1);
    dome.scale.setScalar(s * (1 + domeHit * 0.04));
    domeMat.uniforms.uTime.value = t; domeMat.uniforms.uOn.value = domeOn; domeMat.uniforms.uHit.value = domeHit;
  }

  function updateBeam(self: Combatant, t: number, dt: number) {
    const k = st(self);
    const on = k.beam === 2, charging = k.beam === 1;
    beamG.visible = on; orb.visible = charging || on; hitFlare.visible = false;
    if (!on && !charging) return;
    _b.set(k.ax, k.ay, k.az).normalize();
    chestPos(self, _a); _a.addScaledVector(_b, 0.3);
    if (charging) {
      const prog = clamp(1 - k.beamT / 0.7, 0, 1);
      orb.position.copy(_a);
      orb.scale.setScalar(0.2 + prog * prog * 1.7);
      orbMat.opacity = 0.5 + prog * 0.5;
      for (let i = 0; i < 2; i++) {
        _c.set(rs(), rs(), rs()).normalize();
        glowP.emit(_a.x + _c.x * 1.6, _a.y + _c.y * 1.6, _a.z + _c.z * 1.6, -_c.x * 5.5, -_c.y * 5.5, -_c.z * 5.5, 0.28, 0.2, 0.04, 0.9, HOT, CYAN);
      }
      return;
    }
    // feixe aceso: cresce em 0,15 s, apaga em 0,25 s, largura pulsa
    const elapsed = k.beamDur - k.beamT;
    const w = clamp(elapsed / 0.15, 0, 1) * clamp(k.beamT / 0.25, 0, 1);
    const pulse = 1 + 0.1 * Math.sin(t * 38) + 0.06 * Math.sin(t * 23 + 1);
    let L = Math.min(k.beamLen, k.beamHit ?? k.beamLen);
    if (_b.y < -0.02) L = Math.min(L, Math.max(0.5, (_a.y - 0.02) / -_b.y));
    beamG.position.copy(_a);
    beamG.quaternion.setFromUnitVectors(Z, _b);
    beamG.scale.set(1, 1, L);
    for (const s of shells) {
      const r = s.r * w * pulse;
      s.mesh.scale.set(r, r, 1);
      s.mat.uniforms.uTime.value = t; s.mat.uniforms.uLen.value = L;
    }
    orb.position.copy(_a); orb.scale.setScalar((1.3 + Math.sin(t * 30) * 0.12) * w); orbMat.opacity = 0.9;
    // impacto no chão e faíscas ao longo do feixe
    if (L < k.beamLen) {
      _c.copy(_a).addScaledVector(_b, L);
      hitFlare.visible = true; hitFlare.position.copy(_c); hitFlare.scale.setScalar((2.4 + Math.sin(t * 33) * 0.3) * w); hitMat.opacity = 0.9;
      for (let i = 0; i < 2; i++) glowP.emit(_c.x, _c.y + 0.05, _c.z, rs() * 4, 2 + rnd() * 4, rs() * 4, 0.35, 0.18, 0.02, 1, HOT, CYAN, 1, 9);
      if (rnd() < 0.15) ringP.emit(_c.x, _c.y + 0.03, _c.z, 0, 0, 0, 0.3, 0.5, 3, 0.7, CYAN);
    }
    const d = rnd() * L;
    glowP.emit(_a.x + _b.x * d + rs() * 0.4, _a.y + _b.y * d + rs() * 0.4, _a.z + _b.z * d + rs() * 0.4, rs(), rs(), rs(), 0.3, 0.16, 0.02, 0.9, HOT, CYAN);
    void dt;
  }

  function update(self: Combatant, events: FxEvent[], dt: number, t: number) {
    // o corpo gira em torno do centro (não dos pés) quando inclina: compensa o pivô sem tocar na física
    _a.set(0, 0.9, 0).applyQuaternion(inst.pivot.quaternion);
    inst.pivot.position.x -= _a.x; inst.pivot.position.y += 0.9 - _a.y; inst.pivot.position.z -= _a.z;
    inst.pivot.updateMatrixWorld(true);
    if (footBones.length) {
      const kk = 1 - Math.exp(-14 * dt);
      dropS += (lowestLocal() - inst.model.position.y - rel0 - dropS) * kk;
      liftS += ((P.lift ?? 0) - liftS) * kk;
      inst.model.position.y = baseY - dropS + liftS;
      inst.pivot.updateMatrixWorld(true);
    }

    if (rig.handL) rig.handL.getWorldPosition(hand[0]);
    if (rig.handR) rig.handR.getWorldPosition(hand[1]);
    if (rig.footL) rig.footL.getWorldPosition(feet[0]);
    if (rig.footR) rig.footR.getWorldPosition(feet[1]);

    handleEvents(self, events);
    const kk = st(self);
    // Canhão de Palma carregando: a palma acende e cresce, com anéis que fecham sobre ela
    if (kk.qc && hasBone(rig.handR)) {
      const f = clamp((world.time - kk.qc.t0 - 0.2) / 0.8, 0, 1);
      glowP.emit(hand[1].x, hand[1].y, hand[1].z, 0, 0, 0, 0.09, 0.35 + 1.3 * f, 0.1, 0.9, HOT, CYAN);
      if (f > 0 && rnd() < 0.35 + 0.4 * f) ringP.emit(hand[1].x, hand[1].y, hand[1].z, 0, 0, 0, 0.18, 1.6 + 1.2 * f, 0.2, 0.6, CYAN);
    }
    // Overdrive: aura quente pulsando no peito e faíscas laranja enquanto durar
    if (world.time < kk.odUntil) {
      odT -= dt;
      if (odT <= 0) { odT = 0.16; chestPos(self, _a); glowP.emit(_a.x, _a.y, _a.z, 0, 0, 0, 0.3, 2.6, 0.5, 0.45, HOT, ORANGE); burst(_a.x + rs() * 0.4, _a.y + rs() * 0.5, _a.z + rs() * 0.4, 1, 3, false, ORANGE); }
    }
    updateThrusters(self, t, dt);
    syncProjectiles(self, dt);
    updateDome(self, t, dt);
    updateBeam(self, t, dt);
    glowP.update(dt); ringP.update(dt); smokeP.update(dt);
  }

  return {
    pose,
    update,
    dispose() {
      root.removeFromParent();
      glowP.dispose(); ringP.dispose(); smokeP.dispose();
      for (const d of disposables) d.dispose();
    },
  };
};
