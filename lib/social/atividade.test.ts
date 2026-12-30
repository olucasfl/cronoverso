import test from "node:test";
import assert from "node:assert/strict";
import { detalheEfetivo, ordenarOnline, rotuloDaAtividade, textoDaAtividade } from "./atividade.ts";
import { ESPERA_CONVITE_MS, faltaMs, limpar, marcar, segundos, type Registro } from "./cooldown.ts";

const nomes = { modo: (m: string) => ({ horda: "Horda", duelo: "Duelo 1v1" })[m], heroi: (h: string) => ({ estrondo: "Thor" })[h] };

test("texto: partida mostra modo e herói; sala só o modo; lobby e site são fixos", () => {
  assert.equal(textoDaAtividade({ atividade: "partida", modo: "horda", heroi: "estrondo" }, nomes), "Jogando Horda com Thor");
  assert.equal(textoDaAtividade({ atividade: "partida", modo: "horda" }, nomes), "Jogando Horda");
  assert.equal(textoDaAtividade({ atividade: "partida" }, nomes), "Jogando na Arena");
  assert.equal(textoDaAtividade({ atividade: "sala", modo: "duelo" }, nomes), "Na sala de Duelo 1v1");
  assert.equal(textoDaAtividade({ atividade: "sala" }), "Em uma sala da Arena");
  assert.equal(textoDaAtividade({ atividade: "lobby" }), "No lobby da Arena");
  assert.equal(textoDaAtividade({ atividade: "site" }), "Navegando no Cronoverso");
  assert.equal(rotuloDaAtividade("partida"), "Em partida");
});

test("texto: id desconhecido cai no próprio id em vez de sumir", () => {
  assert.equal(textoDaAtividade({ atividade: "partida", modo: "novo", heroi: "x" }, nomes), "Jogando novo com x");
});

test("ordem: partida, sala, lobby, site e depois o nome; quem não publicou vai para o fim", () => {
  const l = [{ id: "a", n: "Zé" }, { id: "b", n: "Ana" }, { id: "c", n: "Bia" }, { id: "d", n: "Caio" }, { id: "e", n: "Dani" }];
  const det = { a: { atividade: "site" as const }, b: { atividade: "partida" as const }, c: { atividade: "partida" as const }, d: { atividade: "sala" as const } };
  assert.deepEqual(ordenarOnline(l, det, (x) => x.n).map((x) => x.id), ["b", "c", "d", "a", "e"]);
});

test("detalhe efetivo: a publicação mais específica vence e leva o detalhe junto", () => {
  const d = detalheEfetivo([{ atividade: "site" }, { atividade: "partida", modo: "caos", heroi: "armadura" }, { atividade: "lobby" }]);
  assert.deepEqual(d, { atividade: "partida", modo: "caos", heroi: "armadura" });
  assert.equal(detalheEfetivo([]), null);
});

test("cooldown: trava por 30 s, libera no instante certo e é por pessoa", () => {
  const r: Registro = new Map();
  assert.equal(faltaMs(r, "ana", 1000, ESPERA_CONVITE_MS), 0);
  marcar(r, "ana", 1000);
  assert.equal(faltaMs(r, "ana", 1000, ESPERA_CONVITE_MS), 30_000);
  assert.equal(faltaMs(r, "ana", 11_000, ESPERA_CONVITE_MS), 20_000);
  assert.equal(faltaMs(r, "ana", 31_000, ESPERA_CONVITE_MS), 0);
  assert.equal(faltaMs(r, "bia", 1000, ESPERA_CONVITE_MS), 0);
});

test("cooldown: limpar tira só o que venceu; segundos arredonda para cima", () => {
  const r: Registro = new Map([["velho", 0], ["novo", 50_000]]);
  limpar(r, 60_000, ESPERA_CONVITE_MS);
  assert.deepEqual([...r.keys()], ["novo"]);
  assert.equal(segundos(100), "1 s"); assert.equal(segundos(1001), "2 s"); assert.equal(segundos(30_000), "30 s");
});
