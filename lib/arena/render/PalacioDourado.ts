import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapLayout } from "../core/maps";
import { boxGeo, canvas, rng, tex, type Keep } from "./PracaVelha";

/**
 * Duelo e 2x2: o Palácio Dourado. Mármore creme com frisos de ouro, janelas em arco de vidro ciano, estandartes verdes,
 * colunas-lanterna, piso azul com medalhão e agulhas brancas no horizonte. Tudo por código, geometrias mescladas.
 */
export const PALACIO_THEME = {
  top: "#4f5fb8", mid: "#b9aee6", low: "#ffe6bd", fog: "#e8dccb", fogDensity: 0.0032,
  floor: "#e9dfc9", line: "#e8b93a", accent: "#35d6d0", exposure: 1.05,
  sun: "#ffe2b0", sunI: 2.9, hemiSky: "#d8d4ff", hemiGround: "#d9b987", hemiI: 1.2, rim: "#a8b8ff",
};

const GOLD = "#e0b13c", CREAM = "#efe3c8", TEAL = "#35d6d0";

/** Mármore com juntas douradas, faixa de tapete azul-noite com hexágonos e medalhão no centro. */
export function palacioFloorTexture(R: number) {
  const S = 1024, r = rng(5);
  const c = canvas(S, (g) => {
    g.fillStyle = "#ece2cc"; g.fillRect(0, 0, S, S);
    const n = 8, w = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = 222 + Math.floor(r() * 22); g.fillStyle = `rgb(${v},${v - 8},${v - 26})`; g.fillRect(i * w + 3, j * w + 3, w - 6, w - 6);
      g.strokeStyle = "rgba(150,120,70,0.10)"; g.lineWidth = 2; g.beginPath(); g.moveTo(i * w + r() * w, j * w + 3); g.lineTo(i * w + r() * w, (j + 1) * w - 3); g.stroke();
    }
    g.strokeStyle = "rgba(205,160,60,0.85)"; g.lineWidth = 3;
    for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(0, k * w); g.lineTo(S, k * w); g.moveTo(k * w, 0); g.lineTo(k * w, S); g.stroke(); }
    g.fillStyle = "rgba(255,255,255,0.10)"; for (let i = 0; i < 40; i++) g.fillRect(r() * S, r() * S, 40 + r() * 80, 2);
  });
  const t = tex(c); t.repeat.set(R / 6, R / 6);
  return t;
}

/** Fachada: pilastras, friso dourado e uma janela alta em arco com vidro ciano. */
function palaceFacade(base: string, seed: number) {
  const S = 512, r = rng(seed);
  const col = canvas(S, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 90 : 255},${r() < 0.5 ? 70 : 245},${r() < 0.5 ? 40 : 220},${0.012 + r() * 0.02})`; g.beginPath(); g.arc(r() * S, r() * S, 3 + r() * 12, 0, 7); g.fill(); }
    g.fillStyle = GOLD; g.fillRect(0, 0, S, 14); g.fillRect(0, 22, S, 4); g.fillRect(0, S - 18, S, 18);
    g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, 26, S, 6);
    for (const px of [10, S - 34]) { g.fillStyle = "rgba(120,92,40,0.28)"; g.fillRect(px, 30, 24, S - 50); g.fillStyle = GOLD; g.fillRect(px + 10, 30, 3, S - 50); }
    const wx = S / 2, w = 150, h = 330, y = 90, x = wx - w / 2;
    g.fillStyle = GOLD; g.beginPath(); g.moveTo(x - 14, y + h); g.lineTo(x - 14, y + 70); g.arc(wx, y + 70, w / 2 + 14, Math.PI, 0); g.lineTo(x + w + 14, y + h); g.closePath(); g.fill();
    const gl = g.createLinearGradient(0, y, 0, y + h); gl.addColorStop(0, "#6fe6dc"); gl.addColorStop(1, "#1f8d9a");
    g.fillStyle = gl; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + 70); g.arc(wx, y + 70, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 5; g.beginPath(); g.moveTo(wx, y); g.lineTo(wx, y + h); g.moveTo(x, y + 190); g.lineTo(x + w, y + 190); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(x + 12, y + 80, 18, h - 100);
  });
  const bump = canvas(S, (g) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, S, S); g.fillStyle = "#c0c0c0"; g.fillRect(0, 0, S, 26);
    g.fillStyle = "#b0b0b0"; for (const px of [10, S - 34]) g.fillRect(px, 30, 24, S - 50);
    g.fillStyle = "#282828"; g.fillRect(S / 2 - 75, 160, 150, 260);
  });
  return { map: tex(col), bump: tex(bump, false) };
}

export function buildPalacio(scene: THREE.Scene, map: MapLayout, keep: Keep) {
  const R = map.radius;
  const PAL = ["#efe3c8", "#d9d6e6", "#f3e9d2", "#e6d2a4"];   // creme, cinza-lavanda, marfim, areia dourada
  const mats = PAL.map((b, i) => { const t = palaceFacade(b, 40 + i); keep(t.map); keep(t.bump); return keep(new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.6, roughness: 0.72, metalness: 0.04 })); });
  const gold = keep(new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.32, metalness: 0.75 }));
  const cream = keep(new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.7 }));
  const navy = keep(new THREE.MeshStandardMaterial({ color: "#26356f", roughness: 0.55, metalness: 0.15 }));
  const green = keep(new THREE.MeshStandardMaterial({ color: "#2f7d4a", roughness: 0.9, side: THREE.DoubleSide }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: TEAL }));

  const by: THREE.BufferGeometry[][] = [[], [], [], []], trim: THREE.BufferGeometry[] = [], spires: THREE.BufferGeometry[] = [], banners: THREE.BufferGeometry[] = [], strips: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [];
  for (const b of map.terrain.boxes) {
    const h = b.top - b.y0, w = b.hx * 2, d = b.hz * 2, st = b.style ?? 0;
    by[Math.min(st, 3)].push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z));
    trim.push(boxGeo(w + 0.5, 0.35, d + 0.5, b.x, b.top + 0.05, b.z));
    if (b.y0 > 0) { strips.push(boxGeo(w + 0.1, 0.14, d + 0.1, b.x, b.y0 - 0.07, b.z)); continue; }     // lajes: luz ciana por baixo
    if (h < 4.5) { strips.push(boxGeo(w + 0.06, 0.1, d + 0.06, b.x, b.top + 0.2, b.z)); continue; }      // plataformas e muretas
    if (h > 7.5 && b.hx >= 3 && b.hz >= 3) {
      const rf = new THREE.CylinderGeometry(Math.min(b.hx, b.hz) * 0.5, Math.min(b.hx, b.hz) * 0.9, 1.1, 4); rf.rotateY(Math.PI / 4); rf.translate(b.x, b.top + 0.7, b.z); roofs.push(rf);
      const sp = new THREE.ConeGeometry(0.5, 4.2 + (Math.abs(b.x * 7 + b.z * 3) % 3), 4); sp.translate(b.x, b.top + 3.3, b.z); spires.push(sp);
      for (const [nx, nz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const) {   // estandarte verde no centro de cada face
        const span = nx ? b.hz : b.hx; if (span < 3.5) continue;
        const bn = new THREE.PlaneGeometry(1.5, 4.6); bn.rotateY(ry); bn.translate(b.x + nx * (b.hx + 0.06), b.top - 3.4, b.z + nz * (b.hz + 0.06)); banners.push(bn);
        const bar = new THREE.BoxGeometry(nx ? 0.1 : 1.8, 0.16, nx ? 1.8 : 0.1); bar.translate(b.x + nx * (b.hx + 0.08), b.top - 0.95, b.z + nz * (b.hz + 0.08)); trim.push(bar);
      }
    }
  }
  const mergeTo = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
    if (!geos.length) return; const g = keep(mergeGeometries(geos)!); geos.forEach((x) => x.dispose());
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m);
  };
  by.forEach((g, i) => mergeTo(g, mats[i]));
  mergeTo(trim, gold); mergeTo(spires, gold); mergeTo(roofs, navy); mergeTo(banners, green, false); mergeTo(strips, glow, false);

  // colunas-lanterna: o que o mapa traz de obstáculo vira coluna de ouro com cristal ciano no alto
  const posts: THREE.BufferGeometry[] = [], crystals: THREE.BufferGeometry[] = [];
  for (const o of map.obstacles) {
    const h = o.h ?? 4.4;
    const sh = new THREE.CylinderGeometry(o.r * 0.8, o.r, h, 10); sh.translate(o.x, h / 2, o.z); posts.push(sh);
    const ba = new THREE.CylinderGeometry(o.r * 1.25, o.r * 1.35, 0.5, 10); ba.translate(o.x, 0.25, o.z); posts.push(ba);
    const cp = new THREE.CylinderGeometry(o.r * 1.2, o.r * 0.9, 0.45, 10); cp.translate(o.x, h + 0.2, o.z); posts.push(cp);
    const cr = new THREE.OctahedronGeometry(o.r * 0.55); cr.scale(1, 1.6, 1); cr.translate(o.x, h + 1.3, o.z); crystals.push(cr);
  }
  mergeTo(posts, cream); mergeTo(crystals, glow, false);

  // medalhão da praça: anel de ouro e disco azul-noite com a luz ciana (só decoração, no chão)
  const disc = new THREE.Mesh(keep(new THREE.CircleGeometry(R * 0.2, 48).rotateX(-Math.PI / 2)), navy); disc.position.y = 0.02; disc.receiveShadow = true; scene.add(disc);
  for (const k of [1, 0.84, 0.5]) { const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(R * 0.2 * k, 0.07, 6, 72).rotateX(Math.PI / 2)), k === 0.5 ? glow : gold); ring.position.y = 0.06; scene.add(ring); }

  // cipreste em vasos (decor "tree")
  const trunks: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [], pots: THREE.BufferGeometry[] = [];
  for (const p of map.decor ?? []) {
    const pt = new THREE.CylinderGeometry(0.8, 0.6, 0.9, 10); pt.translate(p.x, 0.45, p.z); pots.push(pt);
    const lf = new THREE.ConeGeometry(0.9, 4.4, 8); lf.translate(p.x, 3, p.z); leaves.push(lf);
  }
  void trunks; mergeTo(pots, gold); mergeTo(leaves, keep(new THREE.MeshStandardMaterial({ color: "#2e6b3e", roughness: 0.9 })));

  // muro de mármore com friso dourado na borda; vazio ao redor com céu estrelado e nuvens
  const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 1.4, 64, 1, true)), keep(new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.8, side: THREE.DoubleSide })));
  wall.position.y = 0.7; scene.add(wall);
  const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.4, 0.16, 6, 96).rotateX(Math.PI / 2)), gold); rim.position.y = 1.45; scene.add(rim);
  const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.5, R * 0.55, 38, 40, 2, true)), keep(new THREE.MeshStandardMaterial({ color: "#cdb98e", roughness: 1, flatShading: true, side: THREE.DoubleSide })));
  base.position.y = -19; scene.add(base);
  const clouds = new THREE.Mesh(keep(new THREE.CircleGeometry(900, 40).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: "#d9d0ee", fog: true })));
  clouds.position.y = -26; scene.add(clouds);

  // agulhas brancas e douradas no horizonte
  const rr = rng(77), far: THREE.BufferGeometry[] = [], farG: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rr() * 0.2, dist = R + 90 + rr() * 140, hgt = 40 + rr() * 90, w = 7 + rr() * 9;
    const t = new THREE.CylinderGeometry(w * 0.35, w, hgt, 6); t.translate(Math.cos(a) * dist, hgt / 2 - 20, Math.sin(a) * dist); far.push(t);
    const c = new THREE.ConeGeometry(w * 0.4, hgt * 0.35, 6); c.translate(Math.cos(a) * dist, hgt - 20 + hgt * 0.17, Math.sin(a) * dist); farG.push(c);
  }
  mergeTo(far, keep(new THREE.MeshStandardMaterial({ color: "#efe9f7", roughness: 0.9, flatShading: true })), false);
  mergeTo(farG, gold, false);
}
