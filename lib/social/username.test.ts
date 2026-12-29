import test from "node:test";
import assert from "node:assert/strict";
import { lerErroDoBanco, normalizar, proximaTroca, validar } from "./username.ts";

test("normaliza: tira espaços e @, e põe em minúsculas", () => {
  assert.equal(normalizar("  @Lucas_99 "), "lucas_99");
});

test("valida formato: 3 a 20, só a-z 0-9 _", () => {
  assert.equal(validar("ab"), "curto");
  assert.equal(validar("a".repeat(21)), "longo");
  assert.equal(validar("lu cas"), "caracteres");
  assert.equal(validar("lucás"), "caracteres");
  assert.equal(validar("lucas-x"), "caracteres");
  assert.equal(validar("lucas_99"), null);
  assert.equal(validar("@Lucas_99"), null);
  assert.equal(validar("a".repeat(20)), null);
  assert.equal(validar("abc"), null);
});

test("nomes reservados não passam, mesmo com maiúsculas", () => {
  assert.equal(validar("admin"), "reservado");
  assert.equal(validar("@Cronoverso"), "reservado");
});

test("troca de @: 1 vez a cada 30 dias", () => {
  const agora = new Date("2026-12-30T12:00:00Z");
  assert.equal(proximaTroca(null, agora), null);
  assert.equal(proximaTroca("2026-11-01T12:00:00Z", agora), null);
  const fim = proximaTroca("2026-12-20T12:00:00Z", agora)!;
  assert.equal(fim.toISOString(), "2027-01-19T12:00:00.000Z");
});

test("traduz os erros de set_username", () => {
  assert.equal(lerErroDoBanco("username_taken").tipo, "ocupado");
  assert.equal(lerErroDoBanco("reserved_username").tipo, "reservado");
  assert.equal(lerErroDoBanco("invalid_username").tipo, "invalido");
  const t = lerErroDoBanco("cooldown:2027-01-19T12:00:00+00");
  assert.equal(t.tipo, "troca");
  assert.equal(t.ate?.toISOString(), "2027-01-19T12:00:00.000Z");
  assert.equal(lerErroDoBanco("falha qualquer").tipo, "rede");
});
