import test from "node:test";
import assert from "node:assert/strict";
import { IDLE_POLICY as P } from "./idlePolicy.ts";

test("idle: parado só respira, gesto de verdade é raro (nunca menos de 30 s no lobby, 45 s na partida)", () => {
  assert.ok(P.lobbyGestoMin >= 30 && P.lobbyPrimeiroMin >= 30 && P.partidaGestoMin >= 45);
  assert.ok(P.lobbyPosturaMin >= 45, "a postura de espera também quase não muda");
});

test("idle: o pior caso (mínimo) ainda deixa mais de meio minuto sem gesto no lobby", () => {
  assert.ok(P.lobbyGestoMin + 0 > 30);
  assert.ok(P.lobbyGestoVar > 0 && P.partidaGestoVar > 0, "ainda varia, para vários pedestais não gesticularem juntos");
});
