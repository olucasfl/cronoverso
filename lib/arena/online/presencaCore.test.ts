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

test("detalhes: modo e herói acompanham a atividade vencedora; quem não publicou conta como site", async () => {
  const { detalhesDePresenca } = await import("./presencaCore.ts");
  const d = detalhesDePresenca({
    ana: [{ atividade: "site" }, { atividade: "partida", modo: "horda", heroi: "estrondo" }],
    bia: [{}],
    caio: [{ atividade: "sala", modo: "duelo" }],
  });
  assert.deepEqual(d.ana, { atividade: "partida", modo: "horda", heroi: "estrondo" });
  assert.deepEqual(d.bia, { atividade: "site", modo: undefined, heroi: undefined });
  assert.equal(d.caio.modo, "duelo");
});
