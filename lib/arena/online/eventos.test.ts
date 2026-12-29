import test from "node:test";
import assert from "node:assert/strict";
import { avisosDaSala, limparTexto, podeEnviar } from "./eventos.ts";
import type { Membro, Sala } from "./tipos.ts";

const sala: Sala = { id: "r", code: "ABCDEF", host: "u1", mode: "arena2v2", map: null, difficulty: "medio", status: "lobby" };
const m = (id: string, over: Partial<Membro> = {}): Membro => ({ id, room_id: "r", user_id: id, bot_name: null, hero: "armadura", team: "a", slot: 0, ready: false, joined_at: "", ...over });
const nome = (x: Membro) => `@${x.user_id ?? x.bot_name}`;
const textos = (a: ReturnType<typeof avisosDaSala>) => a.map((x) => x.texto);

test("avisos: entrar, sair e trocar de time", () => {
  const antes = { sala, membros: [m("u1"), m("u2", { slot: 1 })] };
  const depois = { sala, membros: [m("u1"), m("u2", { team: "b", slot: 1 }), m("u3", { slot: 2 })] };
  assert.deepEqual(textos(avisosDaSala(antes, depois, nome)), ["@u2 entrou em o Time Vermelho", "@u3 entrou na sala"]);
});

test("avisos: espectador, saída, modo e todos prontos", () => {
  const antes = { sala, membros: [m("u1", { ready: true }), m("u2", { slot: 1 })] };
  const depois = { sala: { ...sala, mode: "caos" as const }, membros: [m("u1", { ready: true }), m("u2", { slot: null, team: "spec" })] };
  const t = textos(avisosDaSala(antes, depois, nome));
  assert.ok(t.includes("@u2 foi para Espectador"));
  assert.ok(t.some((x) => x.startsWith("O Host mudou o modo para Caos")));
  const prontos = textos(avisosDaSala({ sala, membros: [m("u1", { ready: true }), m("u2", { slot: 1 })] }, { sala, membros: [m("u1", { ready: true }), m("u2", { slot: 1, ready: true })] }, nome));
  assert.deepEqual(prontos, ["Todos os jogadores estão PRONTOS!"]);
  assert.deepEqual(textos(avisosDaSala(depois, { sala: depois.sala, membros: [depois.membros[0]] }, nome)), ["@u2 saiu da sala"]);
});

test("sem retrato anterior não há aviso (primeira carga)", () => {
  assert.deepEqual(avisosDaSala(null, { sala, membros: [m("u1")] }, nome), []);
});

test("anti-spam: no máximo 5 em 6 s e intervalo mínimo", () => {
  assert.equal(podeEnviar([], 1000), true);
  assert.equal(podeEnviar([900], 1000), false);
  assert.equal(podeEnviar([0, 1000, 2000, 3000, 4000], 5000), false);
  assert.equal(podeEnviar([0, 1000, 2000, 3000, 4000], 6500), true);
});

test("limparTexto remove espaços e corta em 200", () => {
  assert.equal(limparTexto("  oi    você \n"), "oi você");
  assert.equal(limparTexto("a".repeat(500)).length, 200);
});
