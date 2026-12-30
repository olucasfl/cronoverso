import test from "node:test";
import assert from "node:assert/strict";
import { partidaDaSala } from "./partida.ts";
import type { Membro, Quem, Sala, TimeSala } from "./tipos.ts";
import type { GameModeId, HeroId } from "../core/types";

const sala = (mode: GameModeId, host = "H"): Sala => ({ id: "r1", code: "ABCD", host, mode, map: null, difficulty: "medio", status: "playing" });
let n = 0;
const pessoa = (user: string, team: TimeSala, hero: HeroId = "armadura", slot: number | null = null): Membro => ({ id: `m${++n}`, room_id: "r1", user_id: user, bot_name: null, hero, team, slot, ready: true, joined_at: `2026-01-01T00:00:${String(10 + n).padStart(2, "0")}Z` });
const bot = (nome: string, team: TimeSala, hero: HeroId = "bastiao", slot: number | null = null): Membro => ({ id: `b${++n}`, room_id: "r1", user_id: null, bot_name: nome, hero, team, slot, ready: true, joined_at: `2026-01-01T00:00:${String(10 + n).padStart(2, "0")}Z` });
const quem: Record<string, Quem> = { H: { id: "H", username: "host", display_name: "Hostão", avatar: null }, G1: { id: "G1", username: "g1", display_name: "", avatar: null }, G2: { id: "G2", username: null, display_name: "", avatar: null } };

test("partida: no 2v2 com três pessoas, o time do host sempre vira o 'a' e os convidados entram nos lados certos", () => {
  const ms = [pessoa("H", "a"), pessoa("G1", "a"), pessoa("G2", "b")];
  const p = partidaDaSala(sala("arena2v2"), ms, quem, "G1")!;
  assert.equal(p.role, "guest");
  assert.deepEqual(p.slots.map((s) => [s.id, s.team, s.human]), [["G1", "a", true], ["G2", "b", true]]);
  assert.deepEqual(p.clients.sort(), ["G1", "G2"]);
});

test("partida: host no time vermelho espelha os times, para a simulação ser vista do lado dele", () => {
  const ms = [pessoa("H", "b"), pessoa("G1", "a"), pessoa("G2", "b")];
  const p = partidaDaSala(sala("arena2v2"), ms, quem, "H")!;
  assert.equal(p.role, "host");
  assert.deepEqual(p.slots.map((s) => [s.id, s.team]), [["G1", "b"], ["G2", "a"]]);
});

test("partida: bots entram com o id da vaga e o nome dado; o host nunca vira vaga", () => {
  const ms = [pessoa("H", "a"), bot("Rival 1", "b"), bot("Aliado", "a")];
  const p = partidaDaSala(sala("arena2v2"), ms, quem, "H")!;
  assert.equal(p.slots.length, 2);
  assert.ok(p.slots.every((s) => !s.human));
  assert.deepEqual(p.slots.map((s) => s.name).sort(), ["Aliado", "Rival 1"]);
  assert.ok(!p.slots.some((s) => s.id === "H"));
  assert.deepEqual(p.clients, []);
});

test("partida: espectador recebe o papel certo, entra nos clientes e não ocupa vaga", () => {
  const ms = [pessoa("H", "a"), pessoa("G1", "b"), pessoa("G2", "spec")];
  const p = partidaDaSala(sala("duelo"), ms, quem, "G2")!;
  assert.equal(p.role, "spectator");
  assert.ok(p.clients.includes("G2"));
  assert.deepEqual(p.slots.map((s) => s.id), ["G1"]);
});

test("partida: quem não está na sala, ou sala sem o host, devolve nulo em vez de quebrar", () => {
  const ms = [pessoa("H", "a"), pessoa("G1", "b")];
  assert.equal(partidaDaSala(sala("duelo"), ms, quem, "ALGUEM")!, null);
  assert.equal(partidaDaSala(sala("duelo", "SUMIU"), ms, quem, "G1"), null);
  assert.equal(partidaDaSala(sala("duelo"), [], quem, "H"), null);
});

test("partida: nome vazio cai em @usuário e depois em 'Jogador'", () => {
  const ms = [pessoa("H", "a"), pessoa("G1", "b"), pessoa("G2", "b")];
  const p = partidaDaSala(sala("arena2v2"), ms, quem, "H")!;
  assert.equal(p.names.H, "Hostão");
  assert.equal(p.names.G1, "@g1");
  assert.equal(p.names.G2, "Jogador");
  assert.equal(partidaDaSala(sala("arena2v2"), ms, {}, "H")!.names.G1, "Jogador");
});

test("partida: a ordem das vagas é a mesma para todos os navegadores (slot, depois entrada)", () => {
  const ms = [pessoa("H", "a"), pessoa("G2", "b", "armadura", 2), pessoa("G1", "b", "armadura", 1), bot("Sem slot", "b")];
  const a = partidaDaSala(sala("dominacao"), ms, quem, "H")!, b = partidaDaSala(sala("dominacao"), [...ms].reverse(), quem, "G1")!;
  assert.deepEqual(a.slots.map((s) => s.id), b.slots.map((s) => s.id));
  assert.deepEqual(a.slots.map((s) => s.id).slice(0, 2), ["G1", "G2"]);
});

test("partida: Caos vira todos contra todos ('solo') e Horda vira todos aliados", () => {
  const caos = partidaDaSala(sala("caos"), [pessoa("H", "ffa"), pessoa("G1", "ffa"), bot("B", "ffa")], quem, "H")!;
  assert.ok(caos.slots.every((s) => s.team === "solo"));
  const horda = partidaDaSala(sala("horda"), [pessoa("H", "coop"), pessoa("G1", "coop"), bot("B", "coop")], quem, "H")!;
  assert.ok(horda.slots.every((s) => s.team === "a"));
});

test("partida: três no mesmo time acima do limite do 2v2 não derruba a conversão", () => {
  const ms = [pessoa("H", "a"), pessoa("G1", "a"), pessoa("G2", "a"), bot("B", "a")];
  const p = partidaDaSala(sala("arena2v2"), ms, quem, "G2")!;
  assert.equal(p.slots.length, 3);
});
