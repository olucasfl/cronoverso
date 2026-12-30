import test from "node:test";
import assert from "node:assert/strict";
import { Gravador, enquadramento, quadroEm, resumoDaMorte, type Corpo } from "./replay.ts";

const corpo = (id: string, x: number, z = 0, hp = 100, alive = true): Corpo => ({ id, hero: "armadura", team: id === "eu" ? "a" : "b", x, z, hp, maxHp: 100, alive });

test("replay: guarda só a janela pedida e um quadro por passo", () => {
  const g = new Gravador(3, 0.1);
  for (let i = 0; i <= 600; i++) g.amostrar(i / 60, [corpo("eu", i / 60)]); // 10 s a 60 Hz
  const r = g.congelar("eu", {})!;
  assert.ok(r.ate - r.de <= 3.15 && r.ate - r.de >= 2.8, `janela ${r.ate - r.de}`);
  assert.ok(r.quadros.length >= 28 && r.quadros.length <= 33, `quadros ${r.quadros.length}`);
});

test("replay: sem dados suficientes, não há repetição; relógio que volta zera a gravação", () => {
  const g = new Gravador();
  assert.equal(g.congelar("eu", {}), null);
  g.amostrar(5, [corpo("eu", 0)]); g.amostrar(5.2, [corpo("eu", 1)]);
  assert.ok(g.congelar("eu", {}));
  g.amostrar(0.1, [corpo("eu", 0)]); // nova partida
  assert.equal(g.congelar("eu", {}), null);
});

test("replay: congelar copia os dados (continuar gravando não altera a repetição)", () => {
  const g = new Gravador();
  g.amostrar(1, [corpo("eu", 0)]); g.amostrar(1.2, [corpo("eu", 1)]);
  const r = g.congelar("eu", { eu: "Você" })!;
  g.amostrar(1.4, [corpo("eu", 99)], [{ t: 1.4, de: "x", dano: 5 }]);
  assert.equal(r.quadros.length, 2); assert.equal(r.golpes.length, 0); assert.equal(r.quadros[1].corpos[0].x, 1);
});

test("replay: quadroEm interpola posição e vida, prende nas pontas e tolera quem some", () => {
  const g = new Gravador(10, 1);
  g.amostrar(0, [corpo("eu", 0, 0, 100), corpo("b", 10)]);
  g.amostrar(1, [corpo("eu", 10, 4, 50, false)]); // "b" sumiu do segundo quadro
  const r = g.congelar("eu", {})!;
  const meio = quadroEm(r, 0.5);
  const eu = meio.corpos.find((c) => c.id === "eu")!;
  assert.ok(Math.abs(eu.x - 5) < 1e-9 && Math.abs(eu.z - 2) < 1e-9 && Math.abs(eu.hp - 75) < 1e-9);
  assert.equal(meio.corpos.find((c) => c.id === "b")!.x, 10);
  assert.equal(quadroEm(r, -5).t, 0); assert.equal(quadroEm(r, 99).t, 1);
  for (const c of quadroEm(r, 0.3).corpos) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.z));
});

test("replay: o enquadramento ignora inimigos longe e respeita o tamanho mínimo", () => {
  const g = new Gravador();
  g.amostrar(0, [corpo("eu", 0), corpo("perto", 6), corpo("longe", 120)]);
  g.amostrar(0.2, [corpo("eu", 1), corpo("perto", 6), corpo("longe", 120)]);
  const e = enquadramento(g.congelar("eu", {})!);
  assert.ok(e.metade < 20, `metade ${e.metade}`);
  assert.ok(e.metade >= 12);
  const vazio = enquadramento({ de: 0, ate: 0, quadros: [], golpes: [], meuId: "eu", nomes: {}, matador: null });
  assert.deepEqual(vazio, { cx: 0, cz: 0, metade: 12 });
});

test("replay: o resumo conta só a luta final, aponta o principal atacante e fala em português claro", () => {
  const g = new Gravador(20, 0.1);
  g.amostrar(1, [corpo("eu", 0)]);
  g.amostrar(6, [corpo("eu", 0)], [{ t: 1, de: "velho", dano: 30 }, { t: 3.5, de: "a", dano: 20 }, { t: 4, de: "a", dano: 25 }, { t: 4.5, de: "b", dano: 15 }, { t: 5.2, de: "a", dano: 40 }]);
  g.amostrar(6.2, [corpo("eu", 0, 0, 0, false)]);
  const r = g.congelar("eu", { a: "Rival", b: "Aliado inimigo", velho: "Antigo" }, "a")!;
  const s = resumoDaMorte(r);
  assert.equal(s.golpes, 4, "o golpe de 2,5 s antes não entra");
  assert.equal(s.danoTotal, 100);
  assert.equal(s.principal?.id, "a"); assert.equal(s.principal?.pct, 85);
  assert.equal(s.atacantes, 2);
  assert.ok(s.texto.includes("100 de dano") && s.texto.includes("Rival") && s.texto.includes("2 atacando"), s.texto);
  assert.ok(s.segundos >= 2.5 && s.segundos <= 2.8, `segundos ${s.segundos}`);
});

test("replay: sem golpes registrados ou com origem desconhecida o texto continua honesto", () => {
  const g = new Gravador();
  g.amostrar(1, [corpo("eu", 0)]); g.amostrar(1.2, [corpo("eu", 0)], [{ t: 1.1, de: null, dano: 40 }]);
  const r = g.congelar("eu", {})!;
  const s = resumoDaMorte(r);
  assert.equal(s.principal, null); assert.equal(s.danoTotal, 40);
  assert.ok(!s.texto.includes("undefined") && !s.texto.includes("null"));
  assert.ok(resumoDaMorte({ ...r, golpes: [] }).texto.includes("Sem registro"));
});
