import assert from "node:assert/strict";
import { test } from "node:test";
import { AIM_RAY, convergedAim, rayDistance, type RayWorld } from "./aimRay.ts";

const open: RayWorld = { rayEnd: (_a, b) => ({ end: b, blocked: false }), combatants: [] };
const wall = (z: number): RayWorld => ({ rayEnd: (a, b) => (b.z < z && a.z > z ? { end: { x: a.x, y: a.y, z }, blocked: true } : { end: b, blocked: false }), combatants: [] });
const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => a.x * b.x + a.y * b.y + a.z * b.z;

// câmera 3 m atrás e 0,9 m à direita da cabeça, olhando para -Z
const eye = { x: 0, y: 1.5, z: 0 }, cam = { x: 0.9, y: 1.7, z: 3 }, dir = { x: 0, y: 0, z: -1 };

test("sem nada no caminho a mira fica quase paralela (alvo a 60 m)", () => {
  const r = convergedAim(open, cam, dir, eye, "eu");
  assert.ok(r.dir.z < -0.99 && r.dir.x > 0, "sai levemente para a direita, rumo ao raio da câmera");
  assert.equal(r.t, AIM_RAY.max);
});

test("com parede a 20 m o tiro converge para o ponto que a mira cobre", () => {
  const w = wall(-17); // a 20 m da câmera
  const r = convergedAim(w, cam, dir, eye, "eu");
  // o tiro, seguido da cabeça até a parede, tem que acertar o x do raio da câmera (0,9)
  const t = (-17 - eye.z) / r.dir.z; const x = eye.x + r.dir.x * t;
  assert.ok(Math.abs(x - 0.9) < 0.01, `acertaria x=${x}`);
});

test("um inimigo no meio do caminho vira o ponto de mira (não a parede lá atrás)", () => {
  const w: RayWorld = { ...wall(-40), combatants: [{ id: "b", alive: true, pos: { x: 0.9, y: 0, z: -10 }, radius: 0.42, height: 1.8 }] };
  const r = convergedAim(w, cam, dir, eye, "eu");
  const t = (-10 - eye.z) / r.dir.z; const x = eye.x + r.dir.x * t;
  assert.ok(Math.abs(x - 0.9) < 0.05, `no inimigo a 10 m o tiro passa em x=${x}`);
  assert.ok(rayDistance(w, cam, dir, "b") > 30, "ignorar o próprio corpo: o raio passa direto");
});

test("alvo muito perto da cabeça não entorta a mira; morto não conta", () => {
  const w = wall(-0.5);
  const r = convergedAim(w, cam, dir, eye, "eu");
  assert.ok(Math.abs(dot(r.dir, dir) - 1) < 1e-9, "usa a direção da câmera");
  const morto: RayWorld = { ...open, combatants: [{ id: "b", alive: false, pos: { x: 0.9, y: 0, z: -5 }, radius: 0.42, height: 1.8 }] };
  assert.equal(rayDistance(morto, cam, dir, "eu"), AIM_RAY.max);
});

test("a distância suavizada manda no ponto de convergência", () => {
  const w = wall(-17);
  const a = convergedAim(w, cam, dir, eye, "eu", 20), b = convergedAim(w, cam, dir, eye, "eu", 40);
  assert.ok(a.dir.x > b.dir.x, "alvo mais perto inclina mais para dentro");
});
