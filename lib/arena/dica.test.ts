import test from "node:test";
import assert from "node:assert/strict";
import { dicaFinal } from "./dica.ts";

const row = (o: Record<string, unknown> = {}) => ({ id: "p", nome: "Você", hero: "armadura", team: "solo", kills: 2, deaths: 2, damage: 500, blocked: 0, heal: 0, accuracy: 0.5, you: true, ...o });
const sum = (r: ReturnType<typeof row>, over: Record<string, unknown> = {}) => ({ mode: "caos", seconds: 120, rows: [r], ...over }) as never;

test("dica: muitas mortes pedem cobertura", () => {
  assert.match(dicaFinal(sum(row({ deaths: 6, kills: 2 })))!, /caiu 6 vezes/);
});
test("dica: mira solta mostra a precisão real", () => {
  assert.match(dicaFinal(sum(row({ accuracy: 0.18 })))!, /18%/);
});
test("dica: partida dominada sugere dificuldade maior", () => {
  assert.match(dicaFinal(sum(row({ kills: 8, deaths: 0 })))!, /dificuldade/);
});
test("dica: sem dados suficientes não diz nada", () => {
  assert.equal(dicaFinal(sum(row({ deaths: 6 }), { mode: "treino" })), null);
  assert.equal(dicaFinal(sum(row({ deaths: 6 }), { seconds: 10 })), null);
  assert.equal(dicaFinal(sum(row())), null);
  assert.equal(dicaFinal({ mode: "caos", seconds: 120, rows: [] }), null);
});
