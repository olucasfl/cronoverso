import test from "node:test";
import assert from "node:assert/strict";
import { LOCO, applyLoco, moveAngle, newLoco, stepLoco, type Spec } from "./locomotion.ts";
import type { Combatant } from "../core/kit.ts";

const mk = (o: Partial<Combatant> = {}) => ({ vel: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, moveLock: false, gravityScale: 1, ...o }) as unknown as Combatant;

test("moveAngle: frente 0, lateral ±90°, ré dobra para o mesmo eixo", () => {
  // yaw 0 olha para -z; a esquerda do herói é -x
  assert.ok(Math.abs(moveAngle(0, -5, 0)) < 1e-9, "frente");
  assert.ok(Math.abs(moveAngle(-5, 0, 0) - Math.PI / 2) < 1e-9, "esquerda");
  assert.ok(Math.abs(moveAngle(5, 0, 0) + Math.PI / 2) < 1e-9, "direita");
  assert.ok(Math.abs(moveAngle(0, 5, 0)) < 1e-9, "ré usa o mesmo eixo da frente");
  assert.ok(Math.abs(moveAngle(-3, -3, 0) - Math.PI / 4) < 1e-9, "diagonal frente-esquerda");
});

test("diagonal: o corpo vira para o lado do movimento e as pernas cobrem o resto", () => {
  const st = newLoco(), c = mk({ vel: { x: -5, y: 0, z: -5 } });
  for (let i = 0; i < 60; i++) stepLoco(st, c, 1 / 60);
  assert.ok(Math.abs(st.theta - Math.PI / 4) < 0.02);
  const out = stepLoco(st, c, 1 / 60);
  assert.ok(Math.abs(out.yawOffset - (Math.PI / 4) * LOCO.bodyTurn) < 0.02);
  const spec: Spec = { thighL: [0, -0.7071, 0.7071], upperArmL: [0.2, -0.9, 0.3] };
  applyLoco(spec, st, c);
  const t = spec.thighL as number[];
  assert.ok(t[0] > 0.2, "a perna passou a balançar para o lado");
  assert.ok(Math.abs(Math.hypot(t[0], t[1], t[2]) - 1) < 1e-3, "vetor segue unitário");
});

test("parado ou voando: a camada fica fora", () => {
  const st = newLoco(), c = mk();
  for (let i = 0; i < 30; i++) stepLoco(st, c, 1 / 60);
  assert.equal(st.theta, 0);
  const voo = mk({ vel: { x: -5, y: 0, z: -5 }, gravityScale: 0, grounded: false });
  const spec: Spec = { thighL: [0, -1, 0] };
  applyLoco(spec, st, voo);
  assert.deepEqual(spec.thighL, [0, -1, 0]);
});

test("pulo: impulso, subida, queda e pouso proporcional à velocidade de queda", () => {
  const st = newLoco(), c = mk();
  stepLoco(st, c, 1 / 60);
  c.grounded = false; c.vel.y = 8; stepLoco(st, c, 1 / 60);
  assert.ok(st.airT < LOCO.launch, "no impulso");
  for (let i = 0; i < 20; i++) stepLoco(st, c, 1 / 60);
  c.vel.y = -12; stepLoco(st, c, 1 / 60);
  c.grounded = true; c.vel.y = 0; stepLoco(st, c, 1 / 60);
  assert.ok(st.landT < LOCO.landTime && st.landPower > 0.8, "pouso forte");
  const spec: Spec = { thighL: [0, -1, 0], calfL: [0, -1, 0], thighR: [0, -1, 0], calfR: [0, -1, 0] };
  for (let i = 0; i < 9; i++) stepLoco(st, c, 1 / 60);
  applyLoco(spec, st, c);
  assert.ok((spec.thighL as number[])[2] > 0.4, "joelho dobra no amortecimento");
  assert.ok((spec.lift as number) < 0, "corpo desce");
  for (let i = 0; i < 60; i++) stepLoco(st, c, 1 / 60); // pouso forte (clipe land_hard) dura LOCO.hardLandTime
  assert.equal(st.landT, Infinity, "pouso termina");
});
