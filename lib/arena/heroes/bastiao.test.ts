import test from "node:test";
import assert from "node:assert/strict";
import { emptyInput, type Combatant, type Input } from "../core/kit.ts";
import { v, type V } from "../core/math.ts";
import { SimWorld, makeCombatant } from "../core/world.ts";
import type { AbilityKey } from "../core/types";
import { BASTIAO, BASTIAO_KIT } from "./bastiao.ts";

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

test("guarda: -70% só de frente, sem redução por trás e sem guarda", () => {
  const { w, b, dummy, run } = setup();
  const front = dummy("f", v(0, 0, -5)), back = dummy("k", v(0, 0, 5));
  assert.equal(w.damage(b, 100, front, { tag: "t" }), 100); // sem guarda
  b.hp = 375;
  run(30, ["RMB"], {}, ["RMB"]); // passou da janela de Parry
  assert.ok(w.time - (b.kit.guardT0 as number) > 0.25);
  assert.ok(Math.abs(w.damage(b, 100, front, { tag: "t" }) - 30) < 1e-6);
  assert.equal(w.damage(b, 100, back, { tag: "t" }), 100);
  // golpe com origem explícita (`from`) também conta
  assert.ok(Math.abs(w.damage(b, 100, back, { tag: "t", from: v(0, 1, -4) }) - 30) < 1e-6);
});

test("guarda termina ao soltar e respeita a duração máxima", () => {
  const { w, b, run } = setup();
  run(10, ["RMB"], {}, ["RMB"]);
  assert.equal(b.kit.guard, true);
  assert.equal(b.cd.RMB, 0, "a recarga só começa quando a guarda cai");
  run(10); // soltou
  assert.equal(b.kit.guard, false);
  assert.ok(b.cd.RMB > 4.5);
  b.cd.RMB = 0;
  run(60 * 3.5 + 20, ["RMB"], {}, ["RMB"]);
  assert.equal(b.kit.guard, false);
  assert.ok(w.time > 3.5);
});

test("Parry Perfeito: nos primeiros 0,25 s o golpe volta ao atacante", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  run(5, ["RMB"], {}, ["RMB"]);
  const got = w.damage(b, 100, att, { tag: "t" });
  assert.equal(got, 0);
  assert.equal(b.hp, 375);
  assert.equal(att.hp, 950); // metade devolvida
  assert.ok(w.events.some((e) => e.kind === "bastiao_parry"));
  // depois da janela não reflete
  run(30, [], {}, ["RMB"]);
  const g2 = w.damage(b, 100, att, { tag: "t" });
  assert.ok(g2 > 0 && g2 < 100);
  // e de costas não há parry
  const { w: w2, b: b2, dummy: d2, run: r2 } = setup();
  const back = d2("k", v(0, 0, 5));
  r2(3, ["RMB"], {}, ["RMB"]);
  assert.equal(w2.damage(b2, 100, back, { tag: "t" }), 100);
});

test("Parry devolve míssil teleguiado: inverte a velocidade e troca o dono", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -8));
  const p = w.spawnProjectile({ owner: att, tag: "micro_missile", pos: v(0, 1.2, -3), vel: v(0, 0, 15), radius: 0.2, life: 3, data: { homing: true } });
  run(3, ["RMB"], {}, ["RMB"]);
  assert.equal(p.owner, b);
  assert.ok(p.vel.z < 0);
  assert.equal(p.data.reflected, true);
  // chega ao atacante e não fere o Bastião
  run(60);
  assert.equal(b.hp, 375);
});

test("Q: ricocheteia em até 3 alvos (65 cada) e o escudo volta", () => {
  const { w, b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -8)), d2 = dummy("d2", v(4, 0, -10)), d3 = dummy("d3", v(-3, 0, -12)), d4 = dummy("d4", v(20, 0, -12));
  run(1, ["Q"]);
  assert.equal(b.kit.thrown, true);
  assert.ok(b.cd.Q > 4.9);
  run(1, ["Q"]); // não arremessa de novo enquanto o escudo está fora
  run(180);
  assert.equal(d1.hp, 935); assert.equal(d2.hp, 935); assert.equal(d3.hp, 935);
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

test("Shift: a investida atravessa e acerta cada inimigo do caminho uma vez (50 + empurrão)", () => {
  const { b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -4)), d2 = dummy("d2", v(0, 0, -5.4));
  run(1, ["SHIFT"]);
  assert.ok(b.cd.SHIFT > 4.9);
  run(60);
  assert.equal(d1.hp, 950);
  assert.equal(d2.hp, 950);
  assert.ok(b.pos.z < -9, `seguiu em frente (z=${b.pos.z})`);
  assert.equal(b.kit.dash, null);
  assert.equal(b.moveLock, false);
});

test("Shift: percorre uns 14 m e a mira curva a corrida", () => {
  const { b, run } = setup();
  run(1, ["SHIFT"]);
  run(60);
  assert.ok(Math.abs(b.pos.z) > 11 && Math.abs(b.pos.z) < 18, `alcance ${b.pos.z}`);
  const c = setup();
  c.run(1, ["SHIFT"]);
  c.run(60, [], { aim: v(1, 0, 0) }); // vira a mira para a direita no meio da corrida
  assert.ok(c.b.pos.x > 3, `curvou (x=${c.b.pos.x})`);
});

test("V Escudo Giratório: acerta a cada 0,3 s em volta, não pega quem está longe e reduz 40% do dano", () => {
  const { w, b, dummy, run } = setup();
  const near = dummy("n", v(0, 0, -3)), behind = dummy("bh", v(0, 0, 3)), far = dummy("f", v(0, 0, -9));
  run(1, ["V"]);
  assert.ok(b.cd.V > 8.9);
  assert.ok(b.kit.whirl);
  const foe = dummy("o", v(8, 0, 0));
  assert.equal(w.damage(b, 100, foe, { tag: "t" }), 60);
  run(180);
  assert.equal(b.kit.whirl, null);
  const hits = (1000 - near.hp) / 24;
  assert.ok(hits >= 4 && hits <= 9, `golpes ${hits}`);
  assert.ok(behind.hp < 1000, "atrás também apanha");
  assert.equal(far.hp, 1000);
  assert.equal(w.damage(b, 100, foe, { tag: "t" }), 100, "acabou a redução");
});

test("V Escudo Giratório destrói projétil inimigo que chega", () => {
  const { w, b, dummy, run } = setup();
  const foe = dummy("o", v(0, 0, -10));
  run(1, ["V"]);
  const p = w.spawnProjectile({ owner: foe, tag: "bolt", pos: v(0, 1.1, -5), vel: v(0, 0, 4), radius: 0.3, life: 5 });
  run(40);
  assert.equal(p.dead, true);
  assert.equal(b.hp, BASTIAO.hp);
});

test("R Justiça de Vibranium: exige 100 de carga e inimigo à vista; salta entre até 3 (170 + stun 2,5 s) e volta", () => {
  const { w, b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -10), 2000), d2 = dummy("d2", v(5, 0, -14), 2000), d3 = dummy("d3", v(-5, 0, -17), 2000), d4 = dummy("d4", v(8, 0, -20), 2000);
  const behind = dummy("bh", v(0, 0, 6), 2000);
  b.ult = 99;
  run(5, ["R"]);
  assert.equal(b.kit.ult, null);
  assert.equal(d1.hp, 2000);
  b.ult = 100;
  run(1, ["R"]);
  assert.ok(b.ult < 1);
  assert.equal(b.kit.thrown, true);
  run(120);
  const hit = [d1, d2, d3, d4].filter((d) => d.hp === 1830);
  assert.equal(hit.length, 3, "três alvos, não quatro");
  assert.equal(behind.hp, 2000);
  for (const d of hit) { const left = d.status.stun.until - w.time; assert.ok(left > 0 && left <= 2.5 + 1e-6, `stun ${left}`); }
  assert.ok(w.events.some((e) => e.kind === "hitstop"));
  assert.equal(b.kit.thrown, false, "o escudo voltou");
});

test("R: com todos fora da tela (atrás) a Ultimate não é gasta", () => {
  const { b, dummy, run } = setup();
  dummy("bh", v(0, 0, 8), 2000);
  b.ult = 100;
  run(5, ["R"]);
  assert.equal(b.ult >= 100, true);
  assert.equal(b.kit.thrown, false);
});

test("R: parede entre você e o inimigo bloqueia a mira da Ultimate", () => {
  const w = new SimWorld(3);
  const b = w.add(makeCombatant("b", "bastiao", "a", BASTIAO.hp, v(0, 0, 0), "bot"), BASTIAO_KIT);
  w.add(makeCombatant("d", "dummy", "b", 1000, v(0, 0, -10)));
  w.obstacles.push({ x: 0, z: -5, r: 1.5, h: 6 });
  b.ult = 100;
  w.setInput("b", { ...emptyInput(), aim: FWD, pressed: { R: true } });
  w.step();
  assert.ok(b.ult >= 100, "sem linha de visão não gasta");
});

test("LMB: varredura de 48 em arco de 120° e 5,5 m, a cada 0,45 s, e acerta vários alvos", () => {
  const { w, b, dummy, run } = setup();
  const d1 = dummy("d1", v(0, 0, -4.8)), d2 = dummy("d2", v(3.4, 0, -3.4)), side = dummy("s", v(6, 0, 0)), far = dummy("far", v(0, 0, -7));
  run(60 * 2, [], { lmb: true });
  const hits = w.damageLog.filter((l) => l.tag.startsWith("basic"));
  assert.ok(hits.length >= 6, `golpes: ${hits.length}`);
  assert.ok(hits.every((h) => h.amount === 48));
  assert.ok(d1.hp <= 1000 - 48 * 3 && d2.hp <= 1000 - 48 * 3, "acerta dois alvos no mesmo giro");
  assert.equal(side.hp, 1000); assert.equal(far.hp, 1000);
  void b;
});

test("E: Grito de Liderança dá +25% de velocidade e 65 de escudo por 3,5 s; o escudo absorve antes da vida", () => {
  const { w, b, dummy, run } = setup();
  const ally = w.add(makeCombatant("al", "dummy", "a", 1000, v(5, 0, 0)));
  const foe = dummy("f", v(0, 0, -5));
  run(1, ["E"]);
  assert.ok(b.cd.E > 8.5 && b.cd.E <= 9);
  assert.equal(w.statusValue(b, "haste"), 1.25);
  assert.equal(w.statusValue(ally, "tempHp"), 65);
  assert.equal(w.damage(b, 40, foe), 0, "o escudo absorve");
  assert.equal(b.hp, 375);
  assert.equal(w.damage(b, 40, foe), 15, "sobram 15 que passam");
  assert.equal(b.hp, 360);
  run(60 * 4);
  assert.equal(w.hasStatus(b, "haste"), false);
});

test("passiva: o dano barrado pela guarda carrega a Ultimate", () => {
  const { w, b, dummy, run } = setup();
  const att = dummy("a", v(0, 0, -5));
  run(30, ["RMB"], {}, ["RMB"]);
  const u0 = b.ult;
  w.damage(b, 100, att, { tag: "t" }); // 100 -> 30 (bloqueou 70)
  assert.ok(Math.abs(b.ult - u0 - 70 * 0.1) < 1e-6);
});

test("stun do Bastião bloqueia todas as ações", () => {
  const { w, b, dummy, run } = setup();
  const d = dummy("d", v(0, 0, -1.5));
  b.ult = 100;
  w.applyStatus(b, "stun", 1, 1);
  run(20, ["Q", "E", "SHIFT", "V", "R", "RMB"], { lmb: true });
  assert.equal(b.kit.thrown, false); assert.equal(b.kit.guard, false); assert.equal(b.kit.dash, null); assert.equal(b.kit.whirl, null);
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
  assert.equal(BASTIAO_KIT.hud?.(b).resources.length, 2);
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
  assert.equal(d.hp, 935);
  assert.equal(w.damageLog.filter((l) => l.target === "d").length, 1);
});
