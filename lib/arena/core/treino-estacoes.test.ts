import test from "node:test";
import assert from "node:assert/strict";
import { Match } from "./match.ts";
import { emptyInput, type Combatant } from "./kit.ts";
import { MINION } from "./horde.ts";
import { TREINO_ACORDA, TREINO_HORDA, TREINO_LARGADA, TREINO_RESPAWN, TREINO_SPARRING, TREINO_ZONAS, zonaDe } from "./treino-zonas.ts";
import { dist2D } from "./math.ts";

const mk = (hero: "armadura" | "colosso" | "bastiao" = "bastiao") => new Match({ mode: "treino", hero, difficulty: "medio", seed: 5 });
const run = (m: Match, sec: number, each?: () => void) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { each?.(); m.step(emptyInput()); } };
const horda = (m: Match) => m.world.combatants.filter((c) => c.cls && c.team === "b");
const spar = (m: Match) => m.world.combatants.filter((c) => c.ctrl === "bot" && !c.cls);
const goTo = (m: Match, x: number, z: number) => { m.player.pos = { x, y: 0, z }; };
const keep = (m: Match) => () => { m.player.hp = m.player.maxHp; };

test("treino: as zonas juntas têm todas as classes da Horda e o Sparring tem dois heróis de verdade", () => {
  const m = mk();
  assert.deepEqual(horda(m).map((c) => c.cls).sort(), TREINO_HORDA.map((q) => q.cls).sort());
  for (const c of horda(m)) assert.ok(c.maxHp >= MINION[c.cls!].hp * 0.5, `${c.cls} tem vida da Horda (${c.maxHp})`);
  assert.equal(spar(m).length, TREINO_SPARRING.length);
  for (const b of spar(m)) { assert.notEqual(b.hero, "bastiao", "não enfrenta o próprio herói"); assert.ok(b.maxHp >= 200, "vida de herói"); }
});

test("treino: parados, os moradores passeiam perto do posto e não atacam quem está longe", () => {
  const m = mk(); m.player.hp = m.player.maxHp;
  const homes = new Map(horda(m).concat(spar(m)).map((c) => [c.id, { x: c.pos.x, z: c.pos.z }]));
  const start = new Map([...homes].map(([id, p]) => [id, { ...p }]));
  const moved = new Set<string>();
  const atirador = m.world.combatants.find((c) => c.id === "dummy2")!; // o alvo atirador do Campo de Tiro atira de qualquer lugar (de propósito)
  run(m, 12, () => { atirador.alive = false; for (const c of m.world.combatants) if (homes.has(c.id) && dist2D(c.pos, { ...start.get(c.id)!, y: 0 }) > 0.5) moved.add(c.id); });
  assert.equal(m.player.hp, m.player.maxHp, "ninguém atira de longe");
  for (const c of horda(m).concat(spar(m))) assert.ok(dist2D(c.pos, { ...homes.get(c.id)!, y: 0 }) < 6.5, `${c.id} fica no posto`);
  assert.ok(moved.size >= 4, `eles andam (${moved.size})`);
});

test("treino: ao entrar na zona os inimigos da Horda vão para cima do jogador", () => {
  const m = mk("colosso");
  const z = zonaDe("corpo"); goTo(m, z.x + 3, z.z);
  let hit = false; const hp0 = m.player.maxHp;
  run(m, 10, () => { m.player.hp = Math.max(m.player.hp, 1); if (m.player.hp < hp0) hit = true; m.player.hp = hp0; });
  const near = horda(m).filter((c) => c.alive && dist2D(c.pos, m.player.pos) < 8).length;
  assert.ok(hit || near >= 2, `atacam (acertos ${hit}, perto ${near})`);
});

test("treino: com os inimigos passivos nada ataca, mesmo colado", () => {
  const m = mk(); m.toggleBots(); assert.equal(m.snapshot().botsOff, true);
  const z = zonaDe("corpo"); goTo(m, z.x, z.z);
  let min = Infinity; run(m, 8, () => { min = Math.min(min, m.player.hp); });
  assert.equal(min, m.player.maxHp);
  m.toggleBots(); assert.equal(m.snapshot().botsOff, false);
});

test("treino: quem morre volta inteiro ao posto depois de alguns segundos", () => {
  const m = mk(); const keepP = keep(m);
  const alvo = horda(m).find((c) => c.cls === "tank")!, home = { x: alvo.pos.x, z: alvo.pos.z };
  m.world.damage(alvo, 1e6, m.player);
  run(m, 0.2, keepP); assert.equal(alvo.alive, false);
  run(m, TREINO_RESPAWN.corpo + 0.3, keepP);
  assert.ok(!m.world.combatants.includes(alvo), "o corpo sai de cena");
  run(m, TREINO_RESPAWN.volta, keepP);
  const novo = horda(m).filter((c) => c.cls === "tank");
  assert.equal(novo.length, 1); assert.equal(novo[0].alive, true); assert.equal(novo[0].hp, novo[0].maxHp);
  assert.ok(dist2D(novo[0].pos, { ...home, y: 0 }) < 6.5, "no mesmo posto");

  const b = spar(m)[0]; b.hp = 5; m.world.damage(b, 1e6, m.player);
  run(m, 0.2, keepP); assert.equal(b.alive, false);
  run(m, TREINO_RESPAWN.volta + 0.5, keepP);
  assert.equal(b.alive, true); assert.equal(b.hp, b.maxHp);
});

test("treino: o Sparring luta de verdade quando o jogador entra na arena", () => {
  const m = mk("colosso"); const z = zonaDe("sparring"); goTo(m, z.x, z.z);
  const hp0 = m.player.maxHp; let hurt = 0;
  run(m, 15, () => { if (m.player.hp < hp0) hurt += hp0 - m.player.hp; m.player.hp = hp0; });
  assert.ok(hurt > 0, "os bots causam dano");
});

test("treino: cada zona tem só um tipo de combate e os postos ficam dentro do próprio círculo", () => {
  const melee = new Set(["scout", "leaper", "tank"]), tiro = new Set(["gunner", "sniper"]);
  for (const q of TREINO_HORDA) {
    const z = zonaDe(q.zona);
    assert.ok(Math.hypot(q.x - z.x, q.z - z.z) <= z.r - 1, `${q.cls} em ${q.zona} cabe no círculo`);
    if (q.zona === "corpo") assert.ok(melee.has(q.cls), `${q.cls} é de perto`);
    if (q.zona === "atiradores") assert.ok(tiro.has(q.cls), `${q.cls} atira`);
    if (q.zona === "aereos") assert.equal(q.cls, "drone");
  }
  const sp = zonaDe("sparring");
  for (const q of TREINO_SPARRING) assert.ok(Math.hypot(q.x - sp.x, q.z - sp.z) <= sp.r - 1, "herói do Sparring cabe no círculo");
});

test("treino: as zonas de inimigos ficam longe o bastante para nunca acordarem juntas", () => {
  const inim = TREINO_ZONAS.filter((z) => z.disco);
  assert.ok(inim.length >= 4);
  for (const a of inim) for (const b of inim) {
    if (a.id >= b.id) continue;
    // quem acorda na zona A (raio + ACORDA) não pode alcançar o círculo da zona B, nem o herói ferido que desiste só depois de LARGADA
    const alcance = a.r + TREINO_ACORDA + (b.r + TREINO_ACORDA) * TREINO_LARGADA;
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > alcance * 0.55, `${a.id} e ${b.id} estão separadas (${Math.hypot(a.x - b.x, a.z - b.z).toFixed(0)} m)`);
  }
  const m = mk(), R = m.map.radius;
  for (const z of TREINO_ZONAS) assert.ok(Math.hypot(z.x, z.z) + z.r < R, `${z.id} cabe dentro do mapa`);
});

test("treino: lutar numa zona não acorda os inimigos das outras", () => {
  const m = mk("colosso"); const z = zonaDe("corpo"); goTo(m, z.x, z.z);
  const others = horda(m).concat(spar(m)).filter((c) => { const h = c.cls ? TREINO_HORDA.find((q) => Math.hypot(q.x - c.pos.x, q.z - c.pos.z) < 1) : null; return !(h && h.zona === "corpo"); });
  const far = others.filter((c) => dist2D(c.pos, m.player.pos) > 30);
  assert.ok(far.length >= 5, `há inimigos das outras zonas para medir (${far.length})`);
  const start = new Map(far.map((c) => [c.id, { ...c.pos }]));
  run(m, 10, () => { m.player.hp = m.player.maxHp; });
  for (const c of far) assert.ok(dist2D(c.pos, start.get(c.id)!) < 7, `${c.id} segue no posto`);
});
