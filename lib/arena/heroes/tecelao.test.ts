import test from "node:test";
import assert from "node:assert/strict";
import { SimWorld, makeCombatant } from "../core/world.ts";
import { emptyInput, type Combatant, type Input } from "../core/kit.ts";
import { v, yawOf } from "../core/math.ts";
import { TECELAO, TECELAO_KIT } from "./tecelao.ts";
import { clearCooldowns, cutCooldown } from "../kits.ts";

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

test("LMB à distância: teia de 16 a cada 0,31 s até 28 m; cada acerto soma 1 pilha de Enredo (7%) e a 4ª prende 0,8 s, uma vez a cada 6 s", () => {
  const { w, me, foe } = setup(v(0, 0, -14));
  const hold = inp({ lmb: true, aim: { x: 0, y: 0, z: -1 } });
  while (w.damageLog.length < 2) run(w, me, hold);
  assert.ok(w.damageLog.every((d) => d.amount === 16 && d.tag === "basic"));
  assert.equal(w.statusValue(foe, "enredo"), 2);
  assert.ok(Math.abs(w.statusValue(foe, "slow") - 0.14) < 1e-9, "7% por pilha");
  while (w.damageLog.length < 4) run(w, me, hold);
  assert.equal(w.hasStatus(foe, "root"), true, "4 pilhas: preso");
  assert.equal(w.hasStatus(foe, "enredo"), false, "as pilhas zeram");
  idle(w, me, 60); // 1 s: a prisão de 0,8 s acabou
  assert.equal(w.hasStatus(foe, "root"), false);
  const hits0 = w.damageLog.length;
  run(w, me, hold, 150); // mais de 4 acertos, mas o alvo ainda está imune à prisão (6 s)
  assert.ok(w.damageLog.length - hits0 >= 4);
  assert.equal(w.hasStatus(foe, "root"), false, "uma prisão a cada 6 s por alvo");
  const far = setup(v(0, 0, -40));
  run(far.w, far.me, inp({ lmb: true, lmbPressed: true, aim: { x: 0, y: 0, z: -1 } }), 90);
  assert.equal(far.foe.hp, 1000, "fora dos 28 m");
});

test("Q: Casulo de 40 de dano, 65% de lentidão por 2 s, marca por 3 s, recarga 7 s; alvo no chão não ganha flightLock", () => {
  const { w, me, foe } = setup(v(0, 0, -8));
  run(w, me, press("Q"));
  assert.equal(me.cd.Q > 6.9, true);
  idle(w, me, 30);
  assert.equal(foe.hp, 960);
  assert.equal(w.statusValue(foe, "slow"), 0.65);
  assert.equal(w.hasStatus(foe, "entangled"), true, "marcado");
  assert.equal(w.hasStatus(foe, "flightLock"), false);
  assert.equal(w.damageLog.at(-1)?.tag, "Q");
  idle(w, me, 125); // 2 s depois
  assert.equal(w.hasStatus(foe, "slow"), false);
  idle(w, me, 60);
  assert.equal(w.hasStatus(foe, "entangled"), false, "a marca dura 3 s");
  assert.equal(TECELAO.habilidades.find((h) => h.key === "Q")?.recarga, 7);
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

test("RMB: Reflexo Acrobático dá 0,35 s sem dano, guarda 2 cargas e cada uma volta em 6 s", () => {
  const { w, me, foe } = setup(v(0, 0, -20));
  const dodge = () => me.kit.dodge as { n: number };
  run(w, me, press("RMB"));
  assert.equal(w.hasStatus(me, "intangible"), true);
  assert.equal(w.damage(me, 50, foe), 0);
  assert.equal(dodge().n, 1);
  const x0 = me.pos.x, z0 = me.pos.z;
  idle(w, me, 10);
  assert.ok(Math.hypot(me.pos.x - x0, me.pos.z - z0) > 1.5, "deslocou");
  idle(w, me, 15); // passou de 0,35 s
  assert.equal(w.hasStatus(me, "intangible"), false);
  assert.equal(w.damage(me, 50, foe) > 0, true);
  assert.equal(me.moveLock, false);
  run(w, me, press("RMB"));
  assert.equal(dodge().n, 0, "a segunda carga");
  assert.ok(me.cd.RMB > 5, `ícone mostra a espera (${me.cd.RMB})`);
  idle(w, me, 25);
  run(w, me, press("RMB"));
  assert.equal(w.hasStatus(me, "intangible"), false, "sem carga não esquiva");
  idle(w, me, 60 * 6);
  assert.equal(dodge().n, 1, "uma carga voltou");
});

test("RMB sem direção vai para trás da mira", () => {
  const { w, me } = setup(v(0, 0, -20));
  run(w, me, press("RMB")); idle(w, me, 10);
  assert.ok(me.pos.z > 1.5);
});

test("Shift: web-zip puxa em direção ao ponto mirado, termina e libera o corpo; gasta uma das 4 cargas", () => {
  const { w, me } = setup(v(0, 0, -25));
  me.pos = v(0, 0, 10);
  run(w, me, inp({ aim: { x: 0, y: -0.2, z: -0.98 } }));
  run(w, me, inp({ aim: { x: 0, y: -0.2, z: -0.98 }, pressed: { SHIFT: true } }));
  assert.equal((me.kit.fio as { n: number }).n, 3);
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

test("V: Campo de Teia (5 m, 5 s): 55% de lentidão, bloqueia o voo e marca quem entra; fora da área nada acontece; recarga 14 s", () => {
  const { w, me, foe } = setup(v(0, 0, -8));
  const far = w.add(makeCombatant("far", "dummy", "b", 1000, v(9, 0, -8)));
  run(w, me, inp({ aim: { x: 0, y: -1.4 / 8, z: -1 }, pressed: { V: true } }));
  assert.ok(me.cd.V > 13.9);
  assert.ok(w.events.some((e) => e.kind === "fieldShot"));
  idle(w, me, 25);
  assert.equal((me.kit.fields as unknown[]).length, 1);
  assert.ok(w.events.some((e) => e.kind === "fieldSet"));
  assert.ok(Math.abs(w.statusValue(foe, "slow") - 0.55) < 1e-9);
  assert.equal(w.hasStatus(foe, "flightLock"), true);
  assert.equal(w.hasStatus(foe, "entangled"), true, "marcado ao entrar");
  assert.equal(w.hasStatus(far, "slow"), false, "9 m do centro: fora");
  w.clearStatus(foe, "entangled");
  idle(w, me, 30);
  assert.equal(w.hasStatus(foe, "entangled"), false, "só marca na entrada");
  idle(w, me, 60 * 5 + 30);
  assert.equal((me.kit.fields as unknown[]).length, 0);
  assert.ok(w.events.some((e) => e.kind === "fieldExpire"));
  assert.equal(w.hasStatus(foe, "slow"), false);
});

test("Campo de Teia: quem voa dentro da área perde o voo (flightLock)", () => {
  const { w, me, foe } = setup(v(0, 0, -8));
  run(w, me, inp({ aim: { x: 0, y: -1.4 / 8, z: -1 }, pressed: { V: true } }));
  idle(w, me, 15);
  foe.pos.y = 4; foe.grounded = false; foe.gravityScale = 0;
  idle(w, me, 5);
  assert.equal(w.hasStatus(foe, "flightLock"), true);
  foe.gravityScale = 1;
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
  assert.equal((me.kit.fields as unknown[]).length, 0);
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
  assert.equal((me.kit.dodge as { n: number }).n, 1);
});

test("hud: saltos, fios de teia, fôlego na parede e campos", () => {
  const { w, me } = setup(v(0, 0, -30));
  const h = TECELAO_KIT.hud!(me);
  assert.deepEqual(h.resources.map((r) => r.label), ["Saltos", "Fios de teia", "Fôlego na parede", "Campos"]);
  assert.equal(h.resources[0].value, 2);
  assert.equal(h.resources[2].value, 3);
  assert.deepEqual(h.charges?.map((c) => c.key), ["SHIFT", "RMB"]);
  run(w, me, press("V")); idle(w, me, 20);
  assert.equal(TECELAO_KIT.hud!(me).resources[3].value, 1);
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
  assert.ok(me.cd.E > 7.9 && me.cd.E <= 8);
  idle(w, me, 90);
  assert.equal(w.damageLog.filter((d) => d.tag === "E" && d.target === "foe").length, 1);
  assert.equal(w.damageLog.find((d) => d.tag === "E" && d.target === "foe")!.amount, 55);
  assert.ok(w.damageLog.some((d) => d.tag === "E" && d.target === "near"), "chute em área");
  assert.ok(w.events.some((e) => e.kind === "sling_kick"));
  assert.equal(foe.hp <= 945, true);
});

test("Instinto Predador: cada abate reduz em 2,5 s as recargas ativas (inclusive as cargas do balanço e da esquiva)", () => {
  const { w, me, foe } = setup(v(0, 0, -3), "bot");
  foe.hp = 20; me.cd.Q = 6; me.cd.V = 8;
  const fio = me.kit.fio as { n: number; t: number }, dodge = me.kit.dodge as { n: number; t: number };
  fio.n = 2; fio.t = 3; dodge.n = 1; dodge.t = 5;
  w.damage(foe, 40, me, { tag: "t" });
  assert.equal(foe.alive, false);
  assert.ok(Math.abs(me.cd.Q - 3.5) < 1e-9 && Math.abs(me.cd.V - 5.5) < 1e-9);
  assert.ok(Math.abs(fio.t - 0.5) < 1e-9 && Math.abs(dodge.t - 2.5) < 1e-9);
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

test("Aderência: no ar, segurando Pular contra a parede, cola; empurrar sobe a 4 m/s, parado desliza; fôlego de 3 s", () => {
  const { w, me } = setup(v(0, 0, -40), "dummy");
  w.obstacles.push({ x: 0, z: -1.6, r: 1, h: 60 } as never);
  me.pos.y = 12; me.grounded = false; me.vel.y = 0;
  run(w, me, inp({ move: { x: 0, z: -1 } }), 10);
  assert.equal(me.kit.cling, false, "sem segurar Pular não cola");
  me.pos.y = 12; me.vel.y = 0;
  const climb = inp({ jump: true, move: { x: 0, z: -1 } });
  run(w, me, climb, 3);
  assert.equal(me.kit.cling, true);
  assert.ok(w.events.some((e) => e.kind === "clingStart"));
  const y0 = me.pos.y;
  run(w, me, climb, 30);
  assert.ok(me.vel.y > 3 && me.vel.y <= 4.2, `sobe a ~4 m/s (${me.vel.y})`);
  assert.ok(me.pos.y - y0 > 1.5, `subiu ${me.pos.y - y0}`);
  run(w, me, inp({ jump: true }), 10);
  assert.ok(me.vel.y < -0.8 && me.vel.y >= -2.3, `parado desliza devagar (${me.vel.y})`);
  run(w, me, inp({ jump: true, move: { x: 0, z: 1 } }), 10);
  assert.ok(me.vel.y < -3, `afastar desce (${me.vel.y})`);
  for (let i = 0; i < 60 * 4 && me.kit.cling; i++) run(w, me, climb);
  assert.equal(me.kit.cling, false, "acabou o fôlego");
  assert.ok((me.kit.clingT as number) >= 3, `fôlego gasto ${me.kit.clingT}`);
  run(w, me, climb, 3);
  assert.equal(me.kit.cling, false, "sem fôlego não cola de novo");
  me.pos.y = 0; me.vel.y = 0; me.grounded = true;
  run(w, me, inp(), 2);
  assert.equal(me.kit.clingT, 0, "no chão o fôlego volta");
});

test("Aderência: pular de novo salta da parede com impulso (solta e aperta, ou aperta de novo ainda colado)", () => {
  const { w, me } = setup(v(0, 0, -40), "dummy");
  w.obstacles.push({ x: 0, z: -1.6, r: 1, h: 60 } as never);
  me.pos.y = 12; me.grounded = false; me.vel.y = 0;
  const hold = inp({ jump: true, jumpPressed: true, move: { x: 0, z: -1 } });
  run(w, me, hold);
  assert.equal(me.kit.cling, true);
  assert.equal(w.events.some((e) => e.kind === "wallJump"), false, "o toque que gruda não salta");
  run(w, me, inp({ jump: true, move: { x: 0, z: -1 } }), 10);
  run(w, me, inp({ move: { x: 0, z: -1 } })); // solta
  run(w, me, hold); // aperta de novo
  assert.ok(me.vel.z > 4 && me.vel.y > 7, `salta para longe e para cima (${me.vel.z}, ${me.vel.y})`);
  assert.ok(w.events.some((e) => e.kind === "wallJump"));
  assert.equal(me.kit.airJumps, 1, "o salto duplo continua disponível");
});

test("Aderência: no topo da parede, um pulinho leva o corpo para cima da borda", () => {
  const { w, me } = setup(v(0, 0, -40), "dummy");
  w.obstacles.push({ x: 0, z: -1.6, r: 1, h: 14 } as never);
  me.pos.y = 11; me.grounded = false; me.vel.y = 0;
  const climb = inp({ jump: true, move: { x: 0, z: -1 } });
  let hop = 0, maxY = 0;
  for (let i = 0; i < 240; i++) { run(w, me, climb); maxY = Math.max(maxY, me.pos.y); if (!me.kit.cling && maxY > 12.5) { hop = Math.max(hop, me.vel.y); if (me.vel.y < 0) break; } }
  assert.ok(maxY > 13, `chegou ao alto (${maxY})`);
  assert.ok(hop >= 5, `pulinho na borda (${hop})`);
});

test("Shift: dá para lançar até 4 teias em sequência; a 5ª espera uma carga voltar (3,5 s) e cada carga volta sozinha", () => {
  const { w, me } = setup(v(0, 0, -25));
  me.pos = v(0, 0, 10);
  const aim = { x: 0, y: -0.2, z: -0.98 };
  const usos: number[] = [];
  for (let i = 0; i < 5; i++) {
    const antes = (me.kit.fio as { n: number }).n;
    run(w, me, inp({ aim, pressed: { SHIFT: true } }));
    usos.push(antes - ((me.kit.fio as { n: number }).n));
    idle(w, me, 20); // 0,33 s: passa a espera entre teias seguidas
  }
  assert.deepEqual(usos, [1, 1, 1, 1, 0], "quatro saem, a quinta não");
  assert.equal((me.kit.fio as { n: number }).n, 0);
  assert.ok(me.cd.SHIFT > 0.5 && me.cd.SHIFT <= 3.5, `ícone mostra o tempo até a próxima carga (${me.cd.SHIFT})`);
  idle(w, me, 60 * 2);
  assert.equal((me.kit.fio as { n: number }).n, 1, "voltou uma carga");
  idle(w, me, 60 * 12);
  assert.equal((me.kit.fio as { n: number }).n, 4, "e depois as outras");
});

test("Shift: duas teias coladas respeitam o intervalo de 0,25 s (apertar duas vezes no mesmo instante gasta uma só)", () => {
  const { w, me } = setup(v(0, 0, -25));
  me.pos = v(0, 0, 10);
  const aim = { x: 0, y: -0.2, z: -0.98 };
  run(w, me, inp({ aim, pressed: { SHIFT: true } }));
  run(w, me, inp({ aim, pressed: { SHIFT: true } }));
  assert.equal((me.kit.fio as { n: number }).n, 3);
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

test("Marca: o próximo golpe corpo a corpo causa +20 e estoura a marca; o Estilingue causa +25", () => {
  const { w, me, foe } = setup(v(0, 0, -2));
  w.applyStatus(foe, "entangled", 3, 1);
  const antes = foe.hp;
  run(w, me, inp({ lmb: true, aim: { x: 0, y: 0, z: -1 } }), 4);
  assert.ok(Math.abs(antes - foe.hp - 54) < 1e-6, `34 + 20 = ${antes - foe.hp}`);
  assert.equal(w.hasStatus(foe, "entangled"), false);
  assert.ok(w.events.some((e) => e.kind === "webPop"));
  const e2 = setup(v(0, 0, -14));
  e2.w.applyStatus(e2.foe, "entangled", 3, 1);
  const aim = { x: 0, y: (0.9 - 1.4) / 14, z: -1 };
  run(e2.w, e2.me, inp({ aim, pressed: { E: true } }));
  idle(e2.w, e2.me, 90);
  assert.equal(e2.w.damageLog.find((d) => d.tag === "E" && d.target === "foe")!.amount, 80, "55 + 25");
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

test("V: o Campo de Teia explode onde a mira acerta (pilar), mesmo a meia altura do chão", () => {
  const w = new SimWorld(3);
  const me = w.add(makeCombatant("me", "tecelao", "a", TECELAO.hp, v(0, 0, 0), "player"), TECELAO_KIT);
  w.obstacles.push({ x: 0, z: -12, r: 1.5, h: 8 });
  const foe = w.add(makeCombatant("foe", "dummy", "b", 1000, v(3.2, 0, -10.5)));
  run(w, me, inp({ aim: { x: 0, y: 0.05, z: -1 }, pressed: { V: true } }));
  idle(w, me, 40);
  const f = (me.kit.fields as { pos: { x: number; y: number; z: number } }[])[0];
  assert.ok(f && f.pos.z < -9, `explodiu no pilar (z=${f?.pos.z})`);
  assert.ok(w.hasStatus(foe, "slow"));
});

test("R: sem dano enquanto gira, alcança 10 m e dá +25% de velocidade por 3 s depois", () => {
  const { w, me, foe } = setup(v(0, 0, -9), "bot");
  me.ult = 100;
  run(w, me, press("R"));
  assert.equal(w.hasStatus(me, "intangible"), true);
  assert.equal(w.damage(me, 50, foe), 0, "girando: sem dano");
  idle(w, me, 60);
  assert.ok(w.damageLog.some((d) => d.tag === "R" && d.target === "foe" && d.amount === 150), "alcança 9 m");
  assert.equal(w.hasStatus(foe, "root"), true);
  assert.equal(w.statusValue(me, "haste"), 1.25);
  assert.ok(me.status.haste.until - w.time <= 3 && me.status.haste.until - w.time > 1.5);
  assert.equal(w.hasStatus(me, "intangible"), false);
});

test("R: puxa inimigos próximos para dentro do raio antes de prender", () => {
  const { w, me, foe } = setup(v(0, 0, -12), "bot"); // fora dos 10 m, dentro de 13
  me.ult = 100;
  run(w, me, press("R"));
  idle(w, me, 6);
  assert.ok(foe.pos.z > -12, `foi puxado (z=${foe.pos.z})`);
});

test("recarga encurtada de fora (Treino, coleta, Sobrecarga) chega às cargas: ícone pronto significa carga de volta", () => {
  const { w, me } = setup();
  run(w, me, press("RMB")); idle(w, me, 30); run(w, me, press("RMB")); idle(w, me, 5);
  const dodge = me.kit.dodge as { n: number };
  assert.equal(dodge.n, 0);
  assert.ok(me.cd.RMB > 4, "esperando a carga");
  cutCooldown(me, "RMB", 100);
  assert.ok(dodge.n >= 1, "o bônus de recarga devolveu a carga");
  idle(w, me, 30); // passa a espera de 0,35 s entre usos
  assert.equal(me.cd.RMB === 0, dodge.n > 0, "ícone pronto só com carga");
});

test("recarga acelerada (Treino): o ícone nunca fica pronto com a carga vazia", () => {
  const { w, me } = setup();
  run(w, me, press("RMB")); idle(w, me, 30); run(w, me, press("RMB"));
  const dodge = me.kit.dodge as { n: number };
  for (let i = 0; i < 60 * 8; i++) {
    idle(w, me, 1);
    cutCooldown(me, "RMB", (1 / 60) * 2); // 3x mais rápido, como o Treino
    if (dodge.n === 0) assert.ok(me.cd.RMB > 0, `quadro ${i}: ícone pronto com carga vazia`);
  }
  assert.equal(dodge.n, 2, "as duas cargas voltaram bem antes dos 12 s normais");
});

test("clearCooldowns enche as cargas da esquiva e do fio", () => {
  const { w, me } = setup();
  run(w, me, press("RMB")); idle(w, me, 30); run(w, me, press("RMB"));
  clearCooldowns(me);
  assert.equal((me.kit.dodge as { n: number }).n, 2); assert.equal((me.kit.fio as { n: number }).n, 4);
  assert.equal(me.cd.RMB, 0); assert.equal(me.cd.SHIFT, 0);
});
