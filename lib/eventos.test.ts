import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EVENTOS } from "../data/eventos.ts";
import { PERSONAGENS } from "../data/personagens.ts";

test("fatos em ordem de ano, ligados a títulos e personagens que existem", () => {
  const titulos = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
  assert.deepEqual(EVENTOS.map((e) => e.ano), EVENTOS.map((e) => e.ano).sort((a, b) => a - b));
  for (const e of EVENTOS) {
    assert.ok(titulos.some((t: { id: string }) => t.id === e.cena), e.titulo);
    for (const id of e.personagens) assert.ok(PERSONAGENS.some((p) => p.id === id), `${e.titulo}: ${id}`);
  }
});
