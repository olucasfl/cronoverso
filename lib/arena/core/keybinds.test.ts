import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BINDINGS, STORAGE, actionsFor, codeLabel, isHeld, loadBindings, rebind, saveBindings, shortLabel } from "./keybinds.ts";

test("trocar a tecla de uma ação livre só muda essa ação", () => {
  const r = rebind(DEFAULT_BINDINGS, "Q", "KeyG");
  assert.equal(r.bindings.Q, "KeyG"); assert.equal(r.swapped, undefined);
  assert.equal(r.bindings.E, "KeyE");
});

test("tecla já usada: as duas ações trocam de lugar, nenhuma fica sem tecla", () => {
  const r = rebind(DEFAULT_BINDINGS, "Q", "KeyE");
  assert.equal(r.bindings.Q, "KeyE"); assert.equal(r.bindings.E, "KeyQ"); assert.equal(r.swapped, "E");
  assert.equal(new Set(Object.values(r.bindings)).size, 13);
});

test("botões do mouse também valem, inclusive trocar ataque e defesa", () => {
  const r = rebind(DEFAULT_BINDINGS, "lmb", "Mouse2");
  assert.equal(r.bindings.lmb, "Mouse2"); assert.equal(r.bindings.rmb, "Mouse0");
  assert.deepEqual(actionsFor(r.bindings, "Mouse0"), ["rmb"]);
  assert.equal(rebind(DEFAULT_BINDINGS, "V", "Mouse4").bindings.V, "Mouse4");
});

test("Esc, P, H e U são reservados", () => {
  for (const c of ["Escape", "KeyP", "KeyH", "KeyU"]) { const r = rebind(DEFAULT_BINDINGS, "V", c); assert.equal(r.rejected, "reservado"); assert.equal(r.bindings.V, "KeyV"); }
});

test("Shift esquerdo e direito são a mesma tecla", () => {
  assert.deepEqual(actionsFor(DEFAULT_BINDINGS, "ShiftRight"), ["SHIFT"]);
  assert.equal(isHeld(DEFAULT_BINDINGS, "SHIFT", new Set(["ShiftRight"])), true);
  assert.equal(isHeld(DEFAULT_BINDINGS, "SHIFT", new Set(["KeyQ"])), false);
  assert.equal(rebind(DEFAULT_BINDINGS, "V", "ShiftRight").swapped, "SHIFT");
});

test("salva e carrega; dados corrompidos ou repetidos voltam ao padrão", () => {
  const mem = new Map<string, string>();
  const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const b = rebind(DEFAULT_BINDINGS, "R", "KeyX").bindings;
  saveBindings(b, st);
  assert.equal(loadBindings(st).R, "KeyX");
  mem.set(STORAGE, "{nao e json");
  assert.deepEqual(loadBindings(st), DEFAULT_BINDINGS);
  mem.set(STORAGE, JSON.stringify({ ...DEFAULT_BINDINGS, Q: "KeyE" })); // duas ações na mesma tecla
  assert.deepEqual(loadBindings(st), DEFAULT_BINDINGS);
  assert.deepEqual(loadBindings(null), DEFAULT_BINDINGS);
});

test("nomes legíveis", () => {
  assert.equal(codeLabel("KeyW"), "W"); assert.equal(codeLabel("Space"), "Espaço"); assert.equal(codeLabel("Digit3"), "3");
  assert.equal(codeLabel("Mouse2"), "Botão direito"); assert.equal(shortLabel("Mouse0"), "LMB"); assert.equal(shortLabel("ShiftLeft"), "Shift");
});

test("controles salvos antes do golpe rápido ganham F sem perder o que foi remapeado", () => {
  const velho: Record<string, string> = { ...DEFAULT_BINDINGS }; delete velho.melee; velho.Q = "KeyF"; velho.E = "KeyQ";
  const mem = new Map<string, string>([[STORAGE, JSON.stringify(velho)]]);
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const b = loadBindings();
  assert.equal(b.Q, "KeyF"); assert.equal(b.E, "KeyQ");
  assert.notEqual(b.melee, "KeyF"); assert.equal(new Set(Object.values(b)).size, 13);
  delete (globalThis as { localStorage?: unknown }).localStorage;
});
