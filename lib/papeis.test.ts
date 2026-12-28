import { test } from "node:test";
import assert from "node:assert/strict";
import { traduzirPapel } from "./papeis.ts";

test("traduz o nome de herói e deixa o nome civil", () => {
  assert.equal(traduzirPapel("Steve Rogers / Captain America"), "Steve Rogers / Capitão América");
  assert.equal(traduzirPapel("Clint Barton / Hawkeye (uncredited)"), "Clint Barton / Gavião Arqueiro (sem crédito)");
  assert.equal(traduzirPapel("Thor"), "Thor");
  assert.equal(traduzirPapel("Agent Phil Coulson"), "Agent Phil Coulson");
});
