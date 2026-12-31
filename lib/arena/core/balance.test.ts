import test from "node:test";
import assert from "node:assert/strict";
import { BODY, ULT_CHARGE } from "./constants.ts";
import { HEROES } from "../heroes/index.ts";
import type { HeroId } from "./types";

const IDS = Object.keys(HEROES) as HeroId[];

test("balanço: todos os heróis andam entre 100% e 108% da velocidade base, e o número bate com a porcentagem", () => {
  for (const id of IDS) {
    const h = HEROES[id];
    assert.ok(h.velocidadePct >= 100 && h.velocidadePct <= 108, `${id}: ${h.velocidadePct}%`);
    assert.ok(Math.abs(h.velocidade - (BODY.walk * h.velocidadePct) / 100) < 0.06, `${id}: ${h.velocidade} m/s para ${h.velocidadePct}%`);
  }
});

test("balanço: vida dentro de uma faixa que mantém o tempo para abater parecido", () => {
  for (const id of IDS) assert.ok(HEROES[id].hp >= 230 && HEROES[id].hp <= 400, `${id}: ${HEROES[id].hp}`);
  const hp = IDS.map((i) => HEROES[i].hp);
  assert.ok(Math.max(...hp) / Math.min(...hp) < 1.8, "o mais forte não passa de 1,8× o mais frágil");
});

/**
 * Perfil nominal de combate ativo (valores conservadores, já contando erros de mira e tempo parado):
 * 22 de dano efetivo por segundo, 1 abate a cada 28 s, 6 de dano bloqueado por segundo.
 * Meta do plano: a Ultimate enche em 100 a 120 s.
 */
test("balanço: a Ultimate enche em 100 a 120 s de combate ativo", () => {
  const perSec = ULT_CHARGE.perSecond + 22 * ULT_CHARGE.perDamage + 6 * ULT_CHARGE.perBlocked + ULT_CHARGE.kill / 28;
  const t = 100 / perSec;
  assert.ok(t >= 100 && t <= 120, `${t.toFixed(0)} s`);
});

test("balanço: ficar parado não enche a Ultimate sozinho (a passiva sozinha leva mais de 4 min)", () => {
  assert.ok(100 / ULT_CHARGE.perSecond > 240);
});

test("balanço: um orbe vale menos que um terço da barra e um abate menos que um quinto", () => {
  assert.ok(ULT_CHARGE.orb < 100 / 3);
  assert.ok(ULT_CHARGE.kill < 100 / 5);
});
