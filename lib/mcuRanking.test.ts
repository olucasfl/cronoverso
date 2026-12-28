import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MCU } from "../data/mcuRanking.ts";

test("30 nomes sem repetição, com título de estreia que existe", () => {
  const titulos: { id: string }[] = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
  assert.equal(MCU.length, 30);
  assert.equal(new Set(MCU.map((x) => x.nome)).size, 30);
  for (const x of MCU) assert.ok(titulos.some((t) => t.id === x.firstAppearanceMediaId) && titulos.some((t) => t.id === x.featMediaId), x.nome);
});
