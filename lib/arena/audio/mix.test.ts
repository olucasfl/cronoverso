import test from "node:test";
import assert from "node:assert/strict";
import { Ducker, TIER_GAIN, VoiceLimiter, variar, lowpassFreq, footContacts, crossed, parsePrefs, loadPrefs, savePrefs, PREFS_DEFAULT, ganhoCanal, prefsPadrao } from "./mix.ts";

test("limite de vozes: 3 tiros e 4 passos, a mais antiga sai primeiro", () => {
  const v = new VoiceLimiter();
  assert.deepEqual([1, 2, 3].map((i) => v.acquire("shot", i)), [[], [], []]);
  assert.deepEqual(v.acquire("shot", 4), [1]);
  assert.equal(v.count("shot"), 3);
  for (let i = 10; i < 14; i++) assert.deepEqual(v.acquire("step", i), []);
  assert.deepEqual(v.acquire("step", 14), [10]);
  v.release("shot", 3); assert.equal(v.count("shot"), 2);
  assert.deepEqual(v.acquire("shot", 5), []);
});

test("prioridade: P1 100 %, P2 75 %, P3 abaixo de 50 %; P1 abaixa os de baixo por um instante", () => {
  assert.equal(TIER_GAIN[1], 1); assert.equal(TIER_GAIN[2], 0.75);
  assert.ok(TIER_GAIN[3] >= 0.35 && TIER_GAIN[3] <= 0.5);
  const d = new Ducker();
  assert.equal(d.gain(3, 0), TIER_GAIN[3]);
  d.trigger(1);
  assert.ok(d.gain(3, 1.1) < TIER_GAIN[3]); assert.ok(d.gain(2, 1.1) < TIER_GAIN[2]); assert.equal(d.gain(1, 1.1), 1);
  assert.equal(d.gain(3, 2), TIER_GAIN[3]);
});

test("variação: taxa em 0,94–1,06 e volume em ±8 %", () => {
  for (const [a, b] of [[0, 0], [0.999, 0.999], [0.5, 0.5]]) {
    const r = variar(a, b, 1);
    assert.ok(r.rate >= 0.94 && r.rate <= 1.06 && r.vol >= 0.92 && r.vol <= 1.08);
  }
  assert.ok(Math.abs(variar(0.5, 0.5).rate - 1) < 1e-9);
});

test("low-pass: aberto com vida ≥ 25 %, fecha abaixo e é monótono", () => {
  assert.equal(lowpassFreq(1), 22000); assert.equal(lowpassFreq(0.25), 22000);
  assert.ok(lowpassFreq(0.2) < 22000); assert.ok(lowpassFreq(0.1) < lowpassFreq(0.2)); assert.equal(lowpassFreq(0), 600); assert.equal(lowpassFreq(-1), 600);
});

test("contatos do pé: dois mínimos do quadril e cruzamento com volta de ciclo", () => {
  const hy = Array.from({ length: 40 }, (_, i) => Math.round(-30 * Math.cos(4 * Math.PI * (i + 0.5) / 40)));
  const c = footContacts(hy); assert.equal(c.length, 2);
  assert.ok(Math.abs(c[1] - c[0] - 0.5) < 0.06);
  assert.deepEqual(crossed(0.4, 0.6, [0.5, 0.0]), [0.5]);
  assert.deepEqual(crossed(0.95, 0.05, [0.5, 0.0]), [0.0]);
  assert.deepEqual(crossed(0.1, 0.2, [0.5]), []);
});

test("preferências: padrão, limites, migração do formato antigo e persistência", () => {
  assert.deepEqual(parsePrefs(null), PREFS_DEFAULT);
  assert.deepEqual(parsePrefs("{lixo"), PREFS_DEFAULT);
  assert.equal(parsePrefs('{"geral":9,"efeitos":-2,"musica":"x"}').geral, 1);
  assert.equal(parsePrefs('{"efeitos":-2}').efeitos, 0);
  assert.equal(parsePrefs('{"mudo":true}').mudo.geral, true);
  const mem = new Map<string, string>();
  const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const p = { geral: 0.3, efeitos: 0.5, musica: 0.1, ui: 0.9, mudo: { geral: false, musica: true, efeitos: false, ui: true } };
  savePrefs(kv, p);
  assert.deepEqual(loadPrefs(kv), p);
  assert.deepEqual(loadPrefs(null), PREFS_DEFAULT);
  assert.equal(ganhoCanal(p, "musica"), 0); assert.equal(ganhoCanal(p, "efeitos"), 0.5);
  assert.equal(ganhoCanal({ ...p, mudo: { ...p.mudo, geral: true } }, "efeitos"), 0);
  const r = prefsPadrao(); r.mudo.ui = true; assert.equal(PREFS_DEFAULT.mudo.ui, false, "restaurar padrão não compartilha o objeto");
});
