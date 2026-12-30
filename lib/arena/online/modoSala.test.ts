import test from "node:test";
import assert from "node:assert/strict";
import { MODOS_DE_SALA, modoParaSala } from "./modoSala.ts";

test("treino não existe em sala online: vira caos; os outros modos ficam como estão", () => {
  assert.equal(modoParaSala("treino"), "caos");
  for (const m of MODOS_DE_SALA) assert.equal(modoParaSala(m), m);
});
