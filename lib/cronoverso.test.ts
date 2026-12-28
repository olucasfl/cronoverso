import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aparicaoLiberada, ordenar, podeMostrar, progresso, proximo, type Titulo } from "./cronoverso.ts";
import { PONTES } from "../data/pontes.ts";
import { PERSONAGENS } from "../data/personagens.ts";

const titulos: Titulo[] = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
const acha = (original: string) => titulos.find((t) => t.original === original)!;

test("ordem da história e de lançamento começam em títulos diferentes", () => {
  const primeiroFilme = (ordem: "historia" | "lancamento") =>
    ordenar(titulos, ordem).find((t) => t.tipo === "filme")!.original;
  assert.equal(primeiroFilme("historia"), "Captain America: The First Avenger");
  assert.equal(primeiroFilme("lancamento"), "Iron Man");
});

test("escudo de spoiler exige todos os títulos", () => {
  assert.equal(podeMostrar(["a", "b"], new Set(["a"])), false);
  assert.equal(podeMostrar(["a", "b"], new Set(["a", "b"])), true);
});

test("próximo e progresso ignoram o que não estreou", () => {
  const futuro = acha("Avengers: Secret Wars");
  const ferro = acha("Iron Man");
  assert.equal(proximo([futuro, ferro], new Set(), "2026-12-28")?.id, ferro.id);
  assert.deepEqual(progresso([futuro, ferro], new Set([ferro.id]), "2026-12-28"), {
    feitos: 1,
    total: 1,
    minutosRestantes: 0,
  });
});

test("toda ponte aponta para títulos que existem e não exige o que ela prepara", () => {
  const ids = new Set(titulos.map((t) => t.id));
  for (const ponte of PONTES) {
    for (const id of [ponte.antesDe, ...ponte.exige]) assert.ok(ids.has(id), id);
    assert.ok(!ponte.exige.includes(ponte.antesDe), ponte.texto);
  }
});

test("personagens apontam para títulos que existem e capítulos pertencem às aparições", () => {
  const ids = new Set(titulos.map((t) => t.id));
  for (const p of PERSONAGENS) {
    const dele = new Set(p.aparicoes.map((a) => a.titulo));
    for (const id of dele) assert.ok(ids.has(id), `${p.id}: ${id}`);
    for (const c of p.capitulos) assert.ok(dele.has(c.titulo), `${p.id}: capítulo ${c.titulo}`);
  }
});

test("participação surpresa só abre depois de visto", () => {
  const aparicao = { titulo: "filme-6", surpresa: true };
  assert.equal(aparicaoLiberada(aparicao, new Set()), false);
  assert.equal(aparicaoLiberada(aparicao, new Set(["filme-6"])), true);
});
