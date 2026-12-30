import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS, bloomAtivo, lerQualidade, pixelRatioDe } from "./graficos.ts";

test("lerQualidade: migra o valor antigo e respeita o aparelho", () => {
  assert.equal(lerQualidade("padrao", false), "medio");
  assert.equal(lerQualidade("alto", true), "alto");
  assert.equal(lerQualidade(null, true), "performance");
  assert.equal(lerQualidade("lixo", false), "medio");
});
test("bloom só liga sozinho no Alto; o ajuste do jogador vale em qualquer preset", () => {
  assert.equal(bloomAtivo("performance", null), false);
  assert.equal(bloomAtivo("medio", null), false);
  assert.equal(bloomAtivo("alto", null), true);
  assert.equal(bloomAtivo("medio", true), true);
  assert.equal(bloomAtivo("alto", false), false);
});
test("pixelRatioDe: limitado pelo aparelho e pelo preset", () => {
  assert.equal(pixelRatioDe(2, "medio", null), 1.25);
  assert.equal(pixelRatioDe(2, "performance", null), 1);
  assert.equal(pixelRatioDe(1, "alto", null), 1);
  assert.equal(pixelRatioDe(2, "alto", 0.75), 0.75);
  assert.ok(PRESETS.performance.sombra < PRESETS.alto.sombra);
});
