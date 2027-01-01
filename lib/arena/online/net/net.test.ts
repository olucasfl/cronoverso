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
  return { world, a, b, ca, cb, net, run, host };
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

test("140 ms de ping e 8% de perda nos dois sentidos: converge e a correção fica abaixo de 20 cm", () => {
  const s = setup({ oneWay: 0.07, jitter: 0.02, loss: 0.08, seed: 3 });
  s.run(8, (i) => walk(Math.sin(i / 40), -Math.cos(i / 55)));
  assert.ok(s.net.dropped > 60, "houve perda de verdade");
  // com a velocidade por direção (dirSpeed.ts) o alvo de velocidade muda com o ângulo, então pacotes perdidos erram um pouco mais: pico de ~18 cm
  assert.ok(s.ca.maxCorrection < 0.2, `maior correção ${s.ca.maxCorrection}`);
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
    const tt = s.ca.buffer.serverNow(s.net.now) - s.ca.buffer.delay;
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
  const spec = { obstacles: m.world.obstacles, terrain: m.world.terrain, arenaRadius: m.world.arenaRadius, bounds: m.world.bounds ?? undefined };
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

test("réplica: o convidado vê a mesma partida (corpos, fase, placar, eventos) com 140 ms de ping e perda", async () => {
  const { Match } = await import("../../core/match.ts");
  const { matchAuthority } = await import("./matchAuthority.ts");
  const { ReplicaDriver } = await import("./replica.ts");
  const online = [
    { id: "u2", name: "Luana", hero: "tecelao" as const, team: "a" as const, human: true },
    { id: "bot-x", name: "Bot 1", hero: "bastiao" as const, team: "b" as const, human: false },
    { id: "bot-y", name: "Bot 2", hero: "estrondo" as const, team: "b" as const, human: false },
  ];
  const names = { "host-user": "Lucas", u2: "Luana" };
  const host = new Match({ mode: "arena2v2", hero: "armadura", difficulty: "medio", seed: 3, hostId: "host-user", online, names });
  const rep = new Match({ mode: "arena2v2", hero: "armadura", difficulty: "medio", seed: 3, hostId: "host-user", online, names, replica: true, local: "u2" });
  assert.equal(rep.player.id, "u2");
  assert.equal(rep.me.id, "u2");
  const net = new SimNet({ oneWay: 0.07, jitter: 0.02, loss: 0.05, seed: 4 });
  let maxPkt = 0, sumPkt = 0, nPkt = 0;
  const dl = net.deliver.bind(net);
  net.deliver = (f, to, msg) => { if (msg.t === "snap") { const n = JSON.stringify(msg).length; maxPkt = Math.max(maxPkt, n); sumPkt += n; nPkt++; } dl(f, to, msg); };
  const hs = new HostSession(matchAuthority(host, () => ({ ...emptyInput(), move: { x: 0, z: -0.3 }, lmb: true })), net.endpoint("host"));
  hs.addClient("u2");
  const spec = { obstacles: host.world.obstacles, terrain: host.world.terrain, arenaRadius: host.world.arenaRadius, bounds: host.world.bounds ?? undefined };
  const cs = new ClientSession("u2", "tecelao", "a", KITS.tecelao, spec, net.endpoint("u2"));
  cs.setClock(() => net.now);
  cs.me.pos = { ...host.world.combatants.find((c) => c.id === "u2")!.pos };
  const drv = new ReplicaDriver(rep, cs, "u2");
  let evSeen = 0, maxErr = 0, frames = 0, lastPhase = host.phase, phaseAt = 0;
  const hist = new Map<string, { t: number; x: number; z: number }[]>();
  for (let i = 0; i < 60 * 20; i++) {
    net.advance(TICK);
    cs.step({ ...emptyInput(), move: { x: Math.sin(i / 90), z: -0.5 }, lmb: i % 40 < 20, lmbPressed: i % 40 === 0 });
    hs.tick();
    drv.frame(net.now, TICK);
    if (host.phase !== lastPhase) { lastPhase = host.phase; phaseAt = host.world.time; }
    evSeen += rep.drainFx().length; rep.drainUi();
    for (const c of host.world.combatants) { const h = hist.get(c.id) ?? []; h.push({ t: host.world.time, x: c.pos.x, z: c.pos.z }); hist.set(c.id, h); }
    // na troca de round todos voltam ao ponto de nascimento de uma vez (teleporte de dezenas de metros, que a réplica só mostra depois do atraso de rede): fora da comparação por 1 s
    if (i > 400 && host.world.time - phaseAt > 1) for (const c of host.world.combatants) {
      if (c.id === "u2" || c.hero === "dummy") continue;
      const r = rep.world.combatants.find((o) => o.id === c.id);
      // compara com onde o servidor estava no instante que a réplica está desenhando (agora - 100 ms de interpolação)
      const tt = cs.buffer.serverNow(net.now) - cs.buffer.delay, ref = hist.get(c.id)?.find((e) => e.t >= tt);
      if (r && ref && c.alive && r.alive) { maxErr = Math.max(maxErr, Math.hypot(r.pos.x - ref.x, r.pos.z - ref.z)); frames++; }
    }
  }
  assert.equal(rep.world.combatants.filter((c) => c.hero !== "dummy").length, 4, "mesmos 4 corpos");
  assert.ok(Math.abs(rep.world.time - host.world.time) < 0.25, "relógio da réplica acompanha o servidor");
  // a réplica enxerga a mudança de fase com o atraso da rede: só compara quando a fase já está estável há meio segundo
  if (host.world.time - phaseAt > 0.5) { assert.equal(rep.phase, host.phase); assert.deepEqual([rep.scores.a, rep.scores.b], [host.scores.a, host.scores.b]); }
  assert.ok(evSeen > 20, `eventos de combate chegaram na réplica (${evSeen})`);
  assert.ok(frames > 100 && maxErr < 1.5, `posição dos outros vs servidor no instante exibido: erro máximo ${maxErr.toFixed(2)} m`);
  console.log(`snapshot completo (corpos+kits+estado+eventos): média ${Math.round(sumPkt / nPkt)} B, máximo ${maxPkt} B`);
  assert.ok(maxPkt < 16000, `maior snapshot ${maxPkt} B`);
  const hud = rep.snapshot();
  assert.equal(hud.hero, "tecelao");
  if (host.world.time - phaseAt > 0.5) assert.equal(hud.scoreA + hud.scoreB, host.scores.a + host.scores.b);
});

// ------------------------------------------------------------ rede ruim, mensagens estranhas e saída de gente
const velocidade = (s: ReturnType<typeof setup>, ms: number, f: Input) => {
  const z0 = s.a.pos.z, x0 = s.a.pos.x;
  s.run(ms, () => f);
  return Math.hypot(s.a.pos.x - x0, s.a.pos.z - z0) / ms;
};

test("rede: o anfitrião ignora mensagens malformadas sem lançar erro nem corromper o mundo", () => {
  const s = setup({ oneWay: 0.02 });
  const host = s.net.endpoint("intruso"); // fala com o host como se fosse um cliente (que não existe)
  const lixo = [
    { t: "in", from: "a" }, { t: "in", from: "a", cmds: null }, { t: "in", from: "a", cmds: "x" }, { t: "in", from: "a", cmds: [null, 1, "x", {}] },
    { t: "in", from: "a", cmds: [{ seq: 1, input: null }] }, { t: "in", from: "a", cmds: [{ seq: "a", input: {} }] },
    { t: "in", from: "a", cmds: [{ seq: 2, input: { move: { x: NaN, z: Infinity }, aim: { x: NaN, y: NaN, z: NaN } } }] },
    { t: "snap" }, { t: "zzz" }, null, 42,
  ];
  for (const msg of lixo) assert.doesNotThrow(() => host.send("host", msg as never));
  assert.doesNotThrow(() => s.run(1, () => emptyInput()));
  for (const c of s.world.combatants) assert.ok(Number.isFinite(c.pos.x) && Number.isFinite(c.pos.y) && Number.isFinite(c.pos.z), `corpo ${c.id} com posição inválida`);
});

test("rede: cliente adulterado não anda mais rápido que o normal (o servidor limita a entrada)", () => {
  const normal = velocidade(setup({ oneWay: 0.02 }), 2, walk(0, -1));
  const trapaca = velocidade(setup({ oneWay: 0.02 }), 2, { ...emptyInput(), move: { x: 0, z: -1000 } });
  assert.ok(trapaca <= normal * 1.05, `velocidade ${trapaca.toFixed(2)} m/s contra ${normal.toFixed(2)} m/s`);
});

test("rede: 30% de perda e 250 ms de ida continuam jogáveis (converge depois de parar)", () => {
  const s = setup({ oneWay: 0.25, jitter: 0.08, loss: 0.3, seed: 9 });
  s.run(6, (i) => (i < 150 ? walk(0, -1) : i < 250 ? walk(1, 0) : walk(-0.5, 0.5)));
  s.run(3, () => emptyInput());
  assert.ok(s.ca.snapsApplied > 20, "recebeu snapshots mesmo com perda alta");
  assert.ok(Math.hypot(s.ca.me.pos.x - s.a.pos.x, s.ca.me.pos.z - s.a.pos.z) < 0.6, "cliente e servidor voltam a concordar");
  assert.ok(s.ca.inFlight < 80, `fila de comandos sem confirmação cresceu demais: ${s.ca.inFlight}`);
});

test("rede: sem notícia do anfitrião o silêncio cresce e some quando os snapshots voltam", () => {
  const s = setup({ oneWay: 0.03 });
  assert.equal(s.ca.silencio(s.net.now), 0, "antes do primeiro snapshot não há como saber");
  s.run(2, () => emptyInput());
  assert.ok(s.ca.silencio(s.net.now) < 0.2);
  // o anfitrião some: o cliente segue passando o tempo sem receber nada
  for (let i = 0; i < 60 * 6; i++) { s.net.advance(TICK); s.ca.step(emptyInput()); }
  assert.ok(s.ca.silencio(s.net.now) > 5, `silêncio ${s.ca.silencio(s.net.now).toFixed(1)} s`);
  s.run(1, () => emptyInput());
  assert.ok(s.ca.silencio(s.net.now) < 0.3, "voltou o sinal");
});

test("rede: quem sai e volta à partida recebe snapshots de novo", () => {
  const s = setup({ oneWay: 0.03 });
  s.run(1, () => emptyInput());
  s.host.removeClient("a");
  s.run(0.3, () => emptyInput()); // o que já estava a caminho ainda chega
  const antes = s.ca.snapsApplied;
  s.run(1, () => emptyInput());
  assert.equal(s.ca.snapsApplied, antes, "removido do host, não recebe mais nada");
  assert.ok(s.cb.snapsApplied > antes, "o outro cliente segue normal");
  s.host.addClient("a");
  s.run(1, () => emptyInput());
  assert.ok(s.ca.snapsApplied > antes, "voltou a receber");
});

test("rede: a entrada é saneada (vetor gigante, NaN, campos faltando) antes de chegar à simulação", async () => {
  const { sanitizarInput, sanitizarCmds, snapshotValido } = await import("./protocol.ts");
  assert.deepEqual([sanitizarInput({ emote: 3, emoteN: 7 }).emote, sanitizarInput({ emote: 3, emoteN: 7 }).emoteN], [3, 7]);
  assert.deepEqual([sanitizarInput({ emote: 99, emoteN: -1 }).emote, sanitizarInput({ emote: "x", emoteN: 1.5 }).emoteN], [0, 0], "lixo vira nenhum");
  const i = sanitizarInput({ move: { x: 30, z: 40 }, aim: { x: 0, y: 0, z: 0 }, lmb: "sim", pressed: { Q: true, HACK: true, E: 1 } });
  assert.ok(Math.abs(Math.hypot(i.move.x, i.move.z) - 1) < 1e-9);
  assert.deepEqual(i.aim, { x: 0, y: 0, z: -1 });
  assert.equal(i.lmb, false);
  assert.deepEqual(i.pressed, { Q: true });
  assert.ok(Math.abs(Math.hypot(sanitizarInput({ aim: { x: 5, y: 5, z: 5 } }).aim.x, sanitizarInput({ aim: { x: 5, y: 5, z: 5 } }).aim.y, sanitizarInput({ aim: { x: 5, y: 5, z: 5 } }).aim.z) - 1) < 1e-9);
  assert.deepEqual(sanitizarInput(null), sanitizarInput(undefined));
  assert.deepEqual(sanitizarCmds("x"), []);
  assert.deepEqual(sanitizarCmds([null, 3, { seq: -1 }, { seq: 1.5 }, { seq: NaN }]), []);
  assert.equal(sanitizarCmds(Array.from({ length: 100 }, (_, k) => ({ seq: k + 1, input: {} }))).length, 30);
  assert.equal(snapshotValido(null), false);
  assert.equal(snapshotValido({ t: "snap" }), false);
  assert.equal(snapshotValido({ t: "snap", time: 1, tick: 1, bodies: [], ack: {} }), true);
});

test("gestos online: o gesto de um jogador chega na réplica do outro (e o do anfitrião chega no convidado), com ping e perda", async () => {
  const { Match } = await import("../../core/match.ts");
  const { matchAuthority } = await import("./matchAuthority.ts");
  const { ReplicaDriver } = await import("./replica.ts");
  const online = [
    { id: "u2", name: "Luana", hero: "tecelao" as const, team: "a" as const, human: true },
    { id: "bot-x", name: "Bot 1", hero: "bastiao" as const, team: "b" as const, human: false },
    { id: "bot-y", name: "Bot 2", hero: "estrondo" as const, team: "b" as const, human: false },
  ];
  const names = { "host-user": "Lucas", u2: "Luana" };
  const host = new Match({ mode: "arena2v2", hero: "armadura", difficulty: "medio", seed: 3, hostId: "host-user", online, names });
  const rep = new Match({ mode: "arena2v2", hero: "armadura", difficulty: "medio", seed: 3, hostId: "host-user", online, names, replica: true, local: "u2" });
  const net = new SimNet({ oneWay: 0.07, jitter: 0.02, loss: 0.05, seed: 4 });
  let tick = 0;
  // o anfitrião faz o gesto 2 por volta dos 8 s; o convidado faz o gesto 3 por volta dos 10 s (contador sobe uma vez e fica, como no jogo)
  const hostIn = () => ({ ...emptyInput(), emote: tick > 60 * 8 ? 2 : 0, emoteN: tick > 60 * 8 ? 1 : 0 });
  const hs = new HostSession(matchAuthority(host, hostIn), net.endpoint("host"));
  hs.addClient("u2");
  const spec = { obstacles: host.world.obstacles, terrain: host.world.terrain, arenaRadius: host.world.arenaRadius, bounds: host.world.bounds ?? undefined };
  const cs = new ClientSession("u2", "tecelao", "a", KITS.tecelao, spec, net.endpoint("u2"));
  cs.setClock(() => net.now);
  cs.me.pos = { ...host.world.combatants.find((c) => c.id === "u2")!.pos };
  const drv = new ReplicaDriver(rep, cs, "u2");
  const naReplica: { owner: string; id: unknown }[] = [], noHost: { owner: string; id: unknown }[] = [];
  for (let i = 0; i < 60 * 16; i++) {
    tick = i;
    net.advance(TICK);
    cs.step({ ...emptyInput(), emote: i > 60 * 10 ? 3 : 0, emoteN: i > 60 * 10 ? 1 : 0 });
    hs.tick();
    drv.frame(net.now, TICK);
    for (const e of rep.drainFx()) if (e.kind === "emote") naReplica.push({ owner: e.owner, id: e.data.id });
    for (const e of host.drainFx()) if (e.kind === "emote") noHost.push({ owner: e.owner, id: e.data.id });
    rep.drainUi();
  }
  assert.deepEqual(noHost.map((e) => [e.owner, e.id]), [["host-user", 1], ["u2", 2]], "o servidor viu um gesto de cada, sem repetir");
  const deHost = naReplica.filter((e) => e.owner === "host-user");
  assert.ok(deHost.length >= 1 && deHost[0].id === 1, "o convidado viu o gesto do anfitrião: " + JSON.stringify(naReplica));
});

/** Corpo que corre a 8 m/s no tempo do servidor; o buffer é alimentado como a rede real faria e desenhado a 60 quadros por segundo. */
function correr(opts: { ritmo: number; entrega: (t: number) => number }) {
  const b = new SnapshotBuffer();
  const V = 8, passo = 0.05; // servidor: snapshot a cada 50 ms de jogo
  const envios: { at: number; time: number }[] = [];
  const duracao = 12, T = duracao * opts.ritmo;
  for (let st = passo; st < T; st += passo) envios.push({ at: opts.entrega(st / opts.ritmo), time: st });
  envios.sort((a, c) => a.at - c.at || a.time - c.time);
  let i = 0, prev: number | null = null, parados = 0, quadros = 0, maxPasso = 0;
  for (let now = 0; now < duracao - 0.5; now += 1 / 60) {
    while (i < envios.length && envios[i].at <= now) {
      const e = envios[i++];
      b.push({ t: "snap", tick: 0, time: e.time, act: true, ack: {}, bodies: [{ id: "x", hero: "armadura", team: "a", ctrl: "remote", x: V * e.time, y: 0, z: 0, vx: V, vy: 0, vz: 0, yaw: 0, hp: 1, maxHp: 1, alive: true, grounded: true, ult: 0, cd: {}, st: {} }] }, e.at);
    }
    const s = b.sample("x", now);
    if (s && now > 4) {
      if (prev !== null) { const d = s.x - prev; quadros++; if (d < V * opts.ritmo / 60 * 0.3) parados++; maxPasso = Math.max(maxPasso, d / (V * opts.ritmo / 60)); }
    }
    if (s) prev = s.x;
  }
  return { parados, quadros, maxPasso };
}

test("anfitrião em câmera lenta (0,5x): o corpo remoto segue fluido, sem congelar e teleportar", () => {
  const r = correr({ ritmo: 0.5, entrega: (t) => t + 0.05 });
  assert.ok(r.quadros > 300);
  assert.ok(r.parados / r.quadros < 0.03, `quadros parados: ${r.parados}/${r.quadros}`);
  assert.ok(r.maxPasso < 2.2, `maior passo / esperado: ${r.maxPasso}`);
});

test("rede em rajadas (snapshots chegam juntos a cada ~300 ms): sem congelar e teleportar", () => {
  const r = correr({ ritmo: 1, entrega: (t) => Math.ceil(t / 0.3) * 0.3 + 0.04 });
  assert.ok(r.parados / r.quadros < 0.05, `quadros parados: ${r.parados}/${r.quadros}`);
  assert.ok(r.maxPasso < 2.2, `maior passo / esperado: ${r.maxPasso}`);
});
