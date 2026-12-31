import test from "node:test";
import assert from "node:assert/strict";
import { Match } from "./match.ts";
import { emptyInput, type Input } from "./kit.ts";
import { bodyBlocked } from "./terrain.ts";
import type { GameModeId, HeroId } from "./types";

const MODOS: GameModeId[] = ["duelo", "arena2v2", "caos"];
const HEROIS: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo"];
const KEYS = ["Q", "E", "SHIFT", "V", "R", "RMB"] as const;
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Entrada aleatória com intenção: corre contra as paredes, olha para cima e para baixo, pula, voa e usa tudo o que o herói tem. */
function mexedor(seed: number) {
  const r = rng(seed); let move = { x: 0, z: 0 }, yaw = 0, pitch = 0, hold = 0;
  return (): Input => {
    if (hold-- <= 0) { hold = 4 + Math.floor(r() * 50); const a = r() * Math.PI * 2, m = r() < 0.1 ? 0 : 1; move = { x: Math.cos(a) * m, z: Math.sin(a) * m }; yaw += (r() - 0.5) * 3; pitch = (r() - 0.5) * 1.6; }
    const cp = Math.cos(pitch), aim = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const i = emptyInput(); i.move = move; i.aim = aim;
    i.jump = r() < 0.08; i.jumpPressed = i.jump; i.doubleJump = r() < 0.03; i.lmb = r() < 0.5; i.lmbPressed = r() < 0.2;
    for (const k of KEYS) { if (r() < 0.03) i.pressed[k] = true; if (r() < 0.05) i.held[k] = true; }
    return i;
  };
}

function conferir(m: Match, ctx: string) {
  const b = m.map.bounds!, t = m.map.terrain;
  for (const c of m.world.combatants) {
    const w = `${ctx} ${c.id}`;
    assert.ok([c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z].every(Number.isFinite), `${w}: valor inválido`);
    if (c.id.startsWith("minion") || !c.alive) continue;
    assert.ok(!bodyBlocked(t, c.pos, c.radius, c.height), `${w}: enterrado em ${c.pos.x.toFixed(2)},${c.pos.y.toFixed(2)},${c.pos.z.toFixed(2)}`);
    assert.ok(c.pos.y >= -0.001, `${w}: abaixo do chão ${c.pos.y}`);
    assert.ok(c.pos.x >= b.minX - 0.01 && c.pos.x <= b.maxX + 0.01 && c.pos.z >= b.minZ - 0.01 && c.pos.z <= b.maxZ + 0.01 && c.pos.y + c.height <= b.maxY + 0.01, `${w}: fora do mundo ${c.pos.x.toFixed(1)},${c.pos.y.toFixed(1)},${c.pos.z.toFixed(1)}`);
  }
}

test("Cidade Fruzer: 4 heróis × 3 modos com entrada aleatória (voo, investida, empurrão, ultimate) nunca enterram, nunca saem do mundo e nunca precisam da rede de segurança", () => {
  let socorros = 0, quadros = 0;
  for (const modo of MODOS) for (const hero of HEROIS) for (const seed of [3, 19]) {
    const m = new Match({ mode: modo, hero, difficulty: "dificil", seed });
    const entrada = mexedor(seed * 131 + hero.length * 7 + modo.length);
    for (let i = 0; i < 60 * 25 && m.phase !== "over"; i++) {
      m.step(entrada()); quadros++;
      if (i % 4 === 0) conferir(m, `${modo}/${hero}/${seed}@${(i / 60).toFixed(1)}s`);
    }
    socorros += m.world.rescues;
  }
  assert.equal(socorros, 0, `rede de segurança usada ${socorros} vezes em ${quadros} quadros`);
});

test("Cidade Fruzer: partidas só de máquinas, 4 heróis × 3 modos × 2 sementes, terminam sem exceção e nenhum bot fica preso", () => {
  for (const modo of MODOS) for (const hero of HEROIS) for (const seed of [5, 23]) {
    const m = new Match({ mode: modo, hero, difficulty: "medio", seed, auto: true });
    const parado = new Map<string, { x: number; z: number; t: number }>();
    for (let i = 0; i < 60 * 300 && m.phase !== "over"; i++) {
      m.step(emptyInput());
      if (i % 30 !== 0) continue;
      const t = i / 60; conferir(m, `${modo}/${hero}/${seed}@${t.toFixed(0)}s`);
      if (m.phase !== "live") { parado.clear(); continue; }
      for (const c of m.world.combatants) {
        if (!c.alive || c.id.startsWith("minion") || c.status?.stun) continue;
        const q = parado.get(c.id), perto = m.world.combatants.some((o) => o.team !== c.team && o.alive && !o.id.startsWith("minion") && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 14); // lutando parado não é estar preso
        if (!q || perto || Math.hypot(c.pos.x - q.x, c.pos.z - q.z) >= 0.5) parado.set(c.id, { x: c.pos.x, z: c.pos.z, t });
        else assert.ok(t - q.t < 12, `${modo}/${hero}/${seed}: ${c.id} parado há ${(t - q.t).toFixed(0)} s em ${c.pos.x.toFixed(1)},${c.pos.z.toFixed(1)}`);
      }
    }
    assert.equal(m.phase, "over", `${modo}/${hero}/${seed}: a partida não terminou em 300 s (fase ${m.phase})`);
    assert.doesNotThrow(() => m.summary());
  }
});
