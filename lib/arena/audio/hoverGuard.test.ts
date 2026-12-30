import test from "node:test";
import assert from "node:assert/strict";
import { criarHoverGuard } from "./hoverGuard.ts";

// árvore: botao A contém filhos a1, a2; botão B contém b1
const pai: Record<string, string | null> = { a1: "A", a2: "A", b1: "B", A: null, B: null };
const contem = (p: string, n: string) => { let c: string | null | undefined = n; while (c) { if (c === p) return true; c = pai[c]; } return false; };

function setup() { let t = 0; const g = criarHoverGuard<string>(contem, () => t); return { g, tick: (ms: number) => { t += ms; } }; }

test("entrar no botão toca uma vez; mexer entre os filhos não repete", () => {
  const { g, tick } = setup();
  assert.equal(g.over("A", null), true);
  // o cursor passa do ícone para o texto: pointerout(a1) + pointerover(a2), ambos com relatedTarget dentro do botão
  for (let i = 0; i < 20; i++) { tick(16); g.out("A", "a2"); assert.equal(g.over("A", "a1"), false); g.out("A", "a1"); assert.equal(g.over("A", "a2"), false); }
});

test("sair de verdade e voltar toca de novo (depois do intervalo mínimo)", () => {
  const { g, tick } = setup();
  assert.equal(g.over("A", null), true);
  g.out("A", null); tick(300);
  assert.equal(g.over("A", null), true);
});

test("varrer vários botões em sequência rápida não vira metralhadora", () => {
  const { g, tick } = setup();
  assert.equal(g.over("A", null), true);
  g.out("A", null); tick(30);
  assert.equal(g.over("B", null), false, "menos de 120 ms depois");
  g.out("B", null); tick(200);
  assert.equal(g.over("A", null), true);
});

test("toque não gera som de hover", () => {
  const { g } = setup();
  assert.equal(g.over("A", null, "touch"), false);
});
