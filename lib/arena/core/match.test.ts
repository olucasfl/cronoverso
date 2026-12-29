import test from "node:test";
import assert from "node:assert/strict";
import { Match } from "./match.ts";
import { emptyInput } from "./kit.ts";
import type { GameModeId } from "./types";

const run = (m: Match, sec: number, fn?: () => void) => { for (let i = 0; i < sec * 60 && m.phase !== "over"; i++) { fn?.(); m.step(emptyInput()); } };
const mk = (mode: GameModeId, difficulty: "facil" | "medio" | "dificil" = "medio") => new Match({ mode, hero: "bastiao", difficulty, seed: 5 });

test("todos os 6 modos montam o elenco certo e saem da contagem", () => {
  const sizes: Record<GameModeId, number> = { treino: 1, duelo: 2, arena2v2: 4, dominacao: 6, caos: 5, horda: 1 };
  for (const mode of Object.keys(sizes) as GameModeId[]) {
    const m = mk(mode);
    assert.equal(m.world.combatants.filter((c) => c.hero !== "dummy").length, sizes[mode], mode);
    assert.equal(m.phase, "countdown");
    run(m, 3.2);
    assert.ok((m.phase as string) === "live" || (m.phase as string) === "over", mode);
  }
});

test("treino tem 3 bonecos que se regeneram e não termina sozinho", () => {
  const m = mk("treino");
  assert.equal(m.world.combatants.filter((c) => c.hero === "dummy").length, 3);
  run(m, 3.1);
  const d = m.world.combatants.find((c) => c.hero === "dummy")!;
  m.world.damage(d, 300, m.player);
  run(m, 6);
  assert.equal(d.hp, d.maxHp);
  assert.notEqual(m.phase, "over");
});

test("duelo: quem derrubar o inimigo ganha o round; 2 rounds vencem a partida", () => {
  const m = mk("duelo");
  run(m, 3.1);
  const foe = m.world.combatants.find((c) => c.team === "b")!;
  m.world.damage(foe, 9999, m.player);
  m.step(emptyInput());
  assert.equal(m.scores.a, 1);
  assert.equal(m.phase, "roundEnd");
  run(m, 3.1 + 3.1);
  const foe2 = m.world.combatants.find((c) => c.team === "b")!;
  assert.ok(foe2.alive && foe2.hp === foe2.maxHp, "round novo reinicia todos");
  m.world.damage(foe2, 9999, m.player);
  m.step(emptyInput());
  assert.equal(m.phase, "over");
  assert.equal(m.result, "win");
  const s = m.summary();
  assert.equal(s.rows.find((r) => r.you)!.kills, 2);
  assert.ok(s.rows.some((r) => r.mvp));
});

test("dominação: ocupar o ponto sozinho pontua; contestado não", () => {
  const m = mk("dominacao");
  run(m, 3.1);
  const p = m.map.point;
  for (const c of m.world.combatants) if (c.hero !== "dummy") c.pos = { x: 40, y: 0, z: 40 };
  m.player.pos = { x: p.x, y: 0, z: p.z };
  for (const c of m.world.combatants) if (c.team === "b") c.alive = false;
  run(m, 8);
  assert.ok(m.scores.a > 0 && m.scores.b === 0);
  assert.equal(m.snapshot().control?.team, "a");
});

test("caos: 10 abates encerram; horda: onda 1 nasce e a morte do jogador encerra", () => {
  const c = mk("caos");
  run(c, 3.1);
  const foe = c.world.combatants.find((x) => x !== c.player)!;
  for (let i = 0; i < 10; i++) { foe.alive = true; foe.hp = 10; c.world.damage(foe, 99, c.player); }
  c.step(emptyInput());
  assert.equal(c.phase, "over");
  assert.equal(c.result, "win");

  const h = mk("horda", "facil");
  run(h, 5);
  assert.ok(h.wave >= 1);
  assert.ok(h.world.combatants.filter((x) => x.team === "b").length >= 1);
  h.world.damage(h.player, 99999, h.world.combatants.find((x) => x.team === "b")!);
  h.step(emptyInput());
  assert.equal(h.phase, "over");
  assert.equal(h.summary().wave, h.wave);
});

test("orbes de cura devolvem vida e esperam 15 s", () => {
  const m = mk("duelo");
  run(m, 3.1);
  const orb = m.orbs.find((o) => o.kind === "health")!;
  m.player.hp = 100; m.player.pos = { ...orb.pos };
  m.step(emptyInput());
  assert.ok(m.player.hp > 100);
  assert.ok(orb.readyAt > m.world.time + 14);
});
