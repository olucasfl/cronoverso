import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapLayout } from "../core/maps";
import { boxGeo, canvas, rng, tex, type Keep } from "./PracaVelha";

/**
 * Dominação: Cruzamento Neon, cidade à noite. Fachadas com janelas acesas (mapa emissivo), letreiros neon, asfalto molhado,
 * marquises, pontes, carros, palmeiras e um horizonte de torres. Tudo por código; peças iguais viram uma geometria mesclada.
 */
export const CIDADE_THEME = {
  top: "#1a1650", mid: "#4b4a9a", low: "#d98fb0", fog: "#4a3f78", fogDensity: 0.0048,
  floor: "#1c1a2c", line: "#ff4fa3", accent: "#35e0ff", exposure: 1.05,
  sun: "#b8c8ff", sunI: 2.3, hemiSky: "#8a7ad8", hemiGround: "#3e3458", hemiI: 1.55, rim: "#ff8fc0",
};

const NEON = ["#ff4fa3", "#35e0ff", "#ffb23a", "#9d6bff", "#4dff9a"];

/** Mapa inteiro pintado: asfalto, calçadas, faixas, faixa de pedestre e o anel da praça. */
export function cidadeFloorTexture(R: number, map?: MapLayout) {
  const S = 2048, r = rng(3), k = S / (2 * R), X = (x: number) => (x + R) * k;
  const masses = (map?.terrain.boxes ?? []).filter((b) => b.y0 === 0 && b.top >= 10);
  const c = canvas(S, (g) => {
    g.fillStyle = "#34314c"; g.fillRect(0, 0, S, S); // asfalto
    for (let i = 0; i < 12000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 0 : 90},${r() < 0.5 ? 0 : 60},${r() < 0.5 ? 60 : 160},0.03)`; g.fillRect(r() * S, r() * S, 2 + r() * 5, 2 + r() * 12); }
    g.fillStyle = "#4e4a6c"; // calçada: faixa de 1,6 m em volta de cada prédio
    for (const b of masses) g.fillRect(X(b.x - b.hx - 1.6), X(b.z - b.hz - 1.6), (b.hx * 2 + 3.2) * k, (b.hz * 2 + 3.2) * k);
    g.strokeStyle = "rgba(10,8,24,0.45)"; g.lineWidth = 2;
    for (let v = -R; v <= R; v += 4) { g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), S); g.moveTo(0, X(v)); g.lineTo(S, X(v)); g.stroke(); }
    g.fillStyle = "#0e0c1a"; for (const b of masses) g.fillRect(X(b.x - b.hx), X(b.z - b.hz), b.hx * 2 * k, b.hz * 2 * k);
    g.fillStyle = "#e8c24a"; // faixa tracejada nas vielas retas e na rua da base
    for (let z = -60; z < 60; z += 5) { if (Math.abs(z) > 14) g.fillRect(X(-0.15), X(z), 0.3 * k, 2.4 * k); }
    g.fillStyle = "rgba(235,235,245,0.8)"; // faixas de pedestre na boca da praça
    for (let i = -18; i <= 18; i += 1.6) { g.fillRect(X(i - 0.4), X(-14.5), 0.8 * k, 2.2 * k); g.fillRect(X(i - 0.4), X(12.4), 0.8 * k, 2.2 * k); }
    g.fillStyle = "#403c60"; g.beginPath(); g.arc(X(0), X(0), 9.5 * k, 0, 7); g.fill(); // praça
    g.strokeStyle = "#ff4fa3"; g.lineWidth = 0.35 * k; g.beginPath(); g.arc(X(0), X(0), 9.6 * k, 0, 7); g.stroke();
    g.strokeStyle = "#35e0ff"; g.lineWidth = 0.2 * k; g.beginPath(); g.arc(X(0), X(0), 10.4 * k, 0, 7); g.stroke();
  });
  const t = tex(c); t.repeat.set(1, 1); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/** Fachada noturna: concreto, fileiras de janelas, cada uma acesa (cor quente ou fria) ou apagada; mapa emissivo separado. */
function nightFacade(base: string, lit: string[], seed: number, density = 0.55) {
  const S = 512, r = rng(seed), cols = 4, rows = 3, cw = S / cols, rh = S / rows;
  const wins: { x: number; y: number; w: number; h: number; c: string | null }[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) wins.push({ x: i * cw + cw * 0.18, y: j * rh + rh * 0.2, w: cw * 0.64, h: rh * 0.56, c: r() < density ? lit[Math.floor(r() * lit.length)] : null });
  const col = canvas(S, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 200},255,${0.01 + r() * 0.025})`; g.beginPath(); g.arc(r() * S, r() * S, 2 + r() * 9, 0, 7); g.fill(); }
    for (let j = 0; j < rows; j++) { g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(0, j * rh, S, 5); g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, j * rh + 5, S, 6); }
    for (const w of wins) { g.fillStyle = "#0c0b18"; g.fillRect(w.x - 5, w.y - 5, w.w + 10, w.h + 10); g.fillStyle = w.c ?? "#171a30"; g.fillRect(w.x, w.y, w.w, w.h); g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(w.x, w.y, w.w, 4); g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(w.x + w.w / 2 - 1.5, w.y, 3, w.h); }
  });
  const em = canvas(S, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, S, S); for (const w of wins) if (w.c) { g.fillStyle = w.c; g.fillRect(w.x, w.y, w.w, w.h); } });
  return { map: tex(col), emissive: tex(em) };
}

function signTexture(label: string, color: string) {
  return tex(canvas(512, (g, S) => {
    g.fillStyle = "#0a0816"; g.fillRect(0, 0, S, S); g.fillStyle = "#0a0816"; g.fillRect(0, 0, S, S);
    g.shadowColor = color; g.shadowBlur = 28; g.strokeStyle = color; g.lineWidth = 12; g.strokeRect(24, S * 0.3, S - 48, S * 0.4);
    g.fillStyle = "#fff"; g.font = "bold 150px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, S / 2, S * 0.5);
    g.shadowBlur = 0; g.globalAlpha = 0.85; g.fillStyle = color; g.fillText(label, S / 2, S * 0.5); g.globalAlpha = 1;
    g.lineWidth = 3; g.strokeStyle = "#fff"; g.strokeRect(28, S * 0.3 + 4, S - 56, S * 0.4 - 8);
  }));
}

export function buildCidade(scene: THREE.Scene, map: MapLayout, keep: Keep) {
  const R = map.radius;
  const FAC = [
    { base: "#3b3556", lit: ["#ffd27a", "#ffb35a", "#9fe8ff"] },   // 0 ardósia violeta
    { base: "#5a3436", lit: ["#ffc46a", "#ff9a5a"] },             // 1 tijolo
    { base: "#233f4a", lit: ["#8ff0ff", "#ffe0a0"] },             // 2 azul-petróleo
    { base: "#27305e", lit: ["#8fd8ff", "#c6a6ff", "#ffffff"] },  // 3 torre de vidro
  ];
  const mats = FAC.map((f, i) => { const t = nightFacade(f.base, f.lit, 51 + i, i === 3 ? 0.55 : 0.32); keep(t.map); keep(t.emissive); return keep(new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: "#ffffff", emissiveIntensity: 0.6, roughness: 0.75, metalness: 0.1 })); });
  const roofMat = keep(new THREE.MeshStandardMaterial({ color: "#3a3656", roughness: 0.85 }));
  const canopyMat = keep(new THREE.MeshStandardMaterial({ color: "#1d1b2e", emissive: "#ff4fa3", emissiveIntensity: 0.28, roughness: 0.6 }));
  const neonPink = keep(new THREE.MeshBasicMaterial({ color: "#ff4fa3", toneMapped: false })), neonCyan = keep(new THREE.MeshBasicMaterial({ color: "#35e0ff", toneMapped: false }));
  const carMat = keep(new THREE.MeshStandardMaterial({ color: "#c93a68", roughness: 0.35, metalness: 0.5 }));
  const glassMat = keep(new THREE.MeshStandardMaterial({ color: "#10142c", roughness: 0.1, metalness: 0.6 }));
  const stallMat = keep(new THREE.MeshStandardMaterial({ color: "#d99a3c", roughness: 0.8, emissive: "#ff8a2a", emissiveIntensity: 0.25 }));

  // ---- caixas: paredes e torres (fachada), tetos (concreto com friso neon), marquises, carros e barracas ----
  const by: THREE.BufferGeometry[][] = [[], [], [], []], roofs: THREE.BufferGeometry[] = [], canopy: THREE.BufferGeometry[] = [], cars: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], stalls: THREE.BufferGeometry[] = [], pink: THREE.BufferGeometry[] = [], cyan: THREE.BufferGeometry[] = [];
  let strip = 0;
  for (const b of map.terrain.boxes) {
    const h = b.top - b.y0, w = b.hx * 2, d = b.hz * 2, st = b.style ?? 0, g = boxGeo(w, h, d, b.x, b.y0 + h / 2, b.z);
    if (st === 4) { canopy.push(g); continue; }
    if (st === 6) {
      if (Math.max(b.hx, b.hz) > Math.min(b.hx, b.hz) * 1.6) { // carro: carroceria baixa e cabine de vidro
        const long = b.hx > b.hz;
        cars.push(boxGeo(long ? w : w, h * 0.55, d, b.x, b.y0 + h * 0.3, b.z));
        glass.push(boxGeo(long ? w * 0.5 : w * 0.8, h * 0.45, long ? d * 0.8 : d * 0.5, b.x, b.y0 + h * 0.78, b.z));
        const u = boxGeo(long ? w * 0.9 : w * 1.2, 0.08, long ? d * 1.2 : d * 0.9, b.x, b.y0 + 0.12, b.z); cyan.push(u);
        g.dispose();
      } else stalls.push(g);
      continue;
    }
    if (st === 5) { // laje de teto ou piso: friso neon no topo das lajes altas
      roofs.push(g);
      if (b.y0 >= 4.9) {
        const c = (strip++ % 2 ? pink : cyan), e = 0.14, y = b.top + e / 2;
        c.push(boxGeo(w, e, e, b.x, y, b.z - b.hz), boxGeo(w, e, e, b.x, y, b.z + b.hz), boxGeo(e, e, d, b.x - b.hx, y, b.z), boxGeo(e, e, d, b.x + b.hx, y, b.z));
      }
      continue;
    }
    by[Math.min(st, 3)].push(g);
    if (b.y0 === 0 && b.top <= 6) roofs.push(boxGeo(w + 0.1, 0.3, d + 0.1, b.x, b.top - 0.13, b.z)); // telhado baixo: tampa lisa em cima, a janela fica só na parede
  }
  const mergeTo = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
    if (!geos.length) return; const m = new THREE.Mesh(keep(mergeGeometries(geos)!), mat); geos.forEach((x) => x.dispose()); m.castShadow = shadow; m.receiveShadow = true; scene.add(m);
  };
  by.forEach((g, i) => mergeTo(g, mats[i]));
  mergeTo(roofs, roofMat); mergeTo(canopy, canopyMat); mergeTo(cars, carMat); mergeTo(glass, glassMat); mergeTo(stalls, stallMat);
  mergeTo(pink, neonPink, false); mergeTo(cyan, neonCyan, false);

  // ---- colunas da marquise, jardineiras e pilares da praça ----
  const steel = keep(new THREE.MeshStandardMaterial({ color: "#25223a", roughness: 0.5, metalness: 0.5 }));
  const green = keep(new THREE.MeshStandardMaterial({ color: "#2f6a3c", roughness: 0.9 }));
  const planter = keep(new THREE.MeshStandardMaterial({ color: "#3b2f4a", roughness: 0.8 }));
  const colG: THREE.BufferGeometry[] = [], planG: THREE.BufferGeometry[] = [], greenG: THREE.BufferGeometry[] = [], ringP: THREE.BufferGeometry[] = [], ringC: THREE.BufferGeometry[] = [];
  let ri = 0;
  for (const o of map.obstacles) {
    if ((o.h ?? 0) < 2) { planG.push(new THREE.CylinderGeometry(o.r, o.r * 1.05, o.h ?? 1, 14).translate(o.x, (o.h ?? 1) / 2, o.z)); greenG.push(new THREE.SphereGeometry(o.r * 0.85, 10, 8).scale(1, 0.8, 1).translate(o.x, (o.h ?? 1) + 0.2, o.z)); }
    else { colG.push(new THREE.CylinderGeometry(o.r, o.r * 1.1, o.h ?? 4, 12).translate(o.x, (o.h ?? 4) / 2, o.z)); if (false as boolean) (ri++ % 2 ? ringC : ringP).push(new THREE.TorusGeometry(o.r * 1.02, 0.08, 6, 20).rotateX(Math.PI / 2).translate(o.x, (o.h ?? 4) * 0.7, o.z), new THREE.TorusGeometry(o.r * 1.02, 0.08, 6, 20).rotateX(Math.PI / 2).translate(o.x, (o.h ?? 4) * 0.25, o.z)); }
  }
  mergeTo(colG, steel); mergeTo(planG, planter); mergeTo(greenG, green, false); mergeTo(ringP, neonPink, false); mergeTo(ringC, neonCyan, false);

  // ---- palmeiras e postes ----
  const palms: THREE.BufferGeometry[] = [], fronds: THREE.BufferGeometry[] = [], poles: THREE.BufferGeometry[] = [], bulbs: THREE.BufferGeometry[] = [];
  const r = rng(8);
  for (const p of map.decor ?? []) {
    if (p.kind === "tree") {
      const lean = (r() - 0.5) * 0.4, hgt = 6 + r() * 1.6;
      palms.push(new THREE.CylinderGeometry(0.17, 0.3, hgt, 7).translate(0, hgt / 2, 0).rotateZ(lean).translate(p.x, 0, p.z));
      const tx = p.x - Math.sin(lean) * hgt, ty = Math.cos(lean) * hgt;
      for (let k = 0; k < 7; k++) fronds.push(new THREE.SphereGeometry(1, 6, 4).scale(0.35, 0.08, 2.3).translate(0, 0, 2.1).rotateX(-0.4).rotateY((k / 7) * Math.PI * 2 + r()).translate(tx, ty, p.z));
    } else if (p.kind === "lamp") {
      poles.push(new THREE.CylinderGeometry(0.09, 0.13, 5.4, 6).translate(p.x, 2.7, p.z), new THREE.BoxGeometry(1.2, 0.1, 0.1).translate(p.x, 5.4, p.z));
      bulbs.push(new THREE.SphereGeometry(0.3, 10, 8).translate(p.x, 5.3, p.z));
    }
  }
  mergeTo(palms, keep(new THREE.MeshStandardMaterial({ color: "#6a4a30", roughness: 1 })));
  mergeTo(fronds, keep(new THREE.MeshStandardMaterial({ color: "#3f9a4a", roughness: 0.8, side: THREE.DoubleSide, emissive: "#0b2a14", emissiveIntensity: 0.5 })), false);
  mergeTo(poles, steel); mergeTo(bulbs, keep(new THREE.MeshBasicMaterial({ color: "#ffd9a0", toneMapped: false })), false);

  // ---- letreiros neon ----
  const signs = (map.decor ?? []).filter((d) => d.kind === "sign");
  const cache = new Map<string, THREE.MeshBasicMaterial>();
  signs.forEach((sgn, i) => {
    const color = NEON[(i + (sgn.label?.length ?? 0)) % NEON.length], key = `${sgn.label}-${color}`;
    let m = cache.get(key); if (!m) { m = keep(new THREE.MeshBasicMaterial({ map: keep(signTexture(sgn.label ?? "", color)), toneMapped: false })); cache.set(key, m); }
    const w = sgn.w ?? 5, plane = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, w * 0.55)), m);
    plane.position.set(sgn.x, sgn.y ?? 4.5, sgn.z); plane.rotation.y = sgn.ry ?? 0; scene.add(plane);
  });

  // ---- luzes coloridas (poucas, para o brilho no piso e nas fachadas) ----
  for (const d of (map.decor ?? []).filter((d) => d.kind === "light")) {
    const l = new THREE.PointLight(d.label ?? "#ff4fa3", 95, 46, 2); l.position.set(d.x, d.y ?? 8, d.z); scene.add(l);
  }

  // ---- muro da borda, chão escuro de cidade além da arena ----
  const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 1.4, 64, 1, true)), keep(new THREE.MeshStandardMaterial({ color: "#1e1b30", roughness: 0.8, side: THREE.DoubleSide })));
  wall.position.y = 0.7; scene.add(wall);
  const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.4, 0.12, 6, 96).rotateX(Math.PI / 2)), neonPink); rim.position.y = 1.45; scene.add(rim);
  const ground = new THREE.Mesh(keep(new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: "#0d0b1c", roughness: 1 })));
  ground.position.y = -2.2; scene.add(ground);

  // ---- horizonte: anel de torres com janelas acesas e frisos neon, uma torre-símbolo e a lua ----
  const far: THREE.BufferGeometry[][] = [[], [], [], []], neon: THREE.BufferGeometry[][] = [[], []], r2 = rng(77);
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + r2() * 0.05, rr = R + 14 + r2() * 85, w = 8 + r2() * 12, hh = 26 + r2() * (rr > R + 60 ? 120 : 70), dd = 8 + r2() * 12;
    const g = boxGeo(w, hh, dd, 0, hh / 2 - 2.2, 0).rotateY(-a).translate(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    far[i % 4].push(g);
    if (r2() < 0.4) neon[i % 2].push(boxGeo(0.5, hh * 0.9, 0.5, w / 2, hh / 2 - 2.2, dd / 2).rotateY(-a).translate(Math.cos(a) * rr, 0, Math.sin(a) * rr));
  }
  far.forEach((g, i) => mergeTo(g, mats[i], false));
  mergeTo(neon[0], neonPink, false); mergeTo(neon[1], neonCyan, false);
  const hero = new THREE.Group();
  hero.add(new THREE.Mesh(keep(boxGeo(20, 240, 20, 0, 118, 0)), mats[3]), new THREE.Mesh(keep(new THREE.ConeGeometry(11, 24, 4).rotateY(Math.PI / 4).translate(0, 250, 0)), steel), new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.5, 40, 6).translate(0, 282, 0)), neonCyan));
  for (const y of [80, 140, 200]) hero.add(new THREE.Mesh(keep(new THREE.TorusGeometry(15, 0.5, 6, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).translate(0, y, 0)), neonPink));
  hero.position.set(-60, 0, -(R + 70)); scene.add(hero);
  const moon = new THREE.Mesh(keep(new THREE.SphereGeometry(16, 24, 16)), keep(new THREE.MeshBasicMaterial({ color: "#f4f0ff", fog: false, toneMapped: false })));
  moon.position.set(70, 120, -150); scene.add(moon);
  const ship = new THREE.Group();
  ship.add(new THREE.Mesh(keep(new THREE.SphereGeometry(1, 14, 8).scale(14, 3.2, 5)), steel), new THREE.Mesh(keep(new THREE.BoxGeometry(6, 0.4, 16)), steel), new THREE.Mesh(keep(new THREE.SphereGeometry(0.7, 8, 6)), neonCyan));
  ship.position.set(R + 10, 62, -30); ship.rotation.y = -0.6; scene.add(ship);
}
