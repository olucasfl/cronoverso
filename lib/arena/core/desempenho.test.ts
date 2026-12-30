import test from "node:test";
import assert from "node:assert/strict";
import { NavGrid } from "./nav.ts";
import { Match } from "./match.ts";
import { emptyInput } from "./kit.ts";
import { layoutFor } from "./maps.ts";

test("navegação: o campo de distâncias é o caminho mais curto de verdade (grade aberta = distância octil)", () => {
  const nav = new NavGrid({ boxes: [], ramps: [], pads: [] }, [], 30);
  nav.flow([{ x: 0.5, z: 0.5 }]);
  const octil = (dx: number, dz: number) => { const a = Math.abs(dx), b = Math.abs(dz); return Math.max(a, b) + (Math.SQRT2 - 1) * Math.min(a, b); };
  for (const [x, z] of [[10.5, 0.5], [0.5, -12.5], [7.5, 7.5], [-9.5, 3.5], [14.5, -6.5]]) {
    assert.ok(Math.abs(nav.cost(x, z) - octil(x - 0.5, z - 0.5)) < 1e-3, `custo em ${x},${z}: ${nav.cost(x, z)}`);
  }
});

test("navegação: obstáculo no meio faz o caminho contornar, e alvo preso dentro de bloco vale a célula livre mais perto", () => {
  const nav = new NavGrid({ boxes: [{ x: 0, z: 0, hx: 4, hz: 4, y0: 0, top: 4 }], ramps: [], pads: [] }, [], 20);
  nav.flow([{ x: 10.5, z: 0.5 }]);
  const reto = 20, contorno = nav.cost(-10.5, 0.5);
  assert.ok(contorno > reto * 1.1 && Number.isFinite(contorno), `contorno ${contorno}`);
  nav.flow([{ x: 0.5, z: 0.5 }]); // alvo em cima do bloco
  assert.ok(Number.isFinite(nav.cost(10.5, 0.5)));
});

test("desempenho: os bots não refazem o campo de caminho a cada passo (Caos, Dominação e Horda)", () => {
  const orig = NavGrid.prototype.flow; let n = 0;
  NavGrid.prototype.flow = function (t) { n++; orig.call(this, t); };
  try {
    for (const modo of ["caos", "dominacao", "horda"] as const) {
      n = 0;
      const m = new Match({ mode: modo, hero: "armadura", difficulty: "medio", seed: 1 });
      for (let i = 0; i < 60 * 30; i++) m.step(emptyInput());
      // antes do conserto eram ~50 buscas por segundo; o normal é de 1 a 3 por bot
      assert.ok(n < 300, `${modo}: ${n} buscas de caminho em 30 s de jogo`);
    }
  } finally { NavGrid.prototype.flow = orig; }
});

test("desempenho: a grade do maior mapa de bots (Horda) é calculada em poucos milissegundos", () => {
  const map = layoutFor("horda", "santuario");
  const nav = new NavGrid(map.terrain, map.obstacles, map.radius);
  nav.flow([{ x: 0, z: 0 }]); // aquece o JIT
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) nav.flow([{ x: (i % 5) * 4 - 8, z: Math.floor(i / 5) * 4 - 6 }]);
  const media = (performance.now() - t0) / 20;
  assert.ok(media < 6, `busca média de ${media.toFixed(2)} ms (o limite é folgado: o normal é cerca de 1 ms)`);
});
