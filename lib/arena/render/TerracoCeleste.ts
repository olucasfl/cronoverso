import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapLayout } from "../core/maps";
import { boxGeo, canvas, rng, tex, type Keep } from "./PracaVelha";

/**
 * Treino: o Terraço Celeste. Ardósia violeta com frisos de bronze, torres redondas de teto em cogumelo, ponte coberta, mirantes sobre
 * colunas, escadas largas e um pátio de treino marcado no chão (anéis de 10, 20 e 30 m). Tudo por código, geometrias mescladas.
 */
export const TERRACO_THEME = {
  top: "#5b4aa8", mid: "#b49ad8", low: "#ffd4aa", fog: "#cdb9df", fogDensity: 0.0032,
  floor: "#4a4a78", line: "#b98a52", accent: "#b784ff", exposure: 1.05,
  sun: "#ffdcb0", sunI: 2.8, hemiSky: "#d4c4f4", hemiGround: "#a07850", hemiI: 1.3, rim: "#b4a0ff",
};

const BRONZE = "#b98a52", SLATE = "#454a73", VIOLET = "#5a3f86", DEEP = "#2e3156";

/** Lajes de ardósia com juntas de bronze, o pátio emoldurado e anéis de distância a partir do ponto de nascimento (0, 14). */
export function terracoFloorTexture(R: number) {
  const S = 2048, k = S / (2 * R), X = (v: number) => (v + R) * k, r = rng(9);
  const c = canvas(S, (g) => {
    g.fillStyle = "#4b4c7a"; g.fillRect(0, 0, S, S);
    const n = Math.round((2 * R) / 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = 70 + Math.floor(r() * 16); g.fillStyle = `rgb(${v + 4},${v + 4},${v + 44})`; g.fillRect(i * 4 * k + 2, j * 4 * k + 2, 4 * k - 4, 4 * k - 4); }
    g.strokeStyle = "rgba(185,138,82,0.55)"; g.lineWidth = 2;
    for (let v = -R; v <= R; v += 4) { g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), S); g.moveTo(0, X(v)); g.lineTo(S, X(v)); g.stroke(); }
    g.strokeStyle = BRONZE; g.lineWidth = 0.35 * k; g.strokeRect(X(-13), X(-14), 26 * k, 32 * k);                       // moldura do pátio
    g.strokeStyle = "rgba(235,200,150,0.7)"; g.lineWidth = 0.18 * k;
    for (const d of [10, 20, 30]) { g.beginPath(); g.arc(X(0), X(14), d * k, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }  // anéis de distância
    g.fillStyle = "rgba(235,200,150,0.7)"; for (let x = -12; x <= 12; x += 2) g.fillRect(X(x) - 1, X(14) - 9 * k - 3, 2, 6);
  });
  const t = tex(c); t.repeat.set(1, 1); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/** Parede de ardósia: pilastras, friso de bronze e uma janela alta em arco com vidro âmbar. */
function slateFacade(base: string, glass: [string, string], seed: number) {
  const S = 512, r = rng(seed);
  const col = canvas(S, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 360; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 20 : 255},${r() < 0.5 ? 20 : 220},${r() < 0.5 ? 60 : 255},${0.012 + r() * 0.02})`; g.beginPath(); g.arc(r() * S, r() * S, 3 + r() * 11, 0, 7); g.fill(); }
    g.fillStyle = BRONZE; g.fillRect(0, 0, S, 16); g.fillRect(0, S - 20, S, 20);
    for (const px of [8, S - 30]) { g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(px, 20, 22, S - 44); g.fillStyle = BRONZE; g.fillRect(px + 9, 20, 3, S - 44); }
    const wx = S / 2, w = 120, h = 300, y = 110, x = wx - w / 2;
    g.fillStyle = BRONZE; g.beginPath(); g.moveTo(x - 12, y + h); g.lineTo(x - 12, y + 60); g.arc(wx, y + 60, w / 2 + 12, Math.PI, 0); g.lineTo(x + w + 12, y + h); g.closePath(); g.fill();
    const gl = g.createLinearGradient(0, y, 0, y + h); gl.addColorStop(0, glass[0]); gl.addColorStop(1, glass[1]);
    g.fillStyle = gl; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + 60); g.arc(wx, y + 60, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); g.fill();
    g.strokeStyle = BRONZE; g.lineWidth = 4; g.beginPath(); g.moveTo(wx, y); g.lineTo(wx, y + h); g.stroke();
  });
  const bump = canvas(S, (g) => { g.fillStyle = "#808080"; g.fillRect(0, 0, S, S); g.fillStyle = "#c0c0c0"; g.fillRect(0, 0, S, 18); g.fillStyle = "#282828"; g.fillRect(S / 2 - 60, 170, 120, 240); });
  return { map: tex(col), bump: tex(bump, false) };
}

/** Banner roxo com a distância escrita. */
function bannerTexture(label: string) {
  return tex(canvas(256, (g, S) => {
    g.fillStyle = "#4b2f86"; g.fillRect(0, 0, S, S); g.fillStyle = BRONZE; g.fillRect(0, 0, S, 14); g.fillRect(0, S - 14, S, 14);
    g.fillStyle = "#fff"; g.font = "bold 110px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, S / 2, S / 2);
  }));
}

export function buildTerraco(scene: THREE.Scene, map: MapLayout, keep: Keep) {
  const R = map.radius;
  const FAC: { base: string; glass: [string, string] }[] = [
    { base: SLATE, glass: ["#ffd9a0", "#c9843a"] }, { base: VIOLET, glass: ["#ffd9a0", "#c9843a"] },
    { base: "#8a6a4a", glass: ["#ffe4b8", "#d99a50"] }, { base: DEEP, glass: ["#c6a6ff", "#6a4aa8"] },
  ];
  const mats = FAC.map((f, i) => { const t = slateFacade(f.base, f.glass, 60 + i); keep(t.map); keep(t.bump); return keep(new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, roughness: 0.72, metalness: 0.05 })); });
  const bronze = keep(new THREE.MeshStandardMaterial({ color: BRONZE, roughness: 0.35, metalness: 0.7 }));
  const stone = keep(new THREE.MeshStandardMaterial({ color: "#9a97b8", roughness: 0.75 }));
  const slate = keep(new THREE.MeshStandardMaterial({ color: SLATE, roughness: 0.7, metalness: 0.1 }));
  const green = keep(new THREE.MeshStandardMaterial({ color: "#3a7a46", roughness: 0.9 }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: "#b784ff" }));
  const rail = keep(new THREE.MeshStandardMaterial({ color: BRONZE, roughness: 0.4, metalness: 0.6 }));

  const by: THREE.BufferGeometry[][] = [[], [], [], []], steps: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], planters: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [], strips: THREE.BufferGeometry[] = [], rails: THREE.BufferGeometry[] = [];
  const stairBoxes = map.terrain.boxes.filter((b) => b.style === 5);
  for (const b of map.terrain.boxes) {
    const h = b.top - b.y0, w = b.hx * 2, d = b.hz * 2, st = b.style ?? 0;
    if (st === 5) { steps.push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z)); continue; }
    if (st === 4) { planters.push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z)); leaves.push(new THREE.SphereGeometry(Math.min(b.hx, b.hz) * 0.9, 10, 8).scale(1.4, 0.6, 1.4).translate(b.x, b.top + 0.1, b.z)); continue; }
    by[Math.min(st, 3)].push(boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z));
    trim.push(boxGeo(w + 0.4, 0.3, d + 0.4, b.x, b.top + 0.05, b.z));
    if (b.y0 > 0 && h < 1.5) strips.push(boxGeo(w + 0.1, 0.12, d + 0.1, b.x, b.y0 - 0.06, b.z)); // luz lilás por baixo das lajes
    if (b.top >= 4.3 && b.top < 9 && Math.max(b.hx, b.hz) >= 2.5 && (b.y0 > 0 || h < 5)) {          // guarda-corpo, menos onde há escada
      const sides: [number, number, number, number][] = [[b.x, b.z - b.hz, w, 0.08], [b.x, b.z + b.hz, w, 0.08], [b.x - b.hx, b.z, 0.08, d], [b.x + b.hx, b.z, 0.08, d]];
      for (const [sx, sz, sw, sd] of sides) {
        if (stairBoxes.some((q) => Math.abs(q.x - sx) < q.hx + 3.2 && Math.abs(q.z - sz) < q.hz + 3.2 && q.top > b.top - 5)) continue;
        rails.push(boxGeo(Math.max(sw, 0.08), 0.1, Math.max(sd, 0.08), sx, b.top + 1.0, sz), boxGeo(Math.max(sw, 0.08), 0.06, Math.max(sd, 0.08), sx, b.top + 0.5, sz));
      }
    }
  }
  const mergeTo = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
    if (!geos.length) return; const g = keep(mergeGeometries(geos)!); geos.forEach((x) => x.dispose());
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m);
  };
  by.forEach((g, i) => mergeTo(g, mats[i]));
  mergeTo(steps, stone); mergeTo(trim, bronze); mergeTo(planters, bronze); mergeTo(leaves, green, false); mergeTo(strips, glow, false); mergeTo(rails, rail, false);

  // torres redondas (teto em cogumelo de bronze) e colunas
  const towers: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [], bands: THREE.BufferGeometry[] = [], posts: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], pots: THREE.BufferGeometry[] = [], rings: THREE.BufferGeometry[] = [];
  const winTex = keep(tex(canvas(256, (g, S) => {
    g.fillStyle = SLATE; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) { const x = (i + 0.5) * (S / 4); g.fillStyle = BRONZE; g.fillRect(x - 17, 40, 34, 120); g.fillStyle = "#e0a455"; g.beginPath(); g.moveTo(x - 12, 156); g.lineTo(x - 12, 70); g.arc(x, 70, 12, Math.PI, 0); g.lineTo(x + 12, 156); g.fill(); }
  })));
  winTex.repeat.set(5, 3);
  const towerMat = keep(new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.75 }));
  for (const o of map.obstacles) {
    const h = o.h ?? 4;
    if (o.r >= 3.5) {
      towers.push(new THREE.CylinderGeometry(o.r, o.r * 1.05, h, 28).translate(o.x, h / 2, o.z));
      bands.push(new THREE.CylinderGeometry(o.r * 1.06, o.r * 1.06, 0.4, 28).translate(o.x, 0.8, o.z), new THREE.CylinderGeometry(o.r * 1.06, o.r * 1.06, 0.4, 28).translate(o.x, h * 0.5, o.z), new THREE.CylinderGeometry(o.r * 1.1, o.r * 1.1, 0.5, 28).translate(o.x, h, o.z));
      const lathe = new THREE.LatheGeometry([[0, 0], [o.r * 1.55, 0], [o.r * 1.55, 0.25], [o.r * 1.2, 0.9], [o.r * 0.6, 1.8], [o.r * 0.12, 2.6], [0, 2.9]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
      lathe.translate(o.x, h + 0.25, o.z); roofs.push(lathe);
      roofs.push(new THREE.ConeGeometry(0.2, 2.2, 6).translate(o.x, h + 4.1, o.z));
    } else if (h < 2) {
      pots.push(new THREE.CylinderGeometry(o.r, o.r * 0.8, h, 14).translate(o.x, h / 2, o.z)); leaves.push(new THREE.SphereGeometry(o.r * 0.9, 10, 8).scale(1, 0.7, 1).translate(o.x, h + 0.15, o.z));
    } else {
      posts.push(new THREE.CylinderGeometry(o.r * 0.8, o.r, h, 12).translate(o.x, h / 2, o.z), new THREE.CylinderGeometry(o.r * 1.5, o.r * 1.6, 0.5, 12).translate(o.x, 0.25, o.z));
      caps.push(new THREE.CylinderGeometry(o.r * 1.6, o.r * 1.1, 0.5, 12).translate(o.x, h + 0.1, o.z));
      if (o.r < 0.75) rings.push(new THREE.TorusGeometry(o.r * 0.95, 0.07, 6, 14).rotateX(Math.PI / 2).translate(o.x, h - 0.5, o.z));
    }
  }
  mergeTo(towers, towerMat); mergeTo(bands, bronze); mergeTo(roofs, bronze); mergeTo(posts, slate); mergeTo(caps, bronze); mergeTo(pots, bronze); mergeTo(rings, glow, false); mergeTo(leaves, green, false);

  // banners de distância e ciprestes
  const cache = new Map<string, THREE.MeshBasicMaterial>();
  for (const d of (map.decor ?? []).filter((q) => q.kind === "sign")) {
    const label = d.label ?? ""; let m = cache.get(label); if (!m) { m = keep(new THREE.MeshBasicMaterial({ map: keep(bannerTexture(label)), side: THREE.DoubleSide })); cache.set(label, m); }
    const pl = new THREE.Mesh(keep(new THREE.PlaneGeometry(d.w ?? 1.6, (d.w ?? 1.6) * 1.9)), m); pl.position.set(d.x, d.y ?? 3.4, d.z); pl.rotation.y = d.ry ?? 0; scene.add(pl);
  }
  const cyp: THREE.BufferGeometry[] = [], cypPots: THREE.BufferGeometry[] = [];
  for (const p of (map.decor ?? []).filter((q) => q.kind === "tree")) { cypPots.push(new THREE.CylinderGeometry(0.7, 0.55, 0.8, 10).translate(p.x, 0.4, p.z)); cyp.push(new THREE.ConeGeometry(0.85, 4.2, 8).translate(p.x, 2.9, p.z)); }
  mergeTo(cypPots, bronze); mergeTo(cyp, keep(new THREE.MeshStandardMaterial({ color: "#2e6b3e", roughness: 0.9 })));

  // muro, penhasco de arenito, nuvens e mesas distantes
  const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 1.4, 64, 1, true)), keep(new THREE.MeshStandardMaterial({ color: DEEP, roughness: 0.8, side: THREE.DoubleSide })));
  wall.position.y = 0.7; scene.add(wall);
  const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.4, 0.15, 6, 96).rotateX(Math.PI / 2)), bronze); rim.position.y = 1.45; scene.add(rim);
  const cliff = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.5, R * 0.6, 40, 40, 3, true)), keep(new THREE.MeshStandardMaterial({ color: "#c98a5e", roughness: 1, flatShading: true, side: THREE.DoubleSide })));
  cliff.position.y = -20; scene.add(cliff);
  const clouds = new THREE.Mesh(keep(new THREE.CircleGeometry(900, 40).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: "#e0cfee", fog: true })));
  clouds.position.y = -30; scene.add(clouds);
  const rr = rng(23), mesaG: THREE.BufferGeometry[] = [], capG: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rr() * 0.3, dist = R + 70 + rr() * 150, w = 22 + rr() * 30, hh = 30 + rr() * 40;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    mesaG.push(new THREE.CylinderGeometry(w * 0.8, w, hh, 7).translate(x, hh / 2 - 34, z)); capG.push(new THREE.CylinderGeometry(w * 0.82, w * 0.82, 1.6, 7).translate(x, hh - 33.2, z));
  }
  mergeTo(mesaG, keep(new THREE.MeshStandardMaterial({ color: "#c98a5e", roughness: 1, flatShading: true })), false); mergeTo(capG, green, false);
}
