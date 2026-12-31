import test from "node:test";
import assert from "node:assert/strict";
import { Match } from "./match.ts";
import { emptyInput, type Combatant } from "./kit.ts";
import { MINION, minionKit, type MinionCls } from "./horde.ts";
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
