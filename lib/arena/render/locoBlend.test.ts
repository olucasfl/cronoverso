import assert from "node:assert/strict";
import { test } from "node:test";
import { alignPhase, dirWeights, LOCO_MEMBERS, memberWeights, speedWeights } from "./locoBlend.ts";

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

test("dirWeights: eixos puros e diagonal meio a meio; sempre soma 1", () => {
  const f = dirWeights(0), l = dirWeights(Math.PI / 2), r = dirWeights(-Math.PI / 2), b = dirWeights(Math.PI);
  assert.ok(f.f > 0.999 && l.l > 0.999 && r.r > 0.999 && b.b > 0.999);
  const d = dirWeights(Math.PI / 4);
  assert.ok(Math.abs(d.f - 0.5) < 1e-9 && Math.abs(d.l - 0.5) < 1e-9 && d.b === 0 && d.r === 0);
  for (let t = -Math.PI; t <= Math.PI; t += 0.1) { const w = dirWeights(t); assert.ok(Math.abs(w.f + w.b + w.l + w.r - 1) < 1e-9); }
});

test("dirWeights é contínuo: um passo pequeno de ângulo nunca dá salto de peso", () => {
  let prev = dirWeights(-Math.PI);
  for (let t = -Math.PI + 0.01; t <= Math.PI; t += 0.01) {
    const w = dirWeights(t);
    for (const k of ["f", "b", "l", "r"] as const) assert.ok(Math.abs(w[k] - prev[k]) < 0.05, `salto em ${k} perto de ${t.toFixed(2)}`);
    prev = w;
  }
});

test("speedWeights e memberWeights: soma 1 em toda velocidade e direção; corrida forte só para frente", () => {
  for (let sp = 0; sp <= 9; sp += 0.3) {
    const s = speedWeights(sp); assert.ok(Math.abs(s.walk + s.run + s.sprint - 1) < 1e-9);
    for (let t = -Math.PI; t <= Math.PI; t += 0.3) {
      const w = memberWeights(dirWeights(t), sp); assert.equal(w.length, LOCO_MEMBERS.length);
      assert.ok(Math.abs(sum(w) - 1) < 1e-9);
      if (Math.abs(t) > Math.PI / 2 + 1e-9) assert.equal(w[8], 0, "sem corrida forte de ré");
    }
  }
  const baixo = speedWeights(1), alto = speedWeights(8);
  assert.ok(baixo.walk > 0.99 && alto.sprint > 0.99);
});

test("alignPhase acha o deslocamento de um clipe igual, girado no tempo", () => {
  const n = 40, K = 3;
  const make = (shift: number) => {
    const q = new Float32Array(n * K * 4);
    for (let f = 0; f < n; f++) for (let b = 0; b < K; b++) {
      const ang = 2 * Math.PI * ((f / n + shift) % 1) * (b + 1);
      q.set([Math.sin(ang / 2), 0, 0, Math.cos(ang / 2)], (f * K + b) * 4);
    }
    return q;
  };
  const a = make(0), b = make(0.25);
  const d = alignPhase(a, n, b, n, K, [0, 1, 2]);
  assert.ok(Math.abs(d - 0.75) < 0.03, `esperava ~0,75 (B está 0,25 adiantado), deu ${d}`);
  assert.ok(alignPhase(a, n, a, n, K, [0, 1, 2]) < 0.03);
});
