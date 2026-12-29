import test from "node:test";
import assert from "node:assert/strict";
import { SimWorld, makeCombatant } from "./world.ts";
import { emptyInput } from "./kit.ts";
import { v } from "./math.ts";
import { groundAt, lineClear, solidAt, type Terrain } from "./terrain.ts";

const T = (): Terrain => ({
  boxes: [
    { x: 0, z: -10, hx: 6, hz: 6, y0: 0, top: 1.35 },          // murete
    { x: 20, z: 0, hx: 4, hz: 10, y0: 2.8, top: 3.2 },         // laje elevada (dá para passar por baixo)
  ],
  ramps: [{ x: 20, z: 15, hx: 3, hz: 5, axis: "z", dir: -1, top: 3.2 }], // sobe em direção a -z até a laje
  pads: [{ x: -15, z: 0, r: 1.5, vy: 14, vx: 0, vz: -5 }],
});

const mk = (t = T()) => {
  const w = new SimWorld(1); w.terrain = t;
  const me = w.add(makeCombatant("me", "armadura", "a", 250, v(0, 0, 0), "bot"));
  return { w, me };
};
const walk = (w: SimWorld, x: number, z: number, n: number) => { for (let i = 0; i < n; i++) { w.setInput("me", { ...emptyInput(), move: { x, z } }); w.step(); } };

test("terreno: altura do chão em muretas, lajes e rampas", () => {
  const t = T();
  assert.equal(groundAt(t, 0, -10, 0), 0, "murete alto demais para subir andando");
  assert.equal(groundAt(t, 0, -10, 1), 1.35, "mas de cima do salto, pisa nele");
  assert.equal(groundAt(t, 20, 0, 0), 0, "embaixo da laje é chão");
  assert.equal(groundAt(t, 20, 0, 3.2), 3.2, "em cima da laje");
  assert.equal(groundAt(t, 20, 15, 0), 0, "meio da rampa é alto demais para quem vem do lado");
  assert.ok(Math.abs(groundAt(t, 20, 15, 1.6) - 1.6) < 1e-9, "meio da rampa");
  assert.equal(solidAt(t, 0, 0.5, -10), true);
  assert.equal(solidAt(t, 0, 2, -10), false);
  assert.equal(solidAt(t, 20, 1, 0), false, "projétil passa sob a laje");
});

test("terreno: murete bloqueia o movimento e a linha de visão", () => {
  const { w, me } = mk();
  me.pos = v(0, 0, -2);
  walk(w, 0, -1, 60);
  assert.ok(me.pos.z > -4 + 0.4, `parou no murete: ${me.pos.z}`);
  assert.equal(lineClear(T(), 0, 1, 0, 0, 1, -20), false);
  assert.equal(lineClear(T(), 0, 2, 0, 0, 2, -20), true);
});

test("terreno: sobe a rampa andando e chega à laje; passa por baixo dela", () => {
  const { w, me } = mk();
  me.pos = v(20, 0, 22);
  walk(w, 0, -1, 240);
  assert.ok(Math.abs(me.pos.y - 3.2) < 1e-6, `y ${me.pos.y}`);
  assert.ok(me.grounded);
  const b = mk(); b.me.pos = v(20, 0, 8);
  walk(b.w, 0, -1, 90);
  assert.equal(b.me.pos.y, 0, "passou por baixo");
  assert.ok(b.me.pos.z < 0);
});

test("terreno: laterais da rampa e laje alta bloqueiam quem está no chão", () => {
  const { w, me } = mk();
  me.pos = v(14, 0, 15);
  walk(w, 1, 0, 60);
  assert.ok(me.pos.x < 17 - 0.4 + 1e-6 && me.pos.y === 0, `lado da rampa: x ${me.pos.x}`);
});

test("terreno: jump-pad lança o herói", () => {
  const { w, me } = mk();
  me.pos = v(-15, 0, 0);
  w.step(); w.step();
  assert.ok(me.vel.y > 5 || me.pos.y > 0.2, "subiu");
  for (let i = 0; i < 20; i++) w.step();
  assert.ok(me.pos.z < -1, `foi para a frente: ${me.pos.z}`);
});

test("terreno: projétil morre ao bater na parede", () => {
  const { w, me } = mk();
  let expired = false;
  w.spawnProjectile({ owner: me, tag: "t", pos: v(0, 1, -1), vel: v(0, 0, -30), radius: 0.1, life: 2, gravity: 0, onExpire: () => { expired = true; } });
  for (let i = 0; i < 20; i++) w.step();
  assert.equal(expired, true);
  assert.ok(w.projectiles.length === 0);
});
