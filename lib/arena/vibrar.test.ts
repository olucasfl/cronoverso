import test from "node:test";
import assert from "node:assert/strict";
import { criarVibrador } from "./vibrar.ts";

const falso = () => { const calls: (number | number[])[] = []; return { calls, nav: { vibrate: (p: number | number[]) => { calls.push(p); return true; } } }; };

test("vibrar: cada tipo tem um padrão e o botão responde na hora", () => {
  const f = falso();
  const v = criarVibrador(f.nav, () => 1000);
  assert.equal(v.vibrar("acerto"), true); assert.equal(v.vibrar("botao"), true); assert.equal(v.vibrar("botao"), true);
  assert.deepEqual(f.calls, [12, 8, 8]);
});

test("vibrar: rajada de acertos não vira zumbido contínuo", () => {
  const f = falso(); let t = 0;
  const v = criarVibrador(f.nav, () => t);
  for (t = 0; t < 400; t += 16) v.vibrar("acerto");
  assert.ok(f.calls.length >= 4 && f.calls.length <= 5, `vibrou ${f.calls.length} vezes`);
});

test("vibrar: desligado, sem suporte ou com erro do aparelho, nunca lança", () => {
  const f = falso(); const v = criarVibrador(f.nav);
  v.ligar(false);
  assert.equal(v.vibrar("dano"), false);
  assert.deepEqual(f.calls, [0], "desligar cancela a vibração em andamento");
  assert.equal(criarVibrador(undefined).vibrar("abate"), false);
  assert.equal(criarVibrador({}).vibrar("abate"), false);
  assert.equal(criarVibrador({ vibrate: () => { throw new Error("bloqueado"); } }).vibrar("dano"), false);
  assert.equal(criarVibrador({ vibrate: () => false }).vibrar("dano"), false);
});
