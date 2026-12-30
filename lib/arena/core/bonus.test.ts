import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBody, bodyOf } from "../online/net/protocol.ts";
import { v } from "./math.ts";
import { SimWorld, makeCombatant } from "./world.ts";

const mk = () => {
  const w = new SimWorld();
  const a = w.add(makeCombatant("a", "armadura", "a", 100, v(0, 0, 0), "player"));
  const b = w.add(makeCombatant("b", "dummy", "b", 500, v(0, 0, -3)));
  return { w, a, b };
};
const tick = (w: SimWorld, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) w.step(); };

test("a vida bônus absorve o dano antes da vida de verdade", () => {
  const { w, a, b } = mk();
  const hp0 = a.hp;
  w.giveBonus(a, 60);
  assert.equal(w.bonusOf(a), 60);
  w.damage(a, 40, b); assert.equal(a.hp, hp0); assert.equal(w.bonusOf(a), 20);
  w.damage(a, 50, b); assert.equal(a.hp, hp0 - 30); assert.equal(w.bonusOf(a), 0);
});

test("o dano que `pierce` atravessa ignora a vida bônus", () => {
  const { w, a, b } = mk();
  w.giveBonus(a, 60); const hp0 = a.hp;
  w.damage(a, 25, b, { pierce: true });
  assert.equal(a.hp, hp0 - 25); assert.equal(w.bonusOf(a), 60);
});

test("soma até o teto e nunca passa dele", () => {
  const { w, a } = mk();
  w.giveBonus(a, 100, { cap: 120 }); w.giveBonus(a, 100, { cap: 120 });
  assert.equal(w.bonusOf(a), 120);
});

test("decaimento por segundo e expiração por tempo", () => {
  const { w, a } = mk();
  w.giveBonus(a, 100, { seconds: 10, decay: 20 });
  tick(w, 2); assert.ok(Math.abs(w.bonusOf(a) - 60) < 0.5, `esperava ~60, deu ${w.bonusOf(a)}`);
  tick(w, 3.2); assert.equal(w.bonusOf(a), 0, "zerou pelo decaimento");
  w.giveBonus(a, 50, { seconds: 1.5 });
  tick(w, 1); assert.equal(w.bonusOf(a), 50, "sem decay vale inteira até expirar");
  tick(w, 1); assert.equal(w.bonusOf(a), 0);
});

test("a rede leva o valor e o decaimento para a réplica", () => {
  const { w, a } = mk();
  w.giveBonus(a, 80, { seconds: 6, decay: 10 });
  const r = makeCombatant("a", "armadura", "a", 100, v(0, 0, 0), "player");
  applyBody(r, JSON.parse(JSON.stringify(bodyOf(a, w.time))), w.time);
  assert.ok(Math.abs(r.status.tempHp.value - 80) < 0.01);
  assert.equal(r.status.tempHp.decay, 10);
});

test("morto não recebe bônus", () => {
  const { w, a } = mk();
  a.alive = false; w.giveBonus(a, 50); assert.equal(w.bonusOf(a), 0);
});
