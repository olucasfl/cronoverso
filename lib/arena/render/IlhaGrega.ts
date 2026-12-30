import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapLayout } from "../core/maps";
import { boxGeo, canvas, facade, rng, tex, type Keep } from "./PracaVelha";

/**
 * Caos: a Ilha Grega. Casas brancas e azuis em terraços, cúpulas, moinhos, palmeiras, penhasco laranja e mar ao redor.
 * Tudo por código, no mesmo esquema da Praça Velha (geometrias mescladas, poucas chamadas de desenho).
 */
export const ILHA_THEME = {
  top: "#2f7fe6", mid: "#8cc8ff", low: "#eaf5ff", fog: "#cfe6f7", fogDensity: 0.0035,
  floor: "#d8d2c4", line: "#3a78d8", accent: "#3a78d8", exposure: 1.0,
  sun: "#fff0d0", sunI: 2.6, hemiSky: "#cfe8ff", hemiGround: "#c9b89a", hemiI: 1.15, rim: "#bcd8ff",
};

/** Lajotas claras com juntas azuladas. */
export function ilhaFloorTexture(R: number) {
  const S = 1024, r = rng(21);
  const c = canvas(S, (g) => {
    g.fillStyle = "#e4dfd2"; g.fillRect(0, 0, S, S);
    const n = 12, w = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = 214 + Math.floor(r() * 24); g.fillStyle = `rgb(${v},${v - 4},${v - 14})`; g.fillRect(i * w + 2, j * w + 2, w - 4, w - 4);
      if (r() < 0.12) { g.fillStyle = "rgba(60,110,190,0.10)"; g.fillRect(i * w + 2, j * w + 2, w - 4, w - 4); }
    }
    g.strokeStyle = "rgba(70,100,150,0.35)"; g.lineWidth = 2;
    for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(0, k * w); g.lineTo(S, k * w); g.moveTo(k * w, 0); g.lineTo(k * w, S); g.stroke(); }
  });
  const t = tex(c); t.repeat.set(R / 7, R / 7); return t;
}

export function buildIlha(scene: THREE.Scene, map: MapLayout, keep: Keep) {
  const R = map.radius;
  const PAL = [
    { base: "#f4f1ea", trim: "#2f64c8", shutter: "#2f64c8" },  // 0 branca com detalhes azuis
    { base: "#3f86dc", trim: "#f4f1ea", shutter: "#f4f1ea" },  // 1 azul
    { base: "#e6dcc6", trim: "#f4f1ea", shutter: "#3a70c8" },  // 2 pedra clara (terraços, muretas)
    { base: "#a8d2f2", trim: "#f4f1ea", shutter: "#2f64c8" },  // 3 azul claro
  ];
  const mats = PAL.map((f, i) => { const t = facade(f.base, f.trim, f.shutter, 71 + i); keep(t.map); keep(t.bump); return keep(new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.4, roughness: 0.85 })); });
  const white = keep(new THREE.MeshStandardMaterial({ color: "#f6f3ec", roughness: 0.85 }));
  const blue = keep(new THREE.MeshStandardMaterial({ color: "#2f6fd6", roughness: 0.5, metalness: 0.1 }));
  const gold = keep(new THREE.MeshStandardMaterial({ color: "#f2c230", roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }));
  const wood = keep(new THREE.MeshStandardMaterial({ color: "#a2703f", roughness: 0.8 }));
  const awn = keep(new THREE.MeshStandardMaterial({ color: "#f2a65a", roughness: 0.9 }));

  const by: THREE.BufferGeometry[][] = [[], [], [], []], trim: THREE.BufferGeometry[] = [], domes: THREE.BufferGeometry[] = [], blades: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], stalls: THREE.BufferGeometry[] = [];
  for (const b of map.terrain.boxes) {
    const h = b.top - b.y0, w = b.hx * 2, d = b.hz * 2, st = b.style ?? 0;
    if (st === 4) { stalls.push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z)); stalls.push(boxGeo(w + 0.8, 0.2, d + 0.8, b.x, b.top + 0.1, b.z)); continue; }
    by[Math.min(st, 3)].push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z));
    trim.push(boxGeo(w + 0.4, 0.3, d + 0.4, b.x, b.top + 0.05, b.z));
    if (b.y0 === 0 && b.top > 7.9 && b.top < 13 && b.hx >= 4 && b.hz >= 4) { // massa de casas: cúpula azul (e chaminé) no telhado
      const dm = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); dm.scale(Math.min(b.hx, 5) * 0.62, 1.6, Math.min(b.hz, 5) * 0.62); dm.translate(b.x, b.top + 0.2, b.z); domes.push(dm);
    }
    if (b.top === 15) { // torre-moinho: telhado em cone e quatro pás douradas
      const c = new THREE.TorusGeometry(b.hx * 1.3, 0.2, 6, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4); c.translate(b.x, b.top + 0.9, b.z); caps.push(c);
      const ang = Math.atan2(b.x, b.z);
      for (let k = 0; k < 4; k++) {
        const bl = new THREE.BoxGeometry(0.15, 9, 1.5); bl.translate(0, 4.6, 0); bl.rotateZ((k * Math.PI) / 2 + 0.5);
        bl.translate(0, 0, b.hz + 0.9); bl.rotateY(ang); bl.translate(b.x, b.top - 3 + 3.4, b.z); blades.push(bl);
      }
    }
  }
  for (const o of map.obstacles.filter((o) => o.r === 1.3)) { // cúpulas azuis nos cantos das casas (as mesmas da colisão)
    const d = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); d.scale(1.5, 1.1, 1.5); d.translate(o.x, 9.2, o.z); domes.push(d);
  }
  const mergeTo = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
    if (!geos.length) return; const g = keep(mergeGeometries(geos)!); geos.forEach((x) => x.dispose());
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m);
  };
  by.forEach((g, i) => mergeTo(g, mats[i]));
  mergeTo(trim, white); mergeTo(domes, blue); mergeTo(caps, blue); mergeTo(blades, gold); mergeTo(stalls, awn);
  void wood;

  // colunas brancas de capitel azul (obstáculos altos e finos)
  const colsG: THREE.BufferGeometry[] = [], capsG: THREE.BufferGeometry[] = [];
  for (const o of map.obstacles.filter((q) => q.r < 1.5 && (q.h ?? 0) >= 3 && q.r !== 1.3)) {
    const h = o.h ?? 5;
    colsG.push(new THREE.CylinderGeometry(o.r * 0.8, o.r, h, 14).translate(o.x, h / 2, o.z), new THREE.CylinderGeometry(o.r * 1.35, o.r * 1.35, 0.4, 14).translate(o.x, 0.2, o.z));
    capsG.push(new THREE.CylinderGeometry(o.r * 1.4, o.r * 1.0, 0.6, 14).translate(o.x, h + 0.3, o.z));
  }
  mergeTo(colsG, white); mergeTo(capsG, blue);

  // poço da praça
  const well = map.obstacles.find((o) => o.r > 2 && (o.h ?? 0) < 1.5);
  if (well) {
    const basin = new THREE.Mesh(keep(new THREE.CylinderGeometry(well.r, well.r + 0.2, 1.1, 28)), keep(new THREE.MeshStandardMaterial({ color: "#c9c2b2", roughness: 0.9 })));
    basin.position.set(well.x, 0.55, well.z); basin.castShadow = basin.receiveShadow = true;
    const water = new THREE.Mesh(keep(new THREE.CircleGeometry(well.r - 0.3, 28).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: "#14284a", roughness: 0.1, metalness: 0.2 })));
    water.position.set(well.x, 0.95, well.z); scene.add(basin, water);
  }

  // palmeiras: tronco inclinado e seis folhas achatadas
  const palms: THREE.BufferGeometry[] = [], fronds: THREE.BufferGeometry[] = [];
  const r = rng(8);
  for (const p of map.decor ?? []) {
    const lean = (r() - 0.5) * 0.5, hgt = 5.2 + r() * 1.4;
    const tr = new THREE.CylinderGeometry(0.16, 0.28, hgt, 7); tr.translate(0, hgt / 2, 0); tr.rotateZ(lean); tr.translate(p.x, 0, p.z); palms.push(tr);
    const topx = p.x - Math.sin(lean) * hgt, topy = Math.cos(lean) * hgt;
    for (let k = 0; k < 6; k++) {
      const f = new THREE.SphereGeometry(1, 6, 4); f.scale(0.35, 0.08, 2.1); f.translate(0, 0, 2); f.rotateX(-0.35); f.rotateY((k / 6) * Math.PI * 2 + r()); f.translate(topx, topy, p.z); fronds.push(f);
    }
  }
  mergeTo(palms, keep(new THREE.MeshStandardMaterial({ color: "#7a5a3a", roughness: 1 })));
  mergeTo(fronds, keep(new THREE.MeshStandardMaterial({ color: "#4f9a3a", roughness: 0.8, side: THREE.DoubleSide })), false);

  // muro branco com topo azul na borda da ilha
  const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 1.3, 64, 1, true)), keep(new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.9, side: THREE.DoubleSide })));
  wall.position.y = 0.65; scene.add(wall);
  const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.4, 0.14, 6, 96).rotateX(Math.PI / 2)), blue); rim.position.y = 1.35; scene.add(rim);

  // penhasco sob a ilha e mar
  const cliff = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.5, R - 9, 34, 40, 3, true)), keep(new THREE.MeshStandardMaterial({ color: "#c98a5e", roughness: 1, flatShading: true, side: THREE.DoubleSide })));
  cliff.position.y = -17; scene.add(cliff);
  const sea = new THREE.Mesh(keep(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: "#1f62c8", roughness: 0.18, metalness: 0.15 })));
  sea.position.y = -9; sea.receiveShadow = true; scene.add(sea);

  // colina ao fundo com vila branca e cúpulas azuis, e montanhas distantes
  const hill = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(1, 2)), keep(new THREE.MeshStandardMaterial({ color: "#c98a5e", roughness: 1, flatShading: true })));
  hill.scale.set(120, 62, 70); hill.position.set(30, -6, -(R + 95)); scene.add(hill);
  const vil: THREE.BufferGeometry[] = [], vilDome: THREE.BufferGeometry[] = [], r2 = rng(33);
  for (let i = 0; i < 90; i++) {
    const a = r2() * Math.PI, rx = Math.cos(a) * 105, ry = Math.sin(a) * 56 - 6, w = 5 + r2() * 6, h = 4 + r2() * 5;
    const x = 30 + rx * 0.97, z = -(R + 95) + Math.min(0, -Math.sin(a) * 20) + (r2() - 0.2) * 12;
    vil.push(boxGeo(w, h, w, x, ry + h / 2 + 4, z));
    if (r2() < 0.35) { const s = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.scale(w * 0.4, w * 0.3, w * 0.4); s.translate(x, ry + h + 4, z); vilDome.push(s); }
  }
  mergeTo(vil, white, false); mergeTo(vilDome, blue, false);
  const far = keep(new THREE.MeshStandardMaterial({ color: "#8a9fd0", roughness: 1, flatShading: true, fog: true }));
  for (const [x, z, s] of [[-260, 300, 110], [320, 250, 140], [-380, -200, 130], [400, -260, 120]] as const) {
    const m = new THREE.Mesh(keep(new THREE.ConeGeometry(s, s * 0.7, 6)), far); m.position.set(x, s * 0.35 - 12, z); scene.add(m);
  }
}
