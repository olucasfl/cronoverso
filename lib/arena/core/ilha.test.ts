import test from "node:test";
import assert from "node:assert/strict";
import { layoutFor } from "./maps.ts";
import { groundAt, padAt } from "./terrain.ts";
import { GRAVITY } from "./constants.ts";

const map = layoutFor("caos", "bifrost");

test("ilha: raio 50 e pedestais assentados em superfície real", () => {
  assert.equal(map.radius, 50);
  for (const p of map.pedestals) assert.ok(Math.abs(groundAt(map.terrain, p.x, p.z, p.y) - p.y) < 0.01, `${p.kind} em ${p.x},${p.z}`);
});

test("ilha: cada jump-pad leva ao topo do alvo (casa ou torre)", () => {
  for (const pad of map.terrain.pads) {
    const surf = groundAt(map.terrain, pad.x, pad.z, 20); // superfície sob o pad
    assert.ok(padAt(map.terrain, pad.x, pad.z));
    // simula o voo até voltar a descer até uma superfície sólida
    let x = pad.x, z = pad.z, y = surf, vy = pad.vy, landed = 0;
    for (let i = 0; i < 600 && !landed; i++) {
      vy -= GRAVITY / 60; y += vy / 60; x += pad.vx / 60; z += pad.vz / 60;
      const g = groundAt(map.terrain, x, z, y);
      if (vy < 0 && y <= g + 0.05 && g > surf + 2) landed = g;
    }
    assert.ok(landed > surf + 2, `pad ${pad.x},${pad.z} não pousa mais alto`);
  }
});
