import { test } from "node:test";
import assert from "node:assert/strict";
import { assistAim } from "./touch.ts";

const eye = { x: 0, y: 1.5, z: 0 };

test("mira assistida: sem inimigo no cone não mexe", () => {
  const r = assistAim(0, 0, eye, [{ x: 20, y: 1.5, z: 0 }], 1, 0.2, 30);
  assert.equal(r.yaw, 0); assert.equal(r.onTarget, false);
});
test("mira assistida: puxa para o inimigo à frente e marca alvo na mira", () => {
  // yaw 0 olha para -z; inimigo um pouco à esquerda do centro
  const r = assistAim(0, 0, eye, [{ x: -1, y: 1.5, z: -20 }], 1, 0.2, 30);
  assert.ok(r.yaw > 0 && r.yaw < 0.06);
  assert.equal(r.onTarget, true);
});
test("mira assistida: escolhe o mais próximo do centro e respeita o alcance", () => {
  const r = assistAim(0, 0, eye, [{ x: -5, y: 1.5, z: -20 }, { x: -0.5, y: 1.5, z: -20 }, { x: 0, y: 1.5, z: -90 }], 1, 0.4, 30);
  assert.ok(Math.abs(r.yaw - 0.025) < 0.01);
});
test("mira assistida: força 0 só detecta, não puxa", () => {
  const r = assistAim(0, 0, eye, [{ x: -1, y: 1.5, z: -20 }], 0, 0.2, 30);
  assert.equal(r.yaw, 0); assert.equal(r.onTarget, true);
});
