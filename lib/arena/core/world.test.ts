import test from "node:test";
import assert from "node:assert/strict";
import { ULT_CHARGE } from "./constants.ts";
import { SimWorld, makeCombatant } from "./world.ts";
import { v } from "./math.ts";
import { emptyInput } from "./kit.ts";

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

test("carga da Ultimate: passiva por segundo, por ponto de dano e por abate (tabela ULT_CHARGE)", () => {
  const w = new SimWorld(1);
  const a = w.add(makeCombatant("a", "armadura", "a", 250, v(0, 0, 0), "player"));
  const foe = w.add(makeCombatant("f", "bastiao", "b", 375, v(0, 0, -5), "bot"));
  for (let i = 0; i < 60 * 10; i++) w.step();
  assert.ok(Math.abs(a.ult - 10 * ULT_CHARGE.perSecond) < 1e-6, `passiva em 10 s: ${a.ult}`);
  a.ult = 0;
  w.damage(foe, 100, a, { tag: "t" });
  assert.ok(Math.abs(a.ult - 100 * ULT_CHARGE.perDamage) < 1e-6);
  a.ult = 0; foe.hp = 10;
  w.damage(foe, 10, a, { tag: "t" });
  assert.equal(foe.alive, false);
  assert.ok(Math.abs(a.ult - (10 * ULT_CHARGE.perDamage + ULT_CHARGE.kill)) < 1e-6);
});

test("carga da Ultimate: bonecos e inimigos da Horda não carregam barra", () => {
  const w = new SimWorld(1);
  const dummy = w.add(makeCombatant("d", "dummy", "b", 100, v(0, 0, -3)));
  for (let i = 0; i < 60; i++) w.step();
  assert.equal(dummy.ult, 0);
});

test("colisão entre personagens: dois corpos nunca ficam a menos de 0,84 m", () => {
  const w = new SimWorld(1);
  const a = w.add(makeCombatant("a", "armadura", "a", 250, v(0, 0, 0), "bot"));
  const b = w.add(makeCombatant("b", "bastiao", "b", 375, v(0.1, 0, 0), "bot"));
  for (let i = 0; i < 30; i++) w.step();
  assert.ok(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) >= 0.84 - 1e-6);
  // quem anda para cima do outro é desviado, nunca atravessa o corpo
  const c = w.add(makeCombatant("c", "tecelao", "a", 235, v(0, 0, 6), "bot"));
  const d = w.add(makeCombatant("d", "estrondo", "b", 325, v(0, 0, 4), "bot"));
  let minD = 99;
  for (let i = 0; i < 120; i++) {
    w.setInput("c", { ...emptyInput(), move: { x: 0, z: -1 } }); w.step();
    minD = Math.min(minD, Math.hypot(c.pos.x - d.pos.x, c.pos.z - d.pos.z));
  }
  assert.ok(minD >= 0.84 - 1e-6, `menor distância ${minD}`);
});

test("colisão: boneco de treino não se move e bloqueia", () => {
  const w = new SimWorld(1);
  const me = w.add(makeCombatant("me", "bastiao", "a", 375, v(0, 0, 0), "bot"));
  const dummy = w.add(makeCombatant("d", "dummy", "b", 500, v(0, 0, -0.5)));
  w.step();
  assert.equal(dummy.pos.z, -0.5);
  assert.ok(Math.hypot(me.pos.x, me.pos.z - dummy.pos.z) >= 0.84 - 1e-6);
});

test("colisão: quem está em investida empurra o inimigo do caminho", () => {
  const w = new SimWorld(1);
  const me = w.add(makeCombatant("me", "bastiao", "a", 375, v(0, 0, 0), "bot"));
  const e = w.add(makeCombatant("e", "armadura", "b", 250, v(0, 0, -6), "bot"));
  me.moveLock = true;
  for (let i = 0; i < 25; i++) { me.vel = v(0, 0, -24); w.step(); }
  assert.ok(e.pos.z < -6.3, `empurrado: ${e.pos.z}`);
  assert.ok(me.pos.z < -6, "seguiu em frente");
});

test("rayEnd para o tiro instantâneo na parede e deixa passar no vazio", () => {
  const w = new SimWorld();
  w.terrain = { boxes: [{ x: 5, z: 0, hx: 0.5, hz: 4, y0: 0, top: 3 }], ramps: [], pads: [] };
  const hit = w.rayEnd({ x: 0, y: 1.4, z: 0 }, { x: 20, y: 1.4, z: 0 });
  assert.equal(hit.blocked, true);
  assert.ok(hit.end.x > 4 && hit.end.x < 4.6, `parou em ${hit.end.x}`);
  const over = w.rayEnd({ x: 0, y: 4, z: 0 }, { x: 20, y: 4, z: 0 });
  assert.equal(over.blocked, false);
});

test("movimento: o vetor de entrada nunca passa de comprimento 1 (diagonal, entrada gigante ou NaN)", () => {
  const corre = (move: { x: number; z: number }) => {
    const w = new SimWorld(); const a = w.add(makeCombatant("a", "armadura", "a", 100, v(0, 0, 0), "player"));
    for (let i = 0; i < 120; i++) { w.setInput("a", { ...emptyInput(), move }); w.step(); }
    return Math.hypot(a.pos.x, a.pos.z);
  };
  const normal = corre({ x: 0, z: -1 });
  // a mira padrão olha para -Z: a diagonal frente-lado é um pouco mais lenta que a frente (elipse de dirSpeed), nunca mais rápida
  const diag = corre({ x: 1, z: -1 });
  assert.ok(diag <= normal + 0.01, "a diagonal sem normalizar não é mais rápida");
  assert.ok(diag >= normal * 0.9, "e também não perde mais que a elipse de direção prevê");
  assert.ok(Math.abs(corre({ x: 0, z: -500 }) - normal) < 0.5, "entrada gigante vale como 1");
  assert.equal(corre({ x: NaN, z: Infinity }) < 1, true, "entrada inválida não move nem gera NaN");
  assert.ok(Number.isFinite(corre({ x: NaN, z: NaN })));
});
