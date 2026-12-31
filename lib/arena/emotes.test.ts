import test from "node:test";
import assert from "node:assert/strict";
import { EMOTES, VAGAS, emoteDe, vagaPorPonto } from "./emotes.ts";

test("roda: vagas no sentido horário a partir de cima, miolo e fora da roda não escolhem", () => {
  assert.equal(vagaPorPonto(0, -100), 0, "cima");
  assert.equal(vagaPorPonto(100, 0), 2, "direita");
  assert.equal(vagaPorPonto(0, 100), 4, "baixo");
  assert.equal(vagaPorPonto(-100, 0), 6, "esquerda");
  assert.equal(vagaPorPonto(70, -70), 1, "diagonal cima-direita");
  assert.equal(vagaPorPonto(-70, -70), 7);
  assert.equal(vagaPorPonto(5, 5), -1, "miolo");
  assert.equal(vagaPorPonto(0, -500, 36, 200), -1, "longe demais");
  const vistas = new Set<number>();
  for (let a = 0; a < 360; a += 5) vistas.add(vagaPorPonto(Math.sin((a * Math.PI) / 180) * 100, -Math.cos((a * Math.PI) / 180) * 100));
  assert.equal(vistas.size, VAGAS);
});

test("gestos: ids e clipes únicos, cabem na roda; emoteDe ignora lixo", () => {
  assert.ok(EMOTES.length > 0 && EMOTES.length <= VAGAS);
  assert.equal(new Set(EMOTES.map((e) => e.id)).size, EMOTES.length);
  assert.equal(new Set(EMOTES.map((e) => e.clip)).size, EMOTES.length);
  assert.equal(emoteDe(0), EMOTES[0]);
  for (const x of [-1, 99, 1.5, NaN, "0", null, undefined]) assert.equal(emoteDe(x), null);
});
