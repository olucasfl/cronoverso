import test from "node:test";
import assert from "node:assert/strict";
import { AttackTokens, angDiff, arriveFactor, separation, smoothNoise, turnToward } from "./steer.ts";
import { v } from "./math.ts";

test("ruído suave: repetível, contínuo e diferente por semente", () => {
  assert.equal(smoothNoise(3.3, 5), smoothNoise(3.3, 5));
  let maxStep = 0, prev = smoothNoise(0, 11);
  for (let t = 0.01; t < 20; t += 0.01) { const x = smoothNoise(t, 11); assert.ok(x >= -1 && x <= 1); maxStep = Math.max(maxStep, Math.abs(x - prev)); prev = x; }
  assert.ok(maxStep < 0.08, "sem saltos: " + maxStep);
  assert.notEqual(smoothNoise(7.5, 1), smoothNoise(7.5, 2));
});

test("separação: empurra para longe do vizinho colado e ignora quem está longe", () => {
  const s = separation(0, 0, 0.4, [{ x: 0.5, z: 0, r: 0.4 }]);
  assert.ok(s.x < -0.3 && Math.abs(s.z) < 1e-9, "foge para -x");
  const far = separation(0, 0, 0.4, [{ x: 5, z: 0, r: 0.4 }]);
  assert.equal(far.x, 0); assert.equal(far.z, 0);
  const sandwich = separation(0, 0, 0.4, [{ x: 0.6, z: 0, r: 0.4 }, { x: -0.6, z: 0, r: 0.4 }]);
  assert.ok(Math.hypot(sandwich.x, sandwich.z) < 1e-9, "entre dois iguais se anula");
});

test("separação: no mesmo ponto ainda sai para algum lado (sem NaN)", () => {
  const s = separation(1, 1, 0.4, [{ x: 1, z: 1, r: 0.4 }]);
  assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Math.hypot(s.x, s.z) > 0.5);
});

test("chegada: devagar perto do ponto, nunca zero", () => {
  assert.equal(arriveFactor(10, 4), 1);
  assert.ok(arriveFactor(1, 4) < 0.3 && arriveFactor(0, 4) >= 0.15);
});

test("inércia: meia-volta leva vários quadros e respeita o giro máximo", () => {
  let cur = v(0, 0, 1);
  const want = v(0, 0, -1);
  let frames = 0;
  while (Math.abs(angDiff(Math.atan2(cur.x, cur.z), Math.atan2(want.x, want.z))) > 0.05 && frames < 200) {
    const prev = Math.atan2(cur.x, cur.z);
    cur = turnToward(cur, want, 0.12);
    assert.ok(Math.abs(angDiff(Math.atan2(cur.x, cur.z), prev)) <= 0.121, "no máximo 0,12 rad por quadro");
    frames++;
  }
  assert.ok(frames >= 20 && frames < 60, "frames: " + frames);
});

test("inércia: sem querer andar, freia aos poucos", () => {
  const a = turnToward(v(1, 0, 0), v(0, 0, 0), 0.2);
  assert.ok(a.x > 0.5 && a.x < 1);
});

test("fichas de ataque: só as N mais perto atacam e a ficha é mantida por um tempo", () => {
  const tk = new AttackTokens(2, 1, 2);
  const crowd = [{ id: "a", target: "p", dist: 2 }, { id: "b", target: "p", dist: 3 }, { id: "c", target: "p", dist: 4 }, { id: "d", target: "p", dist: 5 }];
  const got = crowd.map((c) => tk.request(c.id, c.target, c.dist, 0, crowd));
  assert.deepEqual(got, [true, true, false, false]);
  assert.equal(tk.inUse("p", 0.5), 2);
  // dentro do tempo de posse, o mais perto novo não rouba
  const nearer = [...crowd, { id: "e", target: "p", dist: 1 }];
  assert.equal(tk.request("e", "p", 1, 0.5, nearer), false);
  // outro alvo tem fichas próprias
  assert.equal(tk.request("c", "q", 4, 0.5, [{ id: "c", target: "q", dist: 4 }]), true);
});

test("fichas de ataque: rodízio, quem atacou descansa e a vez passa para quem esperava", () => {
  const tk = new AttackTokens(1, 1, 2);
  const crowd = [{ id: "a", target: "p", dist: 1 }, { id: "b", target: "p", dist: 6 }];
  assert.equal(tk.request("a", "p", 1, 0, crowd), true);
  assert.equal(tk.request("b", "p", 6, 0, crowd), false);
  // a posse de "a" acaba em t=1: ele descansa e "b" (mais longe) assume
  assert.equal(tk.request("a", "p", 1, 1.01, crowd), false);
  assert.equal(tk.request("b", "p", 6, 1.01, crowd), true);
  // sem ninguém esperando, quem atacou continua (não descansa à toa)
  const solo = new AttackTokens(1, 1, 2);
  const one = [{ id: "a", target: "p", dist: 1 }];
  assert.equal(solo.request("a", "p", 1, 0, one), true);
  assert.equal(solo.request("a", "p", 1, 1.01, one), true);
});
