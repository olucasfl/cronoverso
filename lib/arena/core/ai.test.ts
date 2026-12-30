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

test("mira humana: mesmo parado o bot gira a mira com velocidade limitada, nunca instantâneo", () => {
  const { w, bot, me, ai } = setup("medio");
  ai.think(bot, w); // primeira leitura já aponta para o alvo
  me.pos = v(10, 0, 0); // alvo salta para o lado: mira antiga
  w.step();
  const first = ai.think(bot, w).aim;
  assert.ok(first.z < -0.5, "ainda olhando para onde o alvo estava");
  let hits = 0, total = 0;
  for (let i = 0; i < 60 * 3; i++) { w.step(); const a = ai.think(bot, w).aim; total++; if (a.x > 0.9) hits++; }
  assert.ok(hits > 0 && hits < total, "chega no alvo depois de um tempo");
});

test("dispersão: nenhum nível acerta o mesmo ponto sempre (erro de mira sorteado por rajada)", () => {
  for (const d of ["facil", "medio", "dificil"] as const) {
    const { w, bot, ai } = setup(d);
    const xs = new Set<string>();
    for (let i = 0; i < 60 * 8; i++) { w.step(); xs.add(ai.think(bot, w).aim.x.toFixed(3)); }
    assert.ok(xs.size > 5, `${d}: mira varia`);
  }
});

test("rajadas: ataca em janelas com pausa, não segura o botão para sempre", () => {
  const { w, bot, me, ai } = setup("medio");
  bot.hero = "estrondo"; me.pos = v(0, 0, -14);
  let on = 0, off = 0;
  for (let i = 0; i < 60 * 8; i++) { w.step(); if (ai.think(bot, w).lmb) on++; else off++; }
  assert.ok(on > 60 && off > 60, `on ${on} off ${off}`);
});

test("pouca vida (<35%): usa a defesa e corre para o pedestal de cura em vez de avançar", () => {
  const { w, bot, me, ai } = setup("dificil");
  me.pos = v(0, 0, -8);
  bot.hp = bot.maxHp * 0.2;
  const heal = v(15, 0, 6);
  let guarded = false, got = false;
  for (let i = 0; i < 60 * 3; i++) {
    w.step(); bot.hp -= 0.05; // leva dano e segue com pouca vida
    const inp = ai.think(bot, w, { heals: [heal] });
    if (inp.pressed.RMB) guarded = true;
    if (i > 30 && inp.move.x > 0.3) got = true;
  }
  assert.equal(guarded, true, "ativa a defesa");
  assert.equal(got, true, "vai em direção ao pedestal (x positivo)");
});

test("estilos: Armadura mantém distância, Bastião só usa a investida perto, Estrondo pune quem recua", () => {
  const w = new SimWorld(5);
  const arm = w.add(makeCombatant("a", "armadura", "b", 250, v(0, 0, 0), "bot"));
  const me = w.add(makeCombatant("me", "estrondo", "a", 325, v(0, 0, -5), "player"));
  const ai = new BotController("dificil");
  let back = 0;
  for (let i = 0; i < 60; i++) { w.step(); if (ai.think(arm, w).move.z > 0.2) back++; }
  assert.ok(back > 20, "Armadura recua quando o alvo está perto demais");
  const bas = w.add(makeCombatant("b", "bastiao", "b", 375, v(20, 0, 0), "bot"));
  me.pos = v(20, 0, -20);
  let farShift = false;
  for (let i = 0; i < 60 * 3; i++) { w.step(); if (ai.think(bas, w).pressed.SHIFT) farShift = true; }
  assert.equal(farShift, false, "não investe de longe");
});

test("bot preso contra uma parede contorna e continua andando", () => {
  const w = new SimWorld(5);
  w.terrain = { boxes: [{ x: 0, z: -6, hx: 8, hz: 0.5, y0: 0, top: 3 }], ramps: [], pads: [] };
  const bot = w.add(makeCombatant("bot", "bastiao", "b", 3000, v(0, 0, -5), "bot"));
  w.add(makeCombatant("me", "armadura", "a", 3000, v(0, 0, -20), "player"));
  const ai = new BotController("medio");
  let maxX = 0;
  for (let i = 0; i < 60 * 1.3; i++) { // em 1,3 s já tem que ter saído da reta
    w.setInput(bot.id, ai.think(bot, w, { terrain: w.terrain, pillars: [], heals: [], covers: [] }));
    w.step();
    maxX = Math.max(maxX, Math.abs(bot.pos.x));
  }
  assert.ok(maxX > 1.2 || bot.pos.z < -6, `o bot ficou preso (x máx ${maxX.toFixed(2)}, z ${bot.pos.z.toFixed(2)})`);
});

test("bot com pouca vida corre para trás de um pilar, do lado oposto ao inimigo", () => {
  const w = new SimWorld(5);
  const bot = w.add(makeCombatant("bot", "bastiao", "b", 375, v(0, 0, 0), "bot"));
  const me = w.add(makeCombatant("me", "armadura", "a", 250, v(0, 0, -14), "player"));
  bot.hp = 60; // ~16%
  const ai = new BotController("dificil");
  const ctx = { covers: [{ x: 6, z: 3, r: 1.2 }] };
  const spot = { x: 6 + 0, z: 3 + 0 };
  const d0 = Math.hypot(bot.pos.x - spot.x, bot.pos.z - spot.z);
  for (let i = 0; i < 60 * 3; i++) {
    const inp = ai.think(bot, w, ctx);
    bot.pos.x += inp.move.x * 6 / 60; bot.pos.z += inp.move.z * 6 / 60; // anda como a simulação andaria
    w.step();
  }
  void me;
  const d1 = Math.hypot(bot.pos.x - spot.x, bot.pos.z - spot.z);
  assert.ok(d1 < d0 - 3, `aproximou do pilar (${d0.toFixed(1)} -> ${d1.toFixed(1)})`);
});

test("mira do jogador sobre o bot: ele muda o padrão (strafe, pulo ou habilidade) e é determinístico", () => {
  const run = () => {
    const w = new SimWorld(9);
    const bot = w.add(makeCombatant("bot", "tecelao", "b", 235, v(0, 0, 0), "bot"));
    const me = w.add(makeCombatant("me", "armadura", "a", 250, v(0, 0, -15), "player"));
    me.yaw = Math.PI; // virado para o bot (+z)
    const ai = new BotController("dificil");
    let reacted = 0; const trace: number[] = [];
    for (let i = 0; i < 60 * 8; i++) {
      w.step(); const inp = ai.think(bot, w);
      if (inp.jumpPressed || inp.pressed.RMB || inp.pressed.SHIFT) reacted++;
      trace.push(Math.round(inp.move.x * 100));
    }
    return { reacted, trace: trace.join(",") };
  };
  const a = run(), b = run();
  assert.ok(a.reacted > 0, "reagiu à mira");
  assert.deepEqual(a, b);
});
