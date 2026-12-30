import test from "node:test";
import assert from "node:assert/strict";
import { HEROIS, jogarBots, mapaDeCalor, relatorioBalancoMd, relatorioMapasMd, svgDoMapa, tabelaBalanco } from "./analise.ts";

test("analise: partida só de bots termina, é determinística e devolve um resultado coerente", () => {
  const vagas = [{ id: "r", name: "R", hero: "tecelao" as const, team: "b" as const, human: false }];
  const a = jogarBots({ modo: "duelo", hero: "armadura", seed: 5, vagas, limiteSeg: 200 });
  const b = jogarBots({ modo: "duelo", hero: "armadura", seed: 5, vagas, limiteSeg: 200 });
  assert.deepEqual(a, b, "mesma semente, mesmo resultado");
  assert.ok(a.terminou && (a.vencedor === "a" || a.vencedor === "b" || a.vencedor === null));
  assert.equal(a.linhas.length, 2);
  assert.ok(a.linhas.every((l) => l.damage >= 0 && l.kills >= 0));
  assert.ok(a.linhas.reduce((t, l) => t + l.kills, 0) >= 1, "duelo acaba com algum abate");
});

test("analise: o limite de tempo encerra a coleta mesmo que a partida não acabe", () => {
  const r = jogarBots({ modo: "horda", hero: "armadura", seed: 1, limiteSeg: 5 });
  assert.equal(r.terminou, false);
  assert.ok(r.segundos <= 5.1);
});

test("analise: mapa de calor tem contagens consistentes e gera SVG válido", () => {
  const r = mapaDeCalor("duelo", 2, 1, 120);
  assert.equal(r.visitas.length, r.n * r.n);
  assert.equal(r.mortes.reduce((t, x) => t + x, 0), r.totalMortes);
  assert.ok(r.totalMortes >= 1 && r.chao > 0 && r.vazias <= r.chao);
  assert.ok(r.pctVazio >= 0 && r.pctVazio <= 100 && r.concentracaoMortes >= 0 && r.concentracaoMortes <= 100);
  assert.ok(r.visitas.some((v, k) => v > 0 && !r.bloqueadas[k]), "bots andam no chão livre");
  const svg = svgDoMapa(r);
  assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>") && !svg.includes("NaN") && !svg.includes("undefined"));
  const md = relatorioMapasMd([r], () => "x.svg");
  assert.ok(md.includes("| duelo |") && md.includes("x.svg"));
});

test("analise: tabela de equilíbrio soma certo (cada partida decide no máximo um vencedor) e o texto sai completo", () => {
  const b = tabelaBalanco(2, 10, 120);
  assert.equal(b.confrontos.length, HEROIS.length ** 2);
  for (const c of b.confrontos) assert.equal(c.vitoriasA + c.vitoriasB + c.empates, c.partidas);
  assert.equal(b.herois.length, HEROIS.length);
  // fora o espelho, cada partida dá uma vitória e uma derrota: a média das taxas fecha em 50%
  const media = b.herois.reduce((t, h) => t + h.pct, 0) / b.herois.length;
  // cada `pct` já vem arredondado a 0,1 (erro de até 0,05 por herói), então a média dos arredondados pode passar de 50 por até 0,05
  assert.ok(media <= 50.05, `média ${media}`);
  assert.ok(b.vantagemDoLadoA >= 0 && b.vantagemDoLadoA <= 100);
  const md = relatorioBalancoMd(b);
  for (const h of HEROIS) assert.ok(md.includes(h));
});
