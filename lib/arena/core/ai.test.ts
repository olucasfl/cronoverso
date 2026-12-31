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

// ---------------------------------------------------------------- percepção, utilidade, desvio, acompanhar
const WALL = { boxes: [{ x: 0, z: -7, hx: 12, hz: 0.6, y0: 0, top: 6 }], ramps: [], pads: [] };

test("percepção: atrás da parede o bot não mira onde o alvo está; mira onde o viu por último, e depois só tem um palpite grosseiro", () => {
  const w = new SimWorld(4);
  w.terrain = WALL;
  const bot = w.add(makeCombatant("bot", "armadura", "b", 250, v(0, 0, 0), "bot"));
  const me = w.add(makeCombatant("me", "bastiao", "a", 375, v(10, 0, -14), "player"));
  const ai = new BotController("medio"); // memória de 3 s
  const ctx = { terrain: WALL, pillars: [], heals: [], covers: [] };
  // viu o alvo à vista antes de ele sumir atrás da parede
  me.pos.x = 0; me.pos.z = -4; // do lado do bot: à vista
  for (let i = 0; i < 30; i++) { ai.think(bot, w, ctx); w.step(); }
  me.pos.x = 10; me.pos.z = -14; // foi para trás da parede
  // logo depois de sumir, ainda mira onde o viu (x ~ 0), não em x = 10
  let aimX = 0;
  for (let i = 0; i < 60; i++) { const inp = ai.think(bot, w, ctx); aimX = inp.aim.x / Math.max(1e-6, Math.abs(inp.aim.z)); w.step(); }
  assert.ok(Math.abs(aimX) < 0.35, "ainda aponta para o último lugar visto, não para a posição real (x/z = " + aimX.toFixed(2) + ")");
  // passada a memória, o bot só tem um palpite com erro de até 7 m: a mira real (x/z = 10/14 = 0,71) não é exata
  const hits: number[] = [];
  for (let i = 0; i < 60 * 8; i++) { const inp = ai.think(bot, w, ctx); w.step(); if (i > 60 * 5 && i % 60 === 0) hits.push(inp.aim.x / Math.abs(inp.aim.z)); }
  assert.ok(hits.some((h) => Math.abs(h - 10 / 14) > 0.08), "o palpite não é a posição exata: " + hits.map((h) => h.toFixed(2)).join(","));
});

test("alvo por utilidade: prefere o ferido e à vista a um inimigo só um pouco mais perto, mas não troca de alvo a cada decisão", () => {
  const w = new SimWorld(6);
  const bot = w.add(makeCombatant("bot", "armadura", "b", 250, v(0, 0, 0), "bot"));
  const near = w.add(makeCombatant("near", "bastiao", "a", 375, v(0, 0, -12), "bot"));
  const hurt = w.add(makeCombatant("hurt", "estrondo", "a", 300, v(6, 0, -13), "bot"));
  hurt.hp = 40;
  const ai = new BotController("dificil");
  ai.think(bot, w);
  assert.equal((ai as unknown as { brains: Map<string, { target: string }> }).brains.get("bot")!.target, "hurt");
  // estabilidade: com os dois sadios e quase à mesma distância, o alvo escolhido primeiro é mantido
  hurt.hp = hurt.maxHp;
  let changes = 0, last = "";
  for (let i = 0; i < 60 * 6; i++) {
    near.pos.z = -12 + Math.sin(i / 20) * 0.6; hurt.pos.z = -12.4 + Math.cos(i / 20) * 0.6; // distâncias quase iguais, cruzando
    ai.think(bot, w); w.step();
    const t = (ai as unknown as { brains: Map<string, { target: string }> }).brains.get("bot")!.target;
    if (last && t !== last) changes++; last = t;
  }
  assert.ok(changes <= 2, "trocas de alvo: " + changes);
});

test("foco de fogo: dois bots do mesmo time preferem o mesmo inimigo quando as outras notas empatam", () => {
  const w = new SimWorld(8);
  const b1 = w.add(makeCombatant("b1", "armadura", "b", 250, v(-1, 0, 0), "bot"));
  const b2 = w.add(makeCombatant("b2", "bastiao", "b", 375, v(1, 0, 0), "bot"));
  w.add(makeCombatant("e1", "estrondo", "a", 300, v(-2, 0, -14), "bot"));
  w.add(makeCombatant("e2", "tecelao", "a", 300, v(2, 0, -14), "bot"));
  const ai = new BotController("dificil");
  for (let i = 0; i < 60 * 3; i++) { ai.think(b1, w); ai.think(b2, w); w.step(); }
  const br = (ai as unknown as { brains: Map<string, { target: string }> }).brains;
  assert.equal(br.get("b1")!.target, br.get("b2")!.target, "miram no mesmo");
});

test("desvio: no difícil, bem menos tiros retos acertam o bot do que sem a esquiva (a chance vem da dificuldade)", () => {
  const shots = (dodge: number) => {
    const saved = TUNING.dificil.dodge; TUNING.dificil.dodge = dodge;
    try {
      const w = new SimWorld(11);
      const bot = w.add(makeCombatant("bot", "bastiao", "b", 1e6, v(0, 0, 0), "bot"));
      const me = w.add(makeCombatant("me", "armadura", "a", 1e6, v(0, 0, -30), "player"));
      const ai = new BotController("dificil");
      let hits = 0;
      for (let i = 0; i < 60 * 24; i++) {
        if (i % 90 === 0) w.spawnProjectile({ owner: me, tag: "shot", pos: v(bot.pos.x, 1, bot.pos.z - 14), vel: v(0, 0, 20), radius: 0.3, life: 2, onHit: (t) => { if (t === bot) hits++; return true; } });
        w.setInput(bot.id, ai.think(bot, w)); w.step();
        me.pos.x = 0; me.pos.z = -30;
      }
      return hits;
    } finally { TUNING.dificil.dodge = saved; }
  };
  const sem = shots(0), com = shots(TUNING.dificil.dodge);
  assert.ok(sem >= 4, "sem esquiva os tiros acertam: " + sem);
  assert.ok(com < sem, "com esquiva acertam menos: " + com + " < " + sem);
});

test("aliado sem inimigo acompanha o líder, para perto dele e não fica empilhado em cima de outro aliado", () => {
  const w = new SimWorld(12);
  const a1 = w.add(makeCombatant("a1", "armadura", "a", 250, v(0, 0, 0), "bot"));
  const a2 = w.add(makeCombatant("a2", "bastiao", "a", 375, v(0.3, 0, 0.2), "bot"));
  const ai = new BotController("medio");
  const leader = { x: 0, z: -30 };
  for (let i = 0; i < 60 * 12; i++) {
    for (const c of [a1, a2]) { const inp = ai.think(c, w, { follow: leader }); c.pos.x += inp.move.x * 6 / 60; c.pos.z += inp.move.z * 6 / 60; }
    w.step();
  }
  for (const c of [a1, a2]) assert.ok(Math.hypot(c.pos.x - leader.x, c.pos.z - leader.z) < 10, c.id + " chegou perto do líder: " + Math.hypot(c.pos.x, c.pos.z + 30).toFixed(1));
  assert.ok(Math.hypot(a1.pos.x - a2.pos.x, a1.pos.z - a2.pos.z) > 1.2, "não ficam um dentro do outro");
});
