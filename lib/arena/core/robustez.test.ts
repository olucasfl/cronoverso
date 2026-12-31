import test from "node:test";
import assert from "node:assert/strict";
import { Match, type OnlineSlot } from "./match.ts";
import { emptyInput, type Input } from "./kit.ts";
import type { GameModeId, HeroId } from "./types";

const MODOS: GameModeId[] = ["treino", "duelo", "arena2v2", "dominacao", "caos", "horda"];
const HEROIS: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo"];
const KEYS = ["Q", "E", "SHIFT", "V", "R", "RMB"] as const;

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Entrada aleatória, mas com intenção: anda e mira por alguns quadros, aperta botões ao acaso, pula e atira. */
function mexedor(seed: number) {
  const r = rng(seed); let move = { x: 0, z: 0 }, yaw = 0, pitch = 0, hold = 0;
  return (): Input => {
    if (hold-- <= 0) { hold = 5 + Math.floor(r() * 40); const a = r() * Math.PI * 2, m = r() < 0.15 ? 0 : r(); move = { x: Math.cos(a) * m, z: Math.sin(a) * m }; yaw += (r() - 0.5) * 2; pitch = (r() - 0.5) * 0.8; }
    const cp = Math.cos(pitch), aim = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const i = emptyInput(); i.move = move; i.aim = aim;
    i.jump = r() < 0.05; i.jumpPressed = i.jump; i.doubleJump = r() < 0.01; i.lmb = r() < 0.6; i.lmbPressed = r() < 0.2;
    for (const k of KEYS) { if (r() < 0.015) i.pressed[k] = true; if (r() < 0.03) i.held[k] = true; }
    return i;
  };
}

const finito = (n: unknown) => typeof n === "number" && Number.isFinite(n);

/** Tudo o que nunca pode acontecer, em qualquer modo, herói ou entrada. */
function conferir(m: Match, ctx: string) {
  const raio = m.map.radius;
  for (const c of m.world.combatants) {
    const w = `${ctx} ${c.id}`;
    assert.ok(finito(c.pos.x) && finito(c.pos.y) && finito(c.pos.z), `${w}: posição inválida ${JSON.stringify(c.pos)}`);
    assert.ok(finito(c.vel.x) && finito(c.vel.y) && finito(c.vel.z), `${w}: velocidade inválida`);
    assert.ok(finito(c.hp) && c.hp >= 0 && c.hp <= c.maxHp + 1e-6, `${w}: vida fora do limite ${c.hp}/${c.maxHp}`);
    assert.ok(finito(c.ult) && c.ult >= 0 && c.ult <= 100 + 1e-6, `${w}: ultimate fora do limite ${c.ult}`);
    for (const k of Object.keys(c.cd) as (keyof typeof c.cd)[]) assert.ok(finito(c.cd[k]) && c.cd[k] >= -1e-6, `${w}: recarga inválida ${k}=${c.cd[k]}`);
    assert.ok(c.pos.y > -2, `${w}: caiu para fora do mapa (y=${c.pos.y})`);
    const b = m.map.bounds;
    if (b) assert.ok(c.pos.x >= b.minX - 0.01 && c.pos.x <= b.maxX + 0.01 && c.pos.z >= b.minZ - 0.01 && c.pos.z <= b.maxZ + 0.01 && c.pos.y + c.height <= b.maxY + 0.01, `${w}: saiu do mapa (${c.pos.x.toFixed(1)},${c.pos.y.toFixed(1)},${c.pos.z.toFixed(1)})`);
    else assert.ok(Math.hypot(c.pos.x, c.pos.z) <= raio + 6, `${w}: saiu do mapa (${c.pos.x.toFixed(1)},${c.pos.z.toFixed(1)}) raio ${raio}`);
  }
}

test("robustez: nenhum modo, herói ou entrada aleatória quebra a simulação", () => {
  for (const modo of MODOS) for (const hero of HEROIS) {
    const m = new Match({ mode: modo, hero, difficulty: "medio", seed: 11 });
    const entrada = mexedor(hero.length * 97 + modo.length);
    let vistoOver = false;
    for (let i = 0; i < 60 * 20; i++) {
      m.step(entrada());
      if (i % 30 === 0) conferir(m, `${modo}/${hero}@${(i / 60).toFixed(1)}s`);
      if (m.phase === "over") vistoOver = true; else assert.ok(!vistoOver, `${modo}/${hero}: saiu de "over"`);
      if (vistoOver) break;
    }
    conferir(m, `${modo}/${hero} final`);
    const s = m.snapshot();
    assert.doesNotThrow(() => JSON.stringify(s), `${modo}/${hero}: snapshot não serializa`);
    assert.doesNotThrow(() => m.summary(), `${modo}/${hero}: resumo quebra`);
  }
});

test("robustez: cada modo termina quando devia, com um resumo coerente", () => {
  for (const modo of ["duelo", "arena2v2", "dominacao", "caos"] as GameModeId[]) {
    const m = new Match({ mode: modo, hero: "bastiao", difficulty: "dificil", seed: 3 });
    const entrada = mexedor(5);
    for (let i = 0; i < 60 * 420 && m.phase !== "over"; i++) m.step(entrada());
    assert.equal(m.phase, "over", `${modo}: a partida precisa acabar (limite de tempo ou meta)`);
    const s = m.summary();
    assert.ok(["win", "lose", "end"].includes(s.result), `${modo}: resultado ${s.result}`);
    assert.ok(s.rows.length >= 2 && s.rows.some((r) => r.you), `${modo}: o resumo precisa listar o jogador`);
    for (const r of s.rows) assert.ok(r.kills >= 0 && r.deaths >= 0 && r.damage >= 0 && r.accuracy >= 0 && r.accuracy <= 1 + 1e-9, `${modo}: números do resumo inválidos para ${r.nome}`);
  }
});

test("robustez: a mesma semente e as mesmas entradas dão exatamente a mesma partida", () => {
  for (const modo of MODOS) {
    const rodar = () => { const m = new Match({ mode: modo, hero: "armadura", difficulty: "medio", seed: 99 }); const e = mexedor(1); for (let i = 0; i < 60 * 8; i++) m.step(e()); return JSON.stringify(m.world.combatants.map((c) => [c.id, +c.pos.x.toFixed(4), +c.pos.z.toFixed(4), +c.hp.toFixed(3), c.alive])); };
    assert.equal(rodar(), rodar(), `${modo}: não é determinístico`);
  }
});

// ----------------------------------------------------------------- online
const slot = (id: string, team: OnlineSlot["team"], hero: HeroId = "tecelao", human = true): OnlineSlot => ({ id, name: id, hero, team, human });
const online = (mode: GameModeId, slots: OnlineSlot[], seed = 7) => new Match({ mode, hero: "armadura", difficulty: "medio", seed, online: slots, local: "host" });
function rodarOnline(m: Match, seg: number, remotos: string[]) {
  const e = remotos.map((id, k) => [id, mexedor(100 + k)] as const);
  for (let i = 0; i < Math.round(seg * 60) && m.phase !== "over"; i++) { for (const [id, f] of e) m.remoteInputs.set(id, f()); m.step(mexedor(1)()); }
}

test("online 2v2: três pessoas (dupla de 2 contra 1) jogam sem erro e a rodada fecha", () => {
  const m = online("arena2v2", [slot("g1", "a"), slot("g2", "b")]);
  assert.equal(m.world.combatants.filter((c) => c.team === "a").length, 2);
  assert.equal(m.world.combatants.filter((c) => c.team === "b").length, 1);
  rodarOnline(m, 600, ["g1", "g2"]);
  conferir(m, "2v2 com 3");
  assert.equal(m.phase, "over", "uma dupla contra um precisa terminar");
  assert.doesNotThrow(() => m.summary());
});

test("online 2v2: três pessoas, todas no mesmo time, não travam nem terminam sem motivo", () => {
  const m = online("arena2v2", [slot("g1", "a"), slot("g2", "a")]);
  assert.doesNotThrow(() => rodarOnline(m, 30, ["g1", "g2"]));
  conferir(m, "2v2 sem rivais");
  assert.ok(m.world.time > 0, "o relógio andou");
});

test("online 2v2: mais gente que as vagas (5 pessoas) não quebra", () => {
  const m = online("arena2v2", [slot("g1", "a"), slot("g2", "a"), slot("g3", "b"), slot("g4", "b"), slot("g5", "b")]);
  assert.doesNotThrow(() => rodarOnline(m, 60, ["g1", "g2", "g3", "g4", "g5"]));
  conferir(m, "2v2 com 5");
});

test("online: quem sai no meio da partida some da arena e a partida segue", () => {
  for (const modo of ["arena2v2", "dominacao", "caos", "horda"] as GameModeId[]) {
    const team = modo === "caos" ? "solo" : "a";
    const m = online(modo, [slot("g1", team), slot("g2", modo === "caos" ? "solo" : modo === "horda" ? "a" : "b"), slot("b1", modo === "caos" ? "solo" : "b", "bastiao", false)]);
    rodarOnline(m, 8, ["g1", "g2"]);
    const antes = m.world.combatants.length;
    m.syncRoster([slot("g2", modo === "caos" ? "solo" : modo === "horda" ? "a" : "b"), slot("b1", modo === "caos" ? "solo" : "b", "bastiao", false)]);
    assert.ok(!m.world.combatants.some((c) => c.id === "g1"), `${modo}: g1 devia ter saído`);
    assert.equal(m.world.combatants.length, antes - 1);
    m.remoteInputs.delete("g1");
    assert.doesNotThrow(() => rodarOnline(m, 20, ["g2"]), `${modo}: quebrou depois da saída`);
    conferir(m, `${modo} após saída`);
  }
});

test("online: quem entra no meio da partida (Caos, Dominação, Horda) aparece e joga", () => {
  for (const modo of ["caos", "dominacao", "horda"] as GameModeId[]) {
    const time = modo === "caos" ? "solo" : "a";
    const m = online(modo, [slot("g1", time)]);
    rodarOnline(m, 6, ["g1"]);
    const novo = slot("g9", time, "estrondo");
    m.syncRoster([slot("g1", time), novo]);
    rodarOnline(m, 6, ["g1", "g9"]);
    assert.ok(m.world.combatants.some((c) => c.id === "g9"), `${modo}: quem entrou não apareceu`);
    conferir(m, `${modo} com entrada`);
  }
});

test("online: sala sem ninguém do outro time (Duelo e Dominação) não lança erro", () => {
  for (const modo of ["duelo", "dominacao"] as GameModeId[]) {
    const m = online(modo, []);
    assert.doesNotThrow(() => rodarOnline(m, 15, []), `${modo} sem rival`);
    conferir(m, `${modo} sem rival`);
  }
});

test("online: troca de herói e de time pedida durante a partida só vale no próximo renascimento", () => {
  const m = online("dominacao", [slot("g1", "a", "tecelao"), slot("r1", "b", "bastiao", false)]);
  rodarOnline(m, 5, ["g1"]);
  const c = m.world.combatants.find((o) => o.id === "g1")!;
  m.syncRoster([slot("g1", "b", "estrondo"), slot("r1", "b", "bastiao", false)]);
  assert.equal(c.hero, "tecelao", "ainda não trocou na hora");
  assert.doesNotThrow(() => rodarOnline(m, 30, ["g1"]));
  conferir(m, "troca de time");
});

test("Dominação: se ninguém entra na zona, a prorrogação acaba e a partida não dura para sempre", () => {
  const m = new Match({ mode: "dominacao", hero: "bastiao", difficulty: "medio", seed: 8 });
  for (let i = 0; i < 60 * 420 && m.phase !== "over"; i++) {
    for (const c of m.world.combatants) { m.world.applyStatus(c, "stun", 5, 1); c.vel = { x: 0, y: 0, z: 0 }; } // ninguém sai do lugar
    m.step(emptyInput());
  }
  assert.equal(m.phase, "over", "sem desempate a partida ficaria presa em 0% x 0%");
  assert.ok(["win", "lose", "end"].includes(m.summary().result));
});

test("Caos: sem nenhum abate na prorrogação, o desempate por dano fecha a partida", () => {
  const m = new Match({ mode: "caos", hero: "bastiao", difficulty: "medio", seed: 8 });
  for (let i = 0; i < 60 * 330 && m.phase !== "over"; i++) {
    for (const c of m.world.combatants) { m.world.applyStatus(c, "stun", 5, 1); c.vel = { x: 0, y: 0, z: 0 }; }
    m.step(emptyInput());
  }
  assert.equal(m.phase, "over");
  assert.equal(m.summary().result, "end", "todos com zero de dano: empate");
});
