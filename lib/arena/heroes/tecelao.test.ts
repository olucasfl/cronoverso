import test from "node:test";
import assert from "node:assert/strict";
import { SimWorld, makeCombatant } from "../core/world.ts";
import { emptyInput, type Combatant, type Input } from "../core/kit.ts";
import { v, yawOf } from "../core/math.ts";
import { TECELAO, TECELAO_KIT } from "./tecelao.ts";

function setup(enemyPos = v(0, 0, -2), ctrl: Combatant["ctrl"] = "dummy") {
  const w = new SimWorld(3);
  const me = w.add(makeCombatant("me", "tecelao", "a", TECELAO.hp, v(0, 0, 0), "player"), TECELAO_KIT);
  const foe = w.add(makeCombatant("foe", "dummy", "b", 1000, enemyPos, ctrl));
  return { w, me, foe };
}
const inp = (patch: Partial<Input> = {}): Input => ({ ...emptyInput(), ...patch });
const press = (k: "Q" | "E" | "SHIFT" | "V" | "R" | "RMB"): Input => inp({ pressed: { [k]: true }, held: { [k]: true } });
const run = (w: SimWorld, me: Combatant, input: Input, steps = 1) => { for (let i = 0; i < steps; i++) { w.setInput(me.id, input); w.step(); } };
const idle = (w: SimWorld, me: Combatant, steps: number) => run(w, me, inp(), steps);

test("dados: 235 de vida e velocidade 108%", () => {
  const { me } = setup();
  assert.equal(TECELAO.hp, 235);
  assert.ok(Math.abs((me.kit.speedMult as number) - 8.1 / 7.5) < 1e-9);
});

test("LMB colado (menos de 2,8 m): golpe acrobático de 34 em combo de 3", () => {
  const { w, me, foe } = setup();
  run(w, me, inp({ lmb: true, lmbPressed: true }));
  assert.equal(foe.hp, 1000 - 34);
  run(w, me, inp({ lmb: true }), 5); // ainda dentro do intervalo de 0,36 s
  assert.equal(foe.hp, 1000 - 34);
  run(w, me, inp({ lmb: true }), 30);
  assert.ok(foe.hp <= 1000 - 68);
  assert.ok(w.damageLog.every((d) => d.amount === 34 && d.tag === "basic"));
});

test("LMB à distância: teia de 26 a cada 0,32 s até 26 m; 3 acertos seguidos enredam (45% por 1,5 s)", () => {
  const { w, me, foe } = setup(v(0, 0, -14));
  run(w, me, inp({ lmb: true, lmbPressed: true, aim: { x: 0, y: 0, z: -1 } }), 35);
  assert.ok(w.damageLog.length >= 2, `teias: ${w.damageLog.length}`);
  assert.ok(w.damageLog.every((d) => d.amount === 26 && d.tag === "basic"));
  assert.equal(w.hasStatus(foe, "slow"), false, "ainda não são 3 acertos");
  run(w, me, inp({ lmb: true, aim: { x: 0, y: 0, z: -1 } }), 25);
  assert.equal(w.statusValue(foe, "slow"), 0.45, "Enredado");
  const far = setup(v(0, 0, -40));
  run(far.w, far.me, inp({ lmb: true, lmbPressed: true, aim: { x: 0, y: 0, z: -1 } }), 90);
  assert.equal(far.foe.hp, 1000, "fora dos 26 m");
});

test("Q: 40 de dano, 65% de lentidão por 2 s, recarga 6 s; alvo no chão não ganha flightLock", () => {
  const { w, me, foe } = setup(v(0, 0, -8));
  run(w, me, press("Q"));
  assert.equal(me.cd.Q > 5.9, true);
  idle(w, me, 30);
  assert.equal(foe.hp, 960);
  assert.equal(w.statusValue(foe, "slow"), 0.65);
  assert.equal(w.hasStatus(foe, "flightLock"), false);
  assert.equal(w.damageLog.at(-1)?.tag, "Q");
  idle(w, me, 125); // 2 s depois
  assert.equal(w.hasStatus(foe, "slow"), false);
  assert.equal(TECELAO.habilidades.find((h) => h.key === "Q")?.recarga, 6);
});

test("Q em alvo no ar aplica flightLock de 1,5 s e derruba", () => {
  const { w, me, foe } = setup(v(0, 0, -8));
  foe.pos.y = 3; foe.grounded = false; foe.gravityScale = 0; // pairando
  // mira no peito do alvo: o projétil sai a ~1,4 m de altura e sobe até y = 3,9
  const aim = { x: 0, y: (3.9 - 1.42) / 8, z: -1 }; const l = Math.hypot(aim.y, aim.z); aim.y /= l; aim.z /= l;
  run(w, me, inp({ aim, pressed: { Q: true } }));
  idle(w, me, 30);
  assert.equal(foe.hp, 960);
  assert.equal(w.hasStatus(foe, "flightLock"), true);
  assert.ok(foe.vel.y <= 0);
});

test("Q não silencia: a teia só aplica slow, nunca stun", () => {
  const { w, me, foe } = setup(v(0, 0, -6));
  run(w, me, press("Q")); idle(w, me, 25);
  assert.equal(w.hasStatus(foe, "stun"), false);
  assert.equal(w.hasStatus(foe, "silence"), false);
});

test("RMB: Reflexo Acrobático dá 0,35 s de intangibilidade, anula dano e tem recarga de 6 s", () => {
  const { w, me, foe } = setup(v(0, 0, -20));
  run(w, me, press("RMB"));
  assert.equal(w.hasStatus(me, "intangible"), true);
  assert.equal(w.damage(me, 50, foe), 0);
  assert.ok(me.cd.RMB > 5.9);
  const x0 = me.pos.x, z0 = me.pos.z;
  idle(w, me, 10);
  assert.ok(Math.hypot(me.pos.x - x0, me.pos.z - z0) > 1.5, "deslocou");
  idle(w, me, 15); // passou de 0,35 s
  assert.equal(w.hasStatus(me, "intangible"), false);
  assert.equal(w.damage(me, 50, foe) > 0, true);
  assert.equal(me.moveLock, false);
});

test("RMB sem direção vai para trás da mira", () => {
  const { w, me } = setup(v(0, 0, -20));
  run(w, me, press("RMB")); idle(w, me, 10);
  assert.ok(me.pos.z > 1.5);
});

test("Shift: web-zip puxa em direção ao ponto mirado, termina e libera o corpo; gasta uma das 5 cargas", () => {
  const { w, me } = setup(v(0, 0, -25));
  me.pos = v(0, 0, 10);
  run(w, me, inp({ aim: { x: 0, y: -0.2, z: -0.98 } }));
  run(w, me, inp({ aim: { x: 0, y: -0.2, z: -0.98 }, pressed: { SHIFT: true } }));
  assert.equal((me.kit.fio as { n: number }).n, 4);
  assert.equal(me.moveLock, true);
  assert.ok((me.kit.zipK as number) >= 0);
  idle(w, me, 120);
  assert.equal(me.moveLock, false);
  assert.ok(me.pos.z < 7, `avançou (z=${me.pos.z})`);
  assert.equal(TECELAO_KIT.fov?.(me) ?? 65, 65 + 10 * (me.kit.zipK as number));
});

test("Shift em inimigo: vai até ele e já pode golpear; fov abre durante o zip", () => {
  const { w, me, foe } = setup(v(0, 0, -14));
  const aim = { x: 0, y: (0.9 - 1.4) / 14, z: -1 };
  run(w, me, inp({ aim, pressed: { SHIFT: true } }));
  let maxFov = 65;
  for (let i = 0; i < 90; i++) { w.setInput("me", inp({ aim })); w.step(); maxFov = Math.max(maxFov, TECELAO_KIT.fov!(me)); }
  assert.ok(maxFov > 72, `fov abriu (${maxFov})`);
  assert.ok(Math.hypot(foe.pos.x - me.pos.x, foe.pos.z - me.pos.z) < 3.2);
  assert.equal(me.moveLock, false);
});

test("salto duplo: um impulso no ar, o segundo é recusado, e recarrega ao pousar", () => {
  const { w, me } = setup(v(0, 0, -20));
  run(w, me, inp({ jumpPressed: true }));
  assert.ok(me.vel.y > 7);
  idle(w, me, 10);
  const vyBefore = me.vel.y;
  run(w, me, inp({ jumpPressed: true }));
  assert.ok(me.vel.y > vyBefore + 3, "impulso extra");
  assert.equal(me.kit.airJumps, 0);
  idle(w, me, 6);
  const vy = me.vel.y;
  run(w, me, inp({ jumpPressed: true }));
  assert.ok(me.vel.y <= vy, "sem terceiro pulo");
  idle(w, me, 200);
  assert.equal(me.grounded, true);
  idle(w, me, 1);
  assert.equal(me.kit.airJumps, 1);
  assert.ok(w.events.some((e) => e.kind === "flip"));
});

test("V: armadilha prende (root 1,5 s) quem pisa, uma vez, recarga 8 s; voador não dispara", () => {
  const { w, me, foe } = setup(v(0, 0, -3));
  run(w, me, inp({ aim: { x: 0, y: 0, z: -1 }, pressed: { V: true } }));
  assert.ok(me.cd.V > 7.9);
  assert.equal((me.kit.traps as unknown[]).length, 1);
  foe.pos.y = 4; foe.grounded = false; foe.gravityScale = 0;
  idle(w, me, 30);
  assert.equal(w.hasStatus(foe, "root"), false, "no ar não pisa");
  foe.pos.y = 0; foe.gravityScale = 1;
  idle(w, me, 2);
  assert.equal(w.hasStatus(foe, "root"), true);
  assert.equal((me.kit.traps as unknown[]).length, 0);
  assert.ok(w.events.some((e) => e.kind === "trapTrigger"));
  idle(w, me, 100); // 1,6 s
  assert.equal(w.hasStatus(foe, "root"), false);
});

test("armadilha expira sozinha depois de um tempo", () => {
  const { w, me } = setup(v(0, 0, -30));
  run(w, me, inp({ pressed: { V: true } }));
  assert.equal((me.kit.traps as unknown[]).length, 1);
  idle(w, me, 60 * 15);
  assert.equal((me.kit.traps as unknown[]).length, 0);
  assert.ok(w.events.some((e) => e.kind === "trapExpire"));
});

test("R exige 100 de carga e zera; salta e explode em 360° com 150 de dano + root 2 s", () => {
  const { w, me, foe } = setup(v(0, 0, -3));
  const behind = w.add(makeCombatant("b2", "dummy", "b", 1000, v(0, 0, 4)));
  const far = w.add(makeCombatant("b3", "dummy", "b", 1000, v(0, 0, -20)));
  me.ult = 99;
  run(w, me, press("R")); idle(w, me, 40);
  assert.equal(foe.hp, 1000);
  me.ult = 100;
  run(w, me, press("R"));
  assert.equal(me.ult, 0);
  assert.ok(me.vel.y > 5, "saltou");
  idle(w, me, 40);
  assert.equal(foe.hp, 850);
  assert.equal(behind.hp, 850);
  assert.equal(far.hp, 1000);
  assert.equal(w.hasStatus(foe, "root"), true);
  assert.equal(w.hasStatus(behind, "root"), true);
  assert.equal(w.hasStatus(foe, "stun"), false);
  assert.ok(w.events.some((e) => e.kind === "quakeBlast"));
  idle(w, me, 180);
  assert.equal(w.hasStatus(foe, "root"), false);
});

test("R derruba voadores atingidos com flightLock", () => {
  const { w, me, foe } = setup(v(0, 0, -3));
  foe.pos.y = 2.5; foe.grounded = false; foe.gravityScale = 0;
  me.ult = 100;
  run(w, me, press("R")); idle(w, me, 40);
  assert.equal(w.hasStatus(foe, "flightLock"), true);
  assert.equal(foe.hp, 850);
});

test("stun bloqueia tudo: golpe, Q, E, Shift, V, R, salto aéreo", () => {
  const { w, me, foe } = setup(v(0, 0, -3));
  w.applyStatus(me, "stun", 2);
  me.ult = 100;
  run(w, me, inp({ lmb: true, lmbPressed: true, pressed: { Q: true, E: true, SHIFT: true, V: true, R: true }, jumpPressed: true }), 20);
  assert.equal(foe.hp, 1000);
  assert.equal(me.ult, 100);
  assert.equal(me.cd.Q, 0); assert.equal(me.cd.E, 0); assert.equal(me.cd.RMB, 0); assert.equal(me.cd.SHIFT, 0); assert.equal(me.cd.V, 0);
  assert.equal((me.kit.traps as unknown[]).length, 0);
  assert.equal(w.hasStatus(me, "intangible"), false);
});

test("stun no meio do web-zip interrompe e solta o corpo", () => {
  const { w, me } = setup(v(0, 0, -25));
  me.pos = v(0, 0, 10);
  run(w, me, inp({ aim: { x: 0, y: -0.2, z: -0.98 }, pressed: { SHIFT: true } }));
  assert.equal(me.moveLock, true);
  w.applyStatus(me, "stun", 1);
  idle(w, me, 2);
  assert.equal(me.moveLock, false);
});

test("root e slow recebidos NÃO impedem golpe, Q, V nem R (E e Shift, que são deslocamento, ficam presos)", () => {
  const { w, me, foe } = setup(v(0, 0, -2));
  w.applyStatus(me, "root", 5); w.applyStatus(me, "slow", 5, 0.6);
  run(w, me, inp({ lmb: true, lmbPressed: true }));
  assert.equal(foe.hp, 966);
  run(w, me, press("Q"));
  assert.ok(me.cd.Q > 5);
  run(w, me, press("V"));
  assert.ok(me.cd.V > 7);
  me.ult = 100;
  run(w, me, press("R")); idle(w, me, 40);
  assert.ok(me.ult < 100, "gastou a carga (só sobra o que o próprio dano recarregou)");
  assert.ok(foe.hp < 966 - 100, "explosão no lugar, sem pular");
  assert.ok(me.pos.y < 0.5);
  run(w, me, press("RMB")); run(w, me, press("SHIFT")); run(w, me, press("E"));
  assert.equal(me.cd.RMB, 0); assert.equal(me.cd.SHIFT, 0); assert.equal(me.cd.E, 0);
});

test("só slow (sem root): esquiva e zip funcionam", () => {
  const { w, me } = setup(v(0, 0, -25));
  w.applyStatus(me, "slow", 5, 0.6);
  run(w, me, press("RMB"));
  assert.ok(me.cd.RMB > 5);
});

test("Sentido Aranha: avisa quando um inimigo mira em você, de costas é 'back'; boneco não dispara", () => {
  const { w, me, foe } = setup(v(0, 0, -10), "bot");
  foe.yaw = yawOf(v(0, 0, 1)); // olha para mim (+z)
  me.yaw = yawOf(v(0, 0, -1)); // eu olho para ele
  idle(w, me, 10);
  let ev = w.events.filter((e) => e.kind === "spidersense");
  assert.equal(ev.length, 1);
  assert.equal(ev[0].data.kind, "aim");
  assert.ok((ev[0].data.dir as { z: number }).z < -0.9);
  assert.ok((me.kit.sense as { until: number }).until > w.time);

  const t2 = setup(v(0, 0, -10), "bot");
  t2.foe.yaw = yawOf(v(0, 0, 1));
  t2.me.yaw = yawOf(v(0, 0, 1)); // de costas para ele
  run(t2.w, t2.me, inp({ aim: { x: 0, y: 0, z: 1 } }), 10);
  ev = t2.w.events.filter((e) => e.kind === "spidersense");
  assert.equal(ev[0].data.kind, "back");

  const t3 = setup(v(0, 0, -10), "dummy");
  t3.foe.yaw = yawOf(v(0, 0, 1));
  idle(t3.w, t3.me, 10);
  assert.equal(t3.w.events.filter((e) => e.kind === "spidersense").length, 0);
});

test("Sentido Aranha: dano pelas costas e projétil inimigo vindo em sua direção disparam o alerta", () => {
  const { w, me, foe } = setup(v(0, 0, 6), "bot");
  foe.yaw = yawOf(v(0, 0, -1));
  me.yaw = yawOf(v(0, 0, -1)); // eu olho para -z, ele está em +z (atrás)
  w.damage(me, 10, foe, { tag: "t" });
  const ev = w.events.filter((e) => e.kind === "spidersense");
  assert.equal(ev.length, 1);
  assert.equal(ev[0].data.kind, "back");
  assert.equal(me.hp, TECELAO.hp - 10, "mitigate não altera o dano");

  const t2 = setup(v(0, 0, -15), "bot");
  t2.foe.yaw = yawOf(v(1, 0, 0)); // não mira em mim
  t2.w.spawnProjectile({ owner: t2.foe, tag: "x", pos: v(0, 1, -12), vel: v(0, 0, 30), radius: 0.2, life: 2 });
  idle(t2.w, t2.me, 8);
  assert.ok(t2.w.events.some((e) => e.kind === "spidersense" && e.data.kind === "proj"));
});

test("hud: saltos, fio de teia, armadilhas e sentido", () => {
  const { w, me } = setup(v(0, 0, -30));
  const h = TECELAO_KIT.hud!(me);
  assert.deepEqual(h.resources.map((r) => r.label), ["Saltos", "Fios de teia", "Armadilhas", "Sentido"]);
  assert.equal(h.resources[0].value, 2);
  run(w, me, press("V"));
  assert.equal(TECELAO_KIT.hud!(me).resources[2].value, 1);
});

test("determinismo: mesma sequência de entradas, mesmo resultado", () => {
  const go = () => {
    const { w, me, foe } = setup(v(0, 0, -6));
    run(w, me, press("Q")); idle(w, me, 20); run(w, me, press("RMB")); idle(w, me, 30);
    me.ult = 100; run(w, me, press("R")); idle(w, me, 60);
    return [foe.hp, me.pos.x, me.pos.z, w.damageLog.length];
  };
  assert.deepEqual(go(), go());
});

test("RMB dispara sozinho uma teia de contra-ataque (25) no inimigo da mira", () => {
  const { w, me, foe } = setup(v(0, 0, -10));
  run(w, me, inp({ aim: { x: 0, y: 0, z: -1 }, pressed: { RMB: true }, held: { RMB: true } }));
  idle(w, me, 30);
  assert.equal(w.damageLog.filter((d) => d.tag === "counter").length, 1);
  assert.equal(foe.hp, 975);
});

test("E: Estilingue Aranha puxa até o inimigo mirado e dá um chute em área de 55 ao chegar; sem alvo não gasta recarga", () => {
  const none = setup(v(0, 0, -50));
  run(none.w, none.me, inp({ aim: { x: 0, y: 0, z: -1 }, pressed: { E: true } }));
  assert.equal(none.me.cd.E, 0);
  const { w, me, foe } = setup(v(0, 0, -14));
  const near = w.add(makeCombatant("near", "dummy", "b", 1000, v(1.5, 0, -14)));
  const aim = { x: 0, y: (0.9 - 1.4) / 14, z: -1 };
  run(w, me, inp({ aim, pressed: { E: true } }));
  assert.ok(me.cd.E > 6.9 && me.cd.E <= 7);
  idle(w, me, 90);
  assert.equal(w.damageLog.filter((d) => d.tag === "E" && d.target === "foe").length, 1);
  assert.equal(w.damageLog.find((d) => d.tag === "E" && d.target === "foe")!.amount, 55);
  assert.ok(w.damageLog.some((d) => d.tag === "E" && d.target === "near"), "chute em área");
  assert.ok(w.events.some((e) => e.kind === "sling_kick"));
  assert.equal(foe.hp <= 945, true);
});

test("Instinto Predador: cada abate reduz em 2,5 s as recargas ativas", () => {
  const { w, me, foe } = setup(v(0, 0, -3), "bot");
  foe.hp = 20; me.cd.Q = 6; me.cd.V = 8; me.cd.RMB = 1;
  w.damage(foe, 40, me, { tag: "t" });
  assert.equal(foe.alive, false);
  assert.ok(Math.abs(me.cd.Q - 3.5) < 1e-9 && Math.abs(me.cd.V - 5.5) < 1e-9 && me.cd.RMB === 0);
});

test("V: a armadilha causa 30 de dano e prende por 1,5 s", () => {
  const { w, me, foe } = setup(v(0, 0, -3));
  run(w, me, inp({ aim: { x: 0, y: 0, z: -1 }, pressed: { V: true } }));
  idle(w, me, 40);
  assert.equal(foe.hp, 970);
  assert.equal(w.hasStatus(foe, "root"), true);
});

test("Balanço de Teia: vira pêndulo (corda não estica), segurando Shift ganha altura e soltando mantém o embalo", () => {
  const { w, me } = setup(v(0, 0, -40), "dummy");
  me.pos.y = 8; me.grounded = false;
  const aim = { x: 0, y: 0.35, z: -0.94 };
  run(w, me, inp({ aim, pressed: { SHIFT: true }, held: { SHIFT: true } }));
  const zip = () => me.kit.zip as { active: boolean; target: { x: number; y: number; z: number } } | null;
  let maxD = 0, minY = 99; const anchor = { ...(zip()?.target ?? { x: 0, y: 20, z: -20 }) };
  for (let i = 0; i < 90; i++) {
    run(w, me, inp({ aim, held: { SHIFT: true } }));
    const d = Math.hypot(me.pos.x - anchor.x, me.pos.y + 1.4 - anchor.y, me.pos.z - anchor.z);
    maxD = Math.max(maxD, d); minY = Math.min(minY, me.pos.y);
  }
  assert.ok(zip()?.active, "ainda balançando");
  assert.ok(maxD < 29, `corda esticou demais: ${maxD}`);
  assert.ok(minY < 8, "desce no arco");
  run(w, me, inp({ aim }), 3); // soltou
  assert.ok(!zip()?.active);
  assert.ok(Math.hypot(me.vel.x, me.vel.z) > 6, "mantém embalo ao soltar");
  assert.ok(me.cd.SHIFT <= 0.9 + 1e-6);
});

test("Aderência: no ar contra a parede desliza devagar, pular solta para longe", () => {
  const { w, me } = setup(v(0, 0, -40), "dummy");
  w.obstacles.push({ x: 0, z: -1.6, r: 1, h: 30 } as never);
  me.pos.y = 12; me.grounded = false; me.vel.y = 0;
  const push = inp({ move: { x: 0, z: -1 } });
  run(w, me, push, 30);
  assert.equal(me.kit.cling, true);
  assert.ok(me.vel.y >= -2.3, `desliza devagar (${me.vel.y})`);
  run(w, me, inp({ move: { x: 0, z: -1 }, jumpPressed: true }));
  assert.ok(me.vel.z > 4 && me.vel.y > 6, "pulo da parede lança para longe e para cima");
});

test("Shift: dá para lançar até 5 teias em sequência; a 6ª espera uma carga voltar (3 s) e cada carga volta sozinha", () => {
  const { w, me } = setup(v(0, 0, -25));
  me.pos = v(0, 0, 10);
  const aim = { x: 0, y: -0.2, z: -0.98 };
  const usos: number[] = [];
  for (let i = 0; i < 6; i++) {
    const antes = (me.kit.fio as { n: number }).n;
    run(w, me, inp({ aim, pressed: { SHIFT: true } }));
    usos.push(antes - ((me.kit.fio as { n: number }).n));
    idle(w, me, 20); // 0,33 s: passa a espera entre teias seguidas
  }
  assert.deepEqual(usos, [1, 1, 1, 1, 1, 0], "cinco saem, a sexta não");
  assert.equal((me.kit.fio as { n: number }).n, 0);
  assert.ok(me.cd.SHIFT > 0.5 && me.cd.SHIFT <= 3, `ícone mostra o tempo até a próxima carga (${me.cd.SHIFT})`);
  idle(w, me, 60 * 3);
  assert.equal((me.kit.fio as { n: number }).n, 1, "voltou uma carga");
  idle(w, me, 60 * 13);
  assert.equal((me.kit.fio as { n: number }).n, 5, "e depois as outras");
});

test("Shift: duas teias coladas respeitam o intervalo de 0,25 s (apertar duas vezes no mesmo instante gasta uma só)", () => {
  const { w, me } = setup(v(0, 0, -25));
  me.pos = v(0, 0, 10);
  const aim = { x: 0, y: -0.2, z: -0.98 };
  run(w, me, inp({ aim, pressed: { SHIFT: true } }));
  run(w, me, inp({ aim, pressed: { SHIFT: true } }));
  assert.equal((me.kit.fio as { n: number }).n, 4);
});

test("Sentido Aranha: inimigo mirando em você (< 28 m) dá +12% de velocidade por 1,5 s", () => {
  const w = new SimWorld(3);
  const me = w.add(makeCombatant("me", "tecelao", "a", TECELAO.hp, v(0, 0, 0), "player"), TECELAO_KIT);
  const foe = w.add(makeCombatant("foe", "dummy", "b", 1000, v(0, 0, -15), "bot"));
  foe.yaw = yawOf(v(0, 0, 1)); // olhando para o Aranha
  idle(w, me, 12);
  assert.equal(w.statusValue(me, "haste"), 1.12);
  const left = me.status.haste.until - w.time;
  assert.ok(left > 0 && left <= 1.5 + 1e-6);
  foe.yaw = yawOf(v(0, 0, -1)); // vira de costas
  idle(w, me, 120);
  assert.equal(w.hasStatus(me, "haste"), false);
});

test("golpe corpo a corpo no ar: +25% (34 -> 42,5) e derruba um pouco; F no ar também", () => {
  const { w, me, foe } = setup(v(0, 3, -1.5));
  foe.grounded = false; foe.gravityScale = 0;
  me.pos.y = 3; me.grounded = false; me.gravityScale = 0;
  run(w, me, inp({ lmb: true, aim: { x: 0, y: 0, z: -1 } }), 4);
  assert.ok(Math.abs(1000 - foe.hp - 34 * 1.25) < 1e-6, `dano ${1000 - foe.hp}`);
  const f = setup(v(0, 3, -2));
  f.foe.grounded = false; f.foe.gravityScale = 0; f.me.pos.y = 3; f.me.grounded = false; f.me.gravityScale = 0;
  run(f.w, f.me, inp({ melee: true, aim: { x: 0, y: 0, z: -1 } }), 15);
  assert.ok(Math.abs(1000 - f.foe.hp - 14 * 1.25) < 1e-6, `F no ar ${1000 - f.foe.hp}`);
  const g = setup(v(0, 0, -2));
  run(g.w, g.me, inp({ melee: true, aim: { x: 0, y: 0, z: -1 } }), 15);
  assert.equal(1000 - g.foe.hp, 14, "no chão sem bônus");
});

test("Combo de Enredamento: 3 teias enredam; o próximo golpe causa +20 e estoura a teia", () => {
  const { w, me, foe } = setup(v(0, 0, -10));
  run(w, me, inp({ lmb: true, aim: { x: 0, y: 0, z: -1 } }), 70);
  assert.equal(w.hasStatus(foe, "entangled"), true, "enredado após 3 acertos");
  foe.pos = v(0, 0, -2); // ele chega perto
  const antes = foe.hp;
  run(w, me, inp({ lmb: true, aim: { x: 0, y: 0, z: -1 } }), 4);
  assert.ok(Math.abs(antes - foe.hp - 54) < 1e-6, `34 + 20 = ${antes - foe.hp}`);
  assert.equal(w.hasStatus(foe, "entangled"), false);
  assert.equal(w.hasStatus(foe, "slow"), false);
  assert.ok(w.events.some((e) => e.kind === "webPop"));
});

test("Balanço: Pulo no meio do balanço solta o fio e lança para a frente e para cima, sem gastar o salto duplo", () => {
  const { w, me } = setup(v(0, 0, -40));
  me.pos.y = 8; me.grounded = false;
  const aim = { x: 0, y: 0.35, z: -0.94 };
  run(w, me, inp({ aim, pressed: { SHIFT: true }, held: { SHIFT: true } }));
  run(w, me, inp({ aim, held: { SHIFT: true } }), 30);
  assert.ok((me.kit.zip as { active: boolean }).active);
  const vy0 = me.vel.y;
  run(w, me, inp({ aim, held: { SHIFT: true }, jumpPressed: true, jump: true }));
  assert.equal((me.kit.zip as { active: boolean } | null)?.active ?? false, false, "soltou");
  assert.ok(me.vel.y >= Math.max(vy0, 0) + 7, `subiu (vy ${me.vel.y})`);
  assert.equal(me.kit.airJumps, 1, "o salto duplo continua disponível");
  assert.ok(w.events.some((e) => e.kind === "swingJump"));
});

test("V: a armadilha gruda na parede/pilar mirado, dispara a 3,5 m e puxa o inimigo para o centro", () => {
  const w = new SimWorld(3);
  const me = w.add(makeCombatant("me", "tecelao", "a", TECELAO.hp, v(0, 0, 0), "player"), TECELAO_KIT);
  w.obstacles.push({ x: 0, z: -12, r: 1.5, h: 8 });
  const foe = w.add(makeCombatant("foe", "dummy", "b", 1000, v(3.2, 0, -11)));
  run(w, me, inp({ aim: { x: 0, y: 0.05, z: -1 }, pressed: { V: true } }));
  const tr = (me.kit.traps as { pos: { x: number; y: number; z: number } }[])[0];
  assert.ok(tr.pos.z < -9 && tr.pos.y > 0.5, `gruda no pilar (z=${tr.pos.z}, y=${tr.pos.y})`);
  idle(w, me, 40);
  assert.equal(foe.hp, 970);
  assert.equal(w.hasStatus(foe, "root"), true);
  assert.ok(w.events.some((e) => e.kind === "trapTrigger"));
});

test("R: puxa inimigos próximos para dentro do raio antes de prender", () => {
  const { w, me, foe } = setup(v(0, 0, -10.5), "bot"); // fora dos 7,5 m, dentro de 11
  me.ult = 100;
  run(w, me, press("R"));
  idle(w, me, 6);
  assert.ok(foe.pos.z > -10.5, `foi puxado (z=${foe.pos.z})`);
});
