import test from "node:test";
import assert from "node:assert/strict";
import { Director, type Anchor } from "./director.ts";

const anchor: Anchor = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, height: 1.8 };
const resolve = () => anchor;

test("sem tomada a câmera do jogo não é tocada", () => {
  const d = new Director();
  assert.equal(d.active, false);
  assert.equal(d.frame(0.033, resolve), null);
});

test("orbit a 0 grau fica atrás do alvo e mira o peito", () => {
  const d = new Director();
  d.setShot({ type: "orbit", target: "player", duration: 2, radius: 5, height: 2, angle: 0 });
  const f = d.frame(0.1, resolve)!;
  assert.ok(Math.abs(f.pos.z - 5) < 1e-6 && Math.abs(f.pos.x) < 1e-6 && f.pos.y === 2);
  assert.equal(f.look.y, 1.3);
});

test("dolly zoom mantém o tamanho do alvo: tan(fov/2) * distância é constante", () => {
  const d = new Director();
  d.setShot({ type: "dolly", target: "player", duration: 1, radius: [8, 4], fov: 40 });
  const a = d.frame(0.001, resolve)!, b = d.frame(0.999, resolve)!;
  const w = (fr: typeof a) => Math.tan((fr.fov * Math.PI) / 360) * Math.hypot(fr.pos.x, fr.pos.z);
  assert.ok(Math.abs(w(a) - w(b)) < 0.02);
  assert.ok(b.fov > a.fov);
});

test("a fila encadeia tomadas e câmera lenta vale só pelo tempo pedido", () => {
  const d = new Director();
  d.queue({ type: "static", from: { x: 1, y: 1, z: 1 }, lookTo: { x: 0, y: 0, z: 0 }, duration: 0.1 }, { type: "static", from: { x: 2, y: 2, z: 2 }, lookTo: { x: 0, y: 0, z: 0 }, duration: 1 });
  assert.equal(d.frame(0.05, resolve)!.pos.x, 1);
  assert.equal(d.frame(0.1, resolve)!.pos.x, 2);
  d.slow(0.5, 0.05);
  assert.equal(d.tick(0.033), 0.5);
  assert.equal(d.tick(0.033), 0.5);
  assert.equal(d.tick(0.033), 1);
});
