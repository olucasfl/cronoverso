import assert from "node:assert/strict";
import { test } from "node:test";
import type { Heroi } from "./heroesService.ts";
import { peloOficial } from "./rankingHq.ts";

const h = (slug: string, rank: number) => ({ slug, rank, nome: slug, powerScore: 999 }) as Heroi;

test("a posição vem da nota oficial e quem não tem nota fica sem posição", () => {
  const r = peloOficial([h("sem-nota", 1), h("149-captain-america", 2), h("659-thor", 3)]);
  assert.deepEqual(r.map((x) => [x.slug, x.rank, x.rankBase]), [["659-thor", 1, 3], ["149-captain-america", 2, 2], ["sem-nota", 0, 1]]);
});
