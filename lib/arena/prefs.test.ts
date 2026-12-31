import test from "node:test";
import assert from "node:assert/strict";
import { CAM_DIST, lerPrefs, PREFS_PADRAO } from "./prefs.ts";

test("prefs: sem nada salvo ou com lixo, vale o padrão", () => {
  assert.deepEqual(lerPrefs(null), PREFS_PADRAO);
  assert.deepEqual(lerPrefs("{x"), PREFS_PADRAO);
  assert.deepEqual(lerPrefs("null"), PREFS_PADRAO);
  assert.deepEqual(lerPrefs(JSON.stringify({ vibracao: "sim", efeitosCamera: 1 })), PREFS_PADRAO);
});
test("prefs: lê cada opção separada e ignora o que não conhece", () => {
  assert.deepEqual(lerPrefs(JSON.stringify({ vibracao: false, extra: true })), { ...PREFS_PADRAO, vibracao: false });
  assert.deepEqual(lerPrefs(JSON.stringify({ efeitosCamera: false })), { ...PREFS_PADRAO, efeitosCamera: false });
});

test("prefs: campo de visão e eixo Y ficam dentro do permitido", () => {
  assert.equal(lerPrefs(JSON.stringify({ campoDeVisao: 99 })).campoDeVisao, 20);
  assert.equal(lerPrefs(JSON.stringify({ campoDeVisao: -99 })).campoDeVisao, -10);
  assert.equal(lerPrefs(JSON.stringify({ campoDeVisao: 7.6 })).campoDeVisao, 8);
  assert.equal(lerPrefs(JSON.stringify({ campoDeVisao: "x" })).campoDeVisao, 0);
  assert.equal(lerPrefs(JSON.stringify({ campoDeVisao: null })).campoDeVisao, 0);
  assert.equal(lerPrefs(JSON.stringify({ invertirY: true })).invertirY, true);
  assert.equal(lerPrefs(JSON.stringify({ invertirY: "sim" })).invertirY, false);
});

test("lerPrefs: opções novas têm padrão e validam o que vem do armazenamento", () => {
  const p = lerPrefs(JSON.stringify({ bloom: false, escalaRes: 3, sensibilidade: 99, convites: "amigos", numerosDano: false }));
  assert.equal(p.bloom, false);
  assert.equal(p.escalaRes, null, "escala fora de 0.75/1/1.25 é ignorada");
  assert.equal(p.sensibilidade, 2.5);
  assert.equal(p.convites, "amigos");
  assert.equal(p.numerosDano, false);
  assert.equal(lerPrefs(null).magnetismo, true);
});

test("prefs: câmera começa a 3 m no ombro direito e só aceita os valores conhecidos", () => {
  assert.equal(PREFS_PADRAO.distanciaCamera, "media");
  assert.equal(PREFS_PADRAO.ombro, "direita");
  assert.equal(CAM_DIST.media, 3);
  const ok = lerPrefs(JSON.stringify({ distanciaCamera: "perto", ombro: "esquerda" }));
  assert.equal(ok.distanciaCamera, "perto"); assert.equal(ok.ombro, "esquerda");
  const ruim = lerPrefs(JSON.stringify({ distanciaCamera: "colada", ombro: "centro" }));
  assert.equal(ruim.distanciaCamera, "media"); assert.equal(ruim.ombro, "direita");
  assert.ok(CAM_DIST.perto < CAM_DIST.media && CAM_DIST.media < CAM_DIST.longe);
});
