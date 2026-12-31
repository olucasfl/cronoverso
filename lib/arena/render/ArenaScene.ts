import { PORTAL_INFO } from "../core/maps.ts";
import * as THREE from "three";
import { MAPS, type MapLayout, type PedestalKind } from "../core/maps";
import type { Orb } from "../core/match";
import type { Terrain } from "../core/terrain";
import type { ArenaMapId } from "../core/types";
import { PRACA_THEME, buildPraca, pavingTexture } from "./PracaVelha";
import { ILHA_THEME, buildIlha, ilhaFloorTexture } from "./IlhaGrega";
import { CIDADE_THEME, buildCidade, cidadeFloorTexture } from "./CidadeNeon";
import { PALACIO_THEME, buildPalacio, palacioFloorTexture } from "./PalacioDourado";
import { FRUZER_THEME, buildFruzer } from "./CidadeFruzer";
import { TERRACO_THEME, buildTerraco, terracoFloorTexture } from "./TerracoCeleste";

/** Cenário de cada arena: tudo gerado por código (texturas em canvas, instâncias), sem PointLight e com piso escuro para os efeitos aditivos aparecerem. */
export interface ArenaScene {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  /** Atualiza os pedestais de recurso (anel de recarga, subida do cristal). Cria os que surgem depois (drops de chefe). */
  syncPedestals(orbs: Orb[], time: number, dt: number): void;
  /** Acende os portais de invasão da Horda por onde a onda sai. */
  setPortals(active: string[]): void;
  setPedestalsVisible(v: boolean): void;
  point: { ring: THREE.Mesh; fill: THREE.Mesh; mat: THREE.MeshBasicMaterial; fillMat: THREE.MeshBasicMaterial };
  update(dt: number, t: number): void;
  dispose(): void;
}

interface Theme {
  top: string; mid: string; low: string; fog: string; fogDensity: number;
  floor: string; line: string; accent: string; exposure: number;
  sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number; rim: string;
}

const THEMES: Record<ArenaMapId, Theme> = {
  bifrost: { top: "#0d0a33", mid: "#4a2f86", low: "#c58a78", fog: "#3a2870", fogDensity: 0.011, floor: "#101424", line: "#46f2ff", accent: "#d6ac4a", exposure: 0.95, sun: "#ffd9b0", sunI: 1.5, hemiSky: "#8a78d8", hemiGround: "#15122c", hemiI: 0.5, rim: "#6dd8ff" },
  heliporto: { top: "#3d4658", mid: "#7b879b", low: "#c7ced9", fog: "#7d8797", fogDensity: 0.012, floor: "#1d222b", line: "#ffc21a", accent: "#2f6bff", exposure: 0.9, sun: "#fff2dc", sunI: 1.7, hemiSky: "#a9b6cc", hemiGround: "#222833", hemiI: 0.5, rim: "#8fc4ff" },
  neon: { top: "#06031a", mid: "#1d0f45", low: "#5b2a7a", fog: "#1a0d38", fogDensity: 0.012, floor: "#0a0d18", line: "#33e6ff", accent: "#ff4fa3", exposure: 1.0, sun: "#b8c8ff", sunI: 1.5, hemiSky: "#8f7be0", hemiGround: "#2a2250", hemiI: 1.0, rim: "#33e6ff" },
  santuario: { top: "#2d78d6", mid: "#79b5ee", low: "#dcefff", fog: "#a8cbea", fogDensity: 0.008, floor: "#566074", line: "#3f7bff", accent: "#ffffff", exposure: 0.88, sun: "#fff6e6", sunI: 1.9, hemiSky: "#a8d0ff", hemiGround: "#3a4458", hemiI: 0.55, rim: "#9cc9ff" },
  simulacao: { top: "#1a2742", mid: "#2d3f66", low: "#4a6090", fog: "#2a3a5e", fogDensity: 0.008, floor: "#22304e", line: "#7fa6ff", accent: "#ffc21a", exposure: 1.05, sun: "#e8f0ff", sunI: 1.9, hemiSky: "#a9bff0", hemiGround: "#3a4870", hemiI: 1.25, rim: "#6fa0ff" },
};

/** Mármore claro procedural: base marfim, veios finos e manchas suaves. */
function marbleTexture() {
  return canvasTex(256, (g, S) => {
    g.fillStyle = "#e6e9ee"; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${150 + (i * 7) % 50},${160 + (i * 5) % 40},${175 + (i * 3) % 40},0.07)`; g.beginPath(); g.arc((i * 97) % S, (i * 53) % S, 20 + (i % 5) * 14, 0, 7); g.fill(); }
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(90,110,140,${0.25 + (i % 3) * 0.1})`; g.lineWidth = 0.6 + (i % 3) * 0.5; g.beginPath();
      let x = (i * 61) % S, y = 0; g.moveTo(x, y);
      while (y < S) { x += Math.sin(y * 0.05 + i) * 6 + ((i % 2) * 2 - 1) * 2; y += 8; g.lineTo(x, y); }
      g.stroke();
    }
    g.strokeStyle = "rgba(60,80,110,0.25)"; g.lineWidth = 2; for (let y = 0; y < S; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  }, true);
}

// Cada cenário tem a sua lista: o fundo do lobby e a partida podem existir ao mesmo tempo sem derrubar um ao outro.
let dsp: { dispose(): void }[] = [];
const keep = <T extends { dispose(): void }>(x: T): T => { dsp.push(x); return x; };

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = false) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function floorTexture(id: ArenaMapId, th: Theme, R: number) {
  return canvasTex(1024, (g, s) => {
    g.fillStyle = th.floor; g.fillRect(0, 0, s, s);
    const m = s / 2, k = s / (R * 2); // pixels por metro
    // grão leve
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    g.strokeStyle = th.line; g.lineWidth = 3; g.globalAlpha = 0.9;
    const circ = (r: number, w = 3) => { g.lineWidth = w; g.beginPath(); g.arc(m, m, r * k, 0, Math.PI * 2); g.stroke(); };
    if (id === "bifrost") {
      g.globalAlpha = 0.22; for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(m + i * 3 * k, 0); g.lineTo(m + i * 3 * k, s); g.stroke(); g.beginPath(); g.moveTo(0, m + i * 3 * k); g.lineTo(s, m + i * 3 * k); g.stroke(); }
      g.globalAlpha = 0.95; circ(R - 0.6, 5); circ(6, 4); circ(11, 2);
      g.strokeStyle = th.accent; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(m + Math.cos(a) * 6.5 * k, m + Math.sin(a) * 6.5 * k); g.lineTo(m + Math.cos(a) * 10.5 * k, m + Math.sin(a) * 10.5 * k); g.stroke(); }
    } else if (id === "heliporto") {
      g.globalAlpha = 0.2; g.lineWidth = 2; for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(m + i * 2.5 * k, 0); g.lineTo(m + i * 2.5 * k, s); g.stroke(); g.beginPath(); g.moveTo(0, m + i * 2.5 * k); g.lineTo(s, m + i * 2.5 * k); g.stroke(); }
      g.globalAlpha = 1; g.strokeStyle = th.line; circ(5.2, 8); circ(4.4, 3);
      g.fillStyle = th.line; g.font = `900 ${6.2 * k}px "Saira Condensed", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("H", m, m + 0.3 * k);
      g.strokeStyle = th.line; g.lineWidth = 6; g.setLineDash([k, k]); g.strokeRect(m - (R - 1) * k * 0.7, m - (R - 1) * k * 0.7, (R - 1) * k * 1.4, (R - 1) * k * 1.4); g.setLineDash([]);
    } else if (id === "neon") {
      g.globalAlpha = 0.9; g.lineWidth = 4;
      for (const o of [-9, 9]) { g.beginPath(); g.moveTo(m + o * k, 0); g.lineTo(m + o * k, s); g.stroke(); g.beginPath(); g.moveTo(0, m + o * k); g.lineTo(s, m + o * k); g.stroke(); }
      g.globalAlpha = 0.5; g.strokeStyle = th.accent; circ(5.6, 4); circ(6.4, 2);
      g.fillStyle = "rgba(255,255,255,.55)"; for (let i = -4; i <= 4; i++) g.fillRect(m + i * 2.6 * k - k * 0.5, m + 12 * k, k, k * 4);
    } else if (id === "santuario") {
      g.globalAlpha = 0.28; g.strokeStyle = "#ffffff"; g.lineWidth = 2;
      for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(m + i * 3 * k, 0); g.lineTo(m + i * 3 * k, s); g.stroke(); g.beginPath(); g.moveTo(0, m + i * 3 * k); g.lineTo(s, m + i * 3 * k); g.stroke(); }
      g.globalAlpha = 1; g.strokeStyle = th.line; circ(6.5, 8); circ(5.6, 3); circ(R - 0.8, 6);
      g.lineWidth = 5; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; g.beginPath(); g.moveTo(m + Math.cos(a) * 7 * k, m + Math.sin(a) * 7 * k); g.lineTo(m + Math.cos(a) * (R - 1) * k, m + Math.sin(a) * (R - 1) * k); g.stroke(); }
    } else {
      g.globalAlpha = 0.18; g.lineWidth = 2; for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(m + i * 2 * k, 0); g.lineTo(m + i * 2 * k, s); g.stroke(); g.beginPath(); g.moveTo(0, m + i * 2 * k); g.lineTo(s, m + i * 2 * k); g.stroke(); }
      g.globalAlpha = 1; g.strokeStyle = th.accent; g.lineWidth = 4;
      g.fillStyle = "#ffffff"; g.font = `800 ${1.5 * k}px "Saira Condensed", sans-serif`; g.textAlign = "left"; g.textBaseline = "middle";
      // 10, 20 e 30 m contados a partir do ponto onde o jogador nasce (z = 14)
      for (const d of [12, 18, 24]) { const yy = m + (14 - d) * k; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(m - 8 * k, yy); g.lineTo(m + 8 * k, yy); g.stroke(); g.globalAlpha = 0.95; g.fillText(`${d}M`, m + 8.4 * k, yy); }
      g.globalAlpha = 1; g.strokeStyle = th.line; circ(5, 4);
    }
    g.globalAlpha = 1;
  });
}

function skyDome(th: Theme, id: ArenaMapId) {
  const mat = keep(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(th.top) }, mid: { value: new THREE.Color(th.mid) }, low: { value: new THREE.Color(th.low) }, stars: { value: id === "bifrost" || id === "neon" ? 1 : 0 }, t: { value: 0 } },
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec3 d; uniform vec3 top,mid,low; uniform float stars,t;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){
        float y = clamp(d.y, -0.1, 1.0);
        vec3 c = mix(low, mid, smoothstep(-0.05, 0.28, y)); c = mix(c, top, smoothstep(0.22, 0.85, y));
        if (stars > 0.5) { vec3 q = floor(d * 190.); float r = h(q); float s = step(0.9965, r) * smoothstep(0.1, 0.5, y) * (0.6 + 0.4 * sin(t * 2. + r * 40.)); c += vec3(s); }
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  const m = new THREE.Mesh(keep(new THREE.SphereGeometry(180, 32, 16)), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return { mesh: m, mat };
}

function yggdrasil() {
  const tex = canvasTex(1024, (g, s) => {
    g.clearRect(0, 0, s, s);
    const grad = g.createRadialGradient(s / 2, s * 0.35, 20, s / 2, s * 0.4, s * 0.6);
    grad.addColorStop(0, "rgba(160,110,230,.55)"); grad.addColorStop(1, "rgba(60,30,120,0)");
    g.fillStyle = grad; g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(120,70,190,.75)"; g.lineCap = "round";
    const branch = (x: number, y: number, a: number, len: number, w: number, d: number) => {
      if (d === 0 || len < 6) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (Math.random() - 0.5) * 20, (y + y2) / 2, x2, y2); g.stroke();
      branch(x2, y2, a - 0.45 - Math.random() * 0.25, len * 0.74, w * 0.7, d - 1); branch(x2, y2, a + 0.45 + Math.random() * 0.25, len * 0.74, w * 0.7, d - 1);
    };
    let seed = 3; const rnd = Math.random; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    branch(s / 2, s, -Math.PI / 2, 190, 46, 8);
    Math.random = rnd;
  });
  const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(130, 130)), keep(new THREE.MeshBasicMaterial({ map: keep(tex), transparent: true, depthWrite: false, fog: false })));
  m.position.set(0, 52, -120); return m;
}

function windowsTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = "#10141c"; g.fillRect(0, 0, s, s);
    for (let y = 8; y < s; y += 16) for (let x = 8; x < s; x += 16) { if (Math.random() < 0.45) { g.fillStyle = Math.random() < 0.6 ? "#ffe2a0" : "#9fd8ff"; g.fillRect(x, y, 8, 10); } }
  }, true);
}

export function buildArena(renderer: THREE.WebGLRenderer, id: ArenaMapId, layout?: MapLayout): ArenaScene {
  const own: { dispose(): void }[] = (dsp = []);
  const map = layout ?? MAPS[id], R = map.radius, ilha = map.scenery === "ilha", cidade = map.scenery === "cidade", terraco = map.scenery === "terraco", palacio = map.scenery === "palacio", fruzer = map.scenery === "fruzer", praca = map.scenery === "praca" || ilha || cidade || palacio || terraco || fruzer, th: Theme = fruzer ? FRUZER_THEME : terraco ? TERRACO_THEME : palacio ? PALACIO_THEME : cidade ? CIDADE_THEME : ilha ? ILHA_THEME : praca ? PRACA_THEME : THEMES[id];
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(th.fog, th.fogDensity);
  renderer.toneMappingExposure = th.exposure;
  const sky = skyDome(th, id); scene.add(sky.mesh);
  if (id === "bifrost") scene.add(yggdrasil());

  scene.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiI));
  const sun = new THREE.DirectionalLight(th.sun, th.sunI);
  sun.position.set(-18, 34, 14);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); // 2048 dobrava o custo da passada de sombra; o preset de gráficos ajusta depois
  // cidade retangular: a sombra cobre o retângulo jogável, centrado nele (a luz e o alvo andam juntos)
  const fb = fruzer ? map.bounds : undefined, fcx = fb ? (fb.minX + fb.maxX) / 2 : 0, fcz = fb ? (fb.minZ + fb.maxZ) / 2 : 0;
  if (fb) { sun.position.set(fcx - 18, 34, fcz + 14); sun.target.position.set(fcx, 0, fcz); scene.add(sun.target); }
  const sc = sun.shadow.camera; const e = fb ? Math.max(fb.maxX - fb.minX, fb.maxZ - fb.minZ) / 2 + 2 : R + 4; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 4; sc.far = Math.max(90, R * 2 + 60);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun);
  // contorno de luz (rim) vindo do lado oposto à câmera típica: separa o herói do fundo
  const rim = new THREE.DirectionalLight(th.rim, 2.0); rim.position.set(16, 12, -26); scene.add(rim);
  const fillL = new THREE.DirectionalLight("#fff2e0", 1.0); fillL.position.set(-20, 6, 22); scene.add(fillL);

  // piso
  const ftex = keep(terraco ? terracoFloorTexture(R) : palacio ? palacioFloorTexture(R) : cidade ? cidadeFloorTexture(R, map) : ilha ? ilhaFloorTexture(R) : praca ? pavingTexture(R) : floorTexture(id, th, R));
  const floorMat = keep(new THREE.MeshStandardMaterial({ map: ftex, roughness: id === "neon" ? 0.28 : 0.7, metalness: id === "neon" || id === "bifrost" ? 0.55 : 0.1 }));
  const floor = new THREE.Mesh(keep(new THREE.CylinderGeometry(R, R + 0.6, 1.2, 64)), keep(new THREE.MeshStandardMaterial({ color: new THREE.Color(th.floor).multiplyScalar(0.8), roughness: 0.8 })));
  floor.position.y = -0.6; floor.receiveShadow = true;
  // mapa do topo: só a face de cima recebe a textura circular
  const top = new THREE.Mesh(keep(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2)), floorMat);
  top.position.y = 0.002; top.receiveShadow = true;
  if (!fruzer) scene.add(floor, top);

  // borda luminosa
  const edge = new THREE.Mesh(keep(new THREE.TorusGeometry(R, 0.12, 8, 96).rotateX(Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: th.line })));
  edge.position.y = 0.06; if (!fruzer) scene.add(edge);

  // obstáculos com colisão: colunas ou muretas, por tema
  const colMat = keep(new THREE.MeshStandardMaterial({ map: id === "santuario" ? keep(marbleTexture()) : null, color: id === "bifrost" ? th.accent : id === "santuario" ? "#e8edf5" : id === "heliporto" ? "#6a7384" : id === "neon" ? "#251a40" : "#2a3858", metalness: id === "bifrost" ? 0.85 : 0.25, roughness: id === "bifrost" ? 0.35 : 0.6 }));
  const glowMat = keep(new THREE.MeshBasicMaterial({ color: th.line }));
  for (const o of praca ? [] : map.obstacles) {
    const h = o.h ?? (id === "heliporto" ? 1.4 : 4.4);
    const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
    if (id === "heliporto" && o.h === undefined) {
      const b = new THREE.Mesh(keep(new THREE.BoxGeometry(o.r * 2.2, h, o.r * 1.1)), colMat); b.position.y = h / 2; b.rotation.y = Math.atan2(o.x, o.z); b.castShadow = b.receiveShadow = true; g.add(b);
      const s = new THREE.Mesh(keep(new THREE.BoxGeometry(o.r * 2.2, 0.08, 0.12)), glowMat); s.position.set(0, h + 0.02, o.r * 0.56); s.rotation.y = b.rotation.y; g.add(s);
    } else {
      const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(o.r * 1.18, o.r * 1.3, 0.5, 12)), colMat); base.position.y = 0.25;
      const shaft = new THREE.Mesh(keep(new THREE.CylinderGeometry(o.r * 0.85, o.r, h, 12)), colMat); shaft.position.y = 0.5 + h / 2;
      const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(o.r * 1.2, o.r * 0.9, 0.45, 12)), colMat); cap.position.y = h + 0.75;
      const strip = new THREE.Mesh(keep(new THREE.CylinderGeometry(o.r * 0.87, o.r * 0.87, 0.14, 12)), glowMat); strip.position.y = 1.6;
      const strip2 = strip.clone(); strip2.position.y = h - 0.4;
      for (const m of [base, shaft, cap]) m.castShadow = m.receiveShadow = true;
      g.add(base, shaft, cap, strip, strip2);
    }
    scene.add(g);
  }

  // terreno do modo: lajes, muretas e rampas (volumes idênticos aos da simulação)
  if (praca) {
    if (fruzer) buildFruzer(scene, map, keep); else if (terraco) buildTerraco(scene, map, keep); else if (palacio) buildPalacio(scene, map, keep); else if (cidade) buildCidade(scene, map, keep); else if (ilha) buildIlha(scene, map, keep); else buildPraca(scene, map, keep);
    if (!fruzer) buildTerrain(scene, { ...map.terrain, boxes: [] }, colMat, glowMat, keep); // só as rampas
  } else buildTerrain(scene, map.terrain, colMat, glowMat, keep);

  // cenário ao redor (instanciado)
  const around = new THREE.Group(); scene.add(around);
  const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  if (praca) {
    // cenário próprio já montado acima
  } else if (id === "bifrost") {
    const n = 14, pil = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.9, 1.2, 15, 8)), colMat, n);
    const stp = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.12, 12, 0.12)), glowMat, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = R + 3.5; m.makeTranslation(Math.cos(a) * r, 5.5, Math.sin(a) * r); pil.setMatrixAt(i, m); m.makeTranslation(Math.cos(a) * (r - 1.0), 5.5, Math.sin(a) * (r - 1.0)); stp.setMatrixAt(i, m); }
    pil.castShadow = true; around.add(pil, stp);
    const arc = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 3.5, 0.5, 6, 72).rotateX(Math.PI / 2)), colMat); arc.position.y = 13; around.add(arc);
  } else if (id === "heliporto") {
    const n = 90, tex = keep(windowsTexture());
    const mat = keep(new THREE.MeshStandardMaterial({ color: "#2a313d", map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 0.6, roughness: 0.8 }));
    const bld = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), mat, n); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, r = R + 14 + rnd() * 60, w = 6 + rnd() * 10, h = 20 + rnd() * 70; p.set(Math.cos(a) * r, h / 2 - 34, Math.sin(a) * r); s.set(w, h, w); m.compose(p, q, s); bld.setMatrixAt(i, m); }
    around.add(bld);
    const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 1.1, 64, 1, true)), keep(new THREE.MeshStandardMaterial({ color: "#59627a", side: THREE.DoubleSide, roughness: 0.7 })));
    wall.position.y = 0.55; around.add(wall);
    const rail = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.4, 0.06, 6, 96).rotateX(Math.PI / 2)), glowMat); rail.position.y = 1.15; around.add(rail);
  } else if (id === "neon") {
    const pinkMat = keep(new THREE.MeshStandardMaterial({ color: th.accent, emissive: th.accent, emissiveIntensity: 0.35, roughness: 0.9 }));
    const trunk = keep(new THREE.MeshStandardMaterial({ color: "#2d1a1f" }));
    const n = 16, per = 7;
    const crown = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 0)), keep(new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: th.accent, emissiveIntensity: 0.32, roughness: 0.85, flatShading: true })), n * per), trk = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.2, 0.32, 3.4, 6)), trunk, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const tones = ["#ff7fbf", "#ff4fa3", "#ffb3d9", "#e83e8c", "#ffd1e8"];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.1, r = R + 2.2 + rnd() * 2.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
      p.set(x, 1.7, z); s.set(1, 1, 1); m.compose(p, q, s); trk.setMatrixAt(i, m);
      // copa em camadas: cluster de pétalas facetadas, mais largas embaixo e menores no topo
      for (let j = 0; j < per; j++) {
        const layer = j % 3, spread = 1.7 - layer * 0.45;
        p.set(x + (rnd() - 0.5) * spread * 1.6, 3.6 + layer * 0.85 + rnd() * 0.4, z + (rnd() - 0.5) * spread * 1.6);
        q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3)); s.set(0.8 + rnd() * 0.5, 0.55 + rnd() * 0.3, 0.8 + rnd() * 0.5).multiplyScalar(1.5 - layer * 0.3);
        m.compose(p, q, s); crown.setMatrixAt(i * per + j, m); crown.setColorAt(i * per + j, new THREE.Color(tones[(i + j) % tones.length]));
      }
    }
    q.identity();
    trk.castShadow = true; around.add(trk, crown);
    // torii vermelho
    const red = keep(new THREE.MeshStandardMaterial({ color: "#d1182f", roughness: 0.5, emissive: "#6b0614", emissiveIntensity: 0.4 }));
    const tg = new THREE.Group(); tg.position.set(0, 0, -(R + 5));
    for (const x of [-5, 5]) { const c = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.55, 0.65, 11, 10)), red); c.position.set(x, 5.5, 0); tg.add(c); }
    const b1 = new THREE.Mesh(keep(new THREE.BoxGeometry(15, 0.9, 1.2)), red); b1.position.y = 11.2; const b2 = new THREE.Mesh(keep(new THREE.BoxGeometry(11, 0.6, 0.9)), red); b2.position.y = 9; tg.add(b1, b2); around.add(tg);
    // prédios com letreiros
    const tex = keep(windowsTexture());
    const bm = keep(new THREE.MeshStandardMaterial({ color: "#161a2e", map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 0.9 }));
    const bld = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), bm, 40);
    const edges = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })), 40 * 5);
    let ei = 0;
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2, r = R + 16 + rnd() * 40, w = 6 + rnd() * 9, h = 22 + rnd() * 50, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      p.set(cx, h / 2 - 2, cz); s.set(w, h, w); m.compose(p, q, s); bld.setMatrixAt(i, m);
      const col = new THREE.Color(i % 2 ? th.line : th.accent), qq = new THREE.Quaternion();
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { p.set(cx + dx * w / 2, h / 2 - 2, cz + dz * w / 2); s.set(0.25, h, 0.25); m.compose(p, qq, s); edges.setMatrixAt(ei, m); edges.setColorAt(ei, col); ei++; }
      p.set(cx, h - 2, cz); s.set(w + 0.3, 0.35, w + 0.3); m.compose(p, qq, s); edges.setMatrixAt(ei, m); edges.setColorAt(ei, col); ei++;
    }
    around.add(bld, edges);
    const sg = [th.line, th.accent, "#ffe14a"]; const signs = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 0.2)), keep(new THREE.MeshBasicMaterial({ color: "#ffffff" })), 18);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = R + 6 + rnd() * 6; p.set(Math.cos(a) * r, 8 + rnd() * 9, Math.sin(a) * r); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2); s.set(1.4 + rnd() * 2, 4 + rnd() * 4, 1); m.compose(p, q, s); signs.setMatrixAt(i, m); signs.setColorAt(i, new THREE.Color(sg[i % 3])); }
    around.add(signs);
  } else if (id === "santuario") {
    const mt = keep(marbleTexture());
    const white = keep(new THREE.MeshStandardMaterial({ color: "#ffffff", map: mt, roughness: 0.45, metalness: 0.05 })); const n = 12;
    const arch = new THREE.InstancedMesh(keep(new THREE.TorusGeometry(3.4, 0.45, 8, 24, Math.PI)), white, n), pil = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.5, 0.6, 7, 8)), white, n * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = R + 3.5; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      p.set(Math.cos(a) * r, 7, Math.sin(a) * r); m.compose(p, q, s); arch.setMatrixAt(i, m);
      const tx = -Math.sin(a), tz = Math.cos(a);
      for (const sgn of [-1, 1]) { p.set(Math.cos(a) * r + tx * 3.4 * sgn, 3.5, Math.sin(a) * r + tz * 3.4 * sgn); m.compose(p, new THREE.Quaternion(), s); pil.setMatrixAt(i * 2 + (sgn > 0 ? 1 : 0), m); }
    }
    arch.castShadow = pil.castShadow = true; around.add(arch, pil);
    // bases esculpidas e capitéis nas colunas dos arcos
    const baseG = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.95, 1.1, 0.7, 10)), white, n * 2), capG = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1.5, 0.45, 1.5)), white, n * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = R + 3.5, tx = -Math.sin(a), tz = Math.cos(a);
      for (const sgn of [-1, 1]) {
        const k = i * 2 + (sgn > 0 ? 1 : 0), x = Math.cos(a) * r + tx * 3.4 * sgn, z = Math.sin(a) * r + tz * 3.4 * sgn;
        p.set(x, 0.35, z); m.compose(p, new THREE.Quaternion(), s); baseG.setMatrixAt(k, m);
        p.set(x, 7.05, z); m.compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2), s); capG.setMatrixAt(k, m);
      }
    }
    baseG.castShadow = capG.castShadow = true; around.add(baseG, capG);
    const sea = new THREE.Mesh(keep(new THREE.CircleGeometry(160, 48).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: "#2a8fd0", roughness: 0.15, metalness: 0.2 })));
    sea.position.y = -9; around.add(sea);
    const isl = new THREE.InstancedMesh(keep(new THREE.ConeGeometry(1, 1, 7)), keep(new THREE.MeshStandardMaterial({ color: "#d6e2ec" })), 6);
    for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2, r = 70 + rnd() * 50, h = 14 + rnd() * 20; p.set(Math.cos(a) * r, h / 2 - 9, Math.sin(a) * r); s.set(10 + rnd() * 12, h, 10 + rnd() * 12); m.compose(p, new THREE.Quaternion(), s); isl.setMatrixAt(i, m); }
    around.add(isl);
  } else {
    const wallMat = keep(new THREE.MeshStandardMaterial({ color: "#24324f", roughness: 0.6, metalness: 0.2 }));
    const n = 10; const arch = new THREE.InstancedMesh(keep(new THREE.TorusGeometry(2.8, 0.4, 8, 20, Math.PI)), wallMat, n), pil = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.8, 6, 0.8)), wallMat, n * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = R + 1.5; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      p.set(Math.cos(a) * r, 6, Math.sin(a) * r); m.compose(p, q, s); arch.setMatrixAt(i, m);
      const tx = -Math.sin(a), tz = Math.cos(a);
      for (const sgn of [-1, 1]) { p.set(Math.cos(a) * r + tx * 2.8 * sgn, 3, Math.sin(a) * r + tz * 2.8 * sgn); m.compose(p, new THREE.Quaternion(), s); pil.setMatrixAt(i * 2 + (sgn > 0 ? 1 : 0), m); }
    }
    around.add(arch, pil);
    const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 2.2, R + 2.2, 14, 64, 1, true)), keep(new THREE.MeshStandardMaterial({ color: "#1a2540", side: THREE.BackSide, roughness: 0.9 })));
    wall.position.y = 7; around.add(wall);
    const band = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 2.1, R + 2.1, 0.25, 64, 1, true)), keep(new THREE.MeshBasicMaterial({ color: th.accent, side: THREE.BackSide })));
    band.position.y = 4; around.add(band);
  }

  // pedestais de recurso e portais
  const ped = buildPedestals(scene, keep);
  const portals = buildPortals(scene, map, keep);

  // ponto de Dominação
  const pt = map.point;
  const pm = keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }));
  const fm = keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.12, depthWrite: false }));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(pt.r - 0.18, pt.r, 64).rotateX(-Math.PI / 2)), pm); ring.position.set(pt.x, 0.04, pt.z); ring.visible = false;
  const fill = new THREE.Mesh(keep(new THREE.CircleGeometry(pt.r - 0.2, 48).rotateX(-Math.PI / 2)), fm); fill.position.set(pt.x, 0.035, pt.z); fill.visible = false;
  scene.add(ring, fill);

  return {
    scene, sun, point: { ring, fill, mat: pm, fillMat: fm },
    syncPedestals: ped.sync, setPortals: portals.set, setPedestalsVisible: ped.setVisible,
    update(_dt, t) {
      sky.mat.uniforms.t.value = t;
      portals.update(t);
    },
    dispose() { for (const d of own.splice(0)) d.dispose(); },
  };
}


type Keep = <T extends { dispose(): void }>(x: T) => T;

const PED_COLOR: Record<PedestalKind, { core: string; glow: string; ring: string }> = {
  health: { core: "#1fdc7a", glow: "#5dffb0", ring: "#3dff8a" },
  ult: { core: "#ffd23f", glow: "#fff0a0", ring: "#ffc21a" },
  cdr: { core: "#33d6ff", glow: "#a6efff", ring: "#33d6ff" },
  haste: { core: "#ff7a2f", glow: "#ffc08a", ring: "#ff7a2f" },
  supreme: { core: "#c05cff", glow: "#e6b8ff", ring: "#d48cff" },
  supply: { core: "#3de0c4", glow: "#b0fff0", ring: "#3de0c4" },
};

/** Lajes, muretas, rampas e jump-pads. Caixas em InstancedMesh (2 draw calls), rampas em cunhas. */
function buildTerrain(scene: THREE.Scene, t: Terrain, mat: THREE.Material, glow: THREE.Material, keep: Keep) {
  if (t.boxes.length) {
    const geo = keep(new THREE.BoxGeometry(1, 1, 1)), trimGeo = keep(new THREE.BoxGeometry(1, 1, 1));
    const body = new THREE.InstancedMesh(geo, mat, t.boxes.length), trim = new THREE.InstancedMesh(trimGeo, glow, t.boxes.length * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    t.boxes.forEach((b, i) => {
      const h = b.top - b.y0;
      body.setMatrixAt(i, m.compose(p.set(b.x, b.y0 + h / 2, b.z), q, sc.set(b.hx * 2, h, b.hz * 2)));
      // faixa luminosa na borda de cima (lê a altura de longe) e na de baixo das lajes
      trim.setMatrixAt(i * 2, m.compose(p.set(b.x, b.top + 0.02, b.z), q, sc.set(b.hx * 2 + 0.06, 0.07, b.hz * 2 + 0.06)));
      trim.setMatrixAt(i * 2 + 1, m.compose(p.set(b.x, b.y0 > 0 ? b.y0 - 0.02 : -5, b.z), q, sc.set(b.hx * 2 + 0.06, 0.07, b.hz * 2 + 0.06)));
    });
    body.castShadow = body.receiveShadow = true;
    scene.add(body, trim);
  }
  for (const r of t.ramps) {
    const half = r.axis === "x" ? r.hx : r.hz, w = r.axis === "x" ? r.hz : r.hx;
    const sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(half, r.top); sh.closePath();
    const g = keep(new THREE.ExtrudeGeometry(sh, { depth: w * 2, bevelEnabled: false })); g.translate(0, 0, -w);
    const mesh = new THREE.Mesh(g, mat); mesh.position.set(r.x, 0, r.z);
    mesh.rotation.y = r.axis === "x" ? (r.dir === 1 ? 0 : Math.PI) : (r.dir === 1 ? -Math.PI / 2 : Math.PI / 2);
    mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    // faixas de aderência na rampa
    const dirv = r.axis === "x" ? new THREE.Vector3(r.dir, 0, 0) : new THREE.Vector3(0, 0, r.dir);
    for (let k = 1; k <= 3; k++) {
      const f = k / 4, hh = r.top * f + 0.03, off = (f - 0.5) * 2 * half;
      const strip = new THREE.Mesh(keep(new THREE.BoxGeometry(r.axis === "x" ? 0.12 : w * 2 - 0.4, 0.05, r.axis === "x" ? w * 2 - 0.4 : 0.12)), glow);
      strip.position.set(r.x + dirv.x * off, hh, r.z + dirv.z * off); scene.add(strip);
    }
  }
  for (const pd of t.pads) {
    const g = new THREE.Group(); g.position.set(pd.x, 0.05, pd.z);
    const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(pd.r, pd.r + 0.15, 0.12, 24)), keep(new THREE.MeshStandardMaterial({ color: "#10182a", metalness: 0.7, roughness: 0.3 })));
    const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(pd.r, 0.07, 6, 32).rotateX(Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: "#33e6ff" })));
    rim.position.y = 0.08;
    const arrow = new THREE.Mesh(keep(new THREE.ConeGeometry(0.55, 0.9, 4)), keep(new THREE.MeshBasicMaterial({ color: "#33e6ff", transparent: true, opacity: 0.55 })));
    arrow.position.y = 0.7; g.add(disc, rim, arrow); scene.add(g);
  }
}

/** Pedestal fixo: base metálica, anel de progresso no chão e cristal que sobe em 0,4 s quando o item abre. */
function buildPedestals(scene: THREE.Scene, keep: Keep) {
  interface Ped { g: THREE.Group; core: THREE.Mesh; glow: THREE.Mesh; ring: THREE.Mesh; baseRing: THREE.Mesh; rise: number; q: number; kind: PedestalKind }
  const list: Ped[] = [];
  const baseGeo = keep(new THREE.CylinderGeometry(0.85, 1.0, 0.14, 24)), crystal = keep(new THREE.OctahedronGeometry(0.34, 0)), halo = keep(new THREE.OctahedronGeometry(0.52, 0));
  const baseMat = keep(new THREE.MeshStandardMaterial({ color: "#3a4a6e", metalness: 0.6, roughness: 0.35, emissive: "#16203a", emissiveIntensity: 0.8 }));
  const addMat = (c: string, o: number) => keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  let visible = true;
  const ringGeo = (pct: number) => new THREE.RingGeometry(1.08, 1.3, 48, 1, 0, Math.max(0.001, pct * Math.PI * 2)).rotateX(-Math.PI / 2);
  const make = (o: Orb): Ped => {
    const c = PED_COLOR[o.kind], big = o.kind === "supreme" ? 1.4 : 1;
    const g = new THREE.Group(); g.position.set(o.pos.x, o.pos.y + 0.07, o.pos.z); g.scale.setScalar(big);
    const base = new THREE.Mesh(baseGeo, baseMat); base.receiveShadow = true;
    const baseRing = new THREE.Mesh(keep(new THREE.RingGeometry(0.88, 1.0, 32).rotateX(-Math.PI / 2)), addMat(c.ring, 0.5)); baseRing.position.y = 0.09;
    const track = new THREE.Mesh(keep(new THREE.RingGeometry(1.08, 1.3, 48).rotateX(-Math.PI / 2)), addMat(c.ring, 0.2)); track.position.y = 0.095;
    const ring = new THREE.Mesh(ringGeo(0), addMat(c.ring, 0.9)); ring.position.y = 0.1;
    const core = new THREE.Mesh(crystal, keep(new THREE.MeshStandardMaterial({ color: c.core, emissive: c.core, emissiveIntensity: 1.2, roughness: 0.2, flatShading: true })));
    const glow = new THREE.Mesh(halo, addMat(c.glow, 0.28));
    core.scale.y = glow.scale.y = 1.5; core.position.y = glow.position.y = 1.0;
    g.add(base, baseRing, track, ring, core, glow); scene.add(g);
    return { g, core, glow, ring, baseRing, rise: 0, q: -1, kind: o.kind };
  };
  return {
    sync(orbs: Orb[], time: number, dt: number) {
      while (list.length < orbs.length) list.push(make(orbs[list.length]));
      orbs.forEach((o, i) => {
        const p = list[i];
        p.g.visible = visible && o.active;
        if (!p.g.visible) return;
        const ready = time >= o.readyAt;
        p.rise = ready ? Math.min(1, p.rise + dt / 0.4) : 0;
        const e = 1 - Math.pow(1 - p.rise, 3);
        p.core.visible = p.glow.visible = p.rise > 0.001;
        p.core.scale.set(e, 1.5 * e, e); p.core.position.y = p.glow.position.y = 0.2 + 0.8 * e + Math.sin(time * 2 + o.pos.x) * 0.1 * e;
        p.core.rotation.y = time * 1.4;
        const pu = (1 + Math.sin(time * 4 + i) * 0.12) * e; p.glow.scale.set(pu, 1.5 * pu, pu);
        const pct = ready ? 1 : isFinite(o.readyAt) && o.total > 0 ? Math.max(0, Math.min(1, 1 - (o.readyAt - time) / o.total)) : 0;
        const qn = Math.round(pct * 48);
        if (qn !== p.q) { p.q = qn; p.ring.geometry.dispose(); p.ring.geometry = ringGeo(qn / 48); }
        (p.ring.material as THREE.MeshBasicMaterial).opacity = ready ? 0.35 : 0.9;
        (p.baseRing.material as THREE.MeshBasicMaterial).opacity = ready ? 0.7 : 0.25;
      });
    },
    setVisible(v: boolean) { visible = v; for (const p of list) p.g.visible = v; },
  };
}

/** Portais de invasão da Horda: arco luminoso que acende quando a onda sai por ele. */
function buildPortals(scene: THREE.Scene, map: MapLayout, keep: Keep) {
  const items = map.portals.map((p) => {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.lookAt(0, 0, 0);
    const mat = keep(new THREE.MeshBasicMaterial({ color: "#6b2cff", transparent: true, opacity: 0.35 }));
    const frame = new THREE.Mesh(keep(new THREE.TorusGeometry(3.4, 0.22, 8, 40, Math.PI)), mat); frame.position.y = 0; 
    const fill = new THREE.Mesh(keep(new THREE.CircleGeometry(3.2, 32, 0, Math.PI)), keep(new THREE.MeshBasicMaterial({ color: "#a05bff", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
    const pad = new THREE.Mesh(keep(new THREE.RingGeometry(2.4, 3.6, 32).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: "#6b2cff", transparent: true, opacity: 0.3, side: THREE.DoubleSide }))); pad.position.y = 0.05;
    g.add(frame, fill, pad); scene.add(g);
    return { label: p.label, cor: PORTAL_INFO[p.label]?.cor ?? "#ff3a5c", mat, fillMat: fill.material as THREE.MeshBasicMaterial, on: false };
  });
  return {
    set(active: string[]) { for (const it of items) it.on = active.includes(it.label); },
    update(t: number) { for (const it of items) { const k = it.on ? 0.65 + 0.3 * Math.sin(t * 6) : 0.25; it.mat.opacity = k; it.mat.color.set(it.on ? it.cor : "#3a3560"); it.fillMat.opacity = it.on ? 0.3 : 0.08; } },
  };
}
