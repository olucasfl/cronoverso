import test from "node:test";
import assert from "node:assert/strict";
import { manterTelaLigada, type Sentinela } from "./telaLigada.ts";

const tick = () => new Promise((r) => setTimeout(r, 0));
function mundo(visivel = true) {
  const log = { pedidos: 0, soltos: 0 }; const ouvintes = new Set<() => void>();
  const sentinelas: (Sentinela & { cai(): void })[] = [];
  const doc = { visibilityState: visivel ? "visible" : "hidden", addEventListener: (_: "visibilitychange", f: () => void) => ouvintes.add(f), removeEventListener: (_: "visibilitychange", f: () => void) => ouvintes.delete(f) };
  const nav = { wakeLock: { request: async () => { log.pedidos++; let cb: () => void = () => undefined; const s = { release: async () => { log.soltos++; }, addEventListener: (_: "release", f: () => void) => { cb = f; }, cai: () => cb() }; sentinelas.push(s); return s; } } };
  return { log, doc, nav, sentinelas, mudar(v: string) { doc.visibilityState = v; for (const f of [...ouvintes]) f(); }, ouvintes };
}

test("tela ligada: pede ao começar, pede de novo ao voltar à aba e solta ao sair", async () => {
  const m = mundo(); const off = manterTelaLigada(m.nav, m.doc);
  await tick(); assert.equal(m.log.pedidos, 1);
  m.sentinelas[0].cai(); m.mudar("hidden"); await tick(); assert.equal(m.log.pedidos, 1, "aba escondida não pede");
  m.mudar("visible"); await tick(); assert.equal(m.log.pedidos, 2);
  off(); await tick(); assert.equal(m.log.soltos, 1);
  assert.equal(m.ouvintes.size, 0);
});

test("tela ligada: não empilha pedidos quando a trava ainda vale", async () => {
  const m = mundo(); const off = manterTelaLigada(m.nav, m.doc);
  await tick(); m.mudar("visible"); m.mudar("visible"); await tick();
  assert.equal(m.log.pedidos, 1); off();
});

test("tela ligada: sem suporte ou com erro, o jogo segue normal", async () => {
  assert.doesNotThrow(() => manterTelaLigada(undefined, undefined)());
  assert.doesNotThrow(() => manterTelaLigada({}, mundo().doc)());
  const m = mundo(); const nav = { wakeLock: { request: async () => { throw new Error("NotAllowedError"); } } };
  const off = manterTelaLigada(nav, m.doc); await tick(); assert.doesNotThrow(off);
});

test("tela ligada: sair antes do pedido terminar solta a trava que chegou depois", async () => {
  const m = mundo(); const off = manterTelaLigada(m.nav, m.doc); off(); await tick(); await tick();
  assert.equal(m.log.pedidos, 1); assert.equal(m.log.soltos, 1);
});
