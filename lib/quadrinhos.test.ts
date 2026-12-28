import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PERSONAGENS } from "../data/personagens.ts";
import { QUADRINHOS } from "../data/quadrinhos.ts";

const titulos: { id: string }[] = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));

test("o guia de quadrinhos só aponta para títulos e personagens que existem", () => {
  const idsTitulos = new Set(titulos.map((t) => t.id));
  const idsPersonagens = new Set(PERSONAGENS.map((p) => p.id));
  for (const a of QUADRINHOS.flatMap((g) => g.arcos)) {
    assert.ok(a.titulos.length > 0, a.nome);
    for (const id of a.titulos) assert.ok(idsTitulos.has(id), `${a.nome} -> ${id}`);
    for (const id of a.personagens) assert.ok(idsPersonagens.has(id), `${a.nome} -> ${id}`);
  }
});
