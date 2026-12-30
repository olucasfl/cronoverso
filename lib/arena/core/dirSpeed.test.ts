import assert from "node:assert/strict";
import { test } from "node:test";
import { DIR_SPEED, dirSpeedFactor } from "./dirSpeed.ts";

test("frente, lado e ré usam os fatores da tabela", () => {
  // mira para -Z (frente = (0,-1))
  assert.ok(Math.abs(dirSpeedFactor(0, -1, 0, -1) - DIR_SPEED.forward) < 1e-9);
  assert.ok(Math.abs(dirSpeedFactor(1, 0, 0, -1) - DIR_SPEED.strafe) < 1e-9);
  assert.ok(Math.abs(dirSpeedFactor(-1, 0, 0, -1) - DIR_SPEED.strafe) < 1e-9);
  assert.ok(Math.abs(dirSpeedFactor(0, 1, 0, -1) - DIR_SPEED.back) < 1e-9);
});

test("nenhuma direção passa de 1 e a diagonal não ganha bônus", () => {
  for (let a = 0; a < 360; a += 5) {
    const r = (a * Math.PI) / 180, k = dirSpeedFactor(Math.sin(r), -Math.cos(r), 0, -1);
    assert.ok(k <= 1 + 1e-9 && k >= DIR_SPEED.back - 1e-9, `fator ${k} em ${a}°`);
  }
  const d = dirSpeedFactor(Math.SQRT1_2, -Math.SQRT1_2, 0, -1);
  assert.ok(d < DIR_SPEED.forward && d > DIR_SPEED.strafe, "frente-diagonal fica entre frente e lado");
});

test("é contínuo e funciona com qualquer mira; sem mira ou sem entrada vale 1", () => {
  let prev = dirSpeedFactor(0, -1, 0, -1);
  for (let a = 1; a <= 360; a++) { const r = (a * Math.PI) / 180, k = dirSpeedFactor(Math.sin(r), -Math.cos(r), 0, -1); assert.ok(Math.abs(k - prev) < 0.01); prev = k; }
  assert.ok(Math.abs(dirSpeedFactor(3, 0, 5, 0) - DIR_SPEED.forward) < 1e-9, "mira para +X, andando para +X");
  assert.equal(dirSpeedFactor(0, 0, 0, -1), 1);
  assert.equal(dirSpeedFactor(1, 0, 0, 0), 1);
});
