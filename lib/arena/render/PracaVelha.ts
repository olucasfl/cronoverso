import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapLayout } from "../core/maps";

/**
 * Cenário da Horda: a Praça Velha. Tudo modelado e texturizado por código (sem arquivos):
 * fachadas com janelas e persianas, cornijas, telhas, colunas, fonte, árvores, postes e um anfiteatro ao fundo.
 * Cada tipo de peça vira uma geometria única (mesclada) ou um InstancedMesh: poucas chamadas de desenho.
 */
export const PRACA_THEME = {
  top: "#4f86d6", mid: "#e9b79a", low: "#ffd9a6", fog: "#e8c4a4", fogDensity: 0.006,
  floor: "#8b7a66", line: "#ffb35a", accent: "#e0b060", exposure: 0.95,
  sun: "#ffd29a", sunI: 2.3, hemiSky: "#ffe0bf", hemiGround: "#9a7a62", hemiI: 1.05, rim: "#ffa8a0",
};

export type Keep = <T extends { dispose(): void }>(x: T) => T;
export function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function canvas(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d")!, size); return c;
}
export const tex = (c: HTMLCanvasElement, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

/** Calçamento de pedra: lajotas irregulares, juntas escuras e uma faixa mais clara na praça. */
export function pavingTexture(R: number) {
  const S = 1024, r = rng(11);
  const c = canvas(S, (g) => {
    g.fillStyle = "#a89478"; g.fillRect(0, 0, S, S);
    const rows = 22, h = S / rows;
    for (let j = 0; j < rows; j++) {
      let x = -(r() * 40);
      while (x < S) {
        const w = 34 + r() * 46, v = 150 + Math.floor(r() * 36), tint = r() < 0.2 ? 14 : 0;
        g.fillStyle = `rgb(${v + 14 + tint},${v - 2},${v - 30})`; g.fillRect(x + 1.5, j * h + 1.5, w - 3, h - 3);
        g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(x + 2, j * h + 2, w - 5, 2);
        x += w;
      }
    }
    g.strokeStyle = "rgba(60,40,28,0.45)"; g.lineWidth = 2;
    for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * h); g.lineTo(S, j * h); g.stroke(); }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},0.035)`; g.fillRect(r() * S, r() * S, 2 + r() * 8, 2 + r() * 8); }
  });
  const t = tex(c); t.repeat.set(R / 6, R / 6); return t;
}

/** Fachada: reboco com manchas, cornija, fileira de janelas em arco com persiana e porta no térreo. */
export function facade(base: string, trim: string, shutter: string, seed: number) {
  const S = 512, r = rng(seed);
  const col = canvas(S, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 520; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 40 : 255},${r() < 0.5 ? 30 : 245},${r() < 0.5 ? 20 : 225},${0.012 + r() * 0.022})`; g.beginPath(); g.arc(r() * S, r() * S, 2 + r() * 11, 0, 7); g.fill(); }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(70,45,30,${0.03 + r() * 0.04})`; g.fillRect(r() * S, r() * S * 0.9, 1 + r() * 2, 14 + r() * 50); } // escorridos de chuva
    // desgaste junto ao chão e à cornija
    const gr = g.createLinearGradient(0, S, 0, S * 0.8); gr.addColorStop(0, "rgba(60,40,25,0.28)"); gr.addColorStop(1, "rgba(60,40,25,0)"); g.fillStyle = gr; g.fillRect(0, S * 0.8, S, S * 0.2);
    g.fillStyle = trim; g.fillRect(0, 0, S, 26); g.fillRect(0, 26, S, 8); // cornija
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, 34, S, 6);
    for (const wx of [S * 0.25, S * 0.75]) {
      for (const wy of [S * 0.2, S * 0.62]) {
        const w = 74, h = 120, x = wx - w / 2, y = wy;
        g.fillStyle = trim; g.fillRect(x - 10, y - 10, w + 20, h + 20);
        g.fillStyle = "#26211f"; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + 30); g.arc(wx, y + 30, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); g.fill();
        g.fillStyle = "rgba(120,170,210,0.4)"; g.fillRect(x + 6, y + 40, w - 12, h - 50);
        g.fillStyle = shutter; g.fillRect(x - 22, y + 18, 20, h - 6); g.fillRect(x + w + 2, y + 18, 20, h - 6);
        g.strokeStyle = "rgba(0,0,0,0.3)"; g.lineWidth = 1.5; for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(x - 22, y + 28 + k * 14); g.lineTo(x - 2, y + 28 + k * 14); g.moveTo(x + w + 2, y + 28 + k * 14); g.lineTo(x + w + 22, y + 28 + k * 14); g.stroke(); }
        g.fillStyle = trim; g.fillRect(x - 14, y + h + 8, w + 28, 12); // peitoril
      }
    }
  });
  // bump: as janelas ficam fundas e as cornijas, salientes
  const bump = canvas(S, (g) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, S, S);
    g.fillStyle = "#c0c0c0"; g.fillRect(0, 0, S, 26);
    for (const wx of [S * 0.25, S * 0.75]) for (const wy of [S * 0.2, S * 0.62]) { g.fillStyle = "#202020"; g.fillRect(wx - 37, wy + 30, 74, 90); g.fillStyle = "#b0b0b0"; g.fillRect(wx - 51, wy + 128, 102, 12); }
    for (let i = 0; i < 1200; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},0,0,0.04)`; g.fillRect(r() * S, r() * S, 3, 3); }
  });
  return { map: tex(col), bump: tex(bump, false) };
}

/** Toldo listrado e barracas. */
function awning() {
  return tex(canvas(256, (g, S) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f2e6d0" : "#c4412f"; g.fillRect((i * S) / 8, 0, S / 8, S); } g.fillStyle = "rgba(0,0,0,0.1)"; g.fillRect(0, S - 18, S, 18); }));
}

const TILE = 4.2;
/** Caixa com UV proporcional ao tamanho: a janela não estica em prédio largo. */
export function boxGeo(w: number, h: number, d: number, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * (dims[f][0] / TILE), uv.getY(i) * (dims[f][1] / TILE)); }
  g.translate(x, y, z); return g;
}

export function buildPraca(scene: THREE.Scene, map: MapLayout, keep: Keep) {
  const R = map.radius;
  const FAC = [
    { base: "#cf7a52", trim: "#e9d2b0", shutter: "#5e7a58" },   // 0 terracota
    { base: "#e3b565", trim: "#f3e3c0", shutter: "#7a4a32" },   // 1 ocre
    { base: "#d6c6a6", trim: "#efe6d2", shutter: "#4f6a86" },   // 2 pedra
    { base: "#a9573f", trim: "#d9b48e", shutter: "#2f4a3a" },   // 3 tijolo
  ];
  const mats = FAC.map((f, i) => { const t = facade(f.base, f.trim, f.shutter, 31 + i); keep(t.map); keep(t.bump); return keep(new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2.2, roughness: 0.88, metalness: 0 })); });
  const stripe = keep(awning());
  const awnMat = keep(new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.9 }));
  const stone = keep(new THREE.MeshStandardMaterial({ color: "#d8c9ac", roughness: 0.85 }));
  const roofMat = keep(new THREE.MeshStandardMaterial({ color: "#b5532f", roughness: 0.75 }));
  const wood = keep(new THREE.MeshStandardMaterial({ color: "#8a5a36", roughness: 0.8 }));

  // ---- prédios, lajes e barracas ----
  const byStyle: THREE.BufferGeometry[][] = [[], [], [], [], []];
  const corn: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [], crates: THREE.BufferGeometry[] = [];
  for (const b of map.terrain.boxes) {
    const h = b.top - b.y0, w = b.hx * 2, d = b.hz * 2, st = b.style ?? 0;
    const isSlab = b.y0 > 0, tall = !isSlab && b.top >= 7 && Math.min(b.hx, b.hz) >= 2.5;
    if (st === 4 && !isSlab) { crates.push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z)); continue; } // barraca
    if (isSlab && st === 4) { byStyle[4].push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z)); continue; } // toldo
    byStyle[Math.min(st, 3)].push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z));
    corn.push(boxGeo(w + 0.5, 0.35, d + 0.5, b.x, b.top + 0.1, b.z));
    if (isSlab) corn.push(boxGeo(w + 0.3, 0.25, d + 0.3, b.x, b.y0 - 0.1, b.z));
    if (tall) {
      const rf = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4); // pirâmide de 4 lados
      rf.scale(Math.max(w, 0.1) * 0.5 * 1.38, 2.2, Math.max(d, 0.1) * 0.5 * 1.38); rf.translate(b.x, b.top + 0.28 + 1.1, b.z); roofs.push(rf);
    }
  }
  const mergeTo = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
    if (!geos.length) return; const g = keep(mergeGeometries(geos)!); geos.forEach((x) => x.dispose());
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m);
  };
  byStyle.slice(0, 4).forEach((geos, i) => mergeTo(geos, mats[i]));
  mergeTo(byStyle[4], awnMat); mergeTo(corn, stone); mergeTo(roofs, roofMat); mergeTo(crates, wood);

  // ---- colunas (colunata, arcada, estátua) e fonte ----
  const cols = map.obstacles.filter((o) => o.r < 1.5 && (o.h ?? 0) > 4);
  const shaft = keep(new THREE.CylinderGeometry(0.82, 1, 1, 14)), base = keep(new THREE.CylinderGeometry(1.25, 1.35, 0.5, 14)), cap = keep(new THREE.BoxGeometry(2.3, 0.55, 2.3));
  const sM = new THREE.InstancedMesh(shaft, stone, cols.length), bM = new THREE.InstancedMesh(base, stone, cols.length), cM = new THREE.InstancedMesh(cap, stone, cols.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  cols.forEach((o, i) => {
    const h = o.h ?? 6, k = o.r;
    sM.setMatrixAt(i, m4.compose(new THREE.Vector3(o.x, 0.4 + h / 2, o.z), q, new THREE.Vector3(k, h, k)));
    bM.setMatrixAt(i, m4.compose(new THREE.Vector3(o.x, 0.25, o.z), q, new THREE.Vector3(k * 0.8, 1, k * 0.8)));
    cM.setMatrixAt(i, m4.compose(new THREE.Vector3(o.x, h + 0.65, o.z), q, new THREE.Vector3(k * 0.7, 1, k * 0.7)));
  });
  for (const mm of [sM, bM, cM]) { mm.castShadow = mm.receiveShadow = true; scene.add(mm); }
  // arcos ligando as colunas da arcada ao sul da praça (só visual; a colisão é a das colunas)
  const arcadeCols = cols.filter((o) => o.h === 9).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
  const arches: THREE.BufferGeometry[] = [];
  for (let i = 0; i + 1 < arcadeCols.length; i++) {
    const a = arcadeCols[i], c = arcadeCols[i + 1], dist = Math.hypot(c.x - a.x, c.z - a.z);
    if (dist > 4.5) continue;
    const tg = new THREE.TorusGeometry(dist / 2 - 0.45, 0.42, 8, 18, Math.PI);
    tg.rotateY(-Math.atan2(c.z - a.z, c.x - a.x)); tg.translate((a.x + c.x) / 2, 9.2, (a.z + c.z) / 2); arches.push(tg);
    arches.push(boxGeo(Math.max(dist, 1), 1.1, 1.2, 0, 0, 0).rotateY(-Math.atan2(c.z - a.z, c.x - a.x)).translate((a.x + c.x) / 2, 10.3, (a.z + c.z) / 2));
  }
  mergeTo(arches, stone);
  // fonte: bacia, água, pedestal e estátua
  const fo = map.obstacles.find((o) => o.r > 2);
  if (fo) {
    const g = new THREE.Group(); g.position.set(fo.x, 0, fo.z);
    const basin = new THREE.Mesh(keep(new THREE.CylinderGeometry(fo.r, fo.r + 0.25, 1.0, 28)), stone); basin.position.y = 0.5;
    const water = new THREE.Mesh(keep(new THREE.CircleGeometry(fo.r - 0.35, 28).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: "#4aa6c9", roughness: 0.08, metalness: 0.35 })));
    water.position.y = 0.92;
    const ped = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.9, 1.2, 1.6, 14)), stone); ped.position.y = 1.7;
    for (const mm of [basin, ped]) mm.castShadow = mm.receiveShadow = true;
    g.add(basin, water, ped); scene.add(g);
  }

  // ---- árvores e postes ----
  const trees = (map.decor ?? []).filter((d) => d.kind === "tree"), lamps = (map.decor ?? []).filter((d) => d.kind === "lamp");
  const trunk = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.22, 0.34, 3.2, 7)), keep(new THREE.MeshStandardMaterial({ color: "#5a4030", roughness: 1 })), Math.max(1, trees.length));
  const leafGeo = keep(new THREE.IcosahedronGeometry(1, 1)), leafMat = keep(new THREE.MeshStandardMaterial({ color: "#6f9a3c", roughness: 0.9, flatShading: true }));
  const leaf = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, trees.length * 3));
  const r = rng(5);
  trees.forEach((t, i) => {
    trunk.setMatrixAt(i, m4.compose(new THREE.Vector3(t.x, 1.6, t.z), q, one));
    for (let k = 0; k < 3; k++) leaf.setMatrixAt(i * 3 + k, m4.compose(new THREE.Vector3(t.x + (r() - 0.5) * 1.4, 3.7 + k * 0.5 + r() * 0.3, t.z + (r() - 0.5) * 1.4), q, new THREE.Vector3(1.5 + r() * 0.5, 1.1 + r() * 0.3, 1.5 + r() * 0.5)));
  });
  trunk.count = trees.length; leaf.count = trees.length * 3;
  for (const mm of [trunk, leaf]) { mm.castShadow = true; scene.add(mm); }
  const pole = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 6)), keep(new THREE.MeshStandardMaterial({ color: "#2b2a2a", metalness: 0.6, roughness: 0.5 })), Math.max(1, lamps.length));
  const bulb = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.28, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: "#ffe2a8", toneMapped: false })), Math.max(1, lamps.length));
  lamps.forEach((l, i) => { pole.setMatrixAt(i, m4.compose(new THREE.Vector3(l.x, 2.1, l.z), q, one)); bulb.setMatrixAt(i, m4.compose(new THREE.Vector3(l.x, 4.4, l.z), q, one)); });
  pole.count = bulb.count = lamps.length; scene.add(pole, bulb);

  // ---- fundo: anel de prédios distantes e um anfiteatro ----
  const far: THREE.BufferGeometry[] = [], farC: number[] = [];
  const r2 = rng(99); const tints = ["#d38a5f", "#e6c07a", "#c9b393", "#b86a4e"];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r2() * 0.1, rr = R + 12 + r2() * 30, w = 8 + r2() * 12, h = 14 + r2() * 20, d = 8 + r2() * 10;
    const g = boxGeo(w, h, d, 0, h / 2 - 1, 0); g.rotateY(-a); g.translate(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    const rf = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4); rf.scale(w * 0.72, 3, d * 0.72); rf.translate(0, h - 1 + 1.5, 0); rf.rotateY(-a); rf.translate(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    far.push(g); farC.push(i % 4); roofs.push(rf); void tints;
  }
  const farMesh = new THREE.Mesh(keep(mergeGeometries(far.map((g, i) => { const c = new THREE.Color(tints[farC[i]]); const n = g.attributes.position.count; const arr = new Float32Array(n * 3); for (let k = 0; k < n; k++) { arr[k * 3] = c.r; arr[k * 3 + 1] = c.g; arr[k * 3 + 2] = c.b; } g.setAttribute("color", new THREE.BufferAttribute(arr, 3)); return g; }))!), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
  scene.add(farMesh);
  const farRoof = keep(mergeGeometries(roofs.slice(-46))!); scene.add(new THREE.Mesh(farRoof, roofMat));
  const arenaTex = tex(canvas(512, (g, S) => {
    g.fillStyle = "#d9c39d"; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 10; i++) { const x = (i + 0.5) * (S / 10), y = (row + 0.5) * (S / 3.4) + 14; g.fillStyle = "#4a3a30"; g.beginPath(); g.moveTo(x - 17, y + 40); g.lineTo(x - 17, y); g.arc(x, y, 17, Math.PI, 0); g.lineTo(x + 17, y + 40); g.fill(); }
    g.fillStyle = "rgba(0,0,0,0.12)"; for (let i = 0; i < 4; i++) g.fillRect(0, i * (S / 3.4) + 4, S, 6);
  }));
  arenaTex.repeat.set(3, 1);
  const colosseum = new THREE.Mesh(keep(new THREE.CylinderGeometry(30, 32, 26, 40, 1, true)), keep(new THREE.MeshStandardMaterial({ map: arenaTex, roughness: 0.9, side: THREE.DoubleSide })));
  colosseum.position.set(-18, 12, -(R + 52)); colosseum.castShadow = true; scene.add(colosseum);
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(30.5, 0.9, 6, 40).rotateX(Math.PI / 2)), stone); ring.position.set(-18, 25.2, -(R + 52)); scene.add(ring);

  // muro baixo ao redor do mapa (esconde a borda do piso)
  const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.4, R + 0.7, 2.6, 64, 1, true)), keep(new THREE.MeshStandardMaterial({ color: "#c9b08a", roughness: 0.9, side: THREE.DoubleSide })));
  wall.position.y = 1.3; scene.add(wall);
}
