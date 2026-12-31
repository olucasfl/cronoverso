import test from "node:test";
import assert from "node:assert/strict";
import { ULT_CHARGE } from "../core/constants.ts";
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
  const press = (...keys: ("Q" | "E" | "SHIFT" | "V" | "R" | "RMB")[]) => { for (const k of keys) input.pressed[k] = true; };
  /** Teclas mantidas (botão direito do escudo). */
  const held: Partial<Record<"Q" | "E" | "SHIFT" | "V" | "R" | "RMB", boolean>> = {};
  /** Roda `s` segundos; os "pressed" valem só no primeiro quadro, como no jogo. */
  const run = (s: number) => {
    for (let i = 0; i < STEPS(s); i++) {
      w.setInput("me", { ...input, move: { ...input.move }, aim: { ...input.aim }, pressed: { ...input.pressed }, held: { ...held } });
      input.pressed = {}; input.jumpPressed = false; input.doubleJump = false; input.lmbPressed = false;
      w.step();
    }
  };
  return { w, me, dz, input, press, held, run };
}
const kit = (c: Combatant) => armaduraState(c);
const dmgBy = (w: SimWorld, tag: string) => w.damageLog.filter((d) => d.tag === tag).reduce((s, d) => s + d.amount, 0);

test("dados: vida 250 e tabela de números", () => {
  const { me } = setup();
  assert.equal(me.maxHp, 250);
  assert.equal(ARMADURA.hp, 250);
  assert.equal(T.basic.dmg, 22);
  assert.equal(T.q.cd, 6); assert.equal(T.rmb.cd, 9); assert.equal(T.e.cd, 18); assert.equal(T.shift.cd, 10); assert.equal(T.v.cd, 12);
  assert.equal(kit(me).fuel, 4);
  assert.equal(T.r.total / T.r.duration, 180, "Unibeam a 180 por segundo");
});

test("LMB: tiros de 22 com cadência de 0,24 s, mãos alternadas e todo 3º tiro duplo", () => {
  const { w, dz, input, run } = setup();
  input.lmb = true;
  run(1);
  const shots = w.damageLog.filter((d) => d.tag === "basic");
  assert.ok(shots.length >= 5 && shots.length <= 7, `balas que acertaram: ${shots.length}`);
  assert.ok(shots.every((s) => s.amount === 22));
  assert.ok(dz.hp <= 5000 - 22 * shots.length);
  const ev = w.events.filter((e) => e.kind === "shot" && e.data.tag === "basic");
  assert.ok(ev.length >= 4 && ev.length <= 5, `disparos em 1 s: ${ev.length}`);
  assert.deepEqual(ev.slice(0, 2).map((e) => e.data.side), [-1, 1], "alterna as mãos");
  assert.deepEqual(ev.slice(0, 3).map((e) => e.data.double), [false, false, true], "o 3º é duplo");
});

test("LMB: a bala explode e causa 8 em quem estiver a 2 m do impacto", () => {
  const { w, dz, input, run } = setup();
  const perto = w.add(makeCombatant("perto", "dummy", "b", 5000, v(1.2, 0, -10)));
  const longe = w.add(makeCombatant("longe", "dummy", "b", 5000, v(4, 0, -10)));
  input.lmb = true; run(0.2); input.lmb = false; run(0.5);
  assert.ok(w.damageLog.some((d) => d.target === "perto" && d.tag === "splash" && d.amount === 8));
  assert.equal(longe.hp, 5000);
  assert.ok(dz.hp < 5000);
  void perto;
});

test("Canhão de Palma: segurar de 0,2 a 1 s carrega de 40 a 120, atravessa e a recarga é 6 s", () => {
  const tiro = (seg: number) => {
    const c = setup();
    const atras = c.w.add(makeCombatant("atras", "dummy", "b", 5000, v(0, 0, -16)));
    c.held.Q = true; c.press("Q"); c.run(seg); c.held.Q = false; c.run(0.6);
    return { dano: dmgBy(c.w, "Q"), c, atras };
  };
  const toque = tiro(0.02);
  assert.equal(toque.c.w.damageLog.filter((d) => d.tag === "Q" && d.target === "d")[0].amount, 40, "toque rápido: dano mínimo");
  assert.ok(toque.c.w.damageLog.some((d) => d.tag === "Q" && d.target === "atras"), "atravessa");
  assert.ok(toque.c.me.cd.Q > 5 && toque.c.me.cd.Q <= 6);
  const meio = tiro(0.6);
  assert.ok(Math.abs(meio.c.w.damageLog.filter((d) => d.tag === "Q" && d.target === "d")[0].amount - 80) < 1.5, "0,6 s: metade da carga");
  const cheio = tiro(1.5);
  assert.equal(cheio.c.w.damageLog.filter((d) => d.tag === "Q" && d.target === "d")[0].amount, 120, "dispara sozinho no máximo");
  const c = setup();
  c.press("Q"); c.run(0.5); c.press("Q"); c.run(0.5);
  assert.equal(c.w.damageLog.filter((d) => d.tag === "Q" && d.target === "d").length, 1, "durante a recarga não dispara");
});

test("Canhão de Palma: derruba quem voa (sem voo e puxado para baixo)", () => {
  const c = setup();
  c.dz.pos = v(0, 3, -10); c.dz.grounded = false;
  c.input.aim = { x: 0, y: 0.24, z: -1 }; // mira no peito do alvo que está 3 m acima do chão
  c.press("Q"); c.run(0.5);
  assert.equal(c.w.hasStatus(c.dz, "flightLock"), true);
});

test("RMB: Escudo de Energia reduz 60% enquanto segura (até 3 s); a recarga de 9 s conta ao soltar", () => {
  const { w, me, press, held, run } = setup();
  const foe = makeCombatant("foe", "dummy", "b", 1000, v(0, 0, -30));
  w.add(foe);
  held.RMB = true; press("RMB"); run(0.7);
  assert.equal(kit(me).shielding, true);
  assert.equal(me.cd.RMB, 0, "a recarga só começa ao soltar");
  assert.ok(Math.abs(w.damage(me, 40, foe) - 16) < 1e-9);
  held.RMB = false; run(0.1);
  assert.equal(kit(me).shielding, false);
  assert.ok(me.cd.RMB > 8.7 && me.cd.RMB <= 9);
  assert.equal(w.damage(me, 40, foe), 40);
  // segurando o tempo todo, quebra em 3 s
  me.cd.RMB = 0; held.RMB = true; press("RMB"); run(3.2);
  assert.equal(kit(me).shielding, false);
  assert.ok(me.cd.RMB > 8);
});

test("RMB: o pulso final tem 40 de dano em 5 m e o empurrão cresce com o que o escudo absorveu", () => {
  const solta = (absorvido: number) => {
    const c = setup({ dummyZ: -3 });
    c.held.RMB = true; c.press("RMB"); c.run(0.7);
    kit(c.me).absorbed = absorvido;
    c.held.RMB = false; c.run(0.05);
    return c;
  };
  const a = solta(0), b = solta(T.pulse.full);
  assert.equal(dmgBy(a.w, "shieldPulse"), 40);
  const empurrao = (c: ReturnType<typeof setup>) => Math.hypot(c.dz.vel.x, c.dz.vel.z);
  assert.ok(empurrao(b) > empurrao(a) * 1.5, `fraco ${empurrao(a)} x cheio ${empurrao(b)}`);
  assert.ok(a.w.events.some((e) => e.kind === "shieldPulse"));
  const longe = setup({ dummyZ: -9 });
  longe.held.RMB = true; longe.press("RMB"); longe.run(0.7); longe.held.RMB = false; longe.run(0.05);
  assert.equal(dmgBy(longe.w, "shieldPulse"), 0, "fora dos 5 m");
});

test("RMB: o dano barrado carrega a Ultimate (perBlocked por ponto)", () => {
  const { w, me, press, held, run } = setup();
  const foe = makeCombatant("foe", "dummy", "b", 1000, v(0, 0, -30));
  w.add(foe);
  held.RMB = true; press("RMB"); run(0.1);
  const before = me.ult;
  w.damage(me, 100, foe);
  assert.ok(Math.abs(me.ult - before - 60 * ULT_CHARGE.perBlocked) < 1e-6, `ult ${me.ult - before}`);
});

test("E: Modo Overdrive dura 8 s: +30% de cadência e dano, combustível infinito, +100 de vida; recarga 18 s", () => {
  const { w, me, dz, input, press, run } = setup();
  press("E"); run(0.1);
  assert.ok(me.cd.E > 17.5 && me.cd.E <= 18);
  assert.equal(w.statusValue(me, "tempHp", 0), 100);
  assert.ok(Math.abs(w.statusValue(me, "dmgBoost", 1) - 1.3) < 1e-9);
  input.lmb = true; run(1);
  const dano = w.damageLog.filter((d) => d.tag === "basic");
  assert.ok(Math.abs(dano[0].amount - 22 * 1.3) < 1e-6, `tiro ${dano[0].amount}`);
  const antes = setup(); antes.input.lmb = true; antes.run(1);
  assert.ok(dano.length > antes.w.damageLog.filter((d) => d.tag === "basic").length, "mais tiros por segundo");
  // voo sem gastar combustível
  input.lmb = false; input.aim = { x: 0, y: 0.5, z: -0.87 }; me.cd.SHIFT = 0;
  press("SHIFT"); run(1.5);
  assert.equal(kit(me).flying, true);
  assert.equal(kit(me).fuel, 4, "combustível infinito");
  run(8);
  assert.equal(w.hasStatus(me, "dmgBoost"), false, "acabou");
  assert.ok(dz.hp < 5000);
});

test("E: cada abate soma 1,5 s ao Overdrive", () => {
  const { w, me, dz, input, press, run } = setup();
  dz.hp = 20; dz.maxHp = 5000;
  press("E"); run(0.05);
  const fim = kit(me).odUntil;
  input.lmb = true; run(0.5);
  assert.equal(dz.alive, false);
  assert.ok(Math.abs(kit(me).odUntil - fim - 1.5) < 1e-6);
  void w;
});

test("V: 4 mísseis de 20, homing em alvo fora da linha de mira, recarga 12 s", () => {
  const { w, me, dz, input, press, run } = setup();
  dz.pos = v(4, 0, -12); // fora do eixo
  input.aim = { x: 0.2, y: 0, z: -1 };
  press("V"); run(3);
  const hits = w.damageLog.filter((d) => d.tag === "V");
  assert.equal(hits.length, 4);
  assert.ok(hits.every((h) => h.amount === 20));
  assert.equal(dz.hp, 5000 - 80);
  assert.ok(me.cd.V > 8 && me.cd.V <= 12);
});

test("Shift: voo consome 4 s de combustível, FOV 78 e superaquece ao zerar", () => {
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
  assert.ok(me.cd.SHIFT > 9 && me.cd.SHIFT <= 10);
  // aponta para o chão e segue voando: combustível 4 s deve ser a trava, não o solo
  input.aim = { x: 0, y: 0.3, z: -0.95 };
  run(4.2);
  assert.equal(kit(me).flying, false);
  assert.ok(kit(me).fuel <= 0.001);
  assert.equal(kit(me).hot, true, "superaqueceu");
  assert.equal(me.moveLock, false);
  assert.equal(ARMADURA_KIT.fov?.(me), 65);
  // sem combustível não decola de novo no ar, mesmo com a recarga pronta
  me.cd.SHIFT = 0; press("SHIFT"); run(0.1);
  assert.equal(kit(me).flying, false);
  // superaquecido: no chão a recarga é lenta e tem pausa; voar de novo só depois dos 5 s
  me.pos.y = 0; me.vel = v(); run(1.2);
  assert.ok(kit(me).fuel < 0.7, "recarga lenta");
  me.cd.SHIFT = 0; kit(me).fuel = 4; press("SHIFT"); run(0.1);
  assert.equal(kit(me).flying, false, "bloqueado pelo superaquecimento");
  run(5); assert.equal(kit(me).hot, false);
  me.cd.SHIFT = 0; press("SHIFT"); run(0.2);
  assert.equal(kit(me).flying, true, "voltou a voar");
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
  press("Q", "E", "V", "RMB"); run(0.8);
  assert.equal(w.damageLog.length, 0);
  assert.equal(me.cd.Q, 0); assert.equal(me.cd.E, 0); assert.equal(me.cd.V, 0); assert.equal(me.cd.RMB, 0);
  me.ult = 100; press("R"); run(0.2);
  assert.equal(kit(me).beam, 0);
  assert.equal(dz.hp, 5000);
});

test("root e slow não impedem mirar, atirar nem usar RMB/Q/V", () => {
  const { w, me, dz, input, press, held, run } = setup();
  w.applyStatus(me, "root", 3); w.applyStatus(me, "slow", 3, 0.6);
  input.lmb = true; held.RMB = true;
  press("Q", "RMB", "V"); run(1.5);
  assert.ok(dmgBy(w, "basic") >= 22);
  assert.equal(dmgBy(w, "Q"), 40);
  assert.ok(w.hasStatus(me, "dmgReduce"));
  assert.ok(dmgBy(w, "V") > 0);
  assert.ok(dz.hp < 5000);
  // mas não voa nem dá air-dash enraizado
  me.cd.SHIFT = 0; press("SHIFT"); run(0.1);
  assert.equal(kit(me).flying, false);
});

test("R: só com 100 de carga; carrega 0,7 s, causa 540 em 3 s (180/s) mais a explosão final, paira e zera a carga", () => {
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
  run(3);
  assert.equal(kit(me).beam, 0);
  assert.ok(dmgBy(w, "R") >= 540 && dmgBy(w, "R") <= 540 + 80 + 1e-6, `dano do feixe ${dmgBy(w, "R")}`);
  assert.ok(w.events.some((e) => e.kind === "beamBoom"), "explosão na ponta");
  assert.ok(me.ult < 5, "o feixe não recarrega a própria Ultimate");
  assert.ok(dz.hp < 5000);
});

test("Unibeam: durante o feixe é imune a controle e leva 50% menos dano; carregando, o stun ainda interrompe", () => {
  const { w, me, input, press, run } = setup();
  me.ult = 100; input.aim = { x: 0, y: 0, z: -1 };
  press("R"); run(0.3);
  w.applyStatus(me, "stun", 1); run(0.1);
  assert.equal(kit(me).beam, 0, "o stun interrompe a carga");
  me.ult = 100; w.clearStatus(me, "stun"); press("R"); run(1.1);
  assert.equal(kit(me).beam, 2);
  w.applyStatus(me, "stun", 1); w.applyStatus(me, "root", 1); run(0.2);
  assert.equal(kit(me).beam, 2, "o feixe continua");
  assert.equal(w.hasStatus(me, "stun"), false);
  const foe = makeCombatant("foe", "dummy", "b", 1000, v(0, 0, -30)); w.add(foe);
  assert.ok(Math.abs(w.damage(me, 40, foe) - 20) < 1e-9, "-50% de dano");
});

test("Shift: segurar pular no voo paira no ar e gasta 40% do combustível", () => {
  const { me, input, press, run } = setup();
  input.aim = { x: 0, y: 0.5, z: -0.87 };
  press("SHIFT"); run(0.6);
  assert.equal(kit(me).flying, true);
  const f0 = kit(me).fuel;
  input.jump = true; run(1.5);
  assert.equal(kit(me).hovering, true);
  assert.ok(Math.hypot(me.vel.x, me.vel.y, me.vel.z) < 2, `velocidade ${Math.hypot(me.vel.x, me.vel.y, me.vel.z)}`);
  const gasto = f0 - kit(me).fuel;
  assert.ok(gasto > 0.5 && gasto < 0.7, `gastou ${gasto} em 1,5 s pairando`);
  input.jump = false; run(0.5);
  assert.equal(kit(me).hovering, false);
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
  assert.equal(q[0], 40);
  assert.ok(Math.abs(q[1] - 40 * 1.16) < 1e-9, "2 cargas depois da Q e da V");
  assert.ok(Math.abs(q[2] - 40 * 1.24) < 1e-9);
  input.lmb = true; run(0.05); input.lmb = false; run(0.5);
  const b = w.damageLog.filter((d) => d.tag === "pierce").map((d) => d.amount);
  assert.ok(Math.abs(b[0] - 42 * 1.24) < 1e-9, "com 3 cargas o tiro vira o Disparo Perfurante (42 + 24%)");
  assert.equal(stacks(), 0, "o disparo gasta as cargas");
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

test("Reator Adaptativo: com 3 cargas o próximo LMB atravessa todos os inimigos (42) e zera as cargas", () => {
  const { w, me, press, held, input, run } = setup({ dummyZ: -8 });
  const d2 = makeCombatant("d2", "dummy", "b", 5000, v(0, 0, -14)); w.add(d2);
  const side = makeCombatant("side", "dummy", "b", 5000, v(8, 0, -8)); w.add(side);
  kit(me).over = 3; kit(me).overUntil = 99;
  input.lmb = true; run(0.05); input.lmb = false; run(0.6);
  const hits = w.damageLog.filter((d) => d.tag === "pierce");
  assert.deepEqual(hits.map((h) => h.target).sort(), ["d", "d2"], "atravessou os dois, não o lateral");
  assert.ok(hits.every((h) => Math.abs(h.amount - 42 * 1.24) < 1e-9));
  assert.equal(kit(me).over, 0);
  assert.equal(side.hp, 5000);
  held.RMB = false; void press;
  // sem cargas volta ao tiro comum
  input.lmb = true; run(0.05); input.lmb = false; run(0.6);
  assert.ok(w.damageLog.some((d) => d.tag === "basic" && d.amount === 22));
});

test("Escudo + Conversão: absorver dano dá +1 carga na hora (no máximo uma por 0,4 s) e acumula para o pulso final", () => {
  const { w, me, press, held, run } = setup({ dummyZ: -30 });
  held.RMB = true; press("RMB"); run(0.1);
  const att = makeCombatant("att", "dummy", "b", 1000, v(0, 0, -3)); w.add(att);
  w.damage(me, 40, att);
  assert.equal(kit(me).over, 1);
  assert.ok(Math.abs(kit(me).absorbed - 24) < 1e-9, "absorveu 60% de 40");
  assert.equal(w.damageLog.filter((d) => d.tag === "shieldPulse").length, 0, "sem pulso no meio: ele só sai ao fechar a cúpula");
  w.damage(me, 40, att);
  assert.equal(kit(me).over, 1, "no máximo uma conversão por 0,4 s");
  run(0.5); w.damage(me, 40, att);
  assert.equal(kit(me).over, 2);
  held.RMB = false; run(0.05);
  assert.equal(kit(me).absorbed, 0, "o pulso zera o acumulado");
  assert.ok(w.damageLog.some((d) => d.tag === "shieldPulse" && d.target === "att"));
});

test("Voo: desligar cedo (>15% de combustível) acelera o reabastecimento no chão; superaquecer faz pouso de impacto de 30", () => {
  const a = setup();
  a.press("SHIFT"); a.run(0.5); a.press("SHIFT"); a.run(0.1);
  assert.equal(kit(a.me).flying, false);
  assert.equal(kit(a.me).fastRegen, true);
  const b = setup({ dummyZ: -2 });
  b.press("SHIFT"); b.run(0.3);
  kit(b.me).fuel = 0.05;
  b.run(0.2);
  assert.equal(kit(b.me).hot, true);
  b.run(3);
  assert.equal(kit(b.me).crash, false, "pousou e o impacto aconteceu");
  assert.equal(dmgBy(b.w, "crash"), 30, "30 de dano em quem estava embaixo");
});

test("V: segurar trava nos alvos do cone (até 4, com um só alvo todos os mísseis vão nele) e solta ao soltar a tecla", () => {
  const { w, me, dz, press, held, run, input } = setup({ dummyZ: -12 });
  void dz; void me;
  const e2 = makeCombatant("e2", "dummy", "b", 5000, v(1.5, 0, -14)); w.add(e2);
  input.aim = { x: 0, y: 0.1, z: -1 };
  held.V = true; press("V"); run(0.3);
  assert.ok(kit(me).lock, "ainda travando, nenhum míssil saiu");
  assert.equal(w.projectiles.filter((p) => p.tag === "V").length, 0);
  assert.equal(kit(me).lock!.ids.length, 2);
  held.V = false; run(0.05);
  assert.equal(kit(me).lock, null);
  run(3);
  const hit = w.damageLog.filter((d) => d.tag === "V");
  assert.ok(hit.some((h) => h.target === "d") && hit.some((h) => h.target === "e2"), "mísseis distribuídos entre os alvos travados");
  assert.ok(w.events.some((e) => e.kind === "lockOn"));
});

test("V: travar no máximo 0,6 s; sem segurar dispara na hora", () => {
  const { w, me, held, press, run } = setup({ dummyZ: -12 });
  held.V = true; press("V"); run(0.7);
  assert.equal(kit(me).lock, null, "disparou sozinho aos 0,6 s");
  assert.ok(w.events.some((e) => e.kind === "salvo"));
  const q = setup({ dummyZ: -12 });
  q.press("V"); q.run(0.1);
  assert.equal(kit(q.me).lock, null);
});

test("Unibeam: a mira do feixe gira devagar (<= 1,3 rad/s) atrás da câmera", () => {
  const { me, input, run } = setup();
  me.ult = 100; input.aim = { x: 0, y: 0, z: -1 };
  input.pressed.R = true; run(0.8);
  assert.equal(kit(me).beam, 2);
  input.aim = { x: -1, y: 0, z: 0 }; // 90 graus para o lado
  run(0.5);
  const bd = kit(me).bd;
  const ang = Math.acos(Math.max(-1, Math.min(1, bd.z * -1)));
  assert.ok(ang > 0.4 && ang < 0.75, `girou ${ang.toFixed(2)} rad em 0,5 s (limite 0,65)`);
});
