import * as THREE from "three";
import type { SimWorld } from "../core/world.ts";

/**
 * Rastros de tiro: toda bala rápida do jogo (heróis, bots, inimigos da Horda, alvos) ganha uma faixa luminosa esticada ao longo da
 * velocidade, com miolo branco e cauda que some. É um único desenho instanciado (uma chamada), no mesmo estilo para todos, e inimigos
 * saem vermelhos para ler de longe quem está atirando em você. Clarões de impacto são sprites aditivos reaproveitados.
 */
const MAX = 128, MAX_FLASH = 32;
const VERT = `
  attribute vec3 iA; attribute vec3 iB; attribute vec4 iC; attribute float iW;
  varying vec2 vUv; varying vec4 vC;
  void main() {
    vec3 axis = iB - iA, mid = (iA + iB) * 0.5;
    vec3 side = normalize(cross(axis, normalize(cameraPosition - mid)));
    vec3 p = mix(iA, iB, position.y) + side * position.x * iW;
    vUv = vec2(position.x * 2.0, position.y); vC = iC;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const FRAG = `
  varying vec2 vUv; varying vec4 vC;
  void main() {
    float edge = 1.0 - abs(vUv.x);
    float core = smoothstep(0.5, 1.0, edge);
    float along = pow(clamp(vUv.y, 0.0, 1.0), 1.5);
    float a = (edge * edge * 0.85 + core) * along * vC.a;
    vec3 col = mix(vC.rgb, vec3(1.0), core * 0.9) * (1.0 + core * 0.8);
    gl_FragColor = vec4(col, a);
  }`;

const HERO_COLOR: Record<string, number> = { armadura: 0x4fe3ff, tecelao: 0xe6f1ff, estrondo: 0xffe14a, bastiao: 0x8fd0ff, colosso: 0x8cff5a, optimus: 0x58d8ff };
const _c = new THREE.Color();

export function createTracers(scene: THREE.Scene, isHostile: (teamOf: { team: string }) => boolean) {
  const base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute("position", base.getAttribute("position"));
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), aB = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  const aC = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aW = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  for (const a of [aA, aB, aC, aW]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("iA", aA); geo.setAttribute("iB", aB); geo.setAttribute("iC", aC); geo.setAttribute("iW", aW);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 8; scene.add(mesh);

  // clarões de impacto
  const tex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!; const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.3, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const flashes: { s: THREE.Sprite; t: number; dur: number; size: number }[] = [];
  for (let i = 0; i < MAX_FLASH; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    s.visible = false; s.renderOrder = 9; scene.add(s); flashes.push({ s, t: 0, dur: 0.15, size: 1 });
  }
  let fi = 0;

  function tint(owner: { hero: string; cls?: string; team: string }): number {
    if (isHostile(owner)) return owner.cls ? 0xff6a3c : 0xff3a4a;
    if (owner.hero === "dummy") return 0xb36bff;
    return HERO_COLOR[owner.hero] ?? 0xffffff;
  }
  return {
    update(world: SimWorld, dt: number) {
      let n = 0;
      for (const p of world.projectiles) {
        if (p.dead || n >= MAX) continue;
        const sp = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
        if (sp < 18) continue; // bolas lentas (granada, martelo, escudo) têm visual próprio
        const len = Math.min(4.5, Math.max(1.1, sp * 0.05)), k = len / sp;
        aA.setXYZ(n, p.pos.x - p.vel.x * k, p.pos.y - p.vel.y * k, p.pos.z - p.vel.z * k); aB.setXYZ(n, p.pos.x, p.pos.y, p.pos.z);
        _c.setHex(tint(p.owner));
        aC.setXYZW(n, _c.r, _c.g, _c.b, 1); aW.setX(n, Math.min(0.6, Math.max(0.2, p.radius * 2.2)));
        n++;
      }
      geo.instanceCount = n;
      if (n) { aA.needsUpdate = aB.needsUpdate = aC.needsUpdate = aW.needsUpdate = true; aA.clearUpdateRanges?.(); }
      for (const f of flashes) {
        if (!f.s.visible) continue;
        f.t += dt; const k = f.t / f.dur;
        if (k >= 1) { f.s.visible = false; continue; }
        f.s.scale.setScalar(f.size * (0.5 + k * 1.1)); (f.s.material as THREE.SpriteMaterial).opacity = (1 - k) * (1 - k);
      }
    },
    /** Clarão curto num ponto (impacto de tiro, boca de arma). */
    flash(x: number, y: number, z: number, owner: { hero: string; cls?: string; team: string }, size = 1.1) {
      const f = flashes[fi++ % MAX_FLASH]; f.s.visible = true; f.t = 0; f.dur = 0.16; f.size = size;
      f.s.position.set(x, y, z); (f.s.material as THREE.SpriteMaterial).color.setHex(tint(owner));
    },
    dispose() {
      scene.remove(mesh); geo.dispose(); mat.dispose(); base.dispose();
      for (const f of flashes) { scene.remove(f.s); (f.s.material as THREE.Material).dispose(); }
      tex.dispose();
    },
  };
}
