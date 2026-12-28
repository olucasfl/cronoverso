import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { GUIA } from "../data/guia.ts";
import { progresso, type Titulo } from "./cronoverso.ts";

const titulos: Titulo[] = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
const ids = new Set(titulos.map((t) => t.id));

test("catálogo sem id repetido e guia apontando para títulos que existem", () => {
  assert.equal(ids.size, titulos.length);
  for (const [id, g] of Object.entries(GUIA)) {
    assert.ok(ids.has(id), id);
    for (const c of g.conexoes) if (c.liga) assert.ok(ids.has(c.liga), `${id} -> ${c.liga}`);
  }
});

test("história paralela não conta no progresso", () => {
  const todos = progresso(titulos, new Set(), "9999-12-31");
  assert.equal(todos.total, titulos.filter((t) => !t.opcional).length);
});
