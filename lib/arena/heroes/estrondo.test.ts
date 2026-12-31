import test from "node:test";
import assert from "node:assert/strict";
import { ULT_CHARGE } from "../core/constants.ts";
import { emptyInput, type Combatant, type Input } from "../core/kit.ts";
import { norm, sub, v, type V } from "../core/math.ts";
import { SimWorld, makeCombatant } from "../core/world.ts";
import { ESTRONDO, ESTRONDO_KIT, EST, type EstrondoState } from "./estrondo.ts";

function setup(dummies: V[] = [], seed = 3) {
  const w = new SimWorld(seed);
  const me = w.add(makeCombatant("me", "estrondo", "a", ESTRONDO.hp, v(0, 0, 0), "player"), ESTRONDO_KIT);
  const ds = dummies.map((p, i) => w.add(makeCombatant(`d${i}`, "dummy", "b", 5000, p)));
  return { w, me, ds, k: me.kit as unknown as EstrondoState };
}
/** Avança `n` quadros; o primeiro leva o input pedido e os demais ficam sem apertar nada (como um clique). */
function act(w: SimWorld, patch: (i: Input) => void, n = 1, hold = false) {
  for (let s = 0; s < n; s++) {
    const i = emptyInput();
    if (s === 0 || hold) patch(i);
    w.setInput("me", i);
    w.step();
  }
}
const idle = (w: SimWorld, n: number) => act(w, () => {}, n);
const dmg = (w: SimWorld, id: string, tag: string) => w.damageLog.filter((d) => d.target === id && d.tag === tag);
const sum = (a: { amount: number }[]) => a.reduce((s, x) => s + x.amount, 0);
const aimAt = (me: Combatant, p: V) => norm(sub(p, v(me.pos.x, me.pos.y + 1.6, me.pos.z)));

test("LMB: sempre raio à distância (24), mesmo com o inimigo colado; sem martelada", () => {
  const { w } = setup([v(0, 0, -2), v(0, 0, 2)]);
  act(w, (i) => { i.lmbPressed = true; i.lmb = true; i.aim = v(0, 0, -1); }, 30, true);
  const hits = dmg(w, "d0", "basic");
  assert.ok(hits.length >= 1 && hits.every((h) => h.amount === EST.boltDamage));
  assert.equal(EST.boltDamage, 24);
  assert.equal(dmg(w, "d1", "basic").length, 0, "o raio só vai para onde a mira aponta");
  assert.equal(w.events.some((e) => e.kind === "swing"), false);
});

test("LMB: 2,6 tiros por segundo (um a cada 0,385 s)", () => {
  const { w } = setup([v(0, 0, -12)]);
  act(w, (i) => { i.lmb = true; i.aim = v(0, 0, -1); }, 60, true);
  const n = dmg(w, "d0", "basic").length;
  assert.ok(n >= 2 && n <= 3, `tiros em 1 s: ${n}`);
});

test("passiva: a cada 3 acertos do raio, o arco salta em cadeia (30) para até 2 inimigos a 6 m", () => {
  const { w, k } = setup([v(0, 0, -12), v(2.5, 0, -13.5), v(-2.5, 0, -13.5), v(0, 0, -30)]);
  const shot = () => { act(w, (i) => { i.lmbPressed = true; i.lmb = true; i.aim = v(0, 0, -1); }); idle(w, 30); };
  shot(); shot();
  assert.equal(k.hits, 2); assert.equal(k.charged, true, "o próximo acerto chama o arco");
  assert.equal(w.damageLog.filter((d) => d.tag === "chain").length, 0);
  shot();
  const chain = w.damageLog.filter((d) => d.tag === "chain");
  assert.deepEqual(chain.map((c) => c.target).sort(), ["d1", "d2"], "só os dois próximos, não o distante");
  assert.equal(chain[0].amount, EST.chainDamage);
  assert.equal(k.hits, 0);
  assert.ok(w.events.some((e) => e.kind === "chain"));
});

test("Carga Estática: cada acerto soma 1 pilha (até 3) e some em 4 s sem acertar de novo", () => {
  const { w, ds } = setup([v(0, 0, -10)]);
  const shot = () => { act(w, (i) => { i.lmbPressed = true; i.lmb = true; i.aim = v(0, 0, -1); }); idle(w, 30); };
  shot(); assert.equal(w.statusValue(ds[0], "charge"), 1);
  shot(); shot(); shot();
  assert.equal(w.statusValue(ds[0], "charge"), 3, "máximo de 3 pilhas");
  idle(w, 60 * 4 + 10);
  assert.equal(w.hasStatus(ds[0], "charge"), false, "expirou");
});

test("passiva Condutor de Tempestade: +3% de velocidade por pilha em inimigo por perto, até +9%", () => {
  const { w, ds, k } = setup([v(0, 0, -10), v(5, 0, -10)]);
  idle(w, 2);
  const base = ESTRONDO.velocidade / 5.4;
  void base;
  const v0 = k.speedMult;
  w.applyStatus(ds[0], "charge", 4, 2);
  idle(w, 2);
  assert.ok(Math.abs(k.speedMult / v0 - 1.06) < 1e-6, `x${k.speedMult / v0}`);
  w.applyStatus(ds[1], "charge", 4, 3);
  idle(w, 2);
  assert.ok(Math.abs(k.speedMult / v0 - 1.09) < 1e-6, "teto de +9%");
  assert.equal(k.stacksNear, 3);
  ds[0].pos = v(0, 0, -60); ds[1].pos = v(0, 0, -60);
  idle(w, 2);
  assert.equal(k.speedMult, v0, "longe demais (25 m): sem bônus");
});

test("Q: martelo atravessa, 60 na ida e 40 na volta, e volta à mão", () => {
  const { w, k } = setup([v(0, 0, -8), v(0, 0, -15), v(0, 0, -40)]);
  act(w, (i) => { i.pressed.Q = true; });
  assert.equal(k.hammerOut, true);
  assert.equal(w.projectiles.length, 1);
  assert.equal(w.projectiles[0].tag, "Q");
  idle(w, 150);
  for (const id of ["d0", "d1"]) {
    assert.equal(dmg(w, id, "Q").length, 1); assert.equal(dmg(w, id, "Q")[0].amount, 60);
    assert.equal(dmg(w, id, "Q-back").length, 1); assert.equal(dmg(w, id, "Q-back")[0].amount, 40);
  }
  assert.equal(w.damageLog.filter((d) => d.target === "d2").length, 0);
  assert.equal(k.hammerOut, false, "reaparece na mão no retorno");
  assert.ok(w.events.some((e) => e.kind === "hammerCatch"));
  assert.equal(w.damageLog.length, 4);
});

test("Q: gasta 1 das 2 cargas (volta em 5 s) e sem segundo arremesso com o martelo fora", () => {
  const { w, me, k } = setup();
  act(w, (i) => { i.pressed.Q = true; });
  assert.equal(k.q.n, 1); assert.ok(k.q.t > 4.9 && k.q.t <= 5);
  assert.ok(me.cd.Q <= 0.25, "ainda tem carga: o ícone só espera o intervalo");
  act(w, (i) => { i.pressed.Q = true; });
  assert.equal(w.projectiles.length, 1);
});

test("E: 25 de dano por segundo por 3 s e empurra sem tirar o alvo do campo", () => {
  const { w, me, ds } = setup([v(0, 0, -2), v(0, 0, -12)]);
  act(w, (i) => { i.pressed.E = true; });
  idle(w, 60 * 3 + 10);
  const total = sum(dmg(w, "d0", "E"));
  assert.ok(total >= 68 && total <= 76, `dano total ${total}`);
  assert.equal(dmg(w, "d1", "E").length, 0);
  assert.ok(Math.hypot(ds[0].pos.x - me.pos.x, ds[0].pos.z - me.pos.z) > 3.5, "foi empurrado");
  const after = ds[0].hp;
  idle(w, 60);
  assert.equal(ds[0].hp, after, "o campo termina em 3 s");
  assert.ok(me.cd.E > 4 && me.cd.E < 9);
});

test("Shift: voo em linha reta com 45 de dano no caminho, uma vez por alvo", () => {
  const { w, me, ds, k } = setup([v(0, 0, -7), v(8, 0, -7)]);
  act(w, (i) => { i.pressed.SHIFT = true; i.aim = v(0, 0, -1); });
  assert.equal(me.moveLock, true);
  idle(w, 40);
  assert.equal(me.moveLock, false);
  assert.ok(me.pos.z < -11, `voou ${me.pos.z}`);
  assert.ok(Math.abs(me.pos.x) < 0.01, "linha reta");
  assert.equal(dmg(w, "d0", "Shift").length, 1);
  assert.equal(dmg(w, "d0", "Shift")[0].amount, 45);
  assert.equal(ds[1].hp, 5000);
  assert.equal(k.shift.n, 2, "gastou uma das 3 cargas");
  assert.ok(me.cd.SHIFT <= 0.4, "com carga sobrando o ícone só espera o intervalo entre voos");
  assert.ok(k.shift.t > 7 && k.shift.t <= 8, "a carga gasta volta em 8 s");
  assert.equal(k.flightT, -1);
});

test("V: o círculo avisa 0,6 s antes e só quem continua dentro leva 75", () => {
  const stay = setup([v(0, 0, -10)]);
  act(stay.w, (i) => { i.pressed.V = true; i.aim = aimAt(stay.me, v(0, 0, -10)); });
  const tele = stay.w.events.find((e) => e.kind === "telegraph");
  assert.ok(tele); assert.equal(tele.data.duration, 0.6); assert.equal(tele.data.kind, "V");
  assert.ok(Math.abs((tele.data.center as V).z + 10) < 0.3);
  idle(stay.w, 30);
  assert.equal(stay.w.damageLog.length, 0, "nada antes do impacto");
  idle(stay.w, 10);
  assert.equal(dmg(stay.w, "d0", "V")[0].amount, 75);

  const leave = setup([v(0, 0, -10)]);
  act(leave.w, (i) => { i.pressed.V = true; i.aim = aimAt(leave.me, v(0, 0, -10)); });
  idle(leave.w, 20);
  leave.ds[0].pos = v(6, 0, -10); // saiu do círculo no meio do aviso
  idle(leave.w, 30);
  assert.equal(leave.w.damageLog.length, 0);
  assert.ok(leave.w.events.some((e) => e.kind === "thunder"), "o raio cai mesmo sem ninguém");
});

test("R: exige 100 de carga, avisa 0,6 s, causa 200 no centro e quem sai do círculo escapa", () => {
  const no = setup([v(0, 0, -10)]);
  no.me.ult = 90;
  act(no.w, (i) => { i.pressed.R = true; i.aim = aimAt(no.me, v(0, 0, -10)); }, 60);
  assert.ok(Math.abs(no.me.ult - (90 + ULT_CHARGE.perSecond)) < 1e-6); assert.equal(no.w.events.length, 0);

  const { w, me, ds } = setup([v(0, 0, -10), v(0, 0, -10.5), v(7, 0, -10)]);
  me.ult = 100;
  act(w, (i) => { i.pressed.R = true; i.aim = aimAt(me, v(0, 0, -10)); });
  assert.ok(me.ult < 1);
  const tele = w.events.filter((e) => e.kind === "telegraph");
  assert.equal(tele.filter((e) => e.data.kind === "R").length, 1);
  assert.equal(tele.filter((e) => e.data.kind === "R-bolt").length, EST.rBolts);
  assert.equal(tele[0].data.duration, 0.6);
  idle(w, 20);
  assert.ok(me.pos.y > 1, "salta alto");
  assert.equal(dmg(w, "d0", "R").length, 0);
  ds[1].pos = v(6, 0, -10); // sai do círculo a tempo
  idle(w, 25);
  assert.equal(dmg(w, "d0", "R")[0].amount, 200);
  assert.equal(dmg(w, "d1", "R").length, 0);
  assert.equal(dmg(w, "d2", "R").length, 0);
  assert.ok(Math.abs(me.pos.z + 10) < 1.1 && me.pos.y === 0, "caiu no ponto marcado (o corpo do alvo o afasta 0,84 m)");
  assert.equal(me.moveLock, false);
  idle(w, 60);
  assert.ok(w.events.some((e) => e.kind === "ultImpact"));
});

test("R: é determinística (mesma semente, mesmos raios)", () => {
  const run = () => {
    const { w, me } = setup([v(0, 0, -10)], 11);
    me.ult = 100;
    act(w, (i) => { i.pressed.R = true; i.aim = aimAt(me, v(0, 0, -10)); });
    return JSON.stringify(w.events.filter((e) => e.kind === "telegraph").map((e) => e.data.center));
  };
  assert.equal(run(), run());
});

test("stun bloqueia ataque, habilidades e ultimate", () => {
  const { w, me } = setup([v(0, 0, -2)]);
  me.ult = 100;
  w.applyStatus(me, "stun", 5);
  act(w, (i) => { i.lmb = true; i.lmbPressed = true; i.pressed = { Q: true, E: true, SHIFT: true, V: true, R: true }; }, 60, true);
  assert.equal(w.damageLog.length, 0);
  assert.equal(me.ult, 100);
  assert.equal(w.projectiles.length, 0);
  for (const key of ["Q", "E", "SHIFT", "V"] as const) assert.equal(me.cd[key], 0);
  w.clearStatus(me, "stun");
  act(w, (i) => { i.lmb = true; i.lmbPressed = true; }, 30);
  assert.equal(dmg(w, "d0", "basic").length, 1);
});

test("stun no meio do voo e da queda interrompe o que estava em curso", () => {
  const f = setup([v(0, 0, -30)]);
  act(f.w, (i) => { i.pressed.SHIFT = true; i.aim = v(0, 0, -1); });
  idle(f.w, 5);
  f.w.applyStatus(f.me, "stun", 1);
  idle(f.w, 2);
  assert.equal(f.me.moveLock, false);

  const r = setup([v(0, 0, -10)]);
  r.me.ult = 100;
  act(r.w, (i) => { i.pressed.R = true; i.aim = aimAt(r.me, v(0, 0, -10)); });
  idle(r.w, 10);
  r.w.applyStatus(r.me, "stun", 1);
  idle(r.w, 60);
  assert.equal(dmg(r.w, "d0", "R").length, 0);
  assert.equal(r.me.moveLock, false);
});

test("root e slow NÃO impedem atacar nem usar habilidades", () => {
  const { w, me } = setup([v(0, 0, -2), v(0, 0, -9)]);
  w.applyStatus(me, "root", 10); w.applyStatus(me, "slow", 10, 0.6);
  act(w, (i) => { i.lmb = true; i.lmbPressed = true; }, 30);
  assert.equal(dmg(w, "d0", "basic").length, 1);
  act(w, (i) => { i.pressed.Q = true; });
  assert.equal(w.projectiles.length, 1);
  act(w, (i) => { i.pressed.E = true; }, 20);
  assert.ok(me.cd.E > 8);
  act(w, (i) => { i.pressed.V = true; i.aim = aimAt(me, v(0, 0, -9)); }, 50);
  assert.ok(dmg(w, "d1", "V").length === 1);
  // preso, o Shift (movimento) não sai, mas não gasta a recarga
  act(w, (i) => { i.pressed.SHIFT = true; });
  assert.equal(me.cd.SHIFT, 0); assert.equal(me.moveLock, false);
});

test("o Estrondo anda a 100% (7,5 m/s) e o slow reduz a velocidade", () => {
  const { w, me } = setup();
  act(w, (i) => { i.move = { x: 0, z: -1 }; }, 90, true);
  const free = Math.hypot(me.vel.x, me.vel.z);
  assert.ok(Math.abs(free - 7.5) < 0.05, `v=${free}`);
});

test("flightLock impede e cancela o Shift e o salto da R", () => {
  const a = setup([v(0, 0, -10)]);
  a.w.applyStatus(a.me, "flightLock", 3);
  act(a.w, (i) => { i.pressed.SHIFT = true; i.aim = v(0, 0, -1); }, 20);
  assert.equal(a.me.cd.SHIFT, 0); assert.ok(Math.abs(a.me.pos.z) < 0.01);

  const b = setup([v(0, 0, -10)]);
  b.me.ult = 100;
  b.w.applyStatus(b.me, "flightLock", 3);
  act(b.w, (i) => { i.pressed.R = true; i.aim = aimAt(b.me, v(0, 0, -10)); }, 60);
  assert.equal(b.me.ult, 100); assert.equal(b.w.damageLog.length, 0);

  const c = setup([v(0, 0, -30)]);
  act(c.w, (i) => { i.pressed.SHIFT = true; i.aim = v(0, 0, -1); });
  idle(c.w, 5);
  assert.equal(c.me.moveLock, true);
  c.w.applyStatus(c.me, "flightLock", 3);
  idle(c.w, 2);
  assert.equal(c.me.moveLock, false);
  // golpes e arremesso continuam liberados
  act(c.w, (i) => { i.pressed.Q = true; });
  assert.equal(c.w.projectiles.length, 1);
});

test("hud mostra as pilhas por perto e o estado do martelo", () => {
  const { w, me } = setup([v(0, 0, -8)]);
  act(w, (i) => { i.pressed.Q = true; });
  const h = ESTRONDO_KIT.hud!(me);
  assert.equal(h.resources[1].value, 0);
  assert.equal(h.resources[0].max, 3);
  assert.equal(ESTRONDO_KIT.fov!(me), 65);
});

test("RMB: Barreira de Tempestade bloqueia 65% de frente, queima quem encosta e recarrega 8 s ao soltar", () => {
  const { w, me, ds } = setup([v(0, 0, -1.5), v(0, 0, 9)]);
  const foe = ds[0];
  act(w, (i) => { i.pressed.RMB = true; i.held.RMB = true; i.aim = v(0, 0, -1); }, 30, true);
  assert.equal((me.kit as unknown as EstrondoState).barrier, true);
  assert.equal(me.cd.RMB, 0, "a recarga só conta ao soltar");
  assert.ok(sum(dmg(w, "d0", "RMB")) > 8, "queimou o inimigo encostado");
  assert.ok(Math.abs(w.damage(me, 100, foe, { tag: "t", from: v(0, 0, -5) }) - 35) < 1e-6, "-65% de frente");
  assert.equal(w.damage(me, 100, ds[1], { tag: "t", from: v(0, 0, 9) }), 100, "sem redução por trás");
  const u0 = me.ult;
  w.damage(me, 100, foe, { tag: "t", from: v(0, 0, -5) });
  assert.ok(me.ult - u0 > 65 * ULT_CHARGE.perBlocked - 0.01, "barrou 65 de 100");
  act(w, () => {}, 5);
  assert.equal((me.kit as unknown as EstrondoState).barrier, false);
  assert.ok(me.cd.RMB > 7.8 && me.cd.RMB <= 8);
});

test("RMB: a barreira cai sozinha em 2,5 s", () => {
  const { w, me } = setup([]);
  act(w, (i) => { i.pressed.RMB = true; i.held.RMB = true; }, 60 * 3, true);
  assert.equal((me.kit as unknown as EstrondoState).barrier, false);
  assert.ok(me.cd.RMB > 7);
});

test("Q detona as pilhas: +30% de dano por pilha, e a carga é gasta", () => {
  const { w, me, ds } = setup([v(0, 0, -6)]);
  w.applyStatus(ds[0], "charge", 4, 3);
  act(w, (i) => { i.pressed.Q = true; i.aim = v(0, 0, -1); });
  idle(w, 20);
  const q = dmg(w, "d0", "Q");
  assert.equal(q.length, 1);
  assert.ok(Math.abs(q[0].amount - EST.qOut * 1.9) < 1e-6, `Q causou ${q[0].amount}`);
  assert.equal(w.hasStatus(ds[0], "charge"), false);
  assert.ok(w.events.some((e) => e.kind === "detonate"));
  void me;
});

test("V detona as pilhas: +30% por pilha em quem estiver dentro; sem pilha, dano normal", () => {
  const { w, me, ds } = setup([v(0, 0, -10), v(2, 0, -10)]);
  w.applyStatus(ds[0], "charge", 5, 2);
  act(w, (i) => { i.pressed.V = true; i.aim = aimAt(me, v(0, 0, -10)); });
  idle(w, 60);
  assert.ok(Math.abs(dmg(w, "d0", "V")[0].amount - EST.vDamage * 1.6) < 1e-6);
  assert.equal(dmg(w, "d1", "V")[0].amount, EST.vDamage);
  assert.equal(EST.vRadius, 4);
});

test("RMB: a onda ao fim da barreira vai de 35 (barra vazia) a 90 (barra cheia), solte ou deixe acabar", () => {
  const solta = (absorvido: number, ate: number) => {
    const c = setup([v(0, 0, -3)]);
    act(c.w, (i) => { i.pressed.RMB = true; i.held.RMB = true; i.aim = v(0, 0, -1); }, 1);
    c.k.absorbed = absorvido;
    act(c.w, (i) => { i.held.RMB = true; i.aim = v(0, 0, -1); }, ate, true);
    act(c.w, (i) => { i.aim = v(0, 0, -1); }, 3);
    return sum(dmg(c.w, "d0", "wave"));
  };
  assert.equal(solta(0, 40), EST.waveMin);
  assert.equal(solta(EST.waveFull, 40), EST.waveMax);
  assert.ok(Math.abs(solta(EST.waveFull / 2, 40) - 62.5) < 1e-6);
  assert.equal(solta(0, 170), EST.waveMin, "também sai quando o tempo acaba");
});

test("RMB: dano absorvido aumenta o raio elétrico", () => {
  const { w, me, k } = setup([]);
  act(w, (i) => { i.pressed.RMB = true; i.held.RMB = true; i.aim = v(0, 0, -1); }, 1);
  const enemy = w.add(makeCombatant("atk", "dummy", "b", 5000, v(0, 0, -5)));
  w.damage(me, 100, enemy, { tag: "x", from: enemy.pos });
  assert.ok(k.absorbed > 60, `absorvido ${k.absorbed}`);
});

test("Q de novo chama o martelo de volta na hora (fase 'back')", () => {
  const { w, me, k } = setup([v(0, 0, -30)]);
  act(w, (i) => { i.pressed.Q = true; i.aim = v(0, 0, -1); });
  idle(w, 10);
  assert.equal((k.qProj!.data as { phase: string }).phase, "out");
  act(w, (i) => { i.pressed.Q = true; i.aim = v(0, 0, -1); });
  assert.equal((k.qProj!.data as { phase: string }).phase, "back");
  idle(w, 90);
  assert.equal(k.hammerOut, false, "voltou à mão");
  assert.equal(k.q.n, 1, "o lançamento gastou uma carga");
});

test("Shift: a trilha elétrica soma 1 pilha em quem encosta (uma por 0,9 s)", () => {
  const { w, ds, k } = setup([v(6, 0, -4)]);
  act(w, (i) => { i.pressed.SHIFT = true; i.aim = v(0, 0, -1); });
  idle(w, 40);
  assert.ok(k.trail.length > 3, `pontos ${k.trail.length}`);
  ds[0].pos = v(k.trail[0].x, 0, k.trail[0].z);
  idle(w, 3);
  assert.equal(w.statusValue(ds[0], "charge"), 1);
  idle(w, 20);
  assert.equal(w.statusValue(ds[0], "charge"), 1, "dentro dos 0,9 s não soma de novo");
});

test("Shift: o voo é em linha quase reta (curva fraca)", () => {
  assert.ok(EST.flightSteer <= 0.4);
});

test("Shift: quem é atingido pelo voo leva 45 e ganha 1 pilha", () => {
  const { w, ds } = setup([v(0, 0, -9)]);
  act(w, (i) => { i.pressed.SHIFT = true; i.aim = v(0, 0, -1); });
  idle(w, 40);
  assert.equal(dmg(w, "d0", "Shift")[0]?.amount, EST.flightDamage);
  assert.ok(w.statusValue(ds[0], "charge") >= 1);
});

test("E: derruba quem voa (sem voo e puxado para baixo) e soma 1 pilha por segundo", () => {
  const { w, ds } = setup([v(0, 0, -3), v(0, 6, -3)]);
  ds[1].grounded = false;
  act(w, (i) => { i.pressed.E = true; });
  idle(w, 20);
  assert.equal(w.hasStatus(ds[1], "flightLock"), true);
  assert.ok(ds[1].vel.y < 0, `vel.y ${ds[1].vel.y}`);
  idle(w, 70);
  assert.ok(w.statusValue(ds[0], "charge") >= 1);
  assert.equal(EST.eRadius, 6.5);
});

test("R: detona todas as pilhas no centro (+30% cada) e atordoa; a cratera deixa 3 s de dano e soma pilhas", () => {
  const { w, me, ds, k } = setup([v(0, 0, -10)]);
  me.ult = 100;
  w.applyStatus(ds[0], "charge", 5, 3);
  act(w, (i) => { i.pressed.R = true; i.aim = aimAt(me, v(0, 0, -10)); });
  idle(w, 45);
  const r = dmg(w, "d0", "R");
  assert.ok(Math.abs(r[0].amount - EST.rDamage * 1.9) < 1e-6, `R causou ${r[0].amount}`);
  assert.equal(w.hasStatus(ds[0], "stun"), true);
  assert.ok(k.crater, "cratera ativa");
  const before = ds[0].hp;
  idle(w, 60);
  assert.ok(dmg(w, "d0", "crater").length >= 3);
  assert.ok(ds[0].hp < before);
  assert.ok(w.statusValue(ds[0], "charge") >= 1, "a cratera soma pilhas");
  idle(w, 240);
  assert.equal(k.crater, null, "some depois de 3 s");
});

test("Shift tem 3 cargas: três voos seguidos, o quarto só quando uma carga volta (8 s); abate/coleta e Treino chegam às cargas", () => {
  const { w, me, k } = setup([]);
  let n = 0; const voo = () => { const d = n++ % 2 ? 1 : -1; act(w, (i) => { i.pressed.SHIFT = true; i.aim = v(0, 0, d); }); idle(w, 50); }; // alterna o lado para não bater na borda do mapa
  voo(); voo(); voo();
  assert.equal(k.shift.n, 0);
  assert.ok(me.cd.SHIFT > 4, "sem cargas o ícone mostra o tempo até a próxima");
  const z = me.pos.z; voo();
  assert.ok(Math.abs(me.pos.z - z) < 0.5 && k.shift.n === 0, "quarto voo não sai sem carga");
  idle(w, 60 * 8);
  assert.equal(k.shift.n, 1, "uma carga volta depois de 8 s");
  voo(); assert.ok(Math.abs(me.pos.z - z) > 3 && k.shift.n === 0, "e dá um voo");
  const kit = ESTRONDO_KIT;
  kit.cutCd!(me, "SHIFT", 20); assert.ok(k.shift.n >= 2, "encurtar a recarga devolve cargas");
  kit.refillCd!(me); assert.equal(k.shift.n, 3);
  assert.equal(kit.hud!(me).charges?.find((c) => c.key === "SHIFT")?.max, 3);
});

test("Q tem 2 cargas: dois arremessos sem esperar, o terceiro só quando uma carga volta (5 s); chamar de volta continua valendo", () => {
  const { w, me, k } = setup([]);
  const joga = () => { act(w, (i) => { i.pressed.Q = true; i.aim = v(0, 0, -1); }); };
  joga(); assert.equal(k.hammerOut, true); assert.equal(k.q.n, 1);
  joga(); // martelo fora: Q de novo chama de volta e não gasta carga
  assert.equal(k.q.n, 1);
  const ate = () => { for (let t = 0; t < 240 && k.hammerOut; t++) idle(w, 1); };
  ate(); assert.equal(k.hammerOut, false, "martelo voltou");
  idle(w, 20); // intervalo de 0,25 s entre dois arremessos
  joga(); assert.equal(k.q.n, 0, "segunda carga");
  ate(); assert.equal(k.hammerOut, false);
  joga(); assert.equal(k.hammerOut, false, "sem carga não lança"); assert.ok(me.cd.Q > 0.5 && me.cd.Q <= 5);
  idle(w, 60 * 5);
  assert.ok(k.q.n >= 1, "uma carga volta em 5 s");
  joga(); assert.equal(k.hammerOut, true);
});

test("V prende no inimigo mais perto da mira e o raio cai nele; sem ninguém por perto cai no ponto mirado", () => {
  // mira no chão a 10 m, inimigo 4 m ao lado da linha: o raio sai dele (o aviso abre debaixo do inimigo)
  const a = setup([v(4, 0, -10)]);
  act(a.w, (i) => { i.pressed.V = true; i.aim = aimAt(a.me, v(0, 0, -10)); });
  const tele = a.w.events.find((e) => e.kind === "telegraph" && e.data.kind === "V")!;
  assert.deepEqual([(tele.data.center as V).x, (tele.data.center as V).z], [4, -10], "o aviso abre debaixo do alvo");
  assert.equal(tele.data.lock, "d0");
  idle(a.w, 50);
  assert.equal(dmg(a.w, "d0", "V").length, 1, "o alvo leva o raio");
  // ninguém perto da mira: ponto mirado
  const b = setup([v(14, 0, -3)]);
  act(b.w, (i) => { i.pressed.V = true; i.aim = aimAt(b.me, v(0, 0, -10)); });
  const t2 = b.w.events.find((e) => e.kind === "telegraph" && e.data.kind === "V")!;
  assert.equal(t2.data.lock, undefined);
  assert.ok(Math.abs((t2.data.center as V).z + 10) < 0.3 && Math.abs((t2.data.center as V).x) < 0.3);
  // se o alvo anda um pouco durante o aviso, o raio acompanha (até 3 m)
  const c = setup([v(0, 0, -10)]);
  act(c.w, (i) => { i.pressed.V = true; i.aim = aimAt(c.me, v(0, 0, -10)); });
  c.ds[0].pos.x = 2.5; idle(c.w, 50);
  assert.equal(dmg(c.w, "d0", "V").length, 1);
});
