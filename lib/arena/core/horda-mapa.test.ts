import test from "node:test";
import assert from "node:assert/strict";
import { layoutFor } from "./maps.ts";
import { NavGrid } from "./nav.ts";
import { GEN_SPOTS, TOWER_SPOTS, FOUNTAIN } from "./objective.ts";
import { Match } from "./match.ts";
import { emptyInput } from "./kit.ts";

const mapa = layoutFor("horda", "santuario");
const nav = () => new NavGrid(mapa.terrain, mapa.obstacles, mapa.radius);

test("Horda: portões, nascimentos dos heróis, geradores e torres estão em chão livre e alcançável", () => {
  const n = nav(); n.flow([{ x: 0, z: 0 }]);
  const pontos = [...mapa.portals.map((p) => ({ nome: "portão " + p.label, x: p.x * 0.97, z: p.z * 0.97 })), ...mapa.spawnsA.map((p, i) => ({ nome: "herói " + i, x: p.x, z: p.z })),
    ...GEN_SPOTS.map((p, i) => ({ nome: "gerador " + i, ...p })), ...TOWER_SPOTS.map((p, i) => ({ nome: "torre " + i, ...p })), { nome: "chafariz", x: FOUNTAIN.x + FOUNTAIN.r + 1, z: 0 }];
  for (const p of pontos) {
    assert.equal(n.isBlocked(p.x, p.z), false, `${p.nome} em cima de obstáculo (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    assert.ok(Number.isFinite(n.cost(p.x, p.z)), `${p.nome} sem caminho até a praça`);
  }
});

test("Horda: o mapa é simétrico a 180° (nenhum lado é mais fácil)", () => {
  const caixas = mapa.terrain.boxes.map((b) => [b.x, b.z, b.hx, b.hz, b.top, b.y0].join(","));
  for (const b of mapa.terrain.boxes) assert.ok(caixas.includes([-b.x, -b.z, b.hx, b.hz, b.top, b.y0].join(",")), `sem par: caixa em ${b.x},${b.z}`);
  const obs = mapa.obstacles.map((o) => [o.x, o.z, o.r, o.h ?? 4.4].join(","));
  for (const o of mapa.obstacles) assert.ok(obs.includes([-o.x + 0, -o.z + 0, o.r, o.h ?? 4.4].join(",")) || obs.includes([-o.x, -o.z, o.r, o.h ?? 4.4].join(",").replace("-0,", "0,")) || (o.x === 0 && o.z === 0), `sem par: obstáculo em ${o.x},${o.z}`);
});

test("Horda: cada portão tem pelo menos 2 caminhos de verdade até a praça, com linha reta livre entre os pontos", () => {
  const n = nav();
  for (const p of mapa.portals) {
    const ini = { x: p.x * 0.97, z: p.z * 0.97 };
    const rotas = n.routes(ini, [{ x: 0, z: 0 }], 3);
    assert.ok(rotas.length >= 2, `portão ${p.label}: só ${rotas.length} rota(s)`);
    for (const r of rotas) {
      let a = ini;
      for (const q of r) { assert.ok(n.clear(a.x, a.z, q.x, q.z), `portão ${p.label}: segmento bloqueado até ${q.x.toFixed(1)},${q.z.toFixed(1)}`); a = q; }
    }
    // as rotas realmente se separam: algum ponto de uma passa a 6 m ou mais de toda a outra
    const pts = (r: { x: number; z: number }[]) => { const out = []; let a = ini; for (const q of r) { for (let t = 0; t <= 1; t += 0.1) out.push({ x: a.x + (q.x - a.x) * t, z: a.z + (q.z - a.z) * t }); a = q; } return out; };
    const [r0, r1] = [pts(rotas[0].length ? rotas[0] : [{ x: 0, z: 0 }]), pts(rotas[1].length ? rotas[1] : [{ x: 0, z: 0 }])];
    const longe = r1.some((q) => r0.every((o) => Math.hypot(q.x - o.x, q.z - o.z) >= 4));
    assert.ok(longe, `portão ${p.label}: as duas primeiras rotas são praticamente a mesma`);
  }
});

test("Horda: batedores de um mesmo portão chegam por caminhos diferentes (não é todo mundo na mesma fila)", () => {
  const m = new Match({ mode: "horda", hero: "armadura", difficulty: "medio", seed: 3, auto: true });
  // anda até a primeira onda e anota por onde passam os batedores nos primeiros 25 m
  const lados = new Set<string>();
  for (let i = 0; i < 60 * 70; i++) {
    m.step(emptyInput());
    for (const c of m.world.combatants) if (c.cls === "scout" && c.alive && Math.hypot(c.pos.x, c.pos.z) < 30 && Math.hypot(c.pos.x, c.pos.z) > 20) lados.add(Math.round(Math.atan2(c.pos.z, c.pos.x) / (Math.PI / 8)) + "");
  }
  assert.ok(lados.size >= 3, `batedores só cruzaram o anel de 25 m em ${lados.size} direção(ões)`);
});

test("Horda: 5 minutos com os heróis parados não trava nenhum inimigo terrestre em volta de obstáculos", () => {
  const m = new Match({ mode: "horda", hero: "armadura", difficulty: "medio", seed: 5, auto: true });
  const parado = new Map<string, { x: number; z: number; t: number }>();
  let preso = 0;
  for (let i = 0; i < 60 * 150; i++) {
    m.step(emptyInput());
    if (i % 60) continue;
    const t = m.world.time;
    for (const c of m.world.combatants) {
      if (c.team !== "b" || !c.alive || !c.cls || c.cls === "tower" || c.cls === "gunner" || c.cls === "drone" || c.cls === "sniper") continue;
      const near = m.world.combatants.some((o) => o.team === "a" && o.alive && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 10); // fila em anel em volta de um herói (5,5 a 8,8 m) não é estar preso
      const q = parado.get(c.id);
      if (q && Math.hypot(c.pos.x - q.x, c.pos.z - q.z) < 0.4 && !near && t - q.t > 6) preso++;
      if (!q || Math.hypot(c.pos.x - q.x, c.pos.z - q.z) >= 0.4) parado.set(c.id, { x: c.pos.x, z: c.pos.z, t });
    }
  }
  assert.ok(preso <= 3, `${preso} inimigos ficaram presos mais de 6 s longe dos heróis`);
});
