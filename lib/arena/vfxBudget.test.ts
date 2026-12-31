import test from "node:test";
import assert from "node:assert/strict";
import { ORCAMENTO, contarParticulas, definirOrcamento, essencial, orcamentoAtual } from "./vfxBudget.ts";

test("vfxBudget: o orçamento cresce com a qualidade", () => {
  assert.ok(ORCAMENTO.performance.particulas < ORCAMENTO.medio.particulas && ORCAMENTO.medio.particulas < ORCAMENTO.alto.particulas);
  assert.ok(ORCAMENTO.performance.rastros < ORCAMENTO.medio.rastros && ORCAMENTO.medio.rastros < ORCAMENTO.alto.rastros);
  assert.equal(ORCAMENTO.alto.particulas, 1);
});

test("vfxBudget: contar partículas é determinístico e respeita a fração", () => {
  definirOrcamento("performance");
  let total = 0;
  for (let i = 0; i < 100; i++) total += contarParticulas(10);
  assert.ok(Math.abs(total - 100 * 10 * 0.35) <= 1, `saíram ${total}`);
  definirOrcamento("performance");
  const a: number[] = []; for (let i = 0; i < 20; i++) a.push(contarParticulas(3));
  definirOrcamento("performance");
  const b: number[] = []; for (let i = 0; i < 20; i++) b.push(contarParticulas(3));
  assert.deepEqual(a, b, "mesma entrada, mesma saída");
});

test("vfxBudget: qualidade alta emite tudo, e nunca sai mais do que o pedido", () => {
  definirOrcamento("alto");
  assert.equal(contarParticulas(37), 37);
  definirOrcamento("medio");
  for (let i = 0; i < 50; i++) assert.ok(contarParticulas(5) <= 5);
  assert.equal(contarParticulas(0), 0);
});

test("vfxBudget: efeito essencial passa inteiro e o orçamento atual segue a última qualidade", () => {
  definirOrcamento("performance");
  assert.equal(essencial(12), 12);
  assert.equal(orcamentoAtual().luzes, 0);
});
