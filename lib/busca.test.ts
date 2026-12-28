import assert from "node:assert/strict";
import { test } from "node:test";
import { casa } from "./busca.ts";

test("busca ignora acento, hífen e ordem das palavras", () => {
  assert.ok(casa("homem aranha", ["Homem-Aranha: De Volta ao Lar"]));
  assert.ok(casa("homemaranha", ["Homem-Aranha"]));
  assert.ok(casa("america capitao", ["Capitão América"]));
  assert.ok(casa("winter", ["Capitão América: O Soldado Invernal", "Captain America: The Winter Soldier"]));
  assert.ok(casa("", ["qualquer"]));
  assert.ok(!casa("thor", ["Homem de Ferro"]));
});
