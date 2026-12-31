import test from "node:test";
import assert from "node:assert/strict";
import { lotacao } from "./lotacao.ts";

const gente = (n: number, team = "a") => Array.from({ length: n }, () => ({ team })) as { team: "a" }[];

test("lobby: 4 no grupo (pessoas e bots) enche; espectadores não contam", () => {
  assert.equal(lotacao({ status: "lobby" }, gente(3)).cheia, false);
  assert.equal(lotacao({ status: "lobby" }, gente(4)).cheia, true);
  assert.equal(lotacao({ status: "lobby" }, [...gente(3), { team: "spec" }]).cheia, false);
  assert.match(lotacao({ status: "lobby" }, gente(4)).aviso, /4\/4/);
});
test("partida: quem chega vira espectador, até 8; os jogadores não enchem a entrada", () => {
  assert.equal(lotacao({ status: "playing" }, gente(4)).cheia, false);
  assert.equal(lotacao({ status: "playing" }, [...gente(4), ...gente(8, "spec")] as never).cheia, true);
});
