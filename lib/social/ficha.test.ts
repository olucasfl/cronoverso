import test from "node:test";
import assert from "node:assert/strict";
import { porcentagemTrilha, resumoArena } from "./ficha.ts";

test("resumoArena não divide por zero", () => {
  assert.deepEqual(resumoArena({ matches: 0, wins: 0, kills: 0, deaths: 0, best_wave: 0 }), { taxa: 0, kd: 0 });
  assert.deepEqual(resumoArena({ matches: 4, wins: 3, kills: 30, deaths: 0, best_wave: 5 }), { taxa: 75, kd: 30 });
  assert.equal(resumoArena({ matches: 2, wins: 1, kills: 10, deaths: 4, best_wave: 1 }).kd, 2.5);
});

test("porcentagemTrilha limita em 100 e aceita total 0", () => {
  assert.equal(porcentagemTrilha(3, 0), 0);
  assert.equal(porcentagemTrilha(50, 100), 50);
  assert.equal(porcentagemTrilha(120, 100), 100);
});
