import test from "node:test";
import assert from "node:assert/strict";
import { banner, trilhaFinal, medalhas, pontuacao, mmss } from "./final.ts";
import type { SummaryRow } from "./core/match.ts";

const row = (o: Partial<SummaryRow>): SummaryRow => ({ id: "x", nome: "x", hero: "armadura", team: "a", kills: 0, deaths: 0, assists: 0, damage: 0, blocked: 0, heal: 0, accuracy: 0, you: false, bot: false, lider: false, ...o });

test("banner: competitivo vence/perde; horda é neutra e vira recorde quando bate o melhor", () => {
  assert.equal(banner({ mode: "duelo", result: "win", seconds: 90 }).tipo, "vitoria");
  assert.equal(banner({ mode: "arena2v2", result: "lose", seconds: 90 }).tipo, "derrota");
  const h = banner({ mode: "horda", result: "end", seconds: 125, wave: 7 });
  assert.equal(h.tipo, "horda"); assert.equal(h.titulo, "FIM DA HORDA"); assert.match(h.sub, /Onda 7/); assert.match(h.sub, /2:05/);
  assert.equal(banner({ mode: "horda", result: "end", seconds: 60, wave: 3, record: { bestWave: 3, bestKills: 9, newWave: true, newKills: false } }).tipo, "recorde");
});

test("trilha: horda sempre fanfare; derrota competitiva usa a música sombria", () => {
  assert.equal(trilhaFinal({ mode: "horda", result: "end" }), "music/victory");
  assert.equal(trilhaFinal({ mode: "duelo", result: "win" }), "music/victory");
  assert.equal(trilhaFinal({ mode: "caos", result: "lose" }), "music/defeat");
});

test("medalhas: cada categoria vai para o líder e ninguém passa de 3", () => {
  const rows = [row({ id: "a", kills: 5, damage: 900, assists: 3, accuracy: 0.6 }), row({ id: "b", kills: 2, damage: 400, blocked: 300, heal: 200 }), row({ id: "c" })];
  const m = medalhas(rows);
  assert.ok(m.get("a")!.some((x) => x.chave === "dano")); assert.ok(m.get("b")!.some((x) => x.chave === "muralha"));
  assert.equal(m.get("c")!.length, 0);
  assert.ok([...m.values()].every((l) => l.length <= 3));
  assert.deepEqual(medalhas([row({ id: "z" })]).get("z"), []);
});

test("pontuação e tempo", () => {
  assert.equal(pontuacao({ kills: 2, deaths: 1, damage: 300, heal: 0, blocked: 0, assists: 1 }), 2 * 100 + 40 + 300 - 50);
  assert.equal(mmss(65), "1:05");
});
