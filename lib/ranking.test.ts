import assert from "node:assert/strict";
import { test } from "node:test";
import { PERSONAGENS } from "../data/personagens.ts";
import { HEROIS, VILOES } from "../data/ranking.ts";

test("cada personagem aparece uma vez no ranking, no lado certo", () => {
  const ids = [...HEROIS, ...VILOES].map((p) => p.id);
  assert.deepEqual([...ids].sort(), PERSONAGENS.map((p) => p.id).sort());
  for (const v of VILOES) assert.equal(PERSONAGENS.find((p) => p.id === v.id)?.lado, "vilão");
});

test("o motivo cita um filme em que o personagem aparece", () => {
  for (const { id, titulo } of [...HEROIS, ...VILOES]) {
    const personagem = PERSONAGENS.find((p) => p.id === id);
    assert.ok(personagem?.aparicoes.some((a) => a.titulo === titulo), `${id} não aparece em ${titulo}`);
  }
});
