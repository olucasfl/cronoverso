import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PREFS, loadPrefs, savePrefs } from "./storage.ts";
import { STORAGE_KEY } from "./core/constants.ts";
import { HORDE_KEY, loadRecord, nextRecord, saveRecord } from "./records.ts";

const g = globalThis as unknown as { localStorage?: unknown };
function comArmazenamento(valor: string | null, fn: () => void) {
  const antes = g.localStorage; const dados = new Map<string, string>(); if (valor !== null) dados.set(STORAGE_KEY, valor);
  g.localStorage = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => { dados.set(k, v); }, removeItem: (k: string) => { dados.delete(k); } };
  try { fn(); } finally { g.localStorage = antes; }
}

test("preferências: texto quebrado, nulo ou valores inválidos voltam ao padrão sem lançar erro", () => {
  for (const ruim of ["{x", "null", "42", "[]", '"texto"', JSON.stringify({ hero: "hulk", mode: "voar", difficulty: 9 })]) comArmazenamento(ruim, () => assert.deepEqual(loadPrefs(), DEFAULT_PREFS, ruim));
  comArmazenamento(null, () => assert.deepEqual(loadPrefs(), DEFAULT_PREFS));
});

test("preferências: o que é válido se mantém e o que falta usa o padrão", () => {
  comArmazenamento(JSON.stringify({ hero: "estrondo", mode: "horda" }), () => assert.deepEqual(loadPrefs(), { hero: "estrondo", mode: "horda", difficulty: "medio" }));
  comArmazenamento(null, () => { savePrefs({ hero: "tecelao", mode: "caos", difficulty: "dificil" }); assert.deepEqual(loadPrefs(), { hero: "tecelao", mode: "caos", difficulty: "dificil" }); });
});

test("preferências: armazenamento indisponível (modo privado) não derruba nada", () => {
  const antes = g.localStorage;
  g.localStorage = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("cheio"); } };
  try { assert.deepEqual(loadPrefs(), DEFAULT_PREFS); assert.doesNotThrow(() => savePrefs(DEFAULT_PREFS)); } finally { g.localStorage = antes; }
});

test("recorde da Horda: dado quebrado ou absurdo vira zero e nunca negativo ou fracionado", () => {
  const lê = (raw: string | null) => loadRecord({ getItem: () => raw });
  assert.deepEqual(lê(null), { bestWave: 0, bestKills: 0 });
  assert.deepEqual(lê("{x"), { bestWave: 0, bestKills: 0 });
  assert.deepEqual(lê("null"), { bestWave: 0, bestKills: 0 });
  assert.deepEqual(lê(JSON.stringify({ bestWave: -5, bestKills: "abc" })), { bestWave: 0, bestKills: 0 });
  assert.deepEqual(lê(JSON.stringify({ bestWave: 7.9, bestKills: 120 })), { bestWave: 7, bestKills: 120 });
  assert.deepEqual(loadRecord({ getItem: () => { throw new Error("bloqueado"); } }), { bestWave: 0, bestKills: 0 });
});

test("recorde da Horda: só sobe, e avisa o que foi batido", () => {
  const r = nextRecord({ bestWave: 5, bestKills: 40 }, 4, 50);
  assert.deepEqual(r, { record: { bestWave: 5, bestKills: 50 }, newWave: false, newKills: true });
  assert.deepEqual(nextRecord({ bestWave: 0, bestKills: 0 }, 1, 0).record, { bestWave: 1, bestKills: 0 });
  let gravado = ""; saveRecord({ bestWave: 3, bestKills: 9 }, { setItem: (k, v) => { assert.equal(k, HORDE_KEY); gravado = v; } });
  assert.deepEqual(JSON.parse(gravado), { bestWave: 3, bestKills: 9 });
  assert.doesNotThrow(() => saveRecord({ bestWave: 1, bestKills: 1 }, { setItem: () => { throw new Error("cheio"); } }));
});
