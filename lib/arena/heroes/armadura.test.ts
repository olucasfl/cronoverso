import test from "node:test";
import assert from "node:assert/strict";
import { emptyInput, type Combatant, type Input } from "../core/kit.ts";
import { v } from "../core/math.ts";
import { SimWorld, makeCombatant } from "../core/world.ts";
import { ARMADURA, ARMADURA_KIT, ARMADURA_TUNING as T, armaduraState } from "./armadura.ts";

const STEPS = (s: number) => Math.round(s * 60);

function setup(opts: { air?: number; dummyZ?: number; seed?: number } = {}) {
  const w = new SimWorld(opts.seed ?? 3);
  const me = w.add(makeCombatant("me", "armadura", "a", ARMADURA.hp, v(0, opts.air ?? 0, 0), "player"), ARMADURA_KIT);
  const dz = w.add(makeCombatant("d", "dummy", "b", 5000, v(0, 0, opts.dummyZ ?? -10)));
  const input: Input = emptyInput();
  const press = (...keys: ("Q" | "E" | "SHIFT" | "V" | "R")[]) => { for (const k of keys) input.pressed[k] = true; };
  /** Roda `s` segundos; os "pressed" valem só no primeiro quadro, como no jogo. */
  const run = (s: number) => {
    for (let i = 0; i < STEPS(s); i++) {
      w.setInput("me", { ...input, move: { ...input.move }, aim: { ...input.aim }, pressed: { ...input.pressed }, held: {} });
      input.pressed = {}; input.jumpPressed = false; input.doubleJump = false; input.lmbPressed = false;
      w.step();
    }
  };
  return { w, me, dz, input, press, run };
}
const kit = (c: Combatant) => armaduraState(c);
const dmgBy = (w: SimWorld, tag: string) => w.damageLog.filter((d) => d.tag === tag).reduce((s, d) => s + d.amount, 0);

test("dados: vida 250 e tabela de números", () => {
  const { me } = setup();
  assert.equal(me.maxHp, 250);
  assert.equal(ARMADURA.hp, 250);
  assert.equal(T.basic.dmg, 28);
  assert.equal(T.q.cd, 5); assert.equal(T.e.cd, 9); assert.equal(T.shift.cd, 6); assert.equal(T.v.cd, 8);
  assert.equal(kit(me).fuel, 4);
});

test("LMB: tiros de 28 de dano com cadência fixa, sem gastar recarga", () => {
  const { w, dz, input, run } = setup();
  input.lmb = true;
  run(1);
  const shots = w.damageLog.filter((d) => d.tag === "basic");
  assert.ok(shots.length >= 2 && shots.length <= 3, `tiros: ${shots.length}`);
  assert.ok(shots.every((s) => s.amount === 28));
  assert.equal(dz.hp, 5000 - 28 * shots.length);
});

test("Q: Rajada de 55 de dano e recarga de 5 s", () => {
  const { w, me, dz, press, run } = setup();
  press("Q"); run(0.5);
  assert.equal(dmgBy(w, "Q"), 55);
  assert.ok(me.cd.Q > 4 && me.cd.Q <= 5);
  press("Q"); run(0.5);
  assert.equal(dmgBy(w, "Q"), 55, "segunda Q durante a recarga não dispara");
  run(4.2);
  press("Q"); run(0.5);
  assert.equal(dmgBy(w, "Q"), 110);
  assert.equal(dz.alive, true);
});

test("E: Escudo de Energia reduz 50% por 3 s, recarga de 9 s", () => {
  const { w, me, press, run } = setup();
  const foe = makeCombatant("foe", "dummy", "b", 1000, v(0, 0, -3));
  w.add(foe);
  press("E"); run(0.1);
  assert.ok(me.cd.E > 8.5 && me.cd.E <= 9);
  assert.equal(w.damage(me, 40, foe), 20);
  run(3.1);
  assert.equal(w.hasStatus(me, "dmgReduce"), false);
  assert.equal(w.damage(me, 40, foe), 40);
});

test("V: 4 mísseis de 22, homing em alvo fora da linha de mira, recarga 8 s", () => {
  const { w, me, dz, input, press, run } = setup();
  dz.pos = v(4, 0, -12); // fora do eixo
  input.aim = { x: 0.2, y: 0, z: -1 };
  press("V"); run(3);
  const hits = w.damageLog.filter((d) => d.tag === "V");
  assert.equal(hits.length, 4);
  assert.ok(hits.every((h) => h.amount === 22));
  assert.equal(dz.hp, 5000 - 88);
  assert.ok(me.cd.V > 4 && me.cd.V <= 8);
});

test("Shift: voo consome 4 s de combustível, FOV 78 e recarrega no chão", () => {
  const { w, me, input, press, run } = setup();
  assert.equal(ARMADURA_KIT.fov?.(me), 65);
  input.aim = { x: 0, y: 0.5, z: -0.87 };
  press("SHIFT"); run(0.5);
  assert.equal(kit(me).flying, true);
  assert.equal(me.moveLock, true);
  assert.equal(me.gravityScale, 0);
  assert.equal(ARMADURA_KIT.fov?.(me), 78);
  assert.ok(me.pos.y > 2, "decolou");
  assert.ok(Math.hypot(me.vel.x, me.vel.y, me.vel.z) > 15, "velocidade supersônica");
  assert.ok(me.cd.SHIFT > 5 && me.cd.SHIFT <= 6);
  // aponta para o chão e segue voando: combustível 4 s deve ser a trava, não o solo
  input.aim = { x: 0, y: 0.3, z: -0.95 };
  run(4);
  assert.equal(kit(me).flying, false);
  assert.ok(kit(me).fuel <= 0.001);
  assert.equal(me.moveLock, false);
  assert.equal(ARMADURA_KIT.fov?.(me), 65);
  // sem combustível não decola de novo no ar, mesmo com a recarga pronta
  me.cd.SHIFT = 0; press("SHIFT"); run(0.1);
  assert.equal(kit(me).flying, false);
  // ao pousar o combustível volta
  me.pos.y = 0; me.vel = v(); run(0.2);
  assert.equal(kit(me).fuel, 4);
  assert.equal(w.hasStatus(me, "stun"), false);
});

test("flightLock derruba o voo e impede de voar por 1,5 s", () => {
  const { w, me, input, press, run } = setup();
  input.aim = { x: 0, y: 0.5, z: -0.87 };
  press("SHIFT"); run(0.6);
  assert.equal(kit(me).flying, true);
  w.applyStatus(me, "flightLock", 1.5);
  run(0.1);
  assert.equal(kit(me).flying, false);
  assert.equal(me.moveLock, false);
  assert.equal(me.gravityScale, 1);
  me.cd.SHIFT = 0; press("SHIFT"); run(0.1);
  assert.equal(kit(me).flying, false, "bloqueado");
  run(1.5);
  me.pos.y = 0; me.vel = v(); run(0.1);
  me.cd.SHIFT = 0; press("SHIFT"); run(0.1);
  assert.equal(kit(me).flying, true, "liberado depois do bloqueio");
});

test("stun bloqueia tudo e derruba o voo", () => {
  const { w, me, dz, input, press, run } = setup();
  input.aim = { x: 0, y: 0.4, z: -0.9 };
  press("SHIFT"); run(0.4);
  w.applyStatus(me, "stun", 3);
  run(0.1);
  assert.equal(kit(me).flying, false);
  input.aim = { x: 0, y: 0, z: -1 }; input.lmb = true;
  press("Q", "E", "V"); run(0.8);
  assert.equal(w.damageLog.length, 0);
  assert.equal(me.cd.Q, 0); assert.equal(me.cd.E, 0); assert.equal(me.cd.V, 0);
  me.ult = 100; press("R"); run(0.2);
  assert.equal(kit(me).beam, 0);
  assert.equal(dz.hp, 5000);
});

test("root e slow não impedem mirar, atirar nem usar E/Q/V", () => {
  const { w, me, dz, input, press, run } = setup();
  w.applyStatus(me, "root", 3); w.applyStatus(me, "slow", 3, 0.6);
  input.lmb = true;
  press("Q", "E", "V"); run(1.5);
  assert.ok(dmgBy(w, "basic") >= 28);
  assert.equal(dmgBy(w, "Q"), 55);
  assert.ok(w.hasStatus(me, "dmgReduce"));
  assert.ok(dmgBy(w, "V") > 0);
  assert.ok(dz.hp < 5000);
  // mas não voa nem dá air-dash enraizado
  me.cd.SHIFT = 0; press("SHIFT"); run(0.1);
  assert.equal(kit(me).flying, false);
});

test("R: só com 100 de carga; carrega 0,7 s, causa 180 ao longo do feixe, paira e zera a carga", () => {
  const { w, me, dz, input, press, run } = setup({ air: 5 });
  me.ult = 99; press("R"); run(0.2);
  assert.equal(kit(me).beam, 0, "99 não basta");
  me.ult = 100; input.aim = { x: 0, y: -0.45, z: -1 }; // do alto (5 m) para o boneco a 10 m
  press("R"); run(0.05);
  assert.equal(kit(me).beam, 1);
  assert.equal(me.ult, 0);
  run(0.5);
  assert.equal(dmgBy(w, "R"), 0, "ainda carregando");
  const y0 = me.pos.y;
  run(0.5);
  assert.equal(kit(me).beam, 2);
  assert.ok(Math.abs(me.pos.y - y0) < 0.01, "paira");
  run(2);
  assert.equal(kit(me).beam, 0);
  assert.ok(Math.abs(dmgBy(w, "R") - 180) < 1e-6, `dano do feixe ${dmgBy(w, "R")}`);
  assert.equal(me.ult, 0, "o feixe não recarrega a própria Ultimate");
  assert.ok(dz.hp < 5000);
});

test("stun interrompe o Unibeam no meio", () => {
  const { w, me, input, press, run } = setup();
  me.ult = 100; input.aim = { x: 0, y: 0, z: -1 };
  press("R"); run(1.1);
  assert.equal(kit(me).beam, 2);
  const before = dmgBy(w, "R");
  w.applyStatus(me, "stun", 1); run(0.2);
  assert.equal(kit(me).beam, 0);
  assert.ok(dmgBy(w, "R") - before < 25);
  assert.ok(dmgBy(w, "R") < 180);
});

test("air-dash: segundo toque no pulo no ar, uma vez por salto; reseta no chão", () => {
  const { me, input, run } = setup();
  input.jumpPressed = true; run(0.15);
  assert.equal(me.grounded, false);
  assert.equal(kit(me).dashing, false);
  input.jumpPressed = true; input.move = { x: 1, z: 0 };
  run(0.05);
  assert.equal(kit(me).dashing, true);
  assert.ok(me.vel.x > 15);
  run(0.3);
  assert.equal(kit(me).dashing, false);
  // segundo dash no mesmo salto não sai
  input.jumpPressed = true; run(0.05);
  assert.equal(kit(me).dashing, false);
  run(2);
  assert.equal(me.grounded, true);
  assert.equal(kit(me).dashUsed, false);
});

test("air-dash também sai por input.doubleJump e é bloqueado por flightLock", () => {
  const { w, me, input, run } = setup({ air: 40 });
  w.applyStatus(me, "flightLock", 1);
  input.doubleJump = true; run(0.05);
  assert.equal(kit(me).dashing, false);
  run(1.1);
  input.doubleJump = true; run(0.05);
  assert.equal(kit(me).dashing, true);
});

test("no ar as recargas correm 35% mais rápido", () => {
  const air = setup({ air: 300 });
  const ground = setup();
  air.me.cd.Q = 5; ground.me.cd.Q = 5;
  air.run(1); ground.run(1);
  assert.ok(Math.abs((5 - ground.me.cd.Q) - 1) < 0.03);
  assert.ok(Math.abs((5 - air.me.cd.Q) - 1.35) < 0.03, `no ar: ${5 - air.me.cd.Q}`);
});

test("Sobrecarga do Reator: +8% por carga (máx. 3), uma carga por habilidade, decai sem acertar", () => {
  const { w, me, dz, press, run, input } = setup();
  const stacks = () => kit(me).over;
  press("Q"); run(0.4);
  assert.equal(stacks(), 1);
  press("V"); run(3);
  assert.equal(stacks(), 2, "os 4 mísseis dão uma carga só");
  me.cd.Q = 0; press("Q"); run(0.4);
  assert.equal(stacks(), 3);
  me.cd.Q = 0; press("Q"); run(0.4);
  assert.equal(stacks(), 3, "máximo 3");
  const q = w.damageLog.filter((d) => d.tag === "Q").map((d) => d.amount);
  assert.equal(q[0], 55);
  assert.ok(Math.abs(q[1] - 55 * 1.16) < 1e-9, "2 cargas depois da Q e da V");
  assert.ok(Math.abs(q[2] - 55 * 1.24) < 1e-9);
  input.lmb = true; run(0.05); input.lmb = false; run(0.5);
  const b = w.damageLog.filter((d) => d.tag === "basic").map((d) => d.amount);
  assert.ok(Math.abs(b[0] - 28 * 1.24) < 1e-9);
  run(T.overcharge.decay * 3 + 1);
  assert.equal(stacks(), 0);
  assert.ok(dz.hp < 5000);
  assert.deepEqual(ARMADURA_KIT.hud?.(me).resources.map((r) => r.label), ["Combustível", "Sobrecarga"]);
});

test("determinismo: a mesma semente dá o mesmo resultado", () => {
  const go = () => {
    const { w, dz, input, press, run } = setup({ seed: 9 });
    input.lmb = true; press("Q", "V", "E"); run(3);
    return [dz.hp, w.damageLog.length];
  };
  assert.deepEqual(go(), go());
});
