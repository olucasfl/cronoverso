import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MCU } from "../data/mcuRanking.ts";
import { PERSONAGENS } from "../data/personagens.ts";

test("todo personagem das telas está no ranking, uma vez, em ordem de nível", () => {
  const titulos: { id: string }[] = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
  assert.equal(new Set(MCU.map((x) => x.nome)).size, MCU.length);
  assert.deepEqual(MCU.flatMap((x) => (x.id ? [x.id] : [])).sort(), PERSONAGENS.map((p) => p.id).sort());
  assert.ok(MCU.every((x, i) => !i || x.nivel >= MCU[i - 1].nivel));
  for (const x of MCU) assert.ok(titulos.some((t) => t.id === x.firstAppearanceMediaId) && titulos.some((t) => t.id === x.featMediaId), x.nome);
});
