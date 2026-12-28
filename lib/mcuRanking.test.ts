import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MCU } from "../data/mcuRanking.ts";
import { PERSONAGENS } from "../data/personagens.ts";
import { LISTAS, porVotos, rankingDasTelas } from "./rankingTelas.ts";

test("todo personagem das telas está no ranking uma vez, com título que existe", () => {
  const titulos: { id: string }[] = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
  assert.equal(new Set(MCU.map((x) => x.nome)).size, MCU.length);
  assert.deepEqual(MCU.flatMap((x) => (x.id ? [x.id] : [])).sort(), PERSONAGENS.map((p) => p.id).sort());
  for (const x of MCU) assert.ok(titulos.some((t) => t.id === x.firstAppearanceMediaId) && titulos.some((t) => t.id === x.featMediaId), x.nome);
});

test("todo nome votado está no ranking e a ordem respeita as listas", () => {
  for (const l of LISTAS) for (const n of l.ordem) assert.ok(MCU.some((x) => x.nome === n), n);
  assert.deepEqual(porVotos([["a", "b", "c"], ["a", "c"]]), ["a", "b", "c"]);
  const r = rankingDasTelas();
  assert.equal(r.length, MCU.length);
  assert.equal(r[0].nome, "Feiticeira Escarlate");
  assert.ok(r.every((x, i) => !i || !x.posicao || x.posicao > r[i - 1].posicao));
});
