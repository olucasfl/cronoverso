import test from "node:test";
import assert from "node:assert/strict";
import { lerPrefs, PREFS_PADRAO } from "./prefs.ts";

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
