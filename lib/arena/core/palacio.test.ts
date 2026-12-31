import test from "node:test";
import assert from "node:assert/strict";
import { layoutLegacy } from "./maps.ts";
import { lineClear } from "./terrain.ts";
import { NavGrid } from "./nav.ts";

for (const mode of ["duelo", "arena2v2"] as const) {
  const map = layoutLegacy(mode, "santuario");
  const nav = new NavGrid(map.terrain, map.obstacles, map.radius);
  test(`${mode}: palácio com planta sinuosa, spawns livres e pedestais alcançáveis`, () => {
    assert.equal(map.scenery, "palacio");
    assert.ok(map.winding);
    const [a, b] = [map.spawnsA[0], map.spawnsB[0]];
    for (const s of [...map.spawnsA, ...map.spawnsB]) assert.equal(nav.isBlocked(s.x, s.z), false, `spawn em parede: ${s.x},${s.z}`);
    nav.flow([b]);
    assert.ok(Number.isFinite(nav.cost(a.x, a.z)), "spawn A sem caminho até o B");
    for (const p of map.pedestals.filter((q) => q.y === 0)) assert.ok(Number.isFinite(nav.cost(p.x, p.z)), `pedestal sem caminho: ${p.x},${p.z}`);
    assert.ok(nav.cost(a.x, a.z) > Math.hypot(a.x - b.x, a.z - b.z) * 1.25, "caminho quase reto entre os spawns");
  });
  test(`${mode}: ninguém vê o rival do próprio spawn`, () => {
    for (const a of map.spawnsA) for (const b of map.spawnsB) assert.ok(!lineClear(map.terrain, a.x, 1.6, a.z, b.x, 1.6, b.z, map.obstacles), "spawns se enxergam");
  });
}
