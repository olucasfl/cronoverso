import test from "node:test";
import assert from "node:assert/strict";
import { NavGrid } from "./nav.ts";
import type { Terrain } from "./terrain.ts";

const T = (boxes: Terrain["boxes"]): Terrain => ({ boxes, ramps: [], pads: [] });

test("muro grande entre o inimigo e o alvo: o caminho contorna em vez de bater", () => {
  // muro de 24 m de largura em x, de z=-0.5 a 0.5; alvo atrás dele
  const nav = new NavGrid(T([{ x: 0, z: 0, hx: 12, hz: 0.5, y0: 0, top: 4 }]), [], 30);
  assert.equal(nav.clear(0, 8, 0, -8), false, "linha reta passa pelo muro");
  nav.flow([{ x: 0, z: -8 }]);
  let x = 0, z = 8;
  for (let i = 0; i < 400; i++) {
    const d = nav.dir(x, z); if (!d) break;
    x += d.x * 0.5; z += d.z * 0.5;
    assert.equal(nav.isBlocked(x, z), false, `entrou no muro em (${x.toFixed(1)}, ${z.toFixed(1)})`);
    if (Math.hypot(x, z + 8) < 1.5) break;
  }
  assert.ok(Math.hypot(x, z + 8) < 1.6, `chegou ao alvo (parou em ${x.toFixed(1)}, ${z.toFixed(1)})`);
});

test("vão baixo bloqueia, laje alta deixa passar por baixo", () => {
  const nav = new NavGrid(T([{ x: 0, z: 0, hx: 3, hz: 3, y0: 0.8, top: 2 }, { x: 10, z: 0, hx: 3, hz: 3, y0: 3, top: 3.4 }]), [], 30);
  assert.equal(nav.isBlocked(0, 0), true);
  assert.equal(nav.isBlocked(10, 0), false, "túnel: dá para andar por baixo");
});

test("alvo em cima de um prédio usa a célula livre mais perto e há caminho", () => {
  const nav = new NavGrid(T([{ x: 0, z: 0, hx: 4, hz: 4, y0: 0, top: 9 }]), [], 30);
  nav.flow([{ x: 0, z: 0 }]);
  assert.ok(Number.isFinite(nav.cost(15, 15)));
});

test("sem caminho: dir devolve null", () => {
  // anel fechado de muros em volta do alvo
  const ring = [
    { x: 0, z: 6, hx: 6.5, hz: 0.6, y0: 0, top: 4 }, { x: 0, z: -6, hx: 6.5, hz: 0.6, y0: 0, top: 4 },
    { x: 6, z: 0, hx: 0.6, hz: 6.5, y0: 0, top: 4 }, { x: -6, z: 0, hx: 0.6, hz: 6.5, y0: 0, top: 4 },
  ];
  const nav = new NavGrid(T(ring), [], 30);
  nav.flow([{ x: 0, z: 0 }]);
  assert.equal(nav.dir(20, 20), null);
});

import { layoutFor } from "./maps.ts";
test("Praça Velha: spawns livres e todos os portais e pontos de recurso chegam à praça por caminho", () => {
  const L = layoutFor("horda", "santuario");
  const nav = new NavGrid(L.terrain, L.obstacles, L.radius);
  for (const s of L.spawnsA) assert.equal(nav.isBlocked(s.x, s.z), false, `spawn bloqueado em ${s.x.toFixed(1)},${s.z.toFixed(1)}`);
  nav.flow(L.spawnsA);
  for (const p of L.portals) { assert.equal(nav.isBlocked(p.x, p.z), false, `portal ${p.label} bloqueado`); assert.ok(Number.isFinite(nav.cost(p.x, p.z)), `portal ${p.label} sem caminho`); }
  for (const p of L.pedestals.filter((q) => q.y === 0)) assert.ok(Number.isFinite(nav.cost(p.x, p.z)), `pedestal em ${p.x},${p.z} sem caminho`);
  // não pode haver trecho do mapa jogável isolado: toda célula livre dentro do raio útil é alcançável
  let isolated = 0, free = 0;
  for (let x = -40; x <= 40; x += 1.5) for (let z = -40; z <= 40; z += 1.5) if (Math.hypot(x, z) < 42 && !nav.isBlocked(x, z)) { free++; if (!Number.isFinite(nav.cost(x, z))) isolated++; }
  assert.equal(isolated, 0, `${isolated} de ${free} células livres sem caminho`);
});
