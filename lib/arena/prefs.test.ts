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
  assert.deepEqual(lerPrefs(JSON.stringify({ vibracao: false, extra: true })), { vibracao: false, efeitosCamera: true });
  assert.deepEqual(lerPrefs(JSON.stringify({ efeitosCamera: false })), { vibracao: true, efeitosCamera: false });
});
