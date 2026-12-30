import test from "node:test";
import assert from "node:assert/strict";
import { escalar, lerLayout, limitar, manterNaTela, mover, varsCss, LIMITES } from "./toqueLayout.ts";

test("layout: ajuste inválido volta ao padrão e valores extremos são encostados no limite", () => {
  assert.deepEqual(limitar(undefined), { dx: 0, dy: 0, s: 1 });
  assert.deepEqual(limitar({ dx: NaN, dy: Infinity, s: -3 }), { dx: 0, dy: 0, s: LIMITES.escalaMin });
  assert.deepEqual(limitar({ dx: 9, dy: -9, s: 9 }), { dx: LIMITES.desloc, dy: -LIMITES.desloc, s: LIMITES.escalaMax });
});

test("layout: lê o que está salvo sem nunca lançar erro", () => {
  assert.deepEqual(lerLayout(null), {});
  assert.deepEqual(lerLayout("{quebrado"), {});
  assert.deepEqual(lerLayout("[1,2]"), {});
  assert.deepEqual(lerLayout("42"), {});
  const l = lerLayout(JSON.stringify({ fire: { dx: 0.1, dy: -0.05, s: 1.2 }, naoExiste: { dx: 1 }, jump: "x", Q: { dx: "a", s: 99 } }));
  assert.deepEqual(l.fire, { dx: 0.1, dy: -0.05, s: 1.2 });
  assert.equal("naoExiste" in l, false);
  assert.equal("jump" in l, false);
  assert.deepEqual(l.Q, { dx: 0, dy: 0, s: LIMITES.escalaMax });
});

test("layout: arrastar converte pixels em fração da tela e respeita o limite", () => {
  const a = mover(undefined, 100, -50, 1000, 500);
  assert.deepEqual(a, { dx: 0.1, dy: -0.1, s: 1 });
  assert.equal(mover(a, 1e9, 0, 1000, 500).dx, LIMITES.desloc);
  assert.doesNotThrow(() => mover(a, 10, 10, 0, 0));
});

test("layout: tamanho muda em passos e para nos extremos", () => {
  assert.equal(escalar(undefined, 1).s, 1.1);
  assert.equal(escalar(undefined, -2).s, 0.8);
  assert.equal(escalar({ dx: 0, dy: 0, s: LIMITES.escalaMax }, 5).s, LIMITES.escalaMax);
  assert.equal(escalar({ dx: 0, dy: 0, s: LIMITES.escalaMin }, -5).s, LIMITES.escalaMin);
});

test("layout: botão solto fora da tela volta para dentro", () => {
  const dentro = manterNaTela({ dx: 0, dy: 0, s: 1 }, { left: 100, top: 100, right: 200, bottom: 200 }, 800, 400);
  assert.deepEqual(dentro, { dx: 0, dy: 0, s: 1 });
  const fora = manterNaTela({ dx: 0, dy: 0, s: 1 }, { left: 760, top: -30, right: 860, bottom: 70 }, 800, 400, 8);
  assert.equal(Math.round(fora.dx * 800), -68);
  assert.equal(Math.round(fora.dy * 400), 38);
});

test("layout: variáveis CSS saem sempre válidas", () => {
  assert.deepEqual(varsCss(undefined), { "--dx": "0", "--dy": "0", "--s": "1" });
  assert.equal(varsCss({ dx: NaN, dy: 0.2, s: 1.3 })["--dx"], "0");
});
