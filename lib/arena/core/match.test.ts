import test from "node:test";
import assert from "node:assert/strict";
import { Match, RULES } from "./match.ts";
import { emptyInput, type Combatant } from "./kit.ts";
import { MINION, minionKit, partyScale, pickSpawnSet, wavePlan, planTotal, BOSS_HP_MULT, BOSS_SCALE, bossHero, bossHpScale } from "./horde.ts";
import { HEROES } from "../heroes/index.ts";
import { loadRecord, nextRecord, saveRecord, HORDE_KEY } from "../records.ts";
import { dist2D, v } from "./math.ts";
import type { GameModeId } from "./types";
import { makeCombatant } from "./world.ts";

type Diff = "facil" | "medio" | "dificil";
const mk = (mode: GameModeId, difficulty: Diff = "medio") => new Match({ mode, hero: "bastiao", difficulty, seed: 5 });
const run = (m: Match, sec: number, each?: () => void) => { const n = Math.round(sec * 60); for (let i = 0; i < n && m.phase !== "over"; i++) { each?.(); m.step(emptyInput()); } };
const live = (m: Match) => run(m, RULES.countdown + 0.05);
const bots = (m: Match) => m.world.combatants.filter((c) => c !== m.player && c.ctrl === "bot");
const stunBots = (m: Match) => { for (const c of bots(m)) { m.world.applyStatus(c, "stun", 1e6, 1); c.moveLock = true; c.vel = { x: 0, y: 0, z: 0 }; } };
/** Mantém cada combatente no ponto: kits de herói podem se mover sozinhos mesmo atordoados. */
const pin = (list: [Combatant, { x: number; z: number }][]) => () => { for (const [c, p] of list) { c.pos = { x: p.x, y: 0, z: p.z }; c.vel = { x: 0, y: 0, z: 0 }; } };
const kill = (m: Match, c: Combatant, by: Combatant = m.player) => { m.world.damage(c, 1e6, by); };
const phase = (m: Match) => m.phase as string;

// ---------------------------------------------------------------- TREINO
test("treino: sem tempo, 3 alvos a 12, 18 e 24 m (x = -8, 0, +8) e o jogador nasce em z=14", () => {
  const m = mk("treino"); live(m);
  const d = (id: string) => m.world.combatants.find((c) => c.id === id)!;
  assert.deepEqual([d("dummy0"), d("dummy1"), d("dummy2")].map((c) => Math.round(dist2D(c.pos, { x: 0, y: 0, z: 14 }))), [12, 18, 24]);
  assert.equal(m.snapshot().timer, null);
  run(m, 120);
  assert.notEqual(phase(m), "over");
});

test("treino: o alvo do meio anda em zigue-zague e o último atira em projéteis", () => {
  const m = mk("treino"); live(m);
  const z = m.world.combatants.find((c) => c.id === "dummy1")!;
  const xs: number[] = [];
  run(m, 4, () => xs.push(z.pos.x));
  assert.ok(Math.max(...xs) - Math.min(...xs) > 4, "varre a lateral");
  const shooter = m.world.combatants.find((c) => c.id === "dummy2")!;
  let shots = 0;
  run(m, 7, () => { if (m.world.projectiles.some((p) => p.owner === shooter)) shots++; });
  assert.ok(shots > 0);
});

test("treino: a vida volta 2 s depois de sair de combate; com poderes infinitos as recargas nem contam", () => {
  const m = mk("treino"); live(m);
  const p = m.player, d0 = m.world.combatants.find((c) => c.id === "dummy0")!;
  m.world.combatants.find((c) => c.id === "dummy2")!.alive = false;
  m.toggleInfinito(); // recarga normal: a vida volta, a recarga corre no ritmo da partida
  m.world.damage(p, 100, d0);
  p.cd.Q = 6;
  run(m, 1.5);
  assert.ok(p.hp < p.maxHp && p.cd.Q > 3, "ainda em combate");
  run(m, 1.2);
  assert.equal(p.hp, p.maxHp);
  assert.ok(p.cd.Q > 1, "a recarga normal não zera sozinha");
  m.toggleInfinito();
  m.step(emptyInput());
  assert.equal(p.cd.Q, 0, "infinito zera na hora");
});

test("treino: H troca o herói sem sair, U enche a Ultimate, e os alvos mostram dano total e DPS", () => {
  const m = mk("treino"); live(m);
  m.cycleHero();
  assert.equal(m.hero, "estrondo");
  assert.equal(m.player.maxHp, HEROES.estrondo.hp);
  assert.equal(m.player.hero, "estrondo");
  m.fillUlt();
  assert.equal(m.player.ult, 100);
  const d0 = m.world.combatants.find((c) => c.id === "dummy0")!;
  m.world.damage(d0, 90, m.player); m.step(emptyInput());
  m.world.damage(d0, 30, m.player); m.step(emptyInput());
  const info = m.dummyInfo("dummy0")!;
  assert.equal(info.total, 120);
  assert.equal(info.dps, 40);
  const duelo = mk("duelo"); duelo.swapHero("estrondo");
  assert.equal(duelo.hero, "bastiao", "só o treino permite trocar");
});

test("treino: alvo derrubado renasce e a regeneração dele não tem limite de partida", () => {
  const m = mk("treino"); live(m);
  const d0 = m.world.combatants.find((c) => c.id === "dummy0")!;
  kill(m, d0); m.step(emptyInput());
  assert.equal(d0.alive, false);
  run(m, RULES.treino.dummyRespawn + 0.1);
  assert.equal(d0.alive, true);
  assert.equal(d0.hp, d0.maxHp);
});

// ---------------------------------------------------------------- DUELO
test("duelo: 90 s por rodada, contagem 3-2-1, 2 pedestais de cura (+100/20 s) e 1 de Ultimate (+25%/30 s)", () => {
  const m = mk("duelo");
  assert.equal(m.phase, "countdown"); assert.equal(m.snapshot().countdown, 3);
  assert.equal(m.roundTimer, 90);
  const kinds = m.orbs.map((o) => `${o.kind}:${o.amount}:${o.respawn}`).sort();
  assert.deepEqual(kinds, ["health:100:20", "health:100:20", "ult:25:30"]);
  assert.equal(m.world.combatants.filter((c) => c.hero !== "dummy").length, 2);
});

test("duelo: vencer 2 rodadas encerra, cada rodada reseta vida, cooldowns e posição", () => {
  const m = mk("duelo"); live(m);
  m.player.hp = 100; m.player.cd.Q = 5;
  kill(m, bots(m)[0]); m.step(emptyInput());
  assert.equal(m.scores.a, 1); assert.equal(phase(m), "roundEnd");
  run(m, 3.1 + RULES.countdown + 0.1);
  assert.equal(m.round, 2);
  assert.equal(m.player.hp, m.player.maxHp);
  assert.equal(m.player.cd.Q, 0);
  assert.equal(m.roundTimer > 85, true);
  assert.ok(bots(m)[0].alive && bots(m)[0].hp === bots(m)[0].maxHp);
  kill(m, bots(m)[0]); m.step(emptyInput());
  assert.equal(phase(m), "over"); assert.equal(m.result, "win");
  assert.equal(m.summary().rows.find((r) => r.you)!.kills, 2);
});

test("duelo: perder 2 rodadas é derrota", () => {
  const m = mk("duelo"); live(m);
  for (let r = 0; r < 2; r++) { kill(m, m.player, bots(m)[0]); m.step(emptyInput()); if (phase(m) === "roundEnd") run(m, 3.1 + RULES.countdown + 0.1); }
  assert.equal(phase(m), "over"); assert.equal(m.result, "lose");
});

test("duelo: tempo esgotado com os dois vivos ativa a Morte Súbita; o anel fecha em 15 s e fora dele dói", () => {
  const m = mk("duelo"); live(m); stunBots(m);
  run(m, 90.2);
  assert.equal(phase(m), "suddenDeath"); assert.equal(m.overtime, true);
  assert.ok(m.banners.some((b) => b.kind === "sudden"));
  const r0 = m.zoneRadius!;
  assert.ok(r0 <= m.map.radius && r0 > m.map.radius - 3, "começa quase do tamanho da arena");
  m.player.pos = { x: 0, y: 0, z: 0 };
  const far = [...m.map.spawnsA, ...m.map.spawnsB].reduce((a, b) => (Math.hypot(a.x, a.z) > Math.hypot(b.x, b.z) ? a : b)); // o ponto de nascimento mais longe do centro
  bots(m)[0].pos = { x: far.x, y: 0, z: far.z };
  run(m, 8);
  // o rival fica fora do anel e cai antes dos 15 s; por isso conferimos o anel no meio do caminho
  const k = Math.min(1, (m.world.time - m.overtimeAt) / RULES.overtime.ring);
  assert.ok(k > 0.4 && k < 1, "anel ainda fechando");
  assert.ok(Math.abs(m.zoneRadius! - (m.map.radius + (RULES.overtime.minRadius - m.map.radius) * k)) < 0.2, `raio ${m.zoneRadius}`);
  assert.equal(m.player.hp, m.player.maxHp, "dentro da zona segura não toma dano");
  const foe = bots(m)[0];
  assert.ok(foe.hp < foe.maxHp, "fora da zona toma dano contínuo");
  run(m, 20);
  assert.equal(m.scores.a >= 1 || phase(m) === "over", true, "o rival no escuro acaba caindo e a rodada fecha");
});

test("duelo: pedestais de cura ficam bloqueados nos 15 s iniciais, dão +100 HP e voltam em 20 s", () => {
  const m = mk("duelo"); live(m); stunBots(m);
  const orb = m.orbs.find((o) => o.kind === "health")!;
  m.player.hp = 100; m.player.pos = { ...orb.pos };
  m.step(emptyInput());
  assert.equal(m.player.hp, 100, "trancado no começo do round");
  m.player.pos = { ...m.map.spawnsA[0] }; // longe dos dois pedestais
  run(m, 15.2);
  m.player.hp = 100; m.player.pos = { ...orb.pos };
  m.step(emptyInput());
  assert.equal(m.player.hp, 200);
  assert.ok(Math.abs(orb.readyAt - m.world.time - 20) < 0.05);
  m.player.hp = 100; m.step(emptyInput());
  assert.equal(m.player.hp, 100, "em recarga");
  m.player.pos = { ...m.map.spawnsA[0] };
  run(m, 20.1); m.player.hp = 100; m.player.pos = { ...orb.pos }; m.step(emptyInput());
  assert.equal(m.player.hp, 200);
});

// ---------------------------------------------------------------- ARENA 2v2
test("arena 2v2: 120 s por rodada, 2 curas (+100/18 s) e 2 cristais de recarga (-3 s/18 s)", () => {
  const m = mk("arena2v2");
  assert.equal(m.roundTimer, 120);
  assert.deepEqual(m.orbs.map((o) => `${o.kind}:${o.amount}:${o.respawn}`).sort(), ["cdr:3:18", "cdr:3:18", "health:100:18", "health:100:18"]);
  assert.equal(m.world.combatants.filter((c) => c.team === "a").length, 2);
  assert.equal(m.world.combatants.filter((c) => c.team === "b").length, 2);
});

test("arena 2v2: aliado caído deixa sinalizador de 6 s; parceiro perto por 2,5 s revive com 50% de vida", () => {
  const m = mk("arena2v2"); live(m); stunBots(m);
  const ally = bots(m).find((c) => c.team === "a")!;
  kill(m, ally, bots(m).find((c) => c.team === "b")!); m.step(emptyInput());
  assert.equal(m.beacons.length, 1);
  assert.ok(Math.abs(m.beacons[0].expires - m.world.time - RULES.revive.life) < 0.1);
  m.player.pos = { ...m.beacons[0].pos, x: m.beacons[0].pos.x + 1 };
  run(m, 2.3); assert.equal(ally.alive, false, "ainda não");
  run(m, 0.4);
  assert.equal(ally.alive, true);
  assert.ok(Math.abs(ally.hp - ally.maxHp * 0.5) < 1);
  assert.equal(m.beacons.length, 0);
});

test("arena 2v2: tomar dano reinicia a contagem do revive e o sinalizador some em 6 s", () => {
  const m = mk("arena2v2"); live(m); stunBots(m);
  const foe = bots(m).find((c) => c.team === "b")!, ally = bots(m).find((c) => c.team === "a")!;
  kill(m, ally, foe); m.step(emptyInput());
  m.player.pos = { ...m.beacons[0].pos };
  run(m, 2);
  m.world.damage(m.player, 5, foe); m.step(emptyInput());
  assert.equal(m.beacons[0].progress, 0, "dano zera");
  m.player.pos = { x: 20, y: 0, z: 20 };
  run(m, 6.2);
  assert.equal(m.beacons.length, 0); assert.equal(ally.alive, false);
});

test("arena 2v2: derrubar os dois rivais ganha a rodada; 2 rodadas vencem; sem tempo vem Morte Súbita", () => {
  const m = mk("arena2v2"); live(m); stunBots(m);
  run(m, 120.2);
  assert.equal(phase(m), "suddenDeath");
  for (const f of bots(m).filter((c) => c.team === "b")) kill(m, f);
  m.step(emptyInput());
  assert.equal(m.scores.a, 1);
});

// ---------------------------------------------------------------- DOMINAÇÃO
test("dominação: zona de 8 m, 4 minutos, 3v3 e curas/Ultimate pelo mapa", () => {
  const m = mk("dominacao");
  assert.equal(m.map.point.r, 8);
  assert.equal(m.roundTimer, 240);
  assert.equal(m.world.combatants.filter((c) => c.team === "a").length, 3);
  assert.equal(m.world.combatants.filter((c) => c.team === "b").length, 3);
  assert.ok(m.orbs.length >= 2);
});

test("dominação: 3 s sozinho para capturar e depois +1,5% por segundo; disputada não pontua", () => {
  const m = mk("dominacao"); live(m); stunBots(m);
  for (const c of bots(m)) c.pos = { x: 20, y: 0, z: 0 };
  m.player.pos = { x: 0, y: 0, z: 0 };
  run(m, 2.9); assert.equal(m.snapshot().control!.team, null);
  run(m, 0.3); assert.equal(m.snapshot().control!.team, "a");
  const a0 = m.snapshot().control!.pctA;
  run(m, 10);
  const gain = m.snapshot().control!.pctA - a0;
  assert.ok(Math.abs(gain - 15) < 0.6, `ganhou ${gain}`);
  const foe = bots(m).find((c) => c.team === "b")!; foe.pos = { x: 1, y: 0, z: 1 };
  const frozen = m.snapshot().control!.pctA;
  run(m, 3);
  assert.equal(m.snapshot().control!.contested, true);
  assert.equal(m.snapshot().control!.pctA, frozen);
});

test("dominação: 100% vence (~66 s de controle limpo) e o rival ganha se chegar antes", () => {
  const m = mk("dominacao"); live(m); stunBots(m);
  run(m, 3 + 100 / 1.5 + 2, pin([[m.player, { x: 0, z: 0 }], ...bots(m).map((c): [Combatant, { x: number; z: number }] => [c, { x: 20, z: 0 }])]));
  assert.equal(phase(m), "over"); assert.equal(m.result, "win");
  const l = mk("dominacao"); live(l); stunBots(l);
  l.player.pos = { x: 20, y: 0, z: 20 };
  const foe = bots(l).find((c) => c.team === "b")!; foe.pos = { x: 0, y: 0, z: 0 };
  for (const c of bots(l)) if (c !== foe) c.pos = { x: -20, y: 0, z: 0 };
  run(l, 3 + 100 / 1.5 + 2);
  assert.equal(l.result, "lose");
});

test("dominação: Prorrogação segura em 99% enquanto o rival estiver na zona", () => {
  const m = mk("dominacao"); live(m); stunBots(m);
  const foe = bots(m).find((c) => c.team === "b")!;
  const far = bots(m).map((c): [Combatant, { x: number; z: number }] => [c, { x: 20, z: 0 }]);
  const where = { foe: { x: 20, z: 0 } };
  const hold = () => pin([[m.player, { x: 0, z: 0 }], ...far, [foe, where.foe]])();
  run(m, 3.3, hold);
  const ctl = (m as unknown as { control: { pctA: number } }).control;
  ctl.pctA = 99.2;
  run(m, 0.05, hold);
  where.foe = { x: 2, z: 0 };
  run(m, 1.5, hold);
  assert.equal(phase(m), "live");
  assert.equal(m.snapshot().control!.overtime, true);
  assert.ok(m.snapshot().control!.pctA <= 99.01);
  where.foe = { x: 20, z: 0 };
  run(m, 2, hold);
  assert.equal(phase(m), "over"); assert.equal(m.result, "win");
});

test("dominação: tempo esgotado vence quem tem mais %; empate prorroga", () => {
  const m = mk("dominacao"); live(m); stunBots(m);
  const ctl = (m as unknown as { control: { pctA: number; pctB: number } }).control;
  ctl.pctA = 40; ctl.pctB = 20; m.roundTimer = 0.05;
  for (const c of bots(m)) c.pos = { x: 20, y: 0, z: 0 };
  m.player.pos = { x: -20, y: 0, z: 0 };
  run(m, 0.2);
  assert.equal(m.result, "win");
  const t = mk("dominacao"); live(t); stunBots(t);
  t.roundTimer = 0.05; run(t, 0.3);
  assert.equal(phase(t), "live"); assert.equal(t.overtime, true);
});

test("dominação: morreu, renasce na base em 5 s com 2 s de proteção", () => {
  const m = mk("dominacao"); live(m); stunBots(m);
  const foe = bots(m).find((c) => c.team === "b")!;
  kill(m, m.player, foe); m.step(emptyInput());
  assert.equal(m.player.alive, false);
  run(m, 4.8); assert.equal(m.player.alive, false);
  run(m, 0.4);
  assert.equal(m.player.alive, true);
  assert.ok(m.world.hasStatus(m.player, "intangible"));
  assert.ok(dist2D(m.player.pos, m.map.spawnsA[0]) < 0.5, "base do lado dele");
  run(m, 2.1);
  assert.equal(m.world.hasStatus(m.player, "intangible"), false);
});

// ---------------------------------------------------------------- CAOS
test("caos: você + 3 rivais, 12 abates ou 3 minutos, e todos contra todos", () => {
  const m = mk("caos");
  assert.equal(m.world.combatants.length, 4);
  assert.equal(m.roundTimer, 180);
  const foes = m.world.enemiesOf(m.player); assert.equal(foes.length, 3);
  assert.ok(m.world.enemiesOf(foes[0]).includes(foes[1]), "rival também ataca rival");
});

test("caos: 12 abates vencem; o rival com 12 vence primeiro", () => {
  const m = mk("caos"); live(m); stunBots(m);
  const foe = bots(m)[0];
  for (let i = 0; i < 12; i++) { foe.alive = true; foe.hp = 10; kill(m, foe); m.step(emptyInput()); }
  assert.equal(phase(m), "over"); assert.equal(m.result, "win");
  const l = mk("caos"); live(l); stunBots(l);
  const f = bots(l)[0];
  for (let i = 0; i < 12; i++) { l.player.alive = true; l.player.hp = 10; kill(l, l.player, f); l.step(emptyInput()); }
  assert.equal(l.result, "lose");
});

test("caos: Sifão (+60 HP e -2 s de recarga por abate) e bônus de +15% de Ultimate ao derrubar o líder", () => {
  const m = mk("caos"); live(m); stunBots(m);
  const [f1, f2] = bots(m);
  m.player.hp = 100; m.player.cd.Q = 6; m.player.cd.R = 0;
  kill(m, f1); m.step(emptyInput());
  assert.equal(m.player.hp, 160);
  assert.ok(m.player.cd.Q < 4.1 && m.player.cd.Q > 3.8);
  assert.equal(m.leaderId, "player");
  f2.ult = 0;
  m.player.hp = 100;
  kill(m, m.player, f2); m.step(emptyInput());
  assert.equal(f2.ult >= 15, true);
});

test("caos: respawn em 3 s num ponto longe dos rivais; vence quem tem mais abates em 3 min", () => {
  const m = mk("caos"); live(m); stunBots(m);
  kill(m, m.player, bots(m)[0]); m.step(emptyInput());
  run(m, 2.9); assert.equal(m.player.alive, false);
  run(m, 0.3); assert.equal(m.player.alive, true);
  const nearest = Math.min(...bots(m).map((c) => dist2D(c.pos, m.player.pos)));
  assert.ok(nearest > 12, `longe: ${nearest}`);
  const t = mk("caos"); live(t); stunBots(t);
  kill(t, bots(t)[0]); t.step(emptyInput());
  t.roundTimer = 0.05; run(t, 0.2);
  assert.equal(t.result, "win");
  const e = mk("caos"); live(e); stunBots(e);
  e.roundTimer = 0.05; run(e, 0.2);
  assert.equal(phase(e), "live"); assert.equal(e.overtime, true);
  kill(e, bots(e)[0]); run(e, 0.1);
  assert.equal(phase(e), "over");
});

// ---------------------------------------------------------------- HORDA
test("horda: composição das ondas e chefes a cada 5", () => {
  const w1 = wavePlan(1), w4 = wavePlan(4), w5 = wavePlan(5), w10 = wavePlan(10);
  assert.ok(w1.scout >= 3 && w1.gunner === 0 && w1.tank === 0);
  assert.ok(w4.gunner >= 1 && w4.tank >= 1);
  assert.equal(w5.isBoss, true); assert.equal(w5.boss, 1);
  assert.equal(w10.boss, 1);
  assert.equal(wavePlan(20).boss, 1); assert.equal(wavePlan(25).boss, 2);
  assert.deepEqual([5, 10, 15, 20].map((w) => bossHero(w, 0)), ["armadura", "bastiao", "estrondo", "tecelao"]);
  assert.equal(bossHpScale(20), 1); assert.ok(Math.abs(bossHpScale(25) - 1.2) < 1e-9); assert.ok(Math.abs(bossHpScale(45) - 1.4) < 1e-9);
  assert.ok(wavePlan(12).hpScale > wavePlan(2).hpScale);
  assert.ok(planTotal(wavePlan(9)) > planTotal(wavePlan(1)));
});

test("horda: você + 3 aliados, 5 s antes da onda 1, depois inimigos das 3 classes", () => {
  const m = mk("horda");
  assert.equal(m.world.combatants.filter((c) => c.team === "a").length, 4);
  run(m, RULES.countdown + RULES.horda.firstBreak + 0.3);
  assert.equal(m.wave, 1);
  assert.equal(m.snapshot().wave, 1);
  const foes = m.world.combatants.filter((c) => c.team === "b");
  assert.equal(foes.length, planTotal(wavePlan(1)));
  assert.ok(foes.every((c) => c.cls === "scout"));
  // a onda 4 traz as outras classes, com os números do catálogo
  const m4 = mk("horda");
  const spawn = (m4 as unknown as { hordeSpawn(p: unknown): void }).hordeSpawn.bind(m4);
  spawn(wavePlan(4));
  const cls = m4.world.combatants.filter((c) => c.cls);
  for (const k of ["scout", "gunner", "tank"] as const) assert.ok(cls.some((c) => c.cls === k), k);
  const tank = cls.find((c) => c.cls === "tank")!;
  assert.ok(tank.maxHp >= MINION.tank.hp * 0.9 && Math.abs(tank.height - MINION.tank.height * (tank.scale ?? 1)) < 1e-9);
});

test("horda: intervalo de 8 s ao limpar, com 4 suprimentos táticos e aliados caídos de volta", () => {
  const m = mk("horda");
  run(m, RULES.countdown + RULES.horda.firstBreak + 0.3);
  const ally = m.world.combatants.find((c) => c.team === "a" && c !== m.player)!;
  kill(m, ally, m.world.combatants.find((c) => c.team === "b")!);
  for (const f of m.world.combatants.filter((c) => c.team === "b" && c.alive)) kill(m, f);
  m.step(emptyInput());
  assert.equal(m.hs.phase, "break");
  assert.equal(m.snapshot().breakIn, 8);
  assert.equal(ally.alive, true, "revive no intervalo");
  assert.equal(m.orbs.filter((o) => o.active && o.kind === "supply").length, 4);
  const pv = m.snapshot().preview; // o aviso grande do intervalo vem no snapshot (não é mais um banner)
  assert.ok(pv && pv.wave === 2 && pv.total > 0, "intervalo anuncia a onda 2");
  run(m, 8.2);
  assert.equal(m.wave, 2);
  assert.equal(m.orbs.some((o) => o.active), false, "orbes somem quando a onda começa");
});

test("horda: onda 5 invoca o chefe sombrio (3x vida, escala 1,15) e a barra de chefe aparece", () => {
  const m = mk("horda");
  m.wave = 4; m.hs.phase = "break"; m.hs.timer = 0.01; m.phase = "live";
  run(m, 0.2);
  assert.equal(m.wave, 5);
  const boss = m.world.combatants.find((c) => c.boss)!;
  assert.ok(boss);
  assert.equal(boss.maxHp, Math.round(HEROES[boss.hero as keyof typeof HEROES].hp * BOSS_HP_MULT * partyScale(1, 3).boss)); // 1 pessoa + 3 bots
  assert.equal(boss.scale, BOSS_SCALE);
  const s = m.snapshot();
  assert.ok(s.boss && s.boss.max === boss.maxHp && /Sombrio/.test(s.boss.nome));
  assert.ok(m.banners.some((b) => b.kind === "boss"));
});

test("horda: chefe derrotado levanta os aliados e dá Sobrecarga da Vitória (+20% de recarga por 12 s)", () => {
  const m = mk("horda");
  m.wave = 4; m.hs.phase = "break"; m.hs.timer = 0.01; m.phase = "live";
  run(m, 0.2);
  const boss = m.world.combatants.find((c) => c.boss)!;
  const ally = m.world.combatants.find((c) => c.team === "a" && c !== m.player)!;
  kill(m, ally, boss);
  assert.equal(ally.alive, false);
  kill(m, boss);
  m.step(emptyInput());
  assert.equal(ally.alive, true, "aliado caído volta quando o chefe cai");
  assert.ok(ally.hp > ally.maxHp * 0.7);
  assert.ok(m.world.hasStatus(m.player, "overcharge") && m.world.hasStatus(ally, "overcharge"));
  assert.ok(m.banners.some((b) => /SOBRECARGA/.test(b.text)));
  m.player.cd.Q = 5; run(m, 1);
  assert.ok(m.player.cd.Q < 3.9, "recarga mais rápida: 5 s - 1 s - 0,2 s de bônus");
  run(m, 12);
  assert.equal(m.world.hasStatus(m.player, "overcharge"), false, "o bônus acaba em 12 s");
});

test("horda: acerto no escudo do Blindado vem marcado como reduzido e nas costas como crítico", () => {
  const m = mk("horda");
  m.wave = 5; m.hs.phase = "break"; m.hs.timer = 0.01; m.phase = "live";
  const spawn = (m as unknown as { hordeSpawn(p: unknown): void }).hordeSpawn.bind(m);
  spawn(wavePlan(6));
  const tank = m.world.combatants.find((c) => c.cls === "tank")!;
  tank.pos = { x: 0, y: 0, z: 0 }; tank.yaw = 0; // olha para -z
  const src = m.player; src.pos = { x: 0, y: 0, z: -5 };
  const front = m.world.damage(tank, 100, src, { from: { ...src.pos } });
  assert.ok(Math.abs(front - 25) < 1e-6, "escudo frontal corta 75%");
  src.pos = { x: 0, y: 0, z: 5 };
  const back = m.world.damage(tank, 100, src, { from: { ...src.pos } });
  assert.equal(back, 100);
  const hits = (m.world.events as { kind: string; data: { shield?: boolean; back?: boolean } }[]).filter((e) => e.kind === "hit");
  assert.ok(hits.some((e) => e.data.shield) && hits.some((e) => e.data.back));
});

test("horda: todos os aliados caídos encerram a partida com a onda alcançada", () => {
  const m = mk("horda");
  run(m, RULES.countdown + RULES.horda.firstBreak + 0.3);
  const foe = m.world.combatants.find((c) => c.team === "b")!;
  for (const c of m.world.combatants.filter((x) => x.team === "a")) kill(m, c, foe);
  m.step(emptyInput());
  assert.equal(phase(m), "over");
  const s = m.summary();
  assert.equal(s.wave, 1);
  assert.equal(s.rows.length, 4);
});

test("horda: recorde de onda e de abates vai para o localStorage", () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  assert.deepEqual(loadRecord(store), { bestWave: 0, bestKills: 0 });
  const a = nextRecord(loadRecord(store), 7, 31);
  assert.equal(a.newWave, true); assert.equal(a.newKills, true);
  saveRecord(a.record, store);
  assert.ok(mem.has(HORDE_KEY));
  const b = nextRecord(loadRecord(store), 5, 40);
  assert.equal(b.newWave, false); assert.equal(b.newKills, true);
  assert.deepEqual(b.record, { bestWave: 7, bestKills: 40 });
  assert.deepEqual(loadRecord({ getItem: () => "lixo{" }), { bestWave: 0, bestKills: 0 });
});

// ---------------------------------------------------------------- GERAL
test("todos os 6 modos montam o elenco certo, saem da contagem e têm placar próprio", () => {
  const sizes: Record<GameModeId, number> = { treino: 3, /* jogador + os 2 heróis do Sparring */ duelo: 2, arena2v2: 4, dominacao: 6, caos: 4, horda: 4 };
  for (const mode of Object.keys(sizes) as GameModeId[]) {
    const m = mk(mode);
    assert.equal(m.world.combatants.filter((c) => c.hero !== "dummy").length, sizes[mode], mode);
    // o treino livre não tem contagem: já nasce valendo
    assert.equal(m.phase, mode === "treino" ? "live" : "countdown", mode);
    run(m, 3.2);
    assert.ok(phase(m) === "live" || phase(m) === "over", mode);
    const s = m.snapshot();
    assert.equal(s.mode, mode);
    if (mode === "caos") assert.equal(s.board.length, 4);
    if (mode === "dominacao") assert.ok(s.control);
    if (mode === "treino") assert.ok(s.dps);
  }
});

test("treino livre nasce ao vivo, sem contagem nem banner de início", () => {
  const m = mk("treino");
  assert.equal(m.phase, "live");
  assert.equal(m.snapshot().countdown, 0);
  assert.equal(m.drainUi().banners.length, 0);
});

test("finishNow: o líder encerra e vale o placar de agora; no treino não faz nada", () => {
  const t = mk("treino"); t.finishNow(); assert.notEqual(phase(t), "over");
  const m = mk("caos"); live(m);
  const alvo = bots(m)[0]; kill(m, alvo); // o jogador abate um: lidera sozinho
  m.finishNow();
  assert.equal(phase(m), "over");
  assert.equal(m.summary().result, "win");
  const d = mk("duelo"); live(d); d.finishNow(); // 0 x 0: desempata por dano, sem dano = empate
  assert.equal(phase(d), "over"); assert.equal(d.summary().result, "end");
});

test("réplica não mostra banner de abertura (quem entra no meio não vê a partida recomeçar)", () => {
  const r = new Match({ mode: "caos", hero: "bastiao", difficulty: "medio", seed: 5, replica: true });
  assert.equal(r.drainUi().banners.length, 0);
  const h = mk("caos");
  assert.equal(h.drainUi().banners.length, 1, "o anfitrião continua anunciando o início");
});

test("avisos iguais não empilham: Sentido Aranha aparece uma vez por janela de 2 s", () => {
  const m = mk("duelo"); live(m);
  const alert = (m as unknown as { alert(t: string, tone: string): void }).alert.bind(m);
  alert("Sentido Aranha", "info"); alert("Sentido Aranha", "info"); alert("Sentido Aranha", "info");
  assert.equal(m.drainUi().alerts.length, 1);
  run(m, 2.1); alert("Sentido Aranha", "info");
  assert.equal(m.drainUi().alerts.length, 1);
});

test("bots aliados podem repetir herói, inclusive o do jogador", () => {
  const m = new Match({ mode: "horda", hero: "tecelao", difficulty: "medio", allies: ["tecelao", "tecelao", "armadura"] });
  const aliados = m.world.combatants.filter((c) => c.team === "a" && c.id !== "player");
  assert.deepEqual(aliados.map((c) => c.hero), ["tecelao", "tecelao", "armadura"]);
  assert.equal(new Set(m.world.combatants.map((c) => c.id)).size, m.world.combatants.length, "ids únicos");
});

test("balanceamento por tamanho do grupo: mais gente, mais inimigos, mais vida e chefe maior", () => {
  const solo = partyScale(1, 0), duo = partyScale(2, 0), trio = partyScale(3, 0), quad = partyScale(4, 0);
  for (const wave of [1, 3, 8, 12]) {
    const t = [solo, duo, trio, quad].map((p) => planTotal(wavePlan(wave, p)));
    assert.ok(t[0] <= t[1] && t[1] <= t[2] && t[2] <= t[3], `onda ${wave}: ${t}`);
  }
  assert.ok(planTotal(wavePlan(10, solo)) >= 4);
  assert.ok(solo.hp < duo.hp && duo.hp < trio.hp && trio.hp < quad.hp);
  assert.ok(solo.boss < duo.boss && duo.boss < trio.boss && trio.boss < quad.boss);
  assert.ok(solo.maxEnemies < quad.maxEnemies && quad.maxEnemies <= 40);
  assert.ok(trio.extraTank > duo.extraTank && quad.portals === 1 && solo.portals === 0);
  // sozinho com 3 bots pesa como ~2 pessoas, não como 4
  assert.ok(Math.abs(partyScale(1, 3).n - 2.2) < 1e-9);
});

test("portais de invasão variam: de 1 a todos, nunca o mesmo conjunto duas ondas seguidas, todos aparecem", () => {
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const labels = ["N", "S", "L", "O"];
  let prev: string[] = []; const seen = new Set<string>(); const sizes = new Set<number>(); let repeated = 0;
  for (let wave = 1; wave <= 200; wave++) {
    const r = pickSpawnSet(rng, labels, prev, wave, 2.2);
    assert.ok(r.labels.length >= 1 && r.labels.length <= 4);
    assert.equal(r.weights.length, r.labels.length);
    if (r.labels.length === prev.length && r.labels.every((l) => prev.includes(l))) repeated++;
    r.labels.forEach((l) => seen.add(l)); sizes.add(r.labels.length); prev = r.labels;
  }
  assert.deepEqual([...sizes].sort(), [1, 2, 3, 4]);
  assert.equal(seen.size, 4);
  assert.ok(repeated <= 6, `repetiu ${repeated} vezes`);
});

test("Saltador pousa em área em cima do alvo; Franco-atirador demora 1,1 s e erra quem saiu da linha", () => {
  const m = mk("horda");
  m.phase = "live"; m.hs.phase = "break"; m.hs.timer = 999;
  const w = m.world, p = w.combatants.find((c) => c.id === "player")!;
  for (const c of w.combatants) if (c.id !== "player") c.pos.x = 999;
  p.pos.x = 0; p.pos.z = 0;
  const add = (cls: "leaper" | "sniper", x: number, z: number) => {
    const c = w.add(makeCombatant(`t${cls}`, "dummy", "b", MINION[cls].hp, v(x, 0, z), "bot"), minionKit(cls));
    c.cls = cls; c.radius = MINION[cls].radius; c.height = MINION[cls].height; return c;
  };
  const leap = add("leaper", 0, 11);
  const hp0 = p.hp; let airborne = false;
  for (let i = 0; i < 60 * 3 && p.hp === hp0; i++) { m.step(emptyInput()); if (!leap.grounded && leap.pos.y > 0.5) airborne = true; }
  assert.ok(airborne, "saltou");
  assert.ok(p.hp < hp0, "o pouso machuca em área");
  assert.ok(Math.hypot(leap.pos.x - p.pos.x, leap.pos.z - p.pos.z) < 3.2);
  w.remove(leap.id);
  const sn = add("sniper", 0, 40);
  p.hp = p.maxHp;
  let first = -1;
  // o franco-atirador trava a linha quando começa a mirar (o instante depende do sorteio da partida): só depois disso o jogador sai da linha
  let locked = false, dodge = 8;
  for (let i = 0; i < 60 * 5 && first < 0; i++) {
    for (const c of w.combatants) if (c.id !== "player" && c.id !== sn.id) c.pos.x = 999; // aliados bots não podem chegar e matar o atirador antes do tiro
    m.step(emptyInput());
    const tg = locked ? null : w.events.find((e) => e.kind === "telegraph" && e.owner === sn.id);
    if (tg) { locked = true; const dx = (tg.data.dir as { x: number }).x; dodge = sn.pos.x + dx * 40 > 0 ? -10 : 10; } // o atirador anda enquanto mira: sai para o lado oposto ao do disparo
    if (locked) p.pos.x = dodge; // quem sai da linha não leva o tiro
    if (p.hp < p.maxHp) first = i / 60;
  }
  assert.ok(locked, "o franco-atirador mirou");
  assert.equal(first, -1, "andar para o lado desvia da linha travada");
  assert.ok(sn.alive);
});

test("missões da Horda: calendário, geradores enchem com aliado em cima, torre dá recompensa", async () => {
  const { missionStartingAt, missionKindFor, makeMission, tickGenerators, GEN_SPOTS, TOWER_SPOTS } = await import("./objective.ts");
  const { NavGrid } = await import("./nav.ts");
  // 3 rodadas, 1 rodada, chefe; depois 2 + 2, chefe
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((w) => missionStartingAt(w)?.rounds ?? 0), [3, 0, 0, 1, 0, 2, 0, 2, 0, 0, 3]);
  assert.deepEqual([0, 1, 2, 3].map(missionKindFor), ["generators", "purge", "tower", "generators"]);
  const m = mk("horda");
  const nav = new NavGrid(m.map.terrain, m.map.obstacles, m.map.radius);
  for (const p of [...GEN_SPOTS, ...TOWER_SPOTS]) assert.ok(!nav.isBlocked(p.x, p.z), `ponto livre ${p.x},${p.z}`);
  // geradores
  const g = makeMission({ start: 1, rounds: 3 }, 0, () => 0.1, 2, 1);
  assert.equal(g.kind, "generators"); assert.equal(g.nodes.length, 2); assert.equal(g.endWave, 3);
  const at = { x: g.nodes[0].x, y: 0, z: g.nodes[0].z };
  for (let i = 0; i < 60 * 3; i++) tickGenerators(g, [at], [], 1 / 60);
  assert.ok(g.nodes[0].pct > 0.3 && g.nodes[0].pct < 0.6 && g.nodes[1].pct === 0);
  for (let i = 0; i < 60 * 2; i++) tickGenerators(g, [at], [at], 1 / 60); // inimigo em cima trava e esvazia
  assert.ok(g.nodes[0].pct < 0.35);
  const at2 = { x: g.nodes[1].x, y: 0, z: g.nodes[1].z };
  let done = false; for (let i = 0; i < 60 * 40 && !done; i++) done = tickGenerators(g, [at, at2], [], 1 / 60);
  assert.ok(done);
  // na partida: onda 4 abre uma missão de 1 rodada (aqui, a torre), derrubá-la cumpre, cura e conserta o Núcleo
  (m as unknown as { missionN: number }).missionN = 2;
  m.wave = 3; m.hs.phase = "break"; m.hs.timer = 0.01; m.phase = "live"; run(m, 0.2);
  assert.equal(m.wave, 4);
  assert.equal(m.obj?.kind, "tower"); assert.equal(m.obj?.endWave, 4);
  const tower = m.world.combatants.find((c) => c.cls === "tower")!;
  assert.ok(tower && tower.height >= 6);
  m.player.hp = 10;
  m.world.damage(tower, 99999, m.player);
  run(m, 0.2);
  assert.ok(m.obj === null || m.obj.done);
  assert.ok(m.player.hp > 10 + m.player.maxHp * 0.3, "recompensa cura");
});

test("missão que estoura o prazo falha sem acabar a partida (tira Ultimate e a Horda segue); dentro do prazo, nada acontece", () => {
  const m = mk("horda");
  m.wave = 0; m.hs.phase = "break"; m.hs.timer = 0.01; m.phase = "live"; run(m, 0.2);
  assert.equal(m.wave, 1); assert.equal(m.obj?.kind, "generators"); assert.equal(m.obj?.endWave, 3);
  const killAll = () => { for (const c of m.world.combatants) if (c.team === "b" && c.alive && c.cls !== "tower") m.world.damage(c, 1e9, m.player, { pierce: true }); (m as unknown as { reserve: unknown[] }).reserve = []; run(m, 0.3); };
  killAll(); assert.equal(m.hs.phase, "break"); assert.equal(m.obj?.failed, false); assert.equal(m.phase, "live");
  assert.equal(m.snapshot().objective?.roundsLeft, 2);
  m.hs.timer = 0.01; run(m, 0.2); assert.equal(m.wave, 2);
  killAll(); m.hs.timer = 0.01; run(m, 0.2); assert.equal(m.wave, 3);
  assert.equal(m.snapshot().objective?.roundsLeft, 1);
  m.player.ult = 80;
  killAll(); // fim do prazo sem cumprir
  assert.equal(m.phase, "live", "a partida continua");
  assert.equal(m.hs.phase, "break");
  assert.ok(m.player.ult <= 60.5, "perde 40 de Ultimate (a barra enche um pouco sozinha: 80 virou 100 antes de cair)");
  assert.equal(m.obj, null, "a missão falha some no intervalo");
  m.hs.timer = 0.01; run(m, 0.2); assert.equal(m.wave, 4, "a onda 4 começa normalmente");
});

test("Drone Bombardeiro: voa até o alvo, avisa 0,7 s, explode em área e morre; portões têm nome e cor", async () => {
  const { PORTAL_INFO } = await import("./maps.ts");
  assert.deepEqual(Object.keys(PORTAL_INFO).sort(), ["L", "N", "O", "S"]);
  const m = mk("horda");
  m.phase = "live"; m.hs.phase = "break"; m.hs.timer = 999;
  const w = m.world, p = w.combatants.find((c) => c.id === "player")!;
  for (const c of w.combatants) if (c.id !== "player") c.pos.x = 999;
  p.pos.x = 0; p.pos.z = 0;
  const d = w.add(makeCombatant("drn", "dummy", "b", MINION.drone.hp, v(0, 4.5, 14), "bot"), minionKit("drone"));
  d.cls = "drone"; d.radius = MINION.drone.radius; d.height = MINION.drone.height;
  const hp0 = p.hp; let flew = false;
  for (let i = 0; i < 60 * 6 && d.alive; i++) { m.step(emptyInput()); if (d.pos.y > 2) flew = true; }
  assert.ok(flew && !d.alive, "voou e explodiu");
  assert.ok(p.hp < hp0, "a explosão machuca");
  assert.ok(planTotal(wavePlan(8)) >= wavePlan(8).drone + 1 && wavePlan(8).drone >= 1);
});

test("horda: chefe sombrio faz o golpe de assinatura com aviso antes e dano depois", () => {
  for (const wave of [14, 9, 4, 19]) { // chefes: estrondo, bastiao, armadura, tecelao (onda 5, 10, 15, 20 -> wave+1)
    const m = mk("horda");
    m.wave = wave; m.hs.phase = "break"; m.hs.timer = 0.01; m.phase = "live";
    run(m, 0.2);
    const boss = m.world.combatants.find((c) => c.boss)!;
    assert.ok(boss, `chefe na onda ${wave + 1}`);
    boss.hp = boss.maxHp; boss.team = "b";
    // deixa só o jogador vivo e muito vida para medir o dano do golpe
    const me = m.player; me.maxHp = me.hp = 99999;
    const seen = new Set<string>();
    run(m, 14, () => { for (const e of m.world.events as { kind: string }[]) if (e.kind.startsWith("boss_")) seen.add(e.kind); });
    assert.ok(seen.has("boss_warn"), `aviso (${boss.hero})`);
    assert.ok(seen.has("boss_strike"), `golpe (${boss.hero})`);
  }
});

test("caos na vila: bots brigam sozinhos e sobem de nível", () => {
  const m = mk("caos"); live(m);
  let hi = 0, hurt = false;
  run(m, 90, () => { for (const c of bots(m)) { hi = Math.max(hi, c.pos.y); if (c.hp < c.maxHp - 1) hurt = true; } });
  assert.ok(hurt, "ninguém tomou dano");
  assert.ok(hi > 3, `altura máxima dos bots: ${hi.toFixed(1)}`);
});
test("dominação na cidade: bots dos dois times cruzam a cidade e brigam", () => {
  const m = mk("dominacao"); live(m);
  let near = 0, hi = 0;
  run(m, 90, () => { for (const c of bots(m)) { if (Math.hypot(c.pos.x, c.pos.z) < 14) near++; hi = Math.max(hi, c.pos.y); } });
  assert.ok(near > 60, `bots perto da zona: ${near}`);
  assert.ok(bots(m).some((c) => c.hp < c.maxHp), "ninguém tomou dano");
});

test("cada modo usa o mapa fixo: cfg.map é ignorado sem mapOverride", async () => {
  const { Match } = await import("./match.ts");
  const { DEFAULT_MAP, layoutFor } = await import("./maps.ts");
  for (const modo of Object.keys(DEFAULT_MAP) as (keyof typeof DEFAULT_MAP)[]) {
    const m = new Match({ mode: modo, hero: "armadura", difficulty: "medio", seed: 1, map: modo === "duelo" ? "bifrost" : "neon" });
    assert.equal(m.map.nome, layoutFor(modo, DEFAULT_MAP[modo]).nome, modo);
  }
});

// ---------------------------------------------------------------- ULTIMATE COMO MOMENTO
test("ultimate: gastar a barra emite o evento interno ultUsed, sem faixa nem aviso de texto na tela", () => {
  const m = new Match({ mode: "duelo", hero: "tecelao", difficulty: "medio", seed: 5 }); live(m); stunBots(m);
  m.drainUi();
  m.player.ult = 100;
  m.step({ ...emptyInput(), aim: { x: 0, y: 0, z: -1 }, pressed: { R: true }, held: { R: true } });
  assert.ok(m.world.events.some((e) => e.kind === "ultUsed" && e.owner === m.player.id), "evento para os efeitos visuais");
  const ui = m.drainUi();
  assert.equal(ui.banners.length, 0);
  assert.ok(!ui.alerts.some((a) => /ultimate|usou/i.test(a.text)), "nenhum aviso de texto da ultimate");
});

test("acerto pesado (45+) marca a mira como pesada; leve não", () => {
  const m = mk("treino"); live(m);
  const d = m.world.combatants.find((c) => c.id === "dummy0")!;
  m.world.damage(d, 60, m.player, { tag: "t" }); m.step(emptyInput());
  assert.equal(m.snapshot().hitHeavy, true);
  m.world.damage(d, 10, m.player, { tag: "t" }); m.step(emptyInput());
  assert.equal(m.snapshot().hitHeavy, false);
});

// ---------------------------------------------------------------- TREINO: PODERES INFINITOS
test("treino: poderes infinitos por padrão (recargas zeradas) e, desligado, valem as recargas normais", () => {
  const m = mk("treino"); live(m);
  assert.equal(m.snapshot().infinito, true);
  m.player.cd.Q = 10; m.step(emptyInput());
  assert.equal(m.player.cd.Q, 0, "infinito zera a recarga");
  m.toggleInfinito(); assert.equal(m.snapshot().infinito, false);
  m.player.cd.Q = 10;
  run(m, 3); // fora de combate por mais de 2 s: nada de zerar sozinho
  assert.ok(Math.abs(m.player.cd.Q - 7) < 0.1, `recarga normal (${m.player.cd.Q})`);
  const d = mk("duelo"); d.toggleInfinito();
  assert.equal(d.snapshot().infinito, false, "só vale no treino");
});

test("keybinds: T e C continuam reservadas", async () => {
  const { RESERVED } = await import("./keybinds.ts");
  assert.ok(RESERVED.includes("KeyT") && RESERVED.includes("KeyC"));
});

// ---------------------------------------------------------------- RESUMO DA HORDA E ESPECTADOR
test("horda: o resumo só lista o esquadrão aliado (inimigos e Sombrios não viram jogadores)", () => {
  const m = mk("horda"); live(m);
  // um herói do time inimigo, como as variantes Sombrias de elite, que entram em `fighters()`
  const meu = m.player.team, rival = meu === "a" ? "b" : "a";
  const sombrio = m.world.combatants.find((c) => c !== m.player && c.team === meu && c.hero !== "dummy" && !c.cls)!;
  sombrio.team = rival;
  const rows = m.summary().rows;
  assert.ok(rows.length > 0 && rows.every((r) => r.team === meu), "só o time aliado");
  assert.ok(!rows.some((r) => r.id === sombrio.id));
});
test("snapshot(subject): vida e herói saem de quem está sendo espectado", () => {
  const m = mk("horda"); live(m);
  const ally = m.world.combatants.find((c) => c !== m.player && c.team === m.player.team && c.hero !== "dummy")!;
  ally.hp = Math.floor(ally.maxHp / 2);
  const s = m.snapshot(ally);
  assert.equal(s.hp, ally.hp); assert.equal(s.maxHp, ally.maxHp); assert.equal(s.hero, ally.hero);
  assert.equal(m.snapshot().hp, m.player.hp);
});

test("horda: o aviso da missão aparece no intervalo, antes de a onda começar, e some quando ela começa", () => {
  const m = new Match({ mode: "horda", hero: "armadura", difficulty: "medio", seed: 3, auto: true });
  run(m, RULES.countdown + 0.3);
  const pv = m.snapshot().preview;
  assert.ok(pv && pv.wave === 1, "primeiro intervalo anuncia a onda 1");
  assert.ok(pv.mission && pv.mission.rounds >= 1 && pv.mission.title.length > 0, "a onda 1 já traz a missão");
  assert.equal(m.snapshot().objective, undefined, "ainda sem missão ativa nem inimigos");
  assert.equal(m.world.combatants.filter((c) => c.team === "b").length, 0, "nenhum inimigo antes da onda");
  run(m, RULES.horda.firstBreak + 0.5);
  const s = m.snapshot();
  assert.equal(s.preview, undefined, "o aviso grande some quando a onda começa");
  assert.equal(s.objective?.title, pv.mission.title, "o cartão do canto tem o mesmo texto do aviso");
});

test("gesto: o pedido na entrada vira um evento `emote` para todos, uma vez por contador, com intervalo mínimo", () => {
  const m = new Match({ mode: "treino", hero: "armadura", difficulty: "medio", seed: 5 });
  live(m);
  const emotes = () => m.world.events.filter((e) => e.kind === "emote");
  const pede = (n: number, id = 3) => { const i = emptyInput(); i.emote = id; i.emoteN = n; for (let k = 0; k < 3; k++) m.step(i); };
  pede(1); assert.equal(emotes().length, 1);
  assert.equal(emotes()[0].owner, m.player.id); assert.equal(emotes()[0].data.id, 2, "vaga 3 = índice 2");
  pede(1); assert.equal(emotes().length, 1, "mesmo contador não repete");
  run(m, 0.7); pede(2, 1); assert.equal(emotes().length, 2);
  pede(3, 1); assert.equal(emotes().length, 2, "dentro de 0,6 s não vale");
  run(m, 0.7); const e = emptyInput(); e.emote = 0; e.emoteN = 4; m.step(e); assert.equal(emotes().length, 2, "emote 0 = nenhum");
});
