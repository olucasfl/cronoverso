import test from "node:test";
import assert from "node:assert/strict";
import { BotController, TUNING } from "./ai.ts";
import { SimWorld, makeCombatant } from "./world.ts";
import { v } from "./math.ts";

function setup(diff: "facil" | "medio" | "dificil") {
  const w = new SimWorld(3);
  const bot = w.add(makeCombatant("bot", "bastiao", "b", 375, v(0, 0, 0), "bot"));
  const me = w.add(makeCombatant("me", "armadura", "a", 250, v(0, 0, -10), "player"));
  return { w, bot, me, ai: new BotController(diff) };
}

test("bot persegue o alvo e mira na direção dele", () => {
  const { w, bot, ai } = setup("dificil");
  const inp = ai.think(bot, w);
  assert.ok(inp.move.z < -0.3, "anda em direção ao alvo (z negativo)");
  assert.ok(inp.aim.z < -0.8);
});

test("dificuldades: reação mais rápida, mira mais precisa e Ultimate sem espera no difícil", () => {
  assert.ok(TUNING.dificil.reaction < TUNING.medio.reaction && TUNING.medio.reaction < TUNING.facil.reaction);
  assert.ok(TUNING.dificil.aimError < TUNING.medio.aimError && TUNING.medio.aimError < TUNING.facil.aimError);
  assert.ok(TUNING.dificil.guardChance > TUNING.facil.guardChance);
  assert.ok(TUNING.dificil.ultDelay < TUNING.facil.ultDelay);
});

test("Ultimate só sai com 100 de carga e depois da espera da dificuldade", () => {
  const { w, bot, me, ai } = setup("facil");
  me.pos = v(0, 0, -6);
  bot.ult = 100;
  let pressed = false;
  for (let i = 0; i < 60 * 2; i++) { w.step(); if (ai.think(bot, w).pressed.R) pressed = true; }
  assert.equal(pressed, false, "no fácil espera ~4 s");
  for (let i = 0; i < 60 * 4; i++) { w.step(); if (ai.think(bot, w).pressed.R) pressed = true; }
  assert.equal(pressed, true);
});

test("bot morto ou sem alvo não ataca e vai ao ponto de captura", () => {
  const w = new SimWorld(1);
  const bot = w.add(makeCombatant("bot", "estrondo", "b", 325, v(10, 0, 0), "bot"));
  const ai = new BotController("medio");
  const inp = ai.think(bot, w, { point: { x: 0, z: 0, r: 6 } });
  assert.ok(inp.move.x < -0.5);
  assert.equal(inp.lmb, false);
  bot.alive = false;
  assert.equal(ai.think(bot, w).lmb, false);
});
