import test from "node:test";
import assert from "node:assert/strict";
import { SimWorld, makeCombatant } from "./world.ts";
import { v } from "./math.ts";

test("dano reduz vida, carrega ultimate de quem bate e mata no zero", () => {
  const w = new SimWorld();
  const a = w.add(makeCombatant("a", "armadura", "a", 100, v(0, 0, 0), "player"));
  const b = w.add(makeCombatant("b", "dummy", "b", 50, v(0, 0, -3)));
  assert.equal(w.damage(b, 30, a, { tag: "t" }), 30);
  assert.equal(b.hp, 20);
  assert.ok(a.ult > 0);
  w.damage(b, 99, a);
  assert.equal(b.alive, false);
});

test("status expira com o tempo e dmgReduce corta o dano", () => {
  const w = new SimWorld();
  const a = w.add(makeCombatant("a", "armadura", "a", 100));
  const b = w.add(makeCombatant("b", "dummy", "b", 100, v(0, 0, -3)));
  w.applyStatus(b, "dmgReduce", 1, 0.5);
  assert.equal(w.damage(b, 40, a), 20);
  for (let i = 0; i < 70; i++) w.step();
  assert.equal(w.hasStatus(b, "dmgReduce"), false);
});

test("projétil acerta uma vez e consulta de círculo/cone/cápsula acha o alvo", () => {
  const w = new SimWorld();
  const a = w.add(makeCombatant("a", "armadura", "a", 100));
  const b = w.add(makeCombatant("b", "dummy", "b", 100, v(0, 0, -6)));
  assert.equal(w.inCircle(a, v(0, 0, -6), 1).length, 1);
  assert.equal(w.inCone(a, a.pos, v(0, 0, -1), 10, 0.3).length, 1);
  assert.equal(w.inCone(a, a.pos, v(0, 0, 1), 10, 0.3).length, 0);
  assert.equal(w.inCapsule(a, v(0, 1, 0), v(0, 1, -10), 0.3).length, 1);
  let hits = 0;
  w.spawnProjectile({ owner: a, tag: "p", pos: v(0, 1, -1), vel: v(0, 0, -20), radius: 0.2, life: 2, onHit: (t, _p, ww) => { hits++; ww.damage(t, 10, a); return false; } });
  for (let i = 0; i < 60; i++) w.step();
  assert.equal(hits, 1);
  assert.equal(b.hp, 90);
});

test("schedule dispara depois do atraso e gravidade leva ao chão", () => {
  const w = new SimWorld();
  const a = w.add(makeCombatant("a", "armadura", "a", 100, v(0, 5, 0)));
  let fired = 0;
  w.schedule(0.5, () => { fired++; });
  for (let i = 0; i < 20; i++) w.step();
  assert.equal(fired, 0);
  for (let i = 0; i < 20; i++) w.step();
  assert.equal(fired, 1);
  for (let i = 0; i < 90; i++) w.step();
  assert.equal(a.pos.y, 0);
  assert.equal(a.grounded, true);
});

test("estatísticas: dano, bloqueado, abates e mortes; pilar empurra o corpo", () => {
  const w = new SimWorld();
  const a = w.add(makeCombatant("a", "armadura", "a", 100));
  const b = w.add(makeCombatant("b", "dummy", "b", 40, v(0, 0, -3)));
  w.applyStatus(b, "dmgReduce", 5, 0.5);
  w.damage(b, 30, a);
  assert.equal(w.stat(b).blocked, 15);
  w.damage(b, 100, a);
  assert.equal(w.stat(a).kills, 1);
  assert.equal(w.stat(b).deaths, 1);
  const c = w.add(makeCombatant("c", "armadura", "a", 100, v(0, 0, 5)));
  w.obstacles.push({ x: 0, z: 5.5, r: 1 });
  w.step();
  assert.ok(Math.hypot(c.pos.x, c.pos.z - 5.5) >= 1 + c.radius - 1e-6);
});

test("carga da Ultimate: +1,2%/s, +0,35 por ponto de dano, +15 por abate", () => {
  const w = new SimWorld(1);
  const a = w.add(makeCombatant("a", "armadura", "a", 250, v(0, 0, 0), "player"));
  const foe = w.add(makeCombatant("f", "bastiao", "b", 375, v(0, 0, -5), "bot"));
  for (let i = 0; i < 60 * 10; i++) w.step();
  assert.ok(Math.abs(a.ult - 12) < 1e-6, `passiva em 10 s: ${a.ult}`);
  a.ult = 0;
  w.damage(foe, 100, a, { tag: "t" });
  assert.ok(Math.abs(a.ult - 35) < 1e-6);
  a.ult = 0; foe.hp = 10;
  w.damage(foe, 10, a, { tag: "t" });
  assert.equal(foe.alive, false);
  assert.ok(Math.abs(a.ult - (10 * 0.35 + 15)) < 1e-6);
});

test("carga da Ultimate: bonecos e inimigos da Horda não carregam barra", () => {
  const w = new SimWorld(1);
  const dummy = w.add(makeCombatant("d", "dummy", "b", 100, v(0, 0, -3)));
  for (let i = 0; i < 60; i++) w.step();
  assert.equal(dummy.ult, 0);
});
