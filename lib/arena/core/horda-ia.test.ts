import test from "node:test";
import assert from "node:assert/strict";
import { Match } from "./match.ts";
import { emptyInput, type Combatant } from "./kit.ts";
import { MINION, minionKit, wavePlan, partyScale, directorBeat, directorOpen, directorOrder, hashId, sizeHp, sizeOf, themeOf, variantOf, VARIANTS, type MinionCls } from "./horde.ts";
import { dist2D, v } from "./math.ts";
import { makeCombatant } from "./world.ts";
import { lineClear } from "./terrain.ts";

/** Partida de Horda parada em intervalo, só com o jogador no centro: os testes põem os inimigos que quiserem. */
function arena() {
  const m = new Match({ mode: "horda", hero: "bastiao", difficulty: "medio", seed: 5 });
  m.phase = "live"; m.hs.phase = "break"; m.hs.timer = 1e9;
  const w = m.world, p = w.combatants.find((c) => c.id === "player")!;
  for (const c of w.combatants) if (c.id !== "player") c.pos.x = 999; // aliados bots longe
  p.pos.x = 0; p.pos.z = 0; p.hp = p.maxHp = 1e6;
  let n = 0;
  const add = (cls: MinionCls, x: number, z: number) => {
    const c = w.add(makeCombatant(`m${cls}${n++}`, "dummy", "b", MINION[cls].hp * 1000, v(x, 0, z), "bot"), minionKit(cls));
    c.cls = cls; c.radius = MINION[cls].radius; c.height = MINION[cls].height; return c;
  };
  const keepAllies = () => { for (const c of w.combatants) if (c.id !== "player" && !c.cls) { c.pos.x = 999; c.pos.z = 999; } };
  const step = () => { keepAllies(); m.step(emptyInput()); };
  return { m, w, p, add, step };
}

test("fichas de ataque: de 10 batedores colados no jogador, só uns 3 por vez estão em posição de golpe e o resto cerca em anel", () => {
  const { m, add, step, p } = arena();
  const crowd: Combatant[] = [];
  const lmb = () => crowd.filter((c) => (m as unknown as { minInputs: Map<string, { lmb: boolean }> }).minInputs.get(c.id)?.lmb).length;
  for (let i = 0; i < 10; i++) crowd.push(add("scout", Math.sin(i) * 12, Math.cos(i) * 12));
  for (let i = 0; i < 60 * 4; i++) step(); // todos chegam
  let maxClose = 0, ringSum = 0, frames = 0;
  for (let i = 0; i < 60 * 8; i++) {
    step();
    maxClose = Math.max(maxClose, lmb()); // quantos estão com o golpe armado ao mesmo tempo
    if (i % 10) continue;
    ringSum += crowd.filter((c) => { const d = dist2D(c.pos, p.pos); return d > 3.8 && d < 12; }).length; frames++;
  }
  assert.ok(maxClose <= 3, "atacando ao mesmo tempo (máx.): " + maxClose);
  assert.ok(maxClose >= 1, "alguém ataca");
  assert.ok(ringSum / frames >= 4, "média no anel: " + (ringSum / frames).toFixed(1));
});

test("quem espera na fila entra quando a ficha libera: os golpes continuam chegando e vêm de vários inimigos", () => {
  const { add, step, w } = arena();
  const crowd: Combatant[] = [];
  for (let i = 0; i < 6; i++) crowd.push(add("scout", Math.sin(i) * 10, Math.cos(i) * 10));
  for (let i = 0; i < 60 * 12; i++) step();
  const dealt = crowd.map((c) => w.stat(c).damage);
  assert.ok(dealt.reduce((a, b) => a + b, 0) >= 6 * 14, "o jogador levou golpes: " + dealt.join(","));
  assert.ok(dealt.filter((d) => d > 0).length >= 4, "revezam: só " + dealt.filter((d) => d > 0).length + " bateram");
});

test("inimigos não se sobrepõem: separação mantém uma folga entre eles", () => {
  const { add, step } = arena();
  const crowd: Combatant[] = [];
  for (let i = 0; i < 8; i++) crowd.push(add("scout", 14 + (i % 3) * 0.2, (i - 4) * 0.2)); // nascem quase no mesmo ponto
  for (let i = 0; i < 60 * 4; i++) step();
  let minD = Infinity;
  for (let i = 0; i < crowd.length; i++) for (let j = i + 1; j < crowd.length; j++) minD = Math.min(minD, dist2D(crowd[i].pos, crowd[j].pos));
  assert.ok(minD > 0.6, "menor distância entre dois: " + minD.toFixed(2));
});

test("inércia: a direção que o inimigo pede não vira mais que o limite por quadro", () => {
  const { m, add, step } = arena();
  const c = add("tank", 12, 0);
  const lim = 3.5 / 60 + 1e-6; // blindado: 3,5 rad/s
  let prev: number | null = null, worst = 0;
  for (let i = 0; i < 60 * 8; i++) {
    step();
    const mv = (m as unknown as { minInputs: Map<string, { move: { x: number; z: number } }> }).minInputs.get(c.id)!.move;
    if (Math.hypot(mv.x, mv.z) < 0.2) { prev = null; continue; }
    const a = Math.atan2(mv.x, mv.z);
    if (prev !== null) { let d = Math.abs(a - prev); if (d > Math.PI) d = 2 * Math.PI - d; worst = Math.max(worst, d); }
    prev = a;
  }
  assert.ok(worst <= lim * 1.05 + 0.02, "maior giro por quadro: " + worst.toFixed(4) + " (limite " + lim.toFixed(4) + ")");
});

test("atirador sem linha de visão não atira na parede: anda até enxergar", () => {
  const { m, w, add, step, p } = arena();
  const g = add("gunner", 0, 30);
  // acha um ponto onde o terreno bloqueia a visão até o jogador (mesma checagem que o jogo usa)
  const blocked = (x: number, z: number) => !lineClear(m.map.terrain, x, 3 + 1.4, z, p.pos.x, p.height * 0.55, p.pos.z, m.map.obstacles);
  let spot: { x: number; z: number } | null = null;
  for (let a = 0; a < 360 && !spot; a += 7) for (let r = 12; r <= 34 && !spot; r += 2) {
    const x = Math.sin((a * Math.PI) / 180) * r, z = Math.cos((a * Math.PI) / 180) * r;
    if (Math.hypot(x, z) < m.map.radius - 4 && blocked(x, z)) spot = { x, z };
  }
  assert.ok(spot, "o mapa tem pontos sem visão para o centro");
  g.pos.x = spot!.x; g.pos.z = spot!.z;
  let shotsBlind = 0, sawIt = false, lastNext = 0;
  for (let i = 0; i < 60 * 4.5; i++) { // antes da saída de segurança de 5 s sem visão
    for (const c of w.combatants) if (c.id !== "player" && c !== g) c.pos.x = 999;
    step();
    const eye = { x: g.pos.x, y: g.pos.y + 1.4, z: g.pos.z };
    const clear = lineClear(m.map.terrain, eye.x, eye.y, eye.z, p.pos.x, p.pos.y + p.height * 0.55, p.pos.z, m.map.obstacles);
    if (clear) sawIt = true;
    const next = (g.kit as { next: number }).next;
    if (next !== lastNext) { if (!clear && !sawIt) shotsBlind++; lastNext = next; }
  }
  assert.equal(shotsBlind, 0, "não mira enquanto não enxerga");
});

test("franco-atirador troca de posição depois do tiro", () => {
  const { add, step, w } = arena();
  const s = add("sniper", 0, 30);
  let fired = false, moved = 0, x0 = 0, z0 = 0, lastNext = 0;
  for (let i = 0; i < 60 * 14; i++) {
    for (const c of w.combatants) if (c.id !== "player" && c !== s) c.pos.x = 999;
    step();
    const next = (s.kit as { next: number }).next;
    if (!fired && next !== lastNext) { fired = true; x0 = s.pos.x; z0 = s.pos.z; }
    lastNext = next;
    if (fired) moved = Math.max(moved, dist2D(s.pos, v(x0, 0, z0)));
  }
  assert.ok(fired, "o franco-atirador atirou");
  assert.ok(moved > 2, "mudou de lugar depois do tiro: " + moved.toFixed(1) + " m");
});

test("determinismo: duas partidas iguais geram as mesmas posições dos inimigos", () => {
  const trace = () => {
    const { add, step } = arena();
    const list = [add("scout", 12, 3), add("tank", -10, 8), add("gunner", 5, -20), add("leaper", -14, -6)];
    for (let i = 0; i < 60 * 5; i++) step();
    return list.map((c) => `${c.pos.x.toFixed(4)},${c.pos.z.toFixed(4)}`).join("|");
  };
  assert.equal(trace(), trace());
});

// ---------------------------------------------------------------- Diretor da Horda
test("diretor: regras puras (abertura, mistura proporcional, humor pelo estresse)", () => {
  assert.equal(directorOpen(4), 4, "onda pequena entra inteira");
  assert.equal(directorOpen(6), 6);
  assert.equal(directorOpen(20), 11);
  const ord = directorOrder<string>([["a", 6], ["b", 3], ["c", 1]]);
  assert.equal(ord.length, 10);
  assert.deepEqual(directorOrder<string>([["a", 6], ["b", 3], ["c", 1]]), ord, "determinístico");
  const firstHalf = ord.slice(0, 5);
  assert.ok(firstHalf.includes("b") && firstHalf.includes("a"), "a abertura já é mista: " + firstHalf.join(""));
  const base = { hpFrac: 0.9, dmgFrac: 0, downed: 0, foes: 2, open: 12 };
  const calm = directorBeat(base), normal = directorBeat({ ...base, foes: 12 });
  const tense = directorBeat({ ...base, hpFrac: 0.3 });
  assert.equal(calm.mood, "calm"); assert.equal(normal.mood, "normal"); assert.equal(tense.mood, "tense");
  assert.ok(calm.interval < normal.interval && normal.interval < tense.interval, "calmo empurra, tenso dá respiro");
  assert.ok(calm.group > normal.group && normal.group > tense.group);
  assert.equal(directorBeat({ ...base, downed: 1 }).mood, "tense", "aliado caído é tensão");
  assert.equal(directorBeat({ ...base, dmgFrac: 0.4 }).mood, "tense", "muito dano recente é tensão");
});

/** Onda grande no meio da arena: devolve a partida, o plano e o que está em campo. */
function bigWave() {
  const a = arena();
  const plan = wavePlan(12, partyScale(1, 3));
  a.m.hs.phase = "wave";
  (a.m as unknown as { hordeSpawn: (p: typeof plan) => void }).hordeSpawn(plan);
  const minions = () => a.w.combatants.filter((c) => c.team === "b" && c.cls && c.alive);
  const reserve = () => (a.m as unknown as { reserve: string[] }).reserve.length;
  const total = plan.scout + plan.leaper + plan.sniper + plan.drone + plan.gunner + plan.tank;
  return { ...a, plan, total, minions, reserve };
}

test("diretor: só a abertura entra de cara, o resto espera na reserva e o total da onda não muda", () => {
  const { total, minions, reserve } = bigWave();
  assert.ok(total > 12, "onda grande de teste: " + total);
  assert.equal(minions().length, directorOpen(total));
  assert.equal(reserve(), total - directorOpen(total));
});

test("diretor: a onda não termina com a reserva cheia e, matando tudo, todos os inimigos do plano acabam entrando", () => {
  const { m, w, step, total, minions, reserve } = bigWave();
  const seen = new Set<string>();
  let limit = 0;
  while ((reserve() > 0 || minions().length > 0) && limit++ < 60 * 90) {
    step();
    for (const c of minions()) seen.add(c.id);
    if (limit % 30 === 0) for (const c of minions()) w.damage(c, 1e9, c); // o jogador limpa o campo a cada meio segundo
    if (reserve() > 0) assert.equal(m.hs.phase, "wave", "não vira intervalo com reserva");
  }
  assert.equal(reserve(), 0, "reserva esvaziou");
  assert.equal(seen.size, total, "entraram todos do plano: " + seen.size + "/" + total);
});

test("diretor: com o grupo em apuros a reserva sai bem mais devagar do que com o grupo bem", () => {
  const released = (hpFrac: number) => {
    const { p, step, reserve } = bigWave();
    p.hp = p.maxHp * hpFrac;
    const r0 = reserve();
    for (let i = 0; i < 60 * 16; i++) { p.hp = p.maxHp * hpFrac; step(); }
    return r0 - reserve();
  };
  const bem = released(1), mal = released(0.3);
  assert.ok(mal < bem, "tenso solta menos que calmo/normal: " + mal + " < " + bem);
  assert.ok(mal >= 1, "mas não congela: " + mal);
});

// ---- rostos da Horda (variantes e estilos) ----

test("variantOf: só a classe e o id decidem (servidor e cliente online sorteiam igual)", () => {
  for (const cls of ["scout", "leaper", "tank"] as const) for (let i = 0; i < 50; i++) for (const t of ["i", "p", "c"]) assert.equal(variantOf(cls, `${t}${i}`)?.id, variantOf(cls, `${t}${i}`)?.id);
  for (const cls of ["drone", "tower", undefined]) assert.equal(variantOf(cls, "i1"), null);
  for (const cls of ["gunner", "sniper"] as const) for (let i = 0; i < 20; i++) assert.equal(variantOf(cls, `p${i}`)?.cls, cls);
  assert.ok(new Set(Array.from({ length: 200 }, (_, i) => hashId(`i${i}`))).size > 195);
});

test("estilos de horda: cada estilo favorece os seus personagens e ainda deixa passar alguns dos outros", () => {
  const dom = { i: { scout: "escoteira", tank: "abobora" }, p: { scout: "prisioneiro", tank: "warrok" }, c: { scout: "palhaco", tank: "abobora" } } as const;
  for (const t of ["i", "p", "c"] as const) for (const cls of ["scout", "tank"] as const) {
    const n = new Map<string, number>(); for (let i = 0; i < 3000; i++) { const x = variantOf(cls, `${t}${i}`)!; assert.equal(x.cls, cls); n.set(x.id, (n.get(x.id) ?? 0) + 1); }
    const top = [...n.entries()].sort((a, b) => b[1] - a[1])[0];
    assert.equal(top[0], dom[t][cls], `${t}/${cls}`);
    assert.ok(top[1] / 3000 > 0.4, `${t}/${cls} domina com ${(top[1] / 30).toFixed(0)}%`);
    assert.ok(n.size >= 2, `${t}/${cls}: sem mistura`);
  }
});

test("themeOf: ondas em pares, 3 estilos em rodízio", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((w) => themeOf(w).id), ["i", "i", "p", "p", "c", "c", "i", "i"]);
});

test("sizeOf: fica na faixa de cada variante e varia de um inimigo para outro", () => {
  for (const x of VARIANTS) {
    const sizes = Array.from({ length: 300 }, (_, i) => sizeOf(x, `i${i}`));
    assert.ok(sizes.every((s) => s >= x.tam[0] && s <= x.tam[1]), x.id);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) > (x.tam[1] - x.tam[0]) * 0.8, x.id);
  }
  assert.ok(sizeHp(1.2) > 1 && sizeHp(1.2) < 1.2 * 1.2); // a vida cresce, mas menos que a área
});

test("horda: inimigos corpo a corpo nascem com tamanho, vida, velocidade e dano diferentes, no estilo da onda", () => {
  const m = new Match({ mode: "horda", hero: "bastiao", difficulty: "medio", seed: 11 });
  const spawn = (m as unknown as { hordeSpawn(p: unknown): void }).hordeSpawn.bind(m);
  spawn(wavePlan(12)); // onda 12: estilo Circo
  const foes = m.world.combatants.filter((c) => c.team === "b" && (c.cls === "scout" || c.cls === "tank" || c.cls === "leaper"));
  assert.ok(foes.length >= 10, `foes ${foes.length}`);
  assert.ok(foes.every((c) => c.id.startsWith(themeOf(12).id)));
  const scouts = foes.filter((c) => c.cls === "scout");
  assert.ok(new Set(scouts.map((c) => (c.scale ?? 1).toFixed(3))).size > 3, "tamanhos variados");
  assert.ok(new Set(scouts.map((c) => c.maxHp)).size > 3, "vidas variadas");
  for (const c of foes) {
    const va = variantOf(c.cls, c.id)!, sz = sizeOf(va, c.id), k = c.kit as { dmgMult: number; speedMult: number };
    assert.ok(Math.abs((c.scale ?? 1) - sz) < 1e-9);
    assert.ok(Math.abs(c.radius - MINION[c.cls as "scout"].radius * sz) < 1e-9 && Math.abs(c.height - MINION[c.cls as "scout"].height * sz) < 1e-9);
    assert.ok(Math.abs(k.dmgMult - va.dmg * sz) < 1e-9);
    assert.equal(m.nameOf(c.id), va.nome);
    assert.ok(c.hp === c.maxHp && c.maxHp >= 1);
  }
});

test("horda: o multiplicador de dano do inimigo chega no golpe", () => {
  const hit = (mult: number) => {
    const m = new Match({ mode: "horda", hero: "bastiao", difficulty: "medio", seed: 3 });
    const w = m.world, me = m.me;
    const e = w.add(makeCombatant("i900", "dummy", "b", 5000, v(me.pos.x + 1.2, 0, me.pos.z), "bot"), minionKit("scout"));
    e.cls = "scout"; (e.kit as { dmgMult: number }).dmgMult = mult;
    me.hp = me.maxHp = 100000; const hp0 = me.hp; e.yaw = Math.atan2(-(me.pos.x - e.pos.x), -(me.pos.z - e.pos.z));
    for (let i = 0; i < 240; i++) { m.step(emptyInput()); if (me.hp < hp0 - 1) break; }
    return hp0 - me.hp;
  };
  const base = hit(1), big = hit(2);
  assert.ok(base > 0, "o batedor acerta");
  assert.ok(big > base * 1.5, `${big} vs ${base}`);
});

test("variantes: todo clipe citado existe no clips.json e o loop dos movimentos repete", async () => {
  const { readFileSync } = await import("node:fs");
  const lib = JSON.parse(readFileSync("public/models/arena/anims/clips.json", "utf8")) as { clips: Record<string, { loop: boolean; dur: number; speed: number }> };
  for (const x of VARIANTS) {
    for (const k of ["walk", "run", "sprint"] as const) { const c = lib.clips[x.anim[k]]; assert.ok(c, `${x.id}: falta ${x.anim[k]}`); assert.ok(c.loop && c.speed > 0.3, `${x.id}.${k} precisa ser ciclo com deslocamento`); }
    const a = lib.clips[x.anim.atk]; assert.ok(a && !a.loop, `${x.id}: golpe ${x.anim.atk}`);
    assert.ok(x.anim.golpe >= 0.8 && x.anim.golpe <= 1.6);
    // clipes opcionais (parado, morte, de costas/de lado, salto e grito do saltador) também precisam existir
    for (const k of ["idle", "death", "back", "left", "right", "leap", "tell"] as const) { const key = x.anim[k]; if (key) assert.ok(lib.clips[key], `${x.id}: falta ${key}`); }
    if (x.cls === "gunner" || x.cls === "sniper") { assert.ok(x.arma, `${x.id}: atirador sem arma`); assert.ok(x.anim.idle && x.anim.back && x.anim.left && x.anim.right, `${x.id}: faltam os passos de lado`); }
  }
});

test("variantes: cada classe tem pelo menos dois rostos e cada estilo de horda tem os seus", () => {
  for (const cls of ["scout", "leaper", "tank", "gunner", "sniper"] as const) assert.ok(VARIANTS.filter((x) => x.cls === cls).length >= 2, cls);
  for (const t of ["i", "p", "c"]) for (const cls of ["leaper", "gunner", "sniper"] as const) {
    const seen = new Set(Array.from({ length: 400 }, (_, i) => variantOf(cls, `${t}${i}`)?.id));
    assert.ok(seen.size >= 2, `${t}/${cls}: só ${[...seen].join(",")}`);
  }
});

test("atirador agora anda no chão: não paira e chega perto do jogador seguindo o terreno", () => {
  const { add, step, p } = arena();
  const g = add("gunner", 0, 40); g.hp = g.maxHp = 1e6;
  for (let i = 0; i < 60 * 8; i++) { step(); p.hp = p.maxHp; }
  assert.ok(g.pos.y < 0.5, `atirador voando em y=${g.pos.y.toFixed(2)}`);
  assert.ok(dist2D(g.pos, p.pos) < 36, "o atirador deveria ter se aproximado");
});
