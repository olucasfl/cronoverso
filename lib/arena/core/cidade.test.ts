import test from "node:test";
import assert from "node:assert/strict";
import { layoutFor } from "./maps.ts";
import { groundAt, lineClear, solidAt } from "./terrain.ts";
import { GRAVITY } from "./constants.ts";
import { NavGrid } from "./nav.ts";

const map = layoutFor("dominacao", "neon");
const nav = new NavGrid(map.terrain, map.obstacles, map.radius);

test("cidade: pedestais assentados em superfície real e dentro do raio", () => {
  assert.equal(map.scenery, "cidade");
  for (const p of map.pedestals) { assert.ok(Math.abs(groundAt(map.terrain, p.x, p.z, p.y) - p.y) < 0.01, `${p.kind} em ${p.x},${p.z},${p.y}`); assert.ok(Math.hypot(p.x, p.z) < map.radius - 1); }
});

test("cidade: spawns livres de paredes e zona alcançável", () => {
  for (const s of [...map.spawnsA, ...map.spawnsB, ...map.ffa]) for (const y of [0.3, 1.7]) assert.ok(!solidAt(map.terrain, s.x, y, s.z), `spawn dentro de parede: ${s.x},${s.z}`);
  for (const s of [...map.spawnsA, ...map.spawnsB]) { nav.flow([map.point]); assert.ok(Number.isFinite(nav.cost(s.x, s.z)), `spawn sem caminho até a zona: ${s.x},${s.z}`); }
});

test("cidade: das bases não se vê a outra base nem a zona", () => {
  for (const a of map.spawnsA) {
    for (const b of map.spawnsB) assert.ok(!lineClear(map.terrain, a.x, 1.6, a.z, b.x, 1.6, b.z, map.obstacles), "base A vê a base B");
    assert.ok(!lineClear(map.terrain, a.x, 1.6, a.z, map.point.x, 1.6, map.point.z, map.obstacles), "base A vê a zona");
  }
});

test("cidade: o caminho até a zona é bem mais longo que a linha reta e há mais de uma rota", () => {
  const a = map.spawnsA[0];
  nav.flow([map.point]);
  const walk = nav.cost(a.x, a.z), straight = Math.hypot(a.x - map.point.x, a.z - map.point.z);
  assert.ok(walk > straight * 1.2, `caminho ${walk.toFixed(0)} vs reta ${straight.toFixed(0)}`);
  // fecha o túnel central do lado do time A: as ruas laterais ainda levam à zona
  const blocked = layoutFor("dominacao", "neon");
  blocked.terrain.boxes.push({ x: 0, z: 38, hx: 4, hz: 10, y0: 0, top: 10 } as never);
  const n2 = new NavGrid(blocked.terrain, blocked.obstacles, blocked.radius); n2.flow([blocked.point]);
  assert.ok(Number.isFinite(n2.cost(a.x, a.z)), "sem rota alternativa");
});

test("cidade: cada jump-pad pousa mais alto e o corpo não bate em parede no voo", () => {
  for (const pad of map.terrain.pads) {
    const surf = groundAt(map.terrain, pad.x, pad.z, 0.6);
    let x = pad.x, z = pad.z, y = surf, vy = pad.vy, landed = 0;
    for (let i = 0; i < 600 && !landed; i++) {
      vy -= GRAVITY / 60; y += vy / 60; x += pad.vx / 60; z += pad.vz / 60;
      if (i > 3) for (const dy of [0.2, 1, 1.8]) for (const [ox, oz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]])
        if (solidAt(map.terrain, x + ox, y + dy, z + oz) && !(vy < 0 && groundAt(map.terrain, x, z, y) >= y - 0.05)) assert.fail(`pad ${pad.x},${pad.z} bate em parede em ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`);
      const g = groundAt(map.terrain, x, z, y);
      if (vy < 0 && y <= g + 0.05 && g > surf + 2) landed = g;
    }
    assert.ok(landed > surf + 2, `pad ${pad.x},${pad.z} não pousa mais alto`);
  }
});

test("cidade: simetria entre os times (rotação de 180 graus)", () => {
  const key = (b: { x: number; z: number; hx: number; hz: number; y0: number; top: number }) => `${b.x.toFixed(1)},${b.z.toFixed(1)},${b.hx},${b.hz},${b.y0},${b.top}`;
  const set = new Set(map.terrain.boxes.map(key));
  for (const b of map.terrain.boxes) if (b.y0 > 0 || b.top < 10) assert.ok(set.has(key({ ...b, x: -b.x, z: -b.z })) || set.has(key({ ...b, x: -b.x + 0, z: -b.z })), `sem par: ${key(b)}`);
});
