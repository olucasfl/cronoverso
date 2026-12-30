import test from "node:test";
import assert from "node:assert/strict";
import { erroDaSala } from "./erros.ts";

const CASOS: [string, RegExp][] = [
  ["room_not_found", /Sala não encontrada/], ["team_cooldown", /Espere/], ["locked_during_round", /round em andamento/],
  ["team_full", /time está cheio/], ["room_full", /sala está cheia/], ["not_all_ready", /sem estar pronto/],
  ["need_both_teams", /cada time/], ["not_friends", /amigos/], ["not_host", /Host/],
  ["not_authenticated", /entrar na sua conta/], ["JWT expired", /entrar na sua conta/], ["PGRST106", /schema/],
  ["Invalid schema: arena", /schema/], ["PGRST202 Could not find the function", /migrações/], ["42P01", /migrações/],
  ["permission denied for table", /Sem permissão/], ["42501", /Sem permissão/],
];

test("erros da sala: cada erro do banco vira uma frase em português para o jogador", () => {
  for (const [bruto, esperado] of CASOS) assert.match(erroDaSala(bruto), esperado, bruto);
});

test("erros da sala: erro desconhecido, vazio ou de tipo inesperado dá a mensagem genérica e nunca lança", () => {
  for (const x of ["", "algo estranho", undefined, null, 42, {}, [], new Error("boom")]) assert.equal(erroDaSala(x), "Não deu certo. Tente de novo.");
  assert.match(erroDaSala({ message: "team_full" }), /time está cheio/);
  assert.match(erroDaSala(new Error("room_full")), /sala está cheia/);
});

test("erros da sala: o código vem junto da mensagem (como o Supabase manda) e ainda é reconhecido", () => {
  assert.match(erroDaSala("P0001 not_host"), /Host/);
  assert.match(erroDaSala("23505 duplicate key ... team_full ..."), /cheio/);
});
