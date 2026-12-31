import test from "node:test";
import assert from "node:assert/strict";
import { IDLE_KEEP, PEL_LEAD, circMean, facingFix, facingTarget, flattenOf, headingAt, isGaitClip } from "./clipFacing.ts";

const D = Math.PI / 180;

test("passadas para a frente e para trás: a correção leva pelve e peito à mira", () => {
  // sprint do pacote: pelve -22 graus, peito -38 graus (medidos no esqueleto do herói)
  const m = { pel: -22 * D, chest: -38 * D };
  const fix = facingFix("sprint", m)!;
  assert.ok(Math.abs(m.pel + fix.pel) < 1e-9, "pelve em 0");
  assert.ok(Math.abs(m.chest + fix.pel + fix.chest) < 1e-9, "peito em 0 depois de somar a pelve e o extra");
  for (const n of ["walk", "run", "walk_back", "run_back"]) assert.deepEqual(facingTarget(n, m), { pel: 0, chest: 0 });
});

test("passadas laterais: pelve acompanha o lado do movimento, peito segue a mira", () => {
  const L = facingTarget("strafe_left", { pel: 78 * D, chest: 52 * D })!, R = facingTarget("strafe_right_walk", { pel: -68 * D, chest: -46 * D })!;
  assert.ok(Math.abs(L.pel - PEL_LEAD * Math.PI / 2) < 1e-9 && L.chest === 0);
  assert.ok(Math.abs(R.pel + PEL_LEAD * Math.PI / 2) < 1e-9 && R.chest === 0);
  assert.ok(Math.abs(L.pel) < 0.5, "bem menos que os 78 graus do clipe");
});

test("espera: mantém só uma fração da guarda virada de lado", () => {
  const t = facingTarget("play_idle", { pel: -67 * D, chest: -68 * D })!;
  assert.ok(Math.abs(t.pel - -67 * D * IDLE_KEEP) < 1e-9 && Math.abs(t.chest - -68 * D * IDLE_KEEP) < 1e-9);
});

test("clipes de lobby, pódio, morte e vitória ficam como vieram", () => {
  for (const n of ["lobby_idle", "combat_idle", "victory", "death", "defeat", "ability_acrobatic", "idle"]) assert.equal(facingTarget(n, { pel: 1, chest: 1 }), null, n);
  assert.equal(facingFix("lobby_idle", { pel: 1, chest: 1 }), null);
});

test("pulo, queda, pouso e golpes também ficam de frente para a mira", () => {
  for (const n of ["jump", "fall", "land", "attack_web", "melee_punch", "attack_hammer"]) assert.deepEqual(facingTarget(n, { pel: 0.5, chest: 0.9 }), { pel: 0, chest: 0 }, n);
});

test("isGaitClip", () => { assert.ok(isGaitClip("sprint") && isGaitClip("strafe_left_walk") && !isGaitClip("combat_idle") && !isGaitClip("jump")); });

test("circMean não erra na volta do ângulo", () => {
  assert.ok(Math.abs(circMean([179 * D, -179 * D]) - Math.PI) < 1e-6 || Math.abs(circMean([179 * D, -179 * D]) + Math.PI) < 1e-6);
  assert.ok(Math.abs(circMean([0.1, 0.3]) - 0.2) < 1e-9);
});

test("espera: desfaz a maior parte do giro do ciclo (o Homem de Ferro girava ~85 graus na espera)", () => {
  // heading por quadro oscilando de -15 a -100 graus (média -57), como o combat_idle dele
  const frames = Array.from({ length: 24 }, (_, i) => i * 3);
  const sw = frames.map((_, i) => (-57 + 42 * Math.sin((i / 24) * Math.PI * 2)) * D);
  const m = { pel: -57 * D, chest: -57 * D };
  const hs = { frames, pel: sw, chest: sw };
  let worst = 0;
  for (let f = 0; f < 72; f++) {
    const fx = facingFix("play_idle", m, hs, f)!;
    const h = headingAt(sw, frames, f);
    const after = h + fx.pel; // pelve depois da correção
    worst = Math.max(worst, Math.abs(after - m.pel * IDLE_KEEP));
  }
  assert.ok(worst < 0.15 * 42 * D + 1e-6, `oscilação restante ${(worst / D).toFixed(1)} graus`);
  assert.equal(flattenOf("lobby_idle"), 0);
  assert.equal(flattenOf("attack_web"), 0);
});

test("headingAt: interpola pelo caminho curto e prende nas pontas", () => {
  const v = [170 * D, -170 * D];
  assert.ok(Math.abs(Math.abs(headingAt(v, [0, 10], 5)) - Math.PI) < 1e-6, "passa por 180 e não por 0");
  assert.equal(headingAt([1, 2], [3, 9], 0), 1); assert.equal(headingAt([1, 2], [3, 9], 99), 2);
});

test("clipes da mistura de locomoção (mv_*): frente e trás centrados, laterais só com a pelve na direção do passo", () => {
  const m = { pel: -0.4, chest: -0.6 };
  assert.deepEqual(facingTarget("mv_run_f", m), { pel: 0, chest: 0 });
  assert.deepEqual(facingTarget("mv_walk_b", m), { pel: 0, chest: 0 });
  assert.ok(facingTarget("mv_run_l", m)!.pel > 0 && facingTarget("mv_run_r", m)!.pel < 0);
  assert.equal(facingTarget("mv_run_l", m)!.chest, 0);
  assert.ok(isGaitClip("mv_sprint_f"));
});
