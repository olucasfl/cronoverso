import test from "node:test";
import assert from "node:assert/strict";
import { layoutFor } from "./maps.ts";
import { groundAt, solidAt } from "./terrain.ts";
import { GRAVITY } from "./constants.ts";

const map = layoutFor("dominacao", "neon");

test("cidade: pedestais assentados em superfície real e dentro do raio", () => {
  assert.equal(map.scenery, "cidade");
  for (const p of map.pedestals) { assert.ok(Math.abs(groundAt(map.terrain, p.x, p.z, p.y) - p.y) < 0.01, `${p.kind} em ${p.x},${p.z},${p.y}`); assert.ok(Math.hypot(p.x, p.z) < map.radius - 1); }
  for (const b of map.terrain.boxes) assert.ok(Math.hypot(Math.abs(b.x) + b.hx, Math.abs(b.z) + b.hz) < map.radius + 3, `caixa fora: ${b.x},${b.z}`);
});

test("cidade: spawns e zona livres de paredes", () => {
  for (const s of [...map.spawnsA, ...map.spawnsB, ...map.ffa]) for (const y of [0.3, 1.7]) assert.ok(!solidAt(map.terrain, s.x, y, s.z), `spawn dentro de parede: ${s.x},${s.z}`);
  for (let a = 0; a < 6.3; a += 0.5) assert.ok(!solidAt(map.terrain, Math.cos(a) * 7, 1, Math.sin(a) * 7));
});

test("cidade: cada jump-pad pousa mais alto e o corpo não bate em parede no voo", () => {
  for (const pad of map.terrain.pads) {
    const surf = groundAt(map.terrain, pad.x, pad.z, 20);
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

test("cidade: simetria entre os times (mesma quantidade de recursos e de lajes)", () => {
  const n = (f: (p: { x: number; z: number }) => boolean) => map.terrain.boxes.filter(f).length;
  assert.equal(n((b) => b.z > 0), n((b) => b.z < 0));
  assert.equal(map.pedestals.filter((p) => p.z > 0).length, map.pedestals.filter((p) => p.z < 0).length);
});
