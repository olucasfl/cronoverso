import assert from "node:assert/strict";
import { test } from "node:test";
import { MCU } from "../data/mcuRanking.ts";
import type { Heroi } from "./heroesService.ts";
import { dosFilmes, dosQuadrinhos } from "./rankingOficial.ts";

const h = (slug: string, nome: string, rank: number) => ({ slug, nome, rank, imagemGrande: slug }) as Heroi;
const base = [h("x-nada", "Ninguém", 1), h("659-thor", "Thor", 2), h("x-so-hq", "One-Above-All", 3)];

test("quadrinhos e telas são rankings separados", () => {
  const hq = dosQuadrinhos(base);
  assert.deepEqual(hq.map((x) => [x.nome, x.posicao]), [["One-Above-All", 1], ["Thor", 2], ["Ninguém", 0]]);
  assert.equal(hq[1].heroi!.rank, 2);
  const telas = dosFilmes(base);
  assert.equal(telas.length, MCU.length);
  assert.ok(!telas.some((x) => x.nome === "One-Above-All"));
  assert.equal(telas[0].nome, "Feiticeira Escarlate");
});
