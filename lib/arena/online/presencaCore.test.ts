import test from "node:test";
import assert from "node:assert/strict";
import { atividadeEfetiva, mapaDePresenca } from "./presencaCore.ts";

test("a atividade mais específica vence", () => {
  assert.equal(atividadeEfetiva(["site", "lobby"]), "lobby");
  assert.equal(atividadeEfetiva(["partida", "site", "sala"]), "partida");
  assert.equal(atividadeEfetiva(["site"]), "site");
  assert.equal(atividadeEfetiva([]), null);
});

test("mapa: amigo só no site aparece online; duas abas usam a mais específica; sem atividade vira site", () => {
  const m = mapaDePresenca({ a: [{ atividade: "site" }], b: [{ atividade: "site" }, { atividade: "sala" }], c: [{}], d: [] });
  assert.deepEqual(m, { a: "site", b: "sala", c: "site" });
});
