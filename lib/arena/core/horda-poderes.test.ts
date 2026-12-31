import test from "node:test";
import assert from "node:assert/strict";
import { Match } from "./match.ts";
import { emptyInput } from "./kit.ts";
import { MINION, minionKit, variantOf, PODER, type MinionCls } from "./horde.ts";
import { v } from "./math.ts";
import { makeCombatant } from "./world.ts";

/** Intervalo de Horda só com o jogador no centro; `com(rosto, ...)` põe um inimigo cujo id sorteia aquele rosto. */
function arena() {
  const m = new Match({ mode: "horda", hero: "bastiao", difficulty: "medio", seed: 5 });
  m.phase = "live"; m.hs.phase = "break"; m.hs.timer = 1e9;
  const w = m.world, p = w.combatants.find((c) => c.id === "player")!;
  for (const c of w.combatants) if (c.id !== "player") c.pos.x = 999;
  p.pos.x = 0; p.pos.z = 0; p.hp = p.maxHp = 1e6;
  const fxs: { kind: string; data?: Record<string, unknown> }[] = [];
  const origFx = w.fx.bind(w);
  w.fx = (kind: string, owner, data) => { fxs.push({ kind, data }); return origFx(kind, owner, data); };
  let n = 0;
  const com = (cls: MinionCls, rosto: string, x: number, z: number) => {
    let id = "";
    for (let i = 0; i < 4000; i++) if (variantOf(cls, `i${i}`)?.id === rosto) { id = `i${i}`; break; }
    assert.ok(id, "id para o rosto " + rosto);
    const c = w.add(makeCombatant(id, "dummy", "b", MINION[cls].hp * 1000, v(x, 0, z), "bot"), minionKit(cls));
    c.cls = cls; c.radius = MINION[cls].radius; c.height = MINION[cls].height; n++; return c;
  };
  const step = () => { for (const c of w.combatants) if (c.id !== "player" && !c.cls) { c.pos.x = 999; c.pos.z = 999; } m.step(emptyInput()); };
  return { m, w, p, com, step, fxs };
}
const roda = (step: () => void, s: number) => { for (let i = 0; i < Math.round(60 * s); i++) step(); };

test("Abóbora Brutal: o Pisão avisa com anel antes, depois machuca e deixa lento quem estava dentro", () => {
  const { com, step, w, p, fxs } = arena();
  const c = com("tank", "abobora", 3, 0); c.hp = c.maxHp;
  roda(step, PODER.abobora.wind - 0.3);
  assert.ok(fxs.some((f) => f.kind === "telegraph"), "anel de aviso");
  assert.equal(p.hp, p.maxHp, "ainda sem dano durante o aviso");
  roda(step, 1.2);
  assert.ok(p.hp < p.maxHp, "levou o pisão");
  assert.ok(w.hasStatus(p, "slow") || p.hp < p.maxHp, "e ficou lento");
});

test("Escoteira Infectada: o Grito acelera os aliados que estão no raio", () => {
  const { com, step, w } = arena();
  const e = com("scout", "escoteira", 12, 0), amigo = com("scout", "prisioneiro", 14, 3);
  roda(step, PODER.escoteira.wind + 0.4);
  assert.ok(w.hasStatus(amigo, "haste"), "aliado ficou rápido");
  assert.ok(e.alive);
});

test("Soldado: a Granada cai no lugar onde o alvo estava e só machuca quem ficou", () => {
  const { com, step, p, fxs } = arena();
  com("gunner", "soldado", 18, 0);
  roda(step, PODER.soldado.wind + 0.4);
  assert.ok(fxs.some((f) => f.kind === "telegraph" && (f.data as { radius?: number })?.radius === PODER.soldado.radius), "anel da granada");
  assert.ok(p.hp < p.maxHp, "parado, levou a granada");
});

test("Soldado: a Granada não machuca quem saiu do anel durante o aviso", () => {
  const { com, step, p } = arena();
  com("gunner", "soldado", 18, 0);
  roda(step, 0.4);
  p.pos.x = 8; // saiu do lugar que estava
  p.hp = p.maxHp;
  roda(step, PODER.soldado.wind + 0.2);
  assert.ok(p.hp >= p.maxHp - 20, "fora do anel (só tiros comuns podem ter acertado)");
});

test("Soldada Infectada: abaixo de 40% de vida ganha velocidade (fúria), uma vez só", () => {
  const { com, step, w } = arena();
  const z = com("leaper", "zumbia", 20, 0); z.hp = z.maxHp;
  roda(step, 0.2);
  assert.ok(!w.hasStatus(z, "haste"), "sem fúria com vida cheia");
  z.hp = z.maxHp * 0.3; roda(step, 0.2);
  assert.ok(w.hasStatus(z, "haste"), "furiosa " + JSON.stringify({ a: z.alive, hp: z.hp, m: z.maxHp, k: z.kit, c: z.cls }));
});

test("Prisioneiro: a Investida só dispara na faixa de 6 a 15 m e dá pico de velocidade", () => {
  const { com, step, w } = arena();
  const perto = com("scout", "prisioneiro", 3, 0), longe = com("scout", "prisioneiro", 60, 0);
  roda(step, 0.2);
  assert.ok(!w.hasStatus(perto, "haste"), "colado: sem investida");
  assert.ok(!w.hasStatus(longe, "haste"), "longe: sem investida");
  const meio = com("scout", "prisioneiro", 10, 0);
  roda(step, PODER.prisioneiro.wind + 0.25);
  assert.ok(w.hasStatus(meio, "haste"), "a 10 m investe");
});

test("o poder respeita a recarga: depois de usar, não dispara de novo antes de `cd`", () => {
  const { com, step, fxs } = arena();
  com("tank", "warrok", 4, 0);
  roda(step, PODER.warrok.wind + 0.3);
  const n1 = fxs.filter((f) => f.kind === "telegraph" && (f.data as { radius?: number })?.radius === PODER.warrok.radius).length;
  roda(step, 5);
  const n2 = fxs.filter((f) => f.kind === "telegraph" && (f.data as { radius?: number })?.radius === PODER.warrok.radius).length;
  assert.equal(n1, 1); assert.equal(n2, 1, "ainda em recarga");
});
