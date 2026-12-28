import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BAQUES, LETREIRO, PAGINAS } from "../data/abertura.ts";

test("toda arte da abertura existe", () => {
  const herois: Record<string, string> = JSON.parse(readFileSync(new URL("../data/herois.json", import.meta.url), "utf8"));
  for (const id of [...PAGINAS, ...BAQUES].map((q) => q.id).concat(LETREIRO)) assert.ok(herois[id], id);
});
