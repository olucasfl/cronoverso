import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS, bloomAtivo, criarEscalador, lerQualidade, pixelRatioDe } from "./graficos.ts";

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

test("presets: resolução máxima 1.0 / 1.25 / 1.5 e sombra a 15, 20 e 30 Hz (60/N quadros)", () => {
  assert.deepEqual([PRESETS.performance.escala, PRESETS.medio.escala, PRESETS.alto.escala], [1, 1.25, 1.5]);
  assert.deepEqual([PRESETS.performance.sombraACada, PRESETS.medio.sombraACada, PRESETS.alto.sombraACada], [4, 3, 2]);
  assert.deepEqual([PRESETS.performance.sombra, PRESETS.medio.sombra, PRESETS.alto.sombra], [512, 1024, 1024]);
  assert.ok(Object.values(PRESETS).every((p) => p.escala <= 1.5), "nunca 2x ou 3x");
});

test("escalador: abaixo de 55 FPS por 1,5 s cai 10% por vez até 0,75; com 60 FPS estáveis volta até 1", () => {
  const e = criarEscalador();
  const feed = (dt: number, s: number) => { let ult: number | null = null; for (let t = 0; t < s; t += dt) { const r = e.quadro(dt); if (r !== null) ult = r; } return ult; };
  assert.equal(feed(1 / 60, 5), null, "60 FPS não mexe");
  const a = feed(1 / 40, 2.2); // 40 FPS
  assert.equal(a, 0.9);
  feed(1 / 40, 20);
  assert.equal(e.escala, 0.75, "nunca passa do piso");
  feed(1 / 60, 30);
  assert.equal(e.escala, 1, "recupera até o teto");
});

test("escalador: um engasgo isolado (carregamento, aba oculta) não derruba a resolução", () => {
  const e = criarEscalador();
  for (let k = 0; k < 400; k++) e.quadro(k % 100 === 50 ? 0.6 : 1 / 60);
  assert.equal(e.escala, 1);
});

test("escalador: oscilar entre 55 e 58 FPS não faz a escala ficar subindo e descendo", () => {
  const e = criarEscalador();
  for (let k = 0; k < 2000; k++) e.quadro(1 / 56.5);
  assert.equal(e.escala, 1);
});
