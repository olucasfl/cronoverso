import test from "node:test";
import assert from "node:assert/strict";
import { proximoDoSaco } from "./lobbySorteio.ts";

test("saco: passa por todos os gestos antes de repetir e nunca repete o último", () => {
  const bag: number[] = []; let ultimo = -1; const vistos: number[] = [];
  for (let ciclo = 0; ciclo < 50; ciclo++) {
    const volta: number[] = [];
    for (let i = 0; i < 6; i++) { const g = proximoDoSaco(bag, 6, ultimo); assert.notEqual(g, ultimo); volta.push(g); ultimo = g; vistos.push(g); }
    assert.deepEqual([...volta].sort(), [0, 1, 2, 3, 4, 5], "cada volta usa os 6 uma vez");
  }
});
