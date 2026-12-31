import assert from "node:assert/strict";
import { test } from "node:test";
import { canSpend, cutRecharge, fillCharges, iconCooldown, newCharges, refundCharge, spendCharge, stepCharges } from "./charges.ts";

const run = (p: ReturnType<typeof newCharges>, s: number, rate = 1) => { for (let i = 0; i < Math.round(s * 60); i++) stepCharges(p, 1 / 60, rate); };

test("começa cheio, gasta até zerar e não passa de zero", () => {
  const p = newCharges(3, 4);
  assert.equal(p.n, 3);
  for (let i = 0; i < 3; i++) assert.ok(spendCharge(p, 0));
  assert.equal(p.n, 0);
  assert.equal(spendCharge(p, 0), false);
  assert.equal(p.n, 0);
});

test("a recarga só começa no primeiro gasto e cada carga volta em `regen` s, uma de cada vez", () => {
  const p = newCharges(2, 4);
  run(p, 10); assert.equal(p.t, 0, "cheio não corre relógio");
  spendCharge(p, 0); spendCharge(p, 0);
  run(p, 3.9); assert.equal(p.n, 0);
  run(p, 0.2); assert.equal(p.n, 1, "primeira carga aos 4 s");
  run(p, 3.9); assert.equal(p.n, 1);
  run(p, 0.2); assert.equal(p.n, 2, "segunda aos 8 s");
  run(p, 5); assert.equal(p.n, 2); assert.equal(p.t, 0);
});

test("intervalo entre usos seguidos", () => {
  const p = newCharges(5, 3, 0.25);
  assert.ok(spendCharge(p, 1));
  assert.equal(canSpend(p, 1.1), false);
  assert.equal(spendCharge(p, 1.1), false);
  assert.equal(p.n, 4, "o pedido recusado não gasta carga");
  assert.ok(spendCharge(p, 1.26));
  assert.ok(Math.abs(iconCooldown(p, 1.3) - 0.21) < 1e-9, "com carga sobrando o ícone mostra a espera entre usos");
});

test("sem cargas o ícone mostra o tempo até a próxima; `rate` acelera; cutRecharge e refundCharge", () => {
  const p = newCharges(1, 6);
  spendCharge(p, 0);
  assert.ok(Math.abs(iconCooldown(p, 0) - 6) < 1e-9);
  run(p, 2, 2); assert.ok(Math.abs(p.t - 2) < 0.05, "rate 2: em 2 s corre 4 s");
  cutRecharge(p, 1.5); assert.ok(Math.abs(p.t - 0.5) < 0.05);
  refundCharge(p); assert.equal(p.n, 1); assert.equal(p.t, 0);
  refundCharge(p, 5); assert.equal(p.n, 1, "nunca passa do máximo");
});

test("sobrevive ao JSON (é assim que a rede replica o kit)", () => {
  const p = newCharges(4, 5, 0.3); spendCharge(p, 2); run(p, 1.5);
  const q = JSON.parse(JSON.stringify(p));
  run(p, 3.6); run(q, 3.6);
  assert.deepEqual(q, p);
});

test("cutRecharge: corte maior que a espera devolve a carga e o resto abate a seguinte (não zera e recomeça do total)", () => {
  const p = newCharges(3, 6, 0, 0); // vazio, próxima em 6 s
  p.t = 2; cutRecharge(p, 5); // 2 s para a primeira + 3 s da segunda
  assert.equal(p.n, 1); assert.ok(Math.abs(p.t - 3) < 1e-9, `t=${p.t}`); // 2 s pagam a primeira, 3 s abatem a segunda
  cutRecharge(p, 100); assert.equal(p.n, 3); assert.equal(p.t, 0);
  const q = newCharges(2, 6, 0, 1); q.t = 4; cutRecharge(q, 4); assert.equal(q.n, 2, "corte exato também devolve");
  const r = newCharges(2, 6); cutRecharge(r, 3); assert.equal(r.n, 2); // cheio: nada a cortar
});

test("fillCharges enche tudo e libera o intervalo", () => {
  const p = newCharges(2, 6, 0.4, 0); p.nextAt = 99; fillCharges(p);
  assert.equal(p.n, 2); assert.equal(p.t, 0); assert.ok(canSpend(p, 0));
});
