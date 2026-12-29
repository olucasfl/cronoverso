import assert from "node:assert/strict";
import { test } from "node:test";
import { KITS } from "../../kits.ts";
import { HEROES } from "../../heroes/index.ts";
import { emptyInput, type Input } from "../../core/kit.ts";
import { SimWorld, makeCombatant } from "../../core/world.ts";
import { ClientSession, HostSession, TICK, type Authority } from "./session.ts";
import { SimNet } from "./simlink.ts";
import { SnapshotBuffer } from "./interp.ts";

/** Partida mínima com dois humanos num SimWorld puro: a mesma física e os mesmos kits do jogo. */
function setup(opts: { oneWay: number; jitter?: number; loss?: number; seed?: number }) {
  const world = new SimWorld(5);
  const a = world.add(makeCombatant("a", "armadura", "a", HEROES.armadura.hp, { x: -4, y: 0, z: 10 }, "player"), KITS.armadura);
  const b = world.add(makeCombatant("b", "tecelao", "b", HEROES.tecelao.hp, { x: 4, y: 0, z: 10 }, "player"), KITS.tecelao);
  const auth: Authority = {
    tick(inputs) { for (const [id, inp] of inputs) world.setInput(id, inp); world.step(); },
    time: () => world.time, bodies: () => world.combatants, kitState: (id) => JSON.parse(JSON.stringify(world.combatants.find((c) => c.id === id)?.kit ?? {})) as Record<string, unknown>,
  };
  const net = new SimNet(opts);
  const host = new HostSession(auth, net.endpoint("host"));
  host.addClient("a"); host.addClient("b");
  const spec = { obstacles: world.obstacles, terrain: world.terrain, arenaRadius: world.arenaRadius, seed: 5 };
  const ca = new ClientSession("a", "armadura", "a", KITS.armadura, spec, net.endpoint("a"), "host", true);
  const cb = new ClientSession("b", "tecelao", "b", KITS.tecelao, spec, net.endpoint("b"), "host", true);
  for (const c of [ca, cb]) c.setClock(() => net.now);
  ca.me.pos = { ...a.pos }; cb.me.pos = { ...b.pos };
  const run = (secs: number, inputA: (i: number) => Input, inputB: (i: number) => Input = () => emptyInput(), each?: (i: number) => void) => {
    const n = Math.round(secs / TICK);
    for (let i = 0; i < n; i++) {
      net.advance(TICK);
      ca.step(inputA(i)); cb.step(inputB(i));
      host.tick();
      ca.decay(TICK); cb.decay(TICK);
      each?.(i);
    }
  };
  return { world, a, b, ca, cb, net, run };
}
const walk = (x: number, z: number): Input => ({ ...emptyInput(), move: { x, z } });

test("previsão: o corpo reage no primeiro passo, sem esperar o ping", () => {
  const s = setup({ oneWay: 0.07 });
  const z0 = s.ca.me.pos.z;
  s.run(TICK, () => walk(0, -1));
  assert.ok(s.ca.me.pos.z < z0, "o cliente andou no mesmo quadro");
  assert.equal(s.a.pos.z, 10, "o servidor ainda não viu o comando (ida de 70 ms)");
});

test("140 ms de ping, sem perda: previsão bate com o servidor (correção mínima)", () => {
  const s = setup({ oneWay: 0.07, jitter: 0.01 });
  s.run(4, (i) => (i < 120 ? walk(0, -1) : i < 180 ? walk(1, 0) : walk(-0.5, 0.5)));
  assert.ok(s.ca.snapsApplied > 40);
  assert.ok(s.ca.maxCorrection < 0.01, `maior correção ${s.ca.maxCorrection}`);
  s.run(1, () => emptyInput());
  assert.ok(Math.hypot(s.ca.me.pos.x - s.a.pos.x, s.ca.me.pos.z - s.a.pos.z) < 0.01, "depois de parar, os dois lados concordam");
});

test("140 ms de ping e 8% de perda nos dois sentidos: converge e a correção fica abaixo de 15 cm", () => {
  const s = setup({ oneWay: 0.07, jitter: 0.02, loss: 0.08, seed: 3 });
  s.run(8, (i) => walk(Math.sin(i / 40), -Math.cos(i / 55)));
  assert.ok(s.net.dropped > 60, "houve perda de verdade");
  assert.ok(s.ca.maxCorrection < 0.15, `maior correção ${s.ca.maxCorrection}`);
  s.run(1.5, () => emptyInput());
  assert.ok(Math.hypot(s.ca.me.pos.x - s.a.pos.x, s.ca.me.pos.z - s.a.pos.z) < 0.02, "terminam no mesmo lugar apesar da perda");
});

test("empurrão do servidor: o cliente aceita a correção e converge em ~1 s", () => {
  const s = setup({ oneWay: 0.07 });
  s.run(0.5, () => emptyInput());
  s.a.vel.x += 18; // dano com knockback aplicado só no servidor
  s.run(0.3, () => emptyInput());
  assert.ok(s.ca.maxCorrection > 0.3, "o cliente percebeu a diferença");
  s.run(1, () => emptyInput());
  assert.ok(Math.hypot(s.ca.me.pos.x - s.a.pos.x, s.ca.me.pos.z - s.a.pos.z) < 0.02);
});

test("outros jogadores: interpolação ~100 ms atrás, suave mesmo com perda e jitter", () => {
  const s = setup({ oneWay: 0.07, jitter: 0.03, loss: 0.05, seed: 11 });
  let prev: { x: number; z: number } | null = null, maxStep = 0, maxErr = 0, samples = 0;
  const hist: { t: number; x: number; z: number }[] = [];
  s.run(6, () => emptyInput(), (i) => walk(Math.sin(i / 50), -Math.cos(i / 70)), (i) => {
    hist.push({ t: s.world.time, x: s.b.pos.x, z: s.b.pos.z });
    if (i < 90) return;
    const body = s.ca.buffer.sample("b", s.net.now);
    if (!body) return;
    if (prev) { const st = Math.hypot(body.x - prev.x, body.z - prev.z); maxStep = Math.max(maxStep, st / Math.max(0.05, Math.hypot(body.vx, body.vz) * TICK)); }
    prev = { x: body.x, z: body.z };
    // posição real do servidor no instante que estamos desenhando
    const tt = s.ca.buffer.serverNow(s.net.now) - 0.1;
    const h = hist.find((e) => e.t >= tt);
    if (h) { maxErr = Math.max(maxErr, Math.hypot(h.x - body.x, h.z - body.z)); samples++; }
  });
  assert.ok(samples > 200);
  assert.ok(maxStep < 1.6, `maior passo / passo esperado pela velocidade: ${maxStep}`); // 1 = andou exatamente o que a velocidade manda
  assert.ok(maxErr < 0.4, `erro máximo contra o servidor ${maxErr}`);
});

test("snapshot atrasado ou repetido é descartado", () => {
  const b = new SnapshotBuffer();
  const mk = (time: number) => ({ t: "snap" as const, tick: 0, time, act: true, ack: {}, bodies: [] });
  assert.equal(b.push(mk(1), 0), true);
  assert.equal(b.push(mk(0.9), 0.1), false);
  assert.equal(b.push(mk(1), 0.1), false);
  assert.equal(b.push(mk(1.05), 0.2), true);
});

test("tráfego: um snapshot de 4 corpos cabe folgado no DataChannel (20/s)", () => {
  const s = setup({ oneWay: 0.01 });
  let max = 0;
  const orig = s.net.deliver.bind(s.net);
  s.net.deliver = (from, to, msg) => { max = Math.max(max, JSON.stringify(msg).length); orig(from, to, msg); };
  s.run(1, () => walk(0, -1));
  assert.ok(max < 3500, `maior pacote ${max} bytes`);
});

test("habilidades de movimento com estado no kit (voo, dash) são previstas sem desvio grande", () => {
  for (const key of ["SHIFT", "Q", "E"] as const) {
    const s = setup({ oneWay: 0.07, jitter: 0.015, loss: 0.04, seed: 21 });
    s.run(4, (i) => ({ ...emptyInput(), move: { x: 0, z: -1 }, jump: i % 90 < 5, jumpPressed: i % 90 === 0, pressed: i % 120 === 30 ? { [key]: true } : {}, held: i % 120 >= 30 && i % 120 < 60 ? { [key]: true } : {} }));
    assert.ok(s.ca.maxCorrection < 0.6, `${key}: maior correção ${s.ca.maxCorrection}`);
    s.run(2, () => emptyInput());
    assert.ok(Math.hypot(s.ca.me.pos.x - s.a.pos.x, s.ca.me.pos.z - s.a.pos.z) < 0.05, `${key}: terminou fora do lugar`);
  }
});

test("Match online: humano remoto anda pelos comandos da rede, os bots jogam e o servidor segue as regras", async () => {
  const { Match } = await import("../../core/match.ts");
  const { matchAuthority } = await import("./matchAuthority.ts");
  const m = new Match({ mode: "arena2v2", hero: "armadura", difficulty: "medio", seed: 3, hostId: "host-user", online: [
    { id: "u2", name: "Luana", hero: "tecelao", team: "a", human: true },
    { id: "bot-x", name: "Bot 1", hero: "bastiao", team: "b", human: false },
    { id: "bot-y", name: "Bot 2", hero: "estrondo", team: "b", human: false },
  ] });
  assert.equal(m.player.id, "host-user");
  assert.deepEqual(m.world.combatants.map((c) => c.ctrl).sort(), ["bot", "bot", "player", "remote"]);
  const net = new SimNet({ oneWay: 0.07, jitter: 0.01, loss: 0.03, seed: 9 });
  const host = new HostSession(matchAuthority(m), net.endpoint("host"));
  host.addClient("u2");
  const spec = { obstacles: m.world.obstacles, terrain: m.world.terrain, arenaRadius: m.world.arenaRadius };
  const cl = new ClientSession("u2", "tecelao", "a", KITS.tecelao, spec, net.endpoint("u2"));
  cl.setClock(() => net.now);
  const remote = m.world.combatants.find((c) => c.id === "u2")!;
  cl.me.pos = { ...remote.pos };
  const start = { ...remote.pos };
  let big = 0, frames = 0;
  for (let i = 0; i < 60 * 12; i++) {
    net.advance(TICK);
    cl.step({ ...emptyInput(), move: { x: 0, z: -1 } });
    host.tick();
    frames++; if (cl.lastCorrection > 0.5) big++;
  }
  assert.equal(m.phase === "countdown", false, "a contagem inicial terminou");
  assert.ok(Math.hypot(remote.pos.x - start.x, remote.pos.z - start.z) > 3, "o remoto andou no servidor");
  // esbarrar em bots em movimento é a única coisa que o cliente não prevê exatamente: raro e transitório
  assert.ok(big / frames < 0.05, `quadros com correção > 0,5 m: ${big}/${frames}`);
  for (let i = 0; i < 120; i++) { net.advance(TICK); cl.step(emptyInput()); host.tick(); }
  assert.ok(Math.hypot(cl.me.pos.x - remote.pos.x, cl.me.pos.z - remote.pos.z) < 0.5, "parado, cliente e servidor concordam");
  const snap = cl.buffer.latest;
  assert.equal(snap.bodies.length, 4);
});
