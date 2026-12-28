import assert from "node:assert/strict";
import { test } from "node:test";
import { acharPersonagem, acharTitulo, lerVistos, verPersonagem, verTitulo, proximoTitulo } from "./consultas.ts";

test("acha por nome em português, inglês ou id", () => {
  assert.equal(acharTitulo("the avengers")?.id, "filme-6");
  assert.equal(acharTitulo("Os Vingadores")?.id, "filme-6");
  assert.equal(acharPersonagem("tony stark")?.id, "tony-stark");
  assert.deepEqual([...lerVistos(["filme-1", "Thor", "não existe"])].sort(), ["filme-1", "filme-4"]);
});

test("sem ter visto, não entrega spoiler nem participação surpresa", () => {
  const nada = { vistos: new Set<string>(), liberar: false };
  const p = verPersonagem(acharPersonagem("Homem de Ferro")!, nada);
  assert.ok(p.historiaPorTitulo.every((c) => c.texto.startsWith("[oculto")));
  const hulk = acharTitulo("filme-2")!;
  assert.ok(!verTitulo(hulk, nada).quemAparece.some((x) => x.nome === "Tony Stark"));
  assert.ok(verTitulo(hulk, { ...nada, vistos: new Set(["filme-2"]) }).quemAparece.some((x) => x.nome === "Tony Stark"));
});

test("o próximo pula o que já foi visto e avisa quando não chega progresso", () => {
  const sem = proximoTitulo({ vistos: new Set(), liberar: false });
  assert.equal(sem.proximo?.id, "serie-21");
  assert.ok("aviso" in sem.progresso);
  const com = proximoTitulo({ vistos: new Set(["serie-21"]), liberar: false });
  assert.equal(com.proximo?.id, "filme-5");
  assert.deepEqual(com.progresso.titulosVistos, ["Olhos de Wakanda"]);
});

test("a história por título não entrega participação surpresa", () => {
  const bucky = verPersonagem(acharPersonagem("bucky")!, { vistos: new Set(), liberar: false });
  assert.ok(bucky.historiaPorTitulo.every((c) => c.titulo !== "Pantera Negra"));
});
