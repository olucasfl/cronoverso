import test from "node:test";
import assert from "node:assert/strict";
import { emptyInput, type Input } from "./kit.ts";
import { v } from "./math.ts";
import { SimWorld, makeCombatant } from "./world.ts";
import { MELEE, MELEE_WINDOW } from "./melee.ts";
import type { HeroId } from "./types";

const FWD = v(0, 0, -1);
function setup(hero: HeroId, enemyAt = v(0, 0, -2)) {
  const w = new SimWorld(5);
  const me = w.add(makeCombatant("me", hero, "a", 300, v(0, 0, 0), "bot"));
  const foe = w.add(makeCombatant("foe", "dummy", "b", 1000, enemyAt));
  const inp = (p: Partial<Input> = {}): Input => ({ ...emptyInput(), aim: FWD, ...p });
  const run = (n: number, first: Partial<Input> = {}) => { for (let i = 0; i < n; i++) { w.setInput("me", inp(i === 0 ? first : {})); w.step(); } };
  return { w, me, foe, run, inp };
}

test("tabela: dano, alcance e recarga de cada herói", () => {
  assert.deepEqual([MELEE.bastiao.dmg, MELEE.bastiao.range, MELEE.bastiao.cd], [18, 3.0, 0.5]);
  assert.deepEqual([MELEE.estrondo.dmg, MELEE.estrondo.range, MELEE.estrondo.cd], [18, 3.0, 0.5]);
  assert.deepEqual([MELEE.armadura.dmg, MELEE.armadura.range, MELEE.armadura.cd], [15, 2.8, 0.45]);
  assert.deepEqual([MELEE.tecelao.dmg, MELEE.tecelao.range, MELEE.tecelao.cd], [14, 3.2, 0.4]);
});

test("F acerta inimigo no cone, uma vez por golpe, e dispara o hitstop", () => {
  for (const h of ["bastiao", "estrondo", "armadura", "tecelao"] as HeroId[]) {
    const { w, foe, run } = setup(h);
    run(20, { melee: true });
    assert.equal(1000 - foe.hp, MELEE[h].dmg, `${h}: um golpe, dano da tabela`);
    assert.ok(w.events.some((e) => e.kind === "hitstop" && e.data.ms === 35), `${h}: hitstop de 35 ms`);
  }
});

test("F não alcança além do alcance nem atrás de quem bate", () => {
  const longe = setup("armadura", v(0, 0, -4.2)); longe.run(20, { melee: true });
  assert.equal(longe.foe.hp, 1000, "fora do alcance (2,8 m)");
  const atras = setup("armadura", v(0, 0, 2)); atras.run(20, { melee: true });
  assert.equal(atras.foe.hp, 1000, "inimigo nas costas");
});

test("recarga: segundo F antes do fim não bate; depois dela bate de novo", () => {
  const { me, foe, run } = setup("tecelao");
  run(20, { melee: true });
  const depois1 = foe.hp;
  run(30, { melee: true }); // ~0,33 s depois: ainda em recarga (0,4 s)
  assert.equal(foe.hp, depois1);
  run(Math.ceil(0.4 * 60), {});
  assert.ok((me.meleeCd ?? 0) <= 0);
  run(20, { melee: true });
  assert.equal(foe.hp, depois1 - MELEE.tecelao.dmg);
});

test("durante o golpe o clique do botão esquerdo não chega ao kit; a janela fecha em ~0,15 s", () => {
  const { w, me, run } = setup("armadura");
  let viuLmb = false;
  w.add(makeCombatant("espia", "dummy", "b", 10, v(30, 0, 30)));
  const kit = { id: "armadura", init() {}, update(_c: unknown, i: Input) { if (i.lmb || i.lmbPressed) viuLmb = true; } };
  w.add(makeCombatant("k", "armadura", "a", 100, v(10, 0, 10), "bot"), kit as never);
  w.setInput("k", { ...emptyInput(), melee: true, lmb: true, lmbPressed: true });
  w.step();
  assert.equal(viuLmb, false, "o kit não vê o clique enquanto bate");
  run(1, { melee: true });
  assert.ok(me.melee, "janela aberta");
  assert.ok(MELEE_WINDOW > 0.1 && MELEE_WINDOW < 0.2);
  run(Math.ceil(0.4 * 60));
  assert.equal(me.melee, undefined, "janela fechada");
});

test("tonto não golpeia", () => {
  const { w, me, foe, run } = setup("bastiao");
  w.applyStatus(me, "stun", 1);
  run(20, { melee: true });
  assert.equal(foe.hp, 1000);
});

test("bot: golpeia com F quando o inimigo cola a menos de 2,8 m e não de longe", async () => {
  const { BotController } = await import("./ai.ts");
  const { SimWorld, makeCombatant } = await import("./world.ts");
  const { v } = await import("./math.ts");
  const perto = new SimWorld(5);
  const bot = perto.add(makeCombatant("bot", "bastiao", "b", 500, v(0, 0, 0), "bot"));
  perto.add(makeCombatant("p", "armadura", "a", 500, v(0, 0, -2), "player"));
  const ctl = new BotController("medio");
  let usou = false;
  for (let i = 0; i < 30 && !usou; i++) { usou = ctl.think(bot, perto).melee; perto.step(); }
  assert.equal(usou, true, "perto: usa F");
  const longe = new SimWorld(5);
  const bot2 = longe.add(makeCombatant("bot", "bastiao", "b", 500, v(0, 0, 0), "bot"));
  longe.add(makeCombatant("p", "armadura", "a", 500, v(0, 0, -9), "player"));
  const ctl2 = new BotController("medio");
  let usou2 = false;
  for (let i = 0; i < 60; i++) { usou2 = usou2 || ctl2.think(bot2, longe).melee; longe.step(); }
  assert.equal(usou2, false, "longe: não usa");
});
