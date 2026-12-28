import { test } from "node:test";
import assert from "node:assert/strict";
import type { Titulo } from "./cronoverso.ts";
import { lerPrefs, liberacao, PADRAO, porFase, recentes } from "./perfil.ts";

test("preferências: o que falta ou vem errado cai no padrão, com a proteção ligada", () => {
  assert.deepEqual(lerPrefs(undefined), PADRAO);
  assert.equal(lerPrefs({ protecao: "não" }).protecao, true);
  assert.equal(lerPrefs({ protecao: false }).protecao, false);
  assert.equal(lerPrefs({ ordem: "lancamento", favorito: "thor" }).ordem, "lancamento");
});

test("proteção ligada esconde o que não foi visto; desligada libera tudo", () => {
  const surpresa = { titulo: "b", surpresa: true };
  const ligada = liberacao(new Set(["a"]), true);
  assert.deepEqual([ligada.titulo("a"), ligada.titulo("b"), ligada.todos(["a", "b"]), ligada.aparicao(surpresa)], [true, false, false, false]);
  const desligada = liberacao(new Set(), false);
  assert.deepEqual([desligada.titulo("b"), desligada.todos(["b"]), desligada.aparicao(surpresa)], [true, true, true]);
});

test("progresso por fase ignora opcionais e o que não estreou; recentes vêm ao contrário", () => {
  const t = (id: string, fase: number, extra: Partial<Titulo> = {}) => ({ id, fase, lancamento: "2020-01-01", ...extra }) as Titulo;
  const lista = [t("a", 1), t("b", 1), t("c", 1, { opcional: true }), t("d", 2, { lancamento: "2099-01-01" })];
  assert.deepEqual(porFase(lista, new Set(["a", "c"]), "2026-01-01"), [{ fase: 1, feitos: 1, total: 2 }]);
  assert.deepEqual(recentes(["a", "b", "c"], 2), ["c", "b"]);
});
