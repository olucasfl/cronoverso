import test from "node:test";
import assert from "node:assert/strict";
import { ULT_CHARGE } from "../core/constants.ts";
import { emptyInput, type Combatant, type Input } from "../core/kit.ts";
import { norm, v, type V } from "../core/math.ts";
const norm3 = norm;
import { SimWorld, makeCombatant } from "../core/world.ts";
import type { AbilityKey } from "../core/types";
import { BASTIAO, BASTIAO_KIT, type BastiaoState } from "./bastiao.ts";

const FWD = v(0, 0, -1);

function setup() {
  const w = new SimWorld(3);
  const b = w.add(makeCombatant("b", "bastiao", "a", BASTIAO.hp, v(0, 0, 0), "bot"), BASTIAO_KIT);
  const dummy = (id: string, p: V, hp = 1000) => w.add(makeCombatant(id, "dummy", "b", hp, p));
  const inp = (patch: Partial<Input> = {}): Input => ({ ...emptyInput(), aim: FWD, ...patch });
  /** Roda `n` passos; a primeira tecla (`press`) só vale no primeiro passo, `hold` em todos. */
  const run = (n: number, press: AbilityKey[] = [], extra: Partial<Input> = {}, hold: AbilityKey[] = []) => {
    for (let i = 0; i < n; i++) {
      const pressed: Partial<Record<AbilityKey, boolean>> = {};
      if (i === 0) for (const k of press) pressed[k] = true;
      const held: Partial<Record<AbilityKey, boolean>> = {};
      for (const k of [...press, ...hold]) held[k] = true;
      w.setInput("b", inp({ ...extra, pressed, held }));
      w.step();
    }
  };
  return { w, b, dummy, run, inp };
}

test("dados: HP 375 e velocidade 7,9", () => {
  const { b } = setup();
  assert.equal(b.hp, 375);
  assert.equal(BASTIAO.velocidade, 7.9);
});

test("Muralha: golpes e explosões passam 40%, só de frente e em arco de 150°; sem guarda, 100%", () => {
  const { w, b, dummy, run } = setup();
  const front = dummy("f", v(0, 0, -5)), back = dummy("k", v(0, 0, 5));
  assert.equal(w.damage(b, 100, front, { tag: "t" }), 100); // sem guarda
  b.hp = 375;
  run(30, ["RMB"], {}, ["RMB"]); // passou da janela de Parry
  assert.ok(w.time - (b.kit.guardT0 as number) > 0.35);
  assert.ok(Math.abs(w.damage(b, 100, front, { tag: "t" }) - 40) < 1e-6);
  assert.equal(w.damage(b, 100, back, { tag: "t" }), 100);
  // golpe com origem explícita (`from`) também conta
  assert.ok(Math.abs(w.damage(b, 100, back, { tag: "t", from: v(0, 1, -4) }) - 40) < 1e-6);
  // arco de 150°: 70° do eixo ainda está coberto, 80° não
  const lado70 = dummy("l70", v(Math.sin(1.22) * 5, 0, -Math.cos(1.22) * 5)), lado80 = dummy("l80", v(Math.sin(1.4) * 5, 0, -Math.cos(1.4) * 5));
  assert.ok(w.damage(b, 100, lado70, { tag: "t" }) < 45);
  assert.equal(w.damage(b, 100, lado80, { tag: "t" }), 100);
});

test("Muralha: qualquer projétil passa só 10% do dano e gasta a integridade pelo que barrou", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -8));
  run(30, ["RMB"], {}, ["RMB"]);
  const hp0 = b.hp;
  w.spawnProjectile({
    owner: att, tag: "teste", pos: v(0, 1.2, -4), vel: v(0, 0, 20), radius: 0.3, life: 3, data: {},
    onHit(t, p, ww) { ww.damage(t, 100, p.owner, { tag: "proj", from: p.pos }); return true; },
  });
  run(30, [], {}, ["RMB"]);
  assert.ok(Math.abs(hp0 - b.hp - 10) < 1e-6, `passou ${hp0 - b.hp}`);
  assert.ok(Math.abs((b.kit.wall as number) - 210) < 1e-6, `integridade ${b.kit.wall}`);
});

test("Muralha: fica erguida enquanto segurar, sem limite de tempo, e cai ao soltar (recarga curta)", () => {
  const { b, run } = setup();
  run(10, ["RMB"], {}, ["RMB"]);
  assert.equal(b.kit.guard, true);
  run(60 * 8, [], {}, ["RMB"]);
  assert.equal(b.kit.guard, true, "8 s depois ainda erguida");
  run(10); // soltou
  assert.equal(b.kit.guard, false);
  assert.ok(b.cd.RMB > 0 && b.cd.RMB <= 0.3);
});

test("Muralha: racha em 3 estágios (75%, 50%, 25%) e cada estágio novo emite o efeito", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  run(30, ["RMB"], {}, ["RMB"]);
  assert.equal(b.kit.wallStage, 0);
  // 100 de dano de área barra 60: 300 -> 240 (80%, ainda inteira) -> 180 (60%, estágio 1) -> 120 (40%, 2) -> 60 (20%, 3)
  const estagios: number[] = [];
  for (let i = 0; i < 4; i++) { w.damage(b, 100, att, { tag: "t" }); estagios.push(b.kit.wallStage as number); }
  assert.deepEqual(estagios, [0, 1, 2, 3]);
  assert.equal(w.events.filter((e) => e.kind === "bastiao_crack").length, 3);
});

test("Muralha: se quebrar, atordoa 0,5 s, fica 6 s sem escudo e volta com metade; o excesso passa", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  run(30, ["RMB"], {}, ["RMB"]);
  b.kit.wall = 30;
  const hp0 = b.hp;
  w.damage(b, 100, att, { tag: "t" }); // barraria 60, só restam 30: 40 + 30 de excesso
  assert.ok(Math.abs(hp0 - b.hp - 70) < 1e-6, `passou ${hp0 - b.hp}`);
  assert.equal(b.kit.guard, false);
  assert.ok(w.hasStatus(b, "stun"));
  assert.ok(w.events.some((e) => e.kind === "bastiao_shatter"));
  run(40); // 0,67 s: o atordoamento acabou
  assert.equal(w.hasStatus(b, "stun"), false);
  run(1, ["RMB"], {}, ["RMB"]);
  assert.equal(b.kit.guard, false, "sem escudo por 6 s");
  run(60 * 6);
  assert.equal(b.kit.brokenUntil, 0);
  assert.ok((b.kit.wall as number) >= 150, `voltou com ${b.kit.wall}`);
  run(1, ["RMB"], {}, ["RMB"]);
  assert.equal(b.kit.guard, true);
});

test("Muralha: regenera 35 por segundo depois de 2 s sem apanhar", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  run(30, ["RMB"], {}, ["RMB"]);
  w.damage(b, 100, att, { tag: "t" }); // -60
  const w0 = b.kit.wall as number;
  run(60, [], {}, ["RMB"]); // 1 s: ainda dentro dos 2 s
  assert.equal(b.kit.wall, w0);
  run(60 * 2, [], {}, ["RMB"]); // passou dos 2 s: 1 s de regeneração
  assert.ok((b.kit.wall as number) - w0 > 30 && (b.kit.wall as number) - w0 < 40, `regenerou ${(b.kit.wall as number) - w0}`);
});

test("Parry Perfeito: nos primeiros 0,35 s o golpe volta ao atacante (75%) e carrega energia", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  run(5, ["RMB"], {}, ["RMB"]);
  const got = w.damage(b, 100, att, { tag: "t" });
  assert.equal(got, 0);
  assert.equal(b.hp, 375);
  assert.equal(att.hp, 925); // 75% devolvido
  assert.equal(b.kit.kinetic, 25);
  assert.ok(w.events.some((e) => e.kind === "hitstop" && e.data.ms === 45));
  assert.ok(w.events.some((e) => e.kind === "bastiao_parry"));
  // depois da janela não reflete
  run(30, [], {}, ["RMB"]); // 0,35 s depois
  const g2 = w.damage(b, 100, att, { tag: "t" });
  assert.ok(g2 > 0 && g2 < 100);
  // e de costas não há parry
  const { w: w2, b: b2, dummy: d2, run: r2 } = setup();
  const back = d2("k", v(0, 0, 5));
  r2(3, ["RMB"], {}, ["RMB"]);
  assert.equal(w2.damage(b2, 100, back, { tag: "t" }), 100);
});

test("Parry devolve qualquer projétil: inverte, troca o dono e acelera 1,6x", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -8));
  const p = w.spawnProjectile({ owner: att, tag: "bolt", pos: v(0, 1.2, -3), vel: v(0, 0, 15), radius: 0.2, life: 3 });
  run(3, ["RMB"], {}, ["RMB"]);
  assert.equal(p.owner, b);
  assert.ok(p.vel.z < 0);
  assert.ok(Math.abs(Math.hypot(p.vel.x, p.vel.y, p.vel.z) - 24) < 0.5, "1,6x de 15");
  assert.equal(p.data.reflected, true);
  // chega ao atacante e não fere o Bastião
  run(60);
  assert.equal(b.hp, 375);
});

test("Q: ricocheteia em até 3 alvos (70 no primeiro, 48 nos ricochetes) e o escudo volta", () => {
  const { w, b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -8)), d2 = dummy("d2", v(4, 0, -10)), d3 = dummy("d3", v(-3, 0, -12)), d4 = dummy("d4", v(20, 0, -12));
  run(1, ["Q"]);
  assert.equal(b.kit.thrown, true);
  assert.ok(b.cd.Q > 5.4);
  run(1, ["Q"]); // não arremessa de novo enquanto o escudo está fora
  run(180);
  assert.equal(d1.hp, 930); assert.equal(d2.hp, 952); assert.equal(d3.hp, 952);
  assert.equal(d4.hp, 1000);
  assert.equal(w.damageLog.filter((l) => l.tag === "Q").length, 3);
  run(180);
  assert.equal(b.kit.thrown, false);
});

test("Q em alvo no ar causa flightLock de 1,5 s; em alvo no chão, não", () => {
  const { w, dummy, run } = setup();
  const air = dummy("air", v(0, 2.2, -8));
  air.grounded = false;
  const ground = dummy("g", v(6, 0, -10));
  const lg = () => w.damageLog.filter((l) => l.tag === "Q" && l.target === "air").length;
  for (let i = 0; i < 120 && !lg(); i++) run(1, i === 0 ? ["Q"] : []);
  assert.ok(lg() > 0);
  assert.equal(w.hasStatus(air, "flightLock"), true);
  const left = air.status.flightLock.until - w.time;
  assert.ok(left > 0 && left <= 1.5);
  assert.equal(w.hasStatus(ground, "flightLock"), false);
});

test("Shift: a investida atravessa e acerta cada inimigo do caminho uma vez (55 + empurrão)", () => {
  const { b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -4)), d2 = dummy("d2", v(0, 0, -5.4));
  run(1, ["SHIFT"]);
  assert.equal((b.kit as unknown as BastiaoState).shift.n, 2, "gastou uma das 3 cargas");
  assert.ok((b.kit as unknown as BastiaoState).shift.t > 6.9, "a carga gasta volta em 7 s");
  run(60);
  assert.equal(d1.hp, 945);
  assert.equal(d2.hp, 945);
  assert.ok(b.pos.z < -9, `seguiu em frente (z=${b.pos.z})`);
  assert.equal(b.kit.dash, null);
  assert.equal(b.moveLock, false);
});

test("Shift: percorre uns 14 m na direção exata da mira, sem curvar", () => {
  const { b, run } = setup();
  run(1, ["SHIFT"]);
  run(60);
  assert.ok(Math.abs(b.pos.z) > 11 && Math.abs(b.pos.z) < 18, `alcance ${b.pos.z}`);
  const c = setup();
  c.run(1, ["SHIFT"]);
  c.run(60, [], { aim: v(1, 0, 0) }); // virar a mira depois de arrancar não muda o rumo
  assert.ok(Math.abs(c.b.pos.x) < 1, `reto (x=${c.b.pos.x})`);
});

test("Shift: com a mira para cima o Capitão sobe, e derruba voador atingido (55 + flightLock 1,2 s)", () => {
  const { w, b, dummy, run } = setup();
  const up = norm3(v(0, 0.6, -0.8));
  const air = dummy("air", v(0, 4.5, -7)); air.grounded = false;
  run(1, ["SHIFT"], { aim: up });
  run(45, [], { aim: up });
  assert.ok(b.pos.y > 2, `subiu (y=${b.pos.y})`);
  assert.equal(air.hp, 945);
  assert.equal(w.hasStatus(air, "flightLock"), true);
  const left = air.status.flightLock.until - w.time;
  assert.ok(left > 0 && left <= 1.2 + 1e-6, `queda ${left}`);
});

test("Shift: o escudo à frente barra projéteis durante a investida", () => {
  const { w, b, dummy, run } = setup();
  const foe = dummy("o", v(0, 0, -20));
  run(1, ["SHIFT"]);
  const p = w.spawnProjectile({ owner: foe, tag: "bolt", pos: v(0, 1.1, -3.5), vel: v(0, 0, 4), radius: 0.3, life: 5 });
  run(20);
  assert.equal(p.dead, true);
  assert.equal(b.hp, BASTIAO.hp);
});

test("V Golpe Sísmico: salta, bate no chão e causa 75 em 5,5 m, joga para o alto (stun 0,4 s) e destrói projéteis", () => {
  const { w, b, dummy, run } = setup();
  const near = dummy("n", v(0, 0, -3)), side = dummy("s", v(4.5, 0, 0)), far = dummy("f", v(0, 0, -9));
  const foe = dummy("o", v(0, 0, -20));
  const p = w.spawnProjectile({ owner: foe, tag: "bolt", pos: v(2, 1.1, -2), vel: v(0, 0, 0.1), radius: 0.3, life: 5 });
  run(1, ["V"]);
  assert.ok(b.cd.V > 8.4);
  assert.ok(b.kit.quake);
  let alto = 0; for (let i = 0; i < 30; i++) { run(1); alto = Math.max(alto, b.pos.y); }
  assert.ok(alto > 2.5, `salta alto (${alto.toFixed(2)} m)`);
  assert.equal(near.hp, 1000, "ainda não bateu");
  for (let i = 0; i < 120 && near.hp === 1000; i++) run(1);
  assert.ok(b.grounded || b.pos.y < 0.3, "bate ao tocar o chão");
  assert.equal(near.hp, 925); assert.equal(side.hp, 925);
  assert.equal(far.hp, 1000);
  assert.ok(near.vel.y > 4, `joga para o alto (vy=${near.vel.y})`);
  assert.equal(w.hasStatus(near, "stun"), true);
  assert.equal(p.dead, true);
  assert.ok(w.events.some((e) => e.kind === "bastiao_slam"));
  run(70);
  assert.equal(b.kit.quake, null);
  assert.equal(b.moveLock, false);
});

test("Absorção de Vibranium: com a Energia Cinética cheia, o 3º golpe solta onda de 90 em 6 m", () => {
  const { w, b, dummy, run } = setup();
  const perto = dummy("p", v(0, 0, -2.5)), lado = dummy("l", v(5, 0, 0)), longe = dummy("lg", v(0, 0, -9));
  b.kit.kinetic = 100;
  run(90, [], { lmb: true }); // combo: três golpes (0,45 s cada)
  assert.equal(b.kit.kinetic, 0);
  assert.ok(w.events.some((e) => e.kind === "bastiao_discharge"));
  assert.ok(1000 - lado.hp >= 90, "a onda é em volta, não só à frente");
  assert.equal(longe.hp, 1000, "fora dos 6 m");
  assert.ok(1000 - perto.hp >= 48 + 52 + 64 + 90 - 1e-6);
});

test("Absorção de Vibranium: sem energia cheia, o 3º golpe não solta onda", () => {
  const { w, b, dummy, run } = setup();
  const lado = dummy("l", v(5, 0, 0));
  b.kit.kinetic = 60;
  run(90, [], { lmb: true });
  assert.equal(lado.hp, 1000);
  assert.equal(w.events.some((e) => e.kind === "bastiao_discharge"), false);
});

test("Égide: sem energia suficiente, soltar não descarrega; empurrão e lentidão caem pela metade", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5)), alvo = dummy("alvo", v(0, 0, -6));
  run(30, ["RMB"], {}, ["RMB"]);
  w.damage(b, 10, att, { tag: "t", knockback: v(0, 0, 10) });
  assert.ok(Math.abs(b.vel.z - 5) < 1e-6, `empurrão pela metade (${b.vel.z})`);
  w.applyStatus(b, "slow", 3, 0.6);
  run(2, [], {}, ["RMB"]);
  assert.ok(Math.abs(w.statusValue(b, "slow") - 0.3) < 1e-6);
  run(2);
  assert.equal(alvo.hp, 1000, "energia baixa (7,2): sem descarga");
});

test("R Liberdade Inabalável: exige 100 de carga; prepara 0,5 s, investe 16 m imune a controle e empurra (40)", () => {
  const { w, b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -8), 2000);
  b.ult = 99;
  run(5, ["R"]);
  assert.equal(b.kit.ultSeq, null);
  b.ult = 100;
  run(1, ["R"]);
  assert.ok(b.ult < 1);
  assert.equal((b.kit.ultSeq as unknown as { phase: string }).phase, "prep");
  run(20);
  assert.equal(d1.hp, 2000, "ainda preparando");
  run(15);
  assert.equal((b.kit.ultSeq as unknown as { phase: string }).phase, "charge");
  w.applyStatus(b, "stun", 2, 1);
  assert.equal(w.hasStatus(b, "stun"), false, "imune a controle na investida");
  run(20);
  assert.ok(d1.hp <= 1960, `empurrão ${2000 - d1.hp}`);
  assert.ok(b.pos.z < -6, `avançou ${b.pos.z}`);
});

test("R Liberdade Inabalável: fecha com pancada de 130 em 7 m que lança para o alto, e abre o Escudo Eterno por 8 s", () => {
  const { w, b, run } = setup();
  const aliado = w.add(makeCombatant("al", "dummy", "a", 1000, v(4, 0, -12)));
  const inimigo = w.add(makeCombatant("e", "dummy", "b", 2000, v(0, 0, -19)));
  const longe = w.add(makeCombatant("lg", "dummy", "b", 2000, v(0, 0, -45)));
  b.ult = 100;
  run(1, ["R"]);
  run(60 * 2);
  assert.ok(2000 - inimigo.hp >= 130 - 1e-6, `pancada ${2000 - inimigo.hp}`);
  assert.equal(longe.hp, 2000);
  assert.ok(w.events.some((e) => e.kind === "bastiao_slam"));
  assert.ok(w.events.some((e) => e.kind === "bastiao_eternal"));
  assert.ok((b.kit.eternalUntil as number) > w.time);
  assert.equal(w.statusValue(b, "tempHp", 0) >= 100, true, "vida extra de 120");
  assert.equal(w.statusValue(aliado, "haste"), 1.3);
  assert.equal(w.statusValue(aliado, "dmgReduce"), 0.25);
  run(60 * 9);
  assert.equal(b.kit.eternalUntil, 0);
});

test("Escudo Eterno: a Muralha não perde integridade nem quebra, e o Q não tem recarga e ricocheteia em 4", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  b.kit.eternalUntil = w.time + 8;
  run(30, ["RMB"], {}, ["RMB"]);
  for (let i = 0; i < 5; i++) w.damage(b, 100, att, { tag: "t" }); // 5 x 40 passam: o Capitão segue vivo, o escudo intacto
  assert.equal(b.kit.wall, 300);
  assert.equal(b.kit.brokenUntil, 0);
  run(2);
  run(1, ["Q"]);
  assert.ok(b.kit.thrown, "o escudo saiu");
  assert.equal(b.cd.Q, 0, "sem recarga no Escudo Eterno");
  const proj = b.kit.proj as unknown as { data: { max: number } };
  assert.equal(proj.data.max, 4);
});

test("LMB: combo de 3 golpes (48, 52, 64) em arco de 120° e 5,5 m, a cada 0,45 s, e acerta vários alvos", () => {
  const { w, b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -4.8)), d2 = dummy("d2", v(3.4, 0, -3.4)), side = dummy("s", v(6, 0, 0)), far = dummy("far", v(0, 0, -7));
  run(60 * 2, [], { lmb: true });
  const hits = w.damageLog.filter((l) => l.tag.startsWith("basic"));
  assert.ok(hits.length >= 6, `golpes: ${hits.length}`);
  assert.deepEqual(hits.slice(0, 6).filter((h) => h.target === "d1").map((h) => h.amount), [48, 52, 64]);
  assert.ok(d1.hp <= 1000 - 164 && d2.hp <= 1000 - 164, "acerta dois alvos no mesmo giro");
  assert.equal(side.hp, 1000); assert.equal(far.hp, 1000);
  void b;
});

test("E: Formação dá +25% de velocidade e 75 de escudo por 4 s a você e aos aliados em 12 m; o escudo absorve antes da vida", () => {
  const { w, b, dummy, run } = setup();
  const ally = w.add(makeCombatant("al", "dummy", "a", 1000, v(5, 0, 0)));
  const foe = dummy("f", v(0, 0, -5));
  b.cd.Q = 5;
  run(1, ["E"]);
  assert.ok(b.cd.E > 11.5 && b.cd.E <= 12);
  assert.ok(b.cd.Q > 4.9, `a Formação não devolve recarga (${b.cd.Q})`);
  assert.equal(w.statusValue(b, "haste"), 1.25);
  assert.equal(w.statusValue(ally, "tempHp"), 75);
  assert.equal(w.damage(b, 40, foe), 0, "o escudo absorve");
  assert.equal(b.hp, 375);
  assert.equal(w.damage(b, 40, foe), 5, "sobram 5 que passam");
  assert.equal(b.hp, 370);
  run(60 * 4 + 10);
  assert.equal(w.hasStatus(b, "haste"), false);
});

test("passiva: o dano barrado pela guarda carrega a Ultimate", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  run(40, ["RMB"], {}, ["RMB"]);
  const u0 = b.ult;
  w.damage(b, 100, att, { tag: "t" }); // 100 -> 40 (barrou 60)
  assert.ok(Math.abs(b.ult - u0 - 60 * ULT_CHARGE.perBlocked) < 1e-6);
});

test("stun do Bastião bloqueia todas as ações", () => {
  const { w, b, dummy, run } = setup();
  const d = dummy("d", v(0, 0, -1.5));
  b.ult = 100;
  w.applyStatus(b, "stun", 1, 1);
  run(20, ["Q", "E", "SHIFT", "V", "R", "RMB"], { lmb: true });
  assert.equal(b.kit.thrown, false); assert.equal(b.kit.guard, false); assert.equal(b.kit.dash, null); assert.equal(b.kit.quake, null);
  assert.equal(b.ult, 100);
  assert.equal(w.damageLog.length, 0);
  assert.equal(d.hp, 1000);
  for (const k of ["Q", "E", "SHIFT", "V", "RMB"] as const) assert.equal(b.cd[k], 0);
  // stun no meio da guarda a derruba
  const { w: w2, b: b2, run: r2 } = setup();
  r2(10, ["RMB"], {}, ["RMB"]);
  assert.equal(b2.kit.guard, true);
  w2.applyStatus(b2, "stun", 1, 1);
  r2(2, [], {}, ["RMB"]);
  assert.equal(b2.kit.guard, false);
});

test("root e slow recebidos não impedem atacar nem usar o escudo", () => {
  const { w, b, dummy, run } = setup();
  const d = dummy("d", v(0, 0, -1.6));
  w.applyStatus(b, "root", 3, 1); w.applyStatus(b, "slow", 3, 0.6);
  run(30, [], { lmb: true });
  assert.ok(d.hp < 1000);
  run(1, ["RMB"], {}, ["RMB"]);
  assert.equal(b.kit.guard, true);
  run(1, ["Q"]);
  assert.equal(b.kit.thrown, true);
});

test("hud e fov", () => {
  const { b, run } = setup();
  assert.equal(BASTIAO_KIT.fov?.(b), 65);
  run(1, ["SHIFT"]);
  assert.ok((BASTIAO_KIT.fov?.(b) ?? 0) > 65);
  assert.equal(BASTIAO_KIT.hud?.(b).resources.length, 3);
});

test("determinismo: mesma semente, mesmo resultado", () => {
  const go = () => {
    const { w, dummy, run } = setup();
    dummy("d1", v(0, 0, -8)); dummy("d2", v(4, 0, -10));
    run(200, ["Q"]);
    return JSON.stringify(w.damageLog);
  };
  assert.equal(go(), go());
});

export type { Combatant };

test("Q: quem o escudo errou na ida leva 40 na volta; quem já foi atingido não apanha duas vezes", () => {
  const { w, b, dummy, run } = setup();
  run(1, ["Q"]);
  run(70); // passou o tempo de ida (1,1 s): o escudo está voltando
  const tarde = dummy("tarde", v(0, 0, -6)); // apareceu no caminho de volta
  run(120);
  assert.equal(w.damageLog.filter((l) => l.tag === "Qback" && l.target === "tarde").length, 1);
  assert.equal(tarde.hp, 960);
  assert.equal(w.damageLog.filter((l) => l.tag === "Q").length, 0);
  void b;
});

test("Q: o escudo que já acertou na ida não bate de novo na volta no mesmo alvo", () => {
  const { w, dummy, run } = setup();
  const d = dummy("d", v(0, 0, -8));
  run(1, ["Q"]); run(200);
  assert.equal(d.hp, 930);
  assert.equal(w.damageLog.filter((l) => l.target === "d").length, 1);
});

test("Shift tem 3 cargas: três investidas seguidas (0,8 s entre elas), a quarta só quando uma carga volta (7 s)", () => {
  const { b, run } = setup();
  const investe = () => { run(1, ["SHIFT"]); run(70); };
  investe(); investe(); investe();
  assert.equal((b.kit as unknown as BastiaoState).shift.n, 0);
  assert.ok(b.cd.SHIFT > 3, "sem cargas o ícone mostra o tempo até a próxima");
  run(1, ["SHIFT"]); assert.equal(b.kit.dash, null, "sem carga não investe");
  run(60 * 7);
  assert.ok((b.kit as unknown as BastiaoState).shift.n >= 1, "uma carga volta em 7 s");
  run(1, ["SHIFT"]); assert.ok(b.kit.dash, "e dá uma investida");
  BASTIAO_KIT.cutCd!(b, "SHIFT", 30); assert.ok((b.kit as unknown as BastiaoState).shift.n >= 2);
  BASTIAO_KIT.refillCd!(b); assert.equal((b.kit as unknown as BastiaoState).shift.n, 3);
  assert.equal(BASTIAO_KIT.hud!(b).charges?.[0].max, 3);
});
