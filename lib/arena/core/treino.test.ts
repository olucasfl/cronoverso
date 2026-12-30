import test from "node:test";
import assert from "node:assert/strict";
import { layoutFor } from "./maps.ts";
import { groundAt, solidAt } from "./terrain.ts";
import { GRAVITY } from "./constants.ts";
import { STEP } from "./terrain.ts";

const map = layoutFor("treino", "simulacao");

test("treino: pátio livre para o jogador e os três alvos", () => {
  for (const [x, z] of [[0, 14], [-8, 5.06], [0, -4], [8, -8.63], [0, -14], [12, 14], [-12, 14]]) for (const y of [0.3, 1.7]) assert.ok(!solidAt(map.terrain, x, y, z), `sólido em ${x},${z}`);
  for (const o of map.obstacles) for (const [x, z] of [[0, 14], [-8, 5.06], [0, -4], [8, -8.63]]) assert.ok(Math.hypot(o.x - x, o.z - z) > o.r + 1.2, `obstáculo ${o.x},${o.z} perto de ${x},${z}`);
});

/** Caminha por uma lista de pontos, subindo só o que um passo (STEP) permite, e devolve a altura final. */
function walk(pts: [number, number][]): number {
  let feet = 0;
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
    for (let i = 1; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, g = groundAt(map.terrain, x, z, feet);
      assert.ok(g - feet <= STEP + 1e-6, `degrau alto demais em ${x.toFixed(1)},${z.toFixed(1)}: ${feet.toFixed(2)} -> ${g.toFixed(2)}`);
      feet = g;
    }
  }
  return feet;
}

test("treino: as escadas levam ponte, telhados, terraço e mirantes", () => {
  assert.ok(Math.abs(walk([[0, 0], [0, -17], [0, -26.5], [0, -33], [-1, -33], [-6.9, -33], [-8, -33]]) - 8.8) < 0.01, "telhado oeste");
  assert.ok(Math.abs(walk([[0, 0], [0, -17], [0, -26.5], [0, -33], [1, -33], [6.9, -33], [8, -33]]) - 8.8) < 0.01, "telhado leste");
  assert.ok(Math.abs(walk([[-32, 8], [-32, 0], [-32, -8], [-32, -10]]) - 4.4) < 0.01, "terraço da torre");
  assert.ok(Math.abs(walk([[16, 17], [25.5, 17], [30, 17], [30, 17.2], [30, 9.5], [30, 6]]) - 8.8) < 0.01, "segundo mirante");
});

test("treino: o pad do terraço pousa no telhado da ala oeste sem bater em parede", () => {
  const pad = map.terrain.pads[0], surf = groundAt(map.terrain, pad.x, pad.z, 4.5);
  let x = pad.x, z = pad.z, y = surf, vy = pad.vy, landed = 0;
  for (let i = 0; i < 600 && !landed; i++) {
    vy -= GRAVITY / 60; y += vy / 60; x += pad.vx / 60; z += pad.vz / 60;
    if (i > 3) for (const dy of [0.2, 1, 1.8]) if (solidAt(map.terrain, x, y + dy, z) && !(vy < 0 && groundAt(map.terrain, x, z, y) >= y - 0.05)) assert.fail(`bate em parede em ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`);
    const g = groundAt(map.terrain, x, z, y);
    if (vy < 0 && y <= g + 0.05 && g > surf + 2) landed = g;
  }
  assert.ok(Math.abs(landed - 8.8) < 0.01, `pousou em ${landed}`);
});

test("treino: nada é maior que 18 m (sem paredões) e tudo cabe no raio", () => {
  for (const b of map.terrain.boxes) { assert.ok(Math.max(b.hx, b.hz) * 2 <= 18); assert.ok(Math.hypot(Math.abs(b.x) + b.hx, Math.abs(b.z) + b.hz) <= map.radius + 1, `fora do raio: ${b.x},${b.z}`); }
  for (const o of map.obstacles) assert.ok(Math.hypot(o.x, o.z) + o.r <= map.radius, `obstáculo fora do raio: ${o.x},${o.z}`);
});
