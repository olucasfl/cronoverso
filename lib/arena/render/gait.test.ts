import test from "node:test";
import assert from "node:assert/strict";
import { GAIT, dirWeights, gaitMix, idleWeight, newGait, normalize, rampWeights, speedBlend, stepGait, wrapAngle, type GaitTable } from "./gait.ts";

// valores reais do clips.json: velocidade (m/s) e duração (s)
const T: GaitTable = {
  fwd: [{ name: "walk", speed: 1.669, dur: 1.033 }, { name: "run", speed: 4.377, dur: 0.7 }, { name: "sprint", speed: 5.648, dur: 0.567 }],
  left: [{ name: "strafe_left_walk", speed: 1.732, dur: 1.033 }, { name: "strafe_left", speed: 4.521, dur: 0.667 }],
  right: [{ name: "strafe_right_walk", speed: 1.732, dur: 1.033 }, { name: "strafe_right", speed: 4.544, dur: 0.633 }],
  back: [{ name: "walk_back", speed: 1.212, dur: 1.2 }, { name: "run_back", speed: 3.254, dur: 0.633 }],
};
const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

test("dirWeights: frente, lados e ré, sempre somando 1", () => {
  assert.deepEqual(dirWeights(0), { f: 1, s: 0, b: 0 });
  const l = dirWeights(Math.PI / 2); assert.ok(Math.abs(l.s - 1) < 1e-9 && l.f === 0 && l.b === 0);
  const b = dirWeights(Math.PI); assert.ok(Math.abs(b.b - 1) < 1e-9 && b.s === 0);
  const d = dirWeights(Math.PI / 4); assert.ok(Math.abs(d.f - 0.5) < 1e-9 && Math.abs(d.s - 0.5) < 1e-9);
  for (let a = -Math.PI; a <= Math.PI; a += 0.05) { const w = dirWeights(a); assert.ok(Math.abs(w.f + w.s + w.b - 1) < 1e-9); }
});

test("speedBlend: interpola entre os clipes vizinhos e prende nas pontas", () => {
  assert.deepEqual(speedBlend(T.fwd, 0.5), [{ name: "walk", w: 1 }]);
  assert.deepEqual(speedBlend(T.fwd, 9), [{ name: "sprint", w: 1 }]);
  const m = speedBlend(T.fwd, 3.02); assert.equal(m.length, 2); assert.ok(Math.abs(m[0].w + m[1].w - 1) < 1e-9 && m[0].name === "walk" && m[1].name === "run");
});

test("gaitMix: pesos somam 1 e a passada casa com a velocidade (sem patinar) dentro dos limites", () => {
  for (let th = -Math.PI; th <= Math.PI; th += 0.1) for (const s of [0.6, 2, 4, 6, 7.5, 9]) {
    const g = gaitMix(T, th, s);
    assert.ok(Math.abs(sum(g.weights) - 1) < 1e-9, `soma em th=${th} s=${s}`);
    assert.ok(g.rate > 0);
  }
  // sprint puro a 7,5 m/s: 7,5 / (5,648 * 0,567) ciclos por segundo, no limite de 2x do ritmo natural
  const g = gaitMix(T, 0, 5.648); assert.ok(Math.abs(g.rate - 1 / 0.567) < 1e-6, "no ritmo natural do clipe");
});

test("gaitMix: continuidade; girar o ângulo ou a velocidade um pouco muda pouco os pesos (nada de salto na borda)", () => {
  let worst = 0;
  for (const s of [1, 3, 4.4, 5.6, 7.5]) for (let th = -Math.PI + 0.01; th < Math.PI - 0.01; th += 0.01) {
    if (Math.abs(th) < 0.005) continue; // o lado trocando de esquerdo para direito acontece em 0, onde o peso lateral é 0
    const a = gaitMix(T, th, s).weights, b = gaitMix(T, th + 0.01, s).weights;
    let d = 0; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) d += Math.abs((a[k] ?? 0) - (b[k] ?? 0));
    worst = Math.max(worst, d);
  }
  assert.ok(worst < 0.04, `salto máximo por 0,01 rad: ${worst}`);
  let worstS = 0;
  for (let th = -3; th <= 3; th += 0.25) for (let s = 0.5; s < 9; s += 0.01) {
    const a = gaitMix(T, th, s).weights, b = gaitMix(T, th, s + 0.01).weights;
    let d = 0; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) d += Math.abs((a[k] ?? 0) - (b[k] ?? 0));
    worstS = Math.max(worstS, d);
  }
  assert.ok(worstS < 0.02, `salto máximo por 0,01 m/s: ${worstS}`);
});

test("idleWeight: 1 parado, 0 correndo, monótono", () => {
  assert.equal(idleWeight(0), 1); assert.equal(idleWeight(GAIT.idleFull), 0); assert.equal(idleWeight(8), 0);
  let p = 1; for (let s = 0; s <= 2; s += 0.05) { const w = idleWeight(s); assert.ok(w <= p + 1e-12); p = w; }
});

test("stepGait: o ângulo acompanha o movimento pelo caminho curto e ignora velocidade desprezível", () => {
  const st = newGait();
  for (let i = 0; i < 60; i++) stepGait(st, 0, 7, 1 / 60); // direto para a esquerda
  assert.ok(Math.abs(st.theta - Math.PI / 2) < 0.02);
  const before = st.theta; stepGait(st, 0.01, 0.01, 1 / 60); assert.equal(st.theta, before, "parado: mantém o último ângulo");
  for (let i = 0; i < 90; i++) stepGait(st, -7, 0.001, 1 / 60); // vira para a ré
  assert.ok(Math.abs(Math.abs(st.theta) - Math.PI) < 0.05);
});

test("rampWeights: nunca salta mais que dt/fade por peso e mantém soma 1", () => {
  const cur = new Map<string, number>([["play_idle", 1]]);
  const dt = 1 / 60, fade = GAIT.fade, step = dt / fade;
  let prev = new Map(cur);
  const targets: Record<string, number>[] = [{ sprint: 1 }, { strafe_left: 0.5, strafe_right: 0.5 }, { run_back: 1 }, { play_idle: 1 }, { sprint: 0.3, strafe_left: 0.7 }];
  for (const tg of targets) for (let i = 0; i < 40; i++) {
    rampWeights(cur, tg, dt, fade);
    assert.ok(Math.abs([...cur.values()].reduce((a, b) => a + b, 0) - 1) < 1e-9);
    for (const k of new Set([...cur.keys(), ...prev.keys()])) assert.ok(Math.abs((cur.get(k) ?? 0) - (prev.get(k) ?? 0)) <= step + 1e-9, `salto em ${k}`);
    prev = new Map(cur);
  }
  // ao fim chega no alvo
  for (let i = 0; i < 40; i++) rampWeights(cur, { sprint: 0.3, strafe_left: 0.7 }, dt, fade);
  assert.ok(Math.abs((cur.get("strafe_left") ?? 0) - 0.7) < 1e-6);
});

test("troca de direção rápida (D para A): nenhum peso salta entre quadros consecutivos", () => {
  // simula a velocidade real: aceleração 38, desaceleração 30, 7,5 m/s, mira parada; A/D alternando a cada 0,4 s
  const st = newGait(), cur = new Map<string, number>([["play_idle", 1]]), dt = 1 / 60;
  let lat = 0, worst = 0, prev = new Map(cur);
  for (let i = 0; i < 60 * 6; i++) {
    const want = Math.floor(i / 24) % 2 ? 7.5 : -7.5;
    const d = want - lat; lat += Math.sign(d) * Math.min(Math.abs(d), (Math.sign(want) === Math.sign(lat) || lat === 0 ? 38 : 30) * dt);
    stepGait(st, 0, lat, dt);
    const sp = Math.hypot(0, lat), iw = idleWeight(sp), g = gaitMix(T, st.theta, sp);
    const tg: Record<string, number> = {}; if (iw > 0) tg.play_idle = iw; for (const k in g.weights) tg[k] = g.weights[k] * (1 - iw);
    rampWeights(cur, normalize(tg), dt, GAIT.fade);
    for (const k of new Set([...cur.keys(), ...prev.keys()])) worst = Math.max(worst, Math.abs((cur.get(k) ?? 0) - (prev.get(k) ?? 0)));
    prev = new Map(cur);
  }
  assert.ok(worst <= dt / GAIT.fade + 1e-9, `salto máximo por quadro ${worst}`);
});

test("wrapAngle", () => { assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9 || Math.abs(wrapAngle(3 * Math.PI) + Math.PI) < 1e-9); assert.equal(wrapAngle(0.5), 0.5); });
