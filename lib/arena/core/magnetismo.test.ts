import test from "node:test";
import assert from "node:assert/strict";
import { SimWorld, makeCombatant } from "./world.ts";
import { v } from "./math.ts";

/** Dispara um projétil "basic" de longe, com `off` graus de erro na mira, e diz se o alvo foi atingido. */
function atira(ctrl: "player" | "bot", off: number): boolean {
  const w = new SimWorld(3);
  const dono = w.add(makeCombatant("a", "armadura", "a", 100, v(0, 0, 0), ctrl));
  const alvo = w.add(makeCombatant("b", "dummy", "b", 100, v(0, 0, -30), "dummy"));
  let acertou = false;
  const r = (off * Math.PI) / 180;
  w.spawnProjectile({ owner: dono, tag: "basic", pos: v(0, 1.2, 0), vel: v(Math.sin(r) * 40, 0, -Math.cos(r) * 40), radius: 0.2, life: 2, onHit: () => { acertou = true; return true; } });
  void alvo;
  for (let i = 0; i < 120 && !acertou; i++) w.step();
  return acertou;
}

test("magnetismo: erro pequeno de mira ainda acerta; de jogador, não de bot", () => {
  assert.equal(atira("player", 2.5), true, "2,5° de erro deveria curvar e acertar");
  assert.equal(atira("bot", 2.5), false, "bot não tem magnetismo");
});
test("magnetismo: erro grande continua errando", () => {
  assert.equal(atira("player", 12), false);
});
test("magnetismo é determinístico", () => {
  assert.equal(atira("player", 3), atira("player", 3));
});
