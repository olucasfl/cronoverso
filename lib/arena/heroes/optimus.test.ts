import test from "node:test";
import assert from "node:assert/strict";
import { emptyInput, type Input } from "../core/kit.ts";
import { v, type V } from "../core/math.ts";
import { SimWorld, makeCombatant, heroScale } from "../core/world.ts";
import type { AbilityKey } from "../core/types";
import { OPTIMUS, OPTIMUS_KIT, OPTIMUS_TUNING as T, RAM_CHARGES, ROLL_CHARGES, type OptimusState } from "./optimus.ts";

const FWD = v(0, 0, -1);

function setup() {
  const w = new SimWorld(5);
  const h = w.add(makeCombatant("h", "optimus", "a", OPTIMUS.hp, v(0, 0, 0), "bot"), OPTIMUS_KIT);
  const foe = (id: string, p: V, hp = 2000) => w.add(makeCombatant(id, "dummy", "b", hp, p));
  const st = () => h.kit as unknown as OptimusState;
  const inp = (patch: Partial<Input> = {}): Input => ({ ...emptyInput(), aim: FWD, ...patch });
  const run = (n: number, press: AbilityKey[] = [], extra: Partial<Input> = {}, hold: AbilityKey[] = []) => {
    for (let i = 0; i < n; i++) {
      const pressed: Partial<Record<AbilityKey, boolean>> = {};
      if (i === 0) for (const k of press) pressed[k] = true;
      const held: Partial<Record<AbilityKey, boolean>> = {};
      for (const k of [...press, ...hold]) held[k] = true;
      w.setInput("h", inp({ ...extra, pressed, held }));
      w.step();
    }
  };
  return { w, h, foe, st, run };
}
const sec = (s: number) => Math.round(s * 60);
const kinds = (w: SimWorld) => w.events.map((e) => e.kind);

test("dados: vida na faixa de balanço, só 10% maior que os outros e com a escala na hitbox", () => {
  const { h } = setup();
  assert.equal(h.hp, OPTIMUS.hp);
  assert.ok(OPTIMUS.hp >= 230 && OPTIMUS.hp <= 400);
  assert.ok(OPTIMUS.velocidade > 6.5 && OPTIMUS.velocidade < 8);
  assert.ok(heroScale("optimus") > 1 && heroScale("optimus") <= 1.15, "não pode ser bem maior que os outros");
  assert.equal(h.scale, heroScale("optimus"));
});

test("Canhão de Íons: começa com o canhão, atira em cadência fixa e o tiro acerta", () => {
  const { w, foe, st, run } = setup();
  assert.equal(st().weapon, "gun");
  const d = foe("d", v(0, 1, -12));
  run(sec(1.0), [], { lmb: true });
  const hits = w.damageLog.filter((l) => l.tag === "basic");
  assert.ok(hits.length >= 2 && hits.length <= Math.ceil(1.0 / T.gunInterval) + 1, `tiros que acertaram: ${hits.length}`);
  assert.equal(hits[0].amount, T.gunDmg);
  assert.ok(d.hp < 2000);
});

test("Trocar Arma (RMB): alterna entre canhão e machado e para de atirar durante a troca", () => {
  const { w, foe, st, run } = setup();
  foe("d", v(0, 1, -12));
  run(2, ["RMB"], { lmb: true });
  assert.equal(st().weapon, "axe");
  assert.ok(kinds(w).includes("optimus_switch"));
  assert.equal(w.damageLog.filter((l) => l.tag === "basic").length, 0, "não atira enquanto troca");
  run(sec(1.0));
  run(2, ["RMB"]);
  assert.equal(st().weapon, "gun");
});

test("Machado: combo de 3 golpes, o último é o mais forte", () => {
  const { w, foe, st, run } = setup();
  foe("d", v(0, 0, -2.2));
  run(2, ["RMB"]); run(sec(0.6));
  w.damageLog.length = 0;
  run(sec(3), [], { lmb: true });
  const tags = w.damageLog.map((l) => l.tag);
  for (const t of ["basic0", "basic1", "basic2"]) assert.ok(tags.includes(t), `etapas: ${tags.join(",")}`);
  const dmg = (t: string) => w.damageLog.find((l) => l.tag === t)!.amount;
  assert.ok(dmg("basic2") > dmg("basic1") && dmg("basic1") >= dmg("basic0"));
  assert.ok(st().combo >= 0);
});

test("Canhão Carregado (Q): só dispara depois do preparo, causa dano em área e tem recarga", () => {
  const { w, h, foe, run } = setup();
  const a = foe("a", v(0, 1, -15)), b = foe("b", v(1.5, 1, -15));
  run(sec(T.cannonWind * 0.5), ["Q"]);
  assert.equal(w.damageLog.filter((l) => l.tag === "Q").length, 0, "ainda carregando");
  run(sec(1.5));
  const q = w.damageLog.filter((l) => l.tag === "Q"), splash = w.damageLog.filter((l) => l.tag === "Q-splash");
  assert.equal(q.length, 1);
  assert.equal(q[0].amount, T.cannonDmg);
  assert.ok(splash.length >= 1 && splash[0].amount === T.cannonSplash, "o vizinho leva o dano de área");
  assert.ok(a.hp < 2000 && b.hp < 2000);
  assert.ok(h.cd.Q > 0);
});

test("Atropelar (E): vira caminhão, atravessa, lança para o alto com dano pequeno e volta a robô", () => {
  const { w, h, foe, st, run } = setup();
  const d = foe("d", v(0, 0, -8));
  run(1, ["E"]);
  assert.equal(st().truck, true);
  assert.ok(kinds(w).includes("optimus_ram") && kinds(w).includes("optimus_truck_on"));
  run(sec(T.ramWind + 0.1));
  // para no quadro do acerto: depois disso o alvo já subiu e caiu
  let lancado = 0;
  for (let i = 0; i < sec(T.ramTime) && !w.damageLog.some((l) => l.tag === "E"); i++) run(1);
  lancado = d.vel.y;
  assert.ok(lancado >= T.ramUp * 0.8, `lançado para cima: vel.y ${lancado}`);
  run(sec(T.ramTime));
  assert.ok(h.pos.z < -3, `avançou: ${h.pos.z}`);
  const hit = w.damageLog.filter((l) => l.tag === "E");
  assert.equal(hit.length, 1, "cada alvo apanha uma vez por atropelo");
  assert.equal(hit[0].amount, T.ramDmg);
  assert.ok(T.ramDmg <= 30, "dano pequeno, como pedido");
  run(sec(1));
  assert.equal(st().truck, false);
  assert.ok(kinds(w).includes("optimus_untransform"));
  assert.equal(h.moveLock, false);
});

test("Atropelar: duas cargas, a terceira só depois de recarregar", () => {
  const { st, run } = setup();
  assert.equal(RAM_CHARGES.max, 2);
  run(1, ["E"]); run(sec(2));
  run(1, ["E"]); run(sec(2));
  assert.equal(st().rams.n, 0);
  run(1, ["E"]);
  assert.equal(st().ram, null, "sem carga não atropela");
  run(sec(RAM_CHARGES.regen + 1));
  run(1, ["E"]);
  assert.ok(st().ram, "recarregou");
});

test("Atropelar termina na parede sem atravessar nem prender o herói", () => {
  const { w, h, st, run } = setup();
  h.pos = v(0, 0, 0);
  run(1, ["E"]);
  run(sec(3));
  assert.equal(st().ram, null);
  assert.equal(h.moveLock, false);
  assert.ok(Number.isFinite(h.pos.x) && Number.isFinite(h.pos.z));
  assert.ok(kinds(w).includes("optimus_truck_off"));
});

test("Rolamento (Shift): intangível no começo, duas cargas e recarga", () => {
  const { w, h, st, run } = setup();
  assert.equal(ROLL_CHARGES.max, 2);
  run(1, ["SHIFT"], { move: v(1, 0, 0) });
  assert.ok(w.hasStatus(h, "intangible"));
  assert.ok(kinds(w).includes("optimus_dodge"));
  run(sec(T.rollTime + 0.1), [], { move: v(1, 0, 0) });
  assert.ok(h.pos.x > 2, `rolou de lado: ${h.pos.x}`);
  assert.equal(st().roll, null);
  assert.equal(h.moveLock, false);
  run(sec(0.5)); run(1, ["SHIFT"]);
  assert.equal(st().rolls.n, 0);
});

test("Machado no Chão (V): dano em área, lança e atordoa, e troca para o machado", () => {
  const { w, h, foe, st, run } = setup();
  const d = foe("d", v(0, 0, -T.slamReach));
  run(1, ["V"]);
  assert.equal(st().weapon, "axe");
  run(sec(T.slamEnd + 0.2));
  const hit = w.damageLog.find((l) => l.tag === "V");
  assert.ok(hit && hit.amount === T.slamDmg);
  assert.ok(w.hasStatus(d, "stun"));
  assert.ok(h.cd.V > 0);
});

test("Comboio Supremo (R): precisa da ultimate cheia, vira caminhão, resiste e volta a robô", () => {
  const { w, h, foe, st, run } = setup();
  run(1, ["R"]);
  assert.equal(st().ult, null, "sem ultimate não sai");
  h.ult = 100;
  run(1, ["R"]);
  assert.equal(h.ult, 0);
  assert.ok(kinds(w).includes("optimus_ult"));
  run(sec(T.ultWind + 0.1));
  assert.equal(st().truck, true);
  assert.ok(w.hasStatus(h, "unstoppable") && w.hasStatus(h, "dmgReduce"));
  const d = foe("d", v(h.pos.x, 0, h.pos.z - 1.5));
  run(sec(0.3));
  assert.ok(w.damageLog.some((l) => l.tag === "R" && l.amount === T.ultDmg), "atropela quem está na frente");
  void d;
  run(sec(T.ultSeconds + T.ultRec + 0.5));
  assert.equal(st().truck, false);
  assert.equal(st().ult, null);
  assert.equal(h.moveLock, false);
  assert.ok(!w.hasStatus(h, "unstoppable"));
});

test("Comboio Supremo: o mesmo alvo só apanha de novo depois do intervalo", () => {
  const { w, h, foe, run } = setup();
  h.ult = 100;
  run(1, ["R"]); run(sec(T.ultWind + 0.1));
  foe("d", v(h.pos.x, 0, h.pos.z - 1.2), 100000);
  w.damageLog.length = 0;
  run(sec(0.5));
  const n = w.damageLog.filter((l) => l.tag === "R").length;
  assert.ok(n >= 1 && n <= 2, `golpes em 0,5 s: ${n}`);
});

test("atordoado: cancela o que fazia, solta a forma de caminhão e destrava o movimento", () => {
  const { w, h, st, run } = setup();
  run(1, ["E"]);
  assert.equal(st().truck, true);
  w.applyStatus(h, "stun", 1);
  run(2);
  assert.equal(st().truck, false);
  assert.equal(st().ram, null);
  assert.equal(h.moveLock, false);
  assert.ok(kinds(w).includes("optimus_truck_off"));
});

test("cargas e recarga: cutCooldown e refill enchem as cargas do Atropelar e do Rolamento", () => {
  const { h, st, run } = setup();
  run(1, ["E"]); run(sec(2)); run(1, ["SHIFT"]); run(sec(1));
  assert.ok(st().rams.n < 2 && st().rolls.n < 2);
  OPTIMUS_KIT.refillCd?.(h);
  assert.equal(st().rams.n, 2);
  assert.equal(st().rolls.n, 2);
  assert.equal(h.cd.E, 0);
});

test("HUD: o rótulo acompanha a arma em uso e as cargas aparecem no botão", () => {
  const { h, st, run } = setup();
  const label = () => OPTIMUS_KIT.hud!(h).resources.map((r) => r.label).join();
  assert.match(label(), /Canhão/);
  run(2, ["RMB"]);
  assert.equal(st().weapon, "axe");
  assert.match(label(), /Machado/);
  const ch = OPTIMUS_KIT.hud!(h).charges!;
  assert.deepEqual(ch.map((c) => c.key), ["E", "SHIFT"]);
});
