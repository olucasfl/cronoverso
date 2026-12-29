import * as THREE from "three";
import { MAPS } from "../core/maps";
import type { ArenaMapId } from "../core/types";

/** Cenário de cada arena: tudo gerado por código (texturas em canvas, instâncias), sem PointLight e com piso escuro para os efeitos aditivos aparecerem. */
export interface ArenaScene {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  orbs: { mesh: THREE.Object3D; kind: "health" | "ult" }[];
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
  neon: { top: "#06031a", mid: "#1d0f45", low: "#5b2a7a", fog: "#1a0d38", fogDensity: 0.014, floor: "#0a0d18", line: "#33e6ff", accent: "#ff4fa3", exposure: 0.9, sun: "#9db4ff", sunI: 1.0, hemiSky: "#5d4aa8", hemiGround: "#0b0a18", hemiI: 0.55, rim: "#33e6ff" },
  santuario: { top: "#2d78d6", mid: "#79b5ee", low: "#dcefff", fog: "#a8cbea", fogDensity: 0.008, floor: "#566074", line: "#3f7bff", accent: "#ffffff", exposure: 0.88, sun: "#fff6e6", sunI: 1.9, hemiSky: "#a8d0ff", hemiGround: "#3a4458", hemiI: 0.55, rim: "#9cc9ff" },
  simulacao: { top: "#0f1626", mid: "#1b2742", low: "#2f3f63", fog: "#18233b", fogDensity: 0.01, floor: "#18233a", line: "#7fa6ff", accent: "#ffc21a", exposure: 0.95, sun: "#e8f0ff", sunI: 1.3, hemiSky: "#7e96c8", hemiGround: "#101626", hemiI: 0.6, rim: "#6fa0ff" },
};

const dsp: { dispose(): void }[] = [];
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
      for (const d of [10, 20, 30]) { const yy = m + (14 - d) * k; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(m - 8 * k, yy); g.lineTo(m + 8 * k, yy); g.stroke(); g.globalAlpha = 0.95; g.fillText(`${d}M`, m + 8.4 * k, yy); }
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

export function buildArena(renderer: THREE.WebGLRenderer, id: ArenaMapId, orbDefs: { pos: { x: number; z: number }; kind: "health" | "ult" }[] = MAPS[id].orbs): ArenaScene {
  const map = MAPS[id], th = THEMES[id], R = map.radius;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(th.fog, th.fogDensity);
  renderer.toneMappingExposure = th.exposure;
  const sky = skyDome(th, id); scene.add(sky.mesh);
  if (id === "bifrost") scene.add(yggdrasil());

  scene.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiI));
  const sun = new THREE.DirectionalLight(th.sun, th.sunI);
  sun.position.set(-18, 34, 14);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; const e = R + 4; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 4; sc.far = 90;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun);
  // contorno de luz (rim) vindo do lado oposto à câmera típica: separa o herói do fundo
  const rim = new THREE.DirectionalLight(th.rim, 1.15); rim.position.set(16, 12, -26); scene.add(rim);
  const fillL = new THREE.DirectionalLight(th.rim, 0.28); fillL.position.set(-20, 6, 22); scene.add(fillL);

  // piso
  const ftex = keep(floorTexture(id, th, R));
  const floorMat = keep(new THREE.MeshStandardMaterial({ map: ftex, roughness: id === "neon" ? 0.28 : 0.7, metalness: id === "neon" || id === "bifrost" ? 0.55 : 0.1 }));
  const floor = new THREE.Mesh(keep(new THREE.CylinderGeometry(R, R + 0.6, 1.2, 64)), keep(new THREE.MeshStandardMaterial({ color: new THREE.Color(th.floor).multiplyScalar(0.8), roughness: 0.8 })));
  floor.position.y = -0.6; floor.receiveShadow = true;
  // mapa do topo: só a face de cima recebe a textura circular
  const top = new THREE.Mesh(keep(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2)), floorMat);
  top.position.y = 0.002; top.receiveShadow = true;
  scene.add(floor, top);

  // borda luminosa
  const edge = new THREE.Mesh(keep(new THREE.TorusGeometry(R, 0.12, 8, 96).rotateX(Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: th.line })));
  edge.position.y = 0.06; scene.add(edge);

  // obstáculos com colisão: colunas ou muretas, por tema
  const colMat = keep(new THREE.MeshStandardMaterial({ color: id === "bifrost" ? th.accent : id === "santuario" ? "#e8edf5" : id === "heliporto" ? "#6a7384" : id === "neon" ? "#251a40" : "#2a3858", metalness: id === "bifrost" ? 0.85 : 0.25, roughness: id === "bifrost" ? 0.35 : 0.6 }));
  const glowMat = keep(new THREE.MeshBasicMaterial({ color: th.line }));
  for (const o of map.obstacles) {
    const h = id === "heliporto" ? 1.4 : 4.4;
    const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
    if (id === "heliporto") {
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

  // cenário ao redor (instanciado)
  const around = new THREE.Group(); scene.add(around);
  const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  if (id === "bifrost") {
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
    const n = 16, crown = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 1)), pinkMat, n * 3), trk = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.2, 0.32, 3.4, 6)), trunk, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.1, r = R + 2.2 + rnd() * 2.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
      p.set(x, 1.7, z); s.set(1, 1, 1); m.compose(p, q, s); trk.setMatrixAt(i, m);
      for (let j = 0; j < 3; j++) { p.set(x + (rnd() - 0.5) * 1.8, 4 + rnd() * 1.2, z + (rnd() - 0.5) * 1.8); s.setScalar(1.5 + rnd() * 0.9); m.compose(p, q, s); crown.setMatrixAt(i * 3 + j, m); }
    }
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
    for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, r = R + 16 + rnd() * 40, w = 6 + rnd() * 9, h = 22 + rnd() * 50; p.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); s.set(w, h, w); m.compose(p, q, s); bld.setMatrixAt(i, m); }
    around.add(bld);
    const sg = [th.line, th.accent, "#ffe14a"]; const signs = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 0.2)), keep(new THREE.MeshBasicMaterial({ color: "#ffffff" })), 18);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = R + 6 + rnd() * 6; p.set(Math.cos(a) * r, 8 + rnd() * 9, Math.sin(a) * r); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2); s.set(1.4 + rnd() * 2, 4 + rnd() * 4, 1); m.compose(p, q, s); signs.setMatrixAt(i, m); signs.setColorAt(i, new THREE.Color(sg[i % 3])); }
    around.add(signs);
  } else if (id === "santuario") {
    const white = colMat; const n = 12;
    const arch = new THREE.InstancedMesh(keep(new THREE.TorusGeometry(3.4, 0.45, 8, 24, Math.PI)), white, n), pil = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.5, 0.6, 7, 8)), white, n * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = R + 3.5; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      p.set(Math.cos(a) * r, 7, Math.sin(a) * r); m.compose(p, q, s); arch.setMatrixAt(i, m);
      const tx = -Math.sin(a), tz = Math.cos(a);
      for (const sgn of [-1, 1]) { p.set(Math.cos(a) * r + tx * 3.4 * sgn, 3.5, Math.sin(a) * r + tz * 3.4 * sgn); m.compose(p, new THREE.Quaternion(), s); pil.setMatrixAt(i * 2 + (sgn > 0 ? 1 : 0), m); }
    }
    arch.castShadow = pil.castShadow = true; around.add(arch, pil);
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

  // orbes
  const orbs: ArenaScene["orbs"] = [];
  const orbGeo = keep(new THREE.IcosahedronGeometry(0.28, 1)), ringGeo = keep(new THREE.TorusGeometry(0.55, 0.035, 8, 28)), beamGeo = keep(new THREE.CylinderGeometry(0.22, 0.22, 3.2, 12, 1, true));
  const hm = keep(new THREE.MeshBasicMaterial({ color: "#3dff8a" })), um = keep(new THREE.MeshBasicMaterial({ color: "#ffc21a" }));
  for (const o of orbDefs) {
    const g = new THREE.Group(); g.position.set(o.pos.x, 1, o.pos.z);
    g.add(new THREE.Mesh(orbGeo, o.kind === "health" ? hm : um));
    const r = new THREE.Mesh(ringGeo, o.kind === "health" ? hm : um); r.rotation.x = Math.PI / 2; g.add(r);
    const bm = keep(new THREE.MeshBasicMaterial({ color: o.kind === "health" ? "#3dff8a" : "#ffc21a", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const beam = new THREE.Mesh(beamGeo, bm); beam.position.y = 0.6; g.add(beam);
    const base = new THREE.Mesh(keep(new THREE.CircleGeometry(0.85, 24).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: o.kind === "health" ? "#3dff8a" : "#ffc21a", transparent: true, opacity: 0.35, depthWrite: false }))); base.position.y = -0.98; g.add(base);
    scene.add(g); orbs.push({ mesh: g, kind: o.kind });
  }

  // ponto de Dominação
  const pt = map.point;
  const pm = keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }));
  const fm = keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.12, depthWrite: false }));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(pt.r - 0.18, pt.r, 64).rotateX(-Math.PI / 2)), pm); ring.position.set(pt.x, 0.04, pt.z); ring.visible = false;
  const fill = new THREE.Mesh(keep(new THREE.CircleGeometry(pt.r - 0.2, 48).rotateX(-Math.PI / 2)), fm); fill.position.set(pt.x, 0.035, pt.z); fill.visible = false;
  scene.add(ring, fill);

  return {
    scene, sun, orbs, point: { ring, fill, mat: pm, fillMat: fm },
    update(_dt, t) {
      sky.mat.uniforms.t.value = t;
      for (const o of orbs) { o.mesh.position.y = 1 + Math.sin(t * 2 + o.mesh.position.x) * 0.12; o.mesh.rotation.y = t * 1.4; }
    },
    dispose() { for (const d of dsp.splice(0)) d.dispose(); },
  };
}
