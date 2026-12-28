import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ranquear, type HeroiBruto } from "./heroesService.ts";
import { ehDoPersonagem, organizar } from "./wiki.ts";

const heroi = (name: string, publisher: string | null, n: number | null) =>
  ({ name, slug: name, powerstats: { intelligence: n, strength: n, speed: n, durability: n, power: n, combat: null }, biography: { publisher }, images: {} }) as HeroiBruto;

test("ranking filtra a editora, soma com null = 0 e numera", () => {
  const todos = [heroi("A", "Marvel Comics", 1), heroi("B", "DC Comics", 9), heroi("C", "Marvel Comics", 2), heroi("D", null, null)];
  assert.deepEqual(ranquear(todos).map((h) => [h.rank, h.nome, h.powerScore]), [[1, "C", 10], [2, "A", 5]]);
  assert.equal(ranquear(todos, "all").length, 4);
  assert.equal(ranquear([{ ...heroi("Thor", "Rune King Thor", 1), id: 659 }]).length, 1);
});

test("três seções, sem publicação nem referências", () => {
  const texto = "Intro\n== Publication history ==\nx\n== Fictional character biography ==\n=== Origin ===\nnasceu\n== Powers and abilities ==\nvoa\n== References ==\nfim";
  assert.deepEqual(organizar(texto).map((s) => s.content), ["Intro", "Origin\nnasceu", "voa"]);
});

test("recusa artigo que não é do personagem da Marvel", () => {
  assert.ok(ehDoPersonagem({ title: "Thor (Marvel Comics)", extract: "Thor is a Marvel Comics superhero." }, "Thor"));
  assert.ok(!ehDoPersonagem({ title: "Thor", extract: "Thor is a god in Germanic mythology." }, "Thor"));
  assert.ok(!ehDoPersonagem({ title: "Marvel Universe", extract: "The Marvel Universe is a setting." }, "Angel"));
});

test("histórias gravadas têm fonte, licença, link e resumo em português", () => {
  const ler = (n: string) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url), "utf8"));
  const pt = ler("historias-pt");
  for (const [slug, h] of Object.entries(ler("historias") as Record<string, { found: boolean; license?: string; source: string; url: string; sections: unknown[] }>)) {
    if (!h.found) continue;
    assert.ok(h.license?.startsWith("CC BY-SA") && h.sections.length, slug);
    assert.match(h.url, h.source === "Marvel Database" ? /^https:\/\/marvel\.fandom\.com\// : /wikipedia\.org\//, slug);
    if (h.source !== "Wikipedia PT") assert.ok(pt[slug], slug);
  }
});
