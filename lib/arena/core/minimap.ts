import type { Match } from "./match.ts";
import type { PedestalKind } from "./maps.ts";
import { yawDir } from "./math.ts";
import type { Terrain } from "./terrain.ts";

export interface MiniPed { x: number; z: number; kind: PedestalKind; state: "ready" | "cooling" | "off"; pct: number; warn: boolean }
export interface MiniData {
  radius: number; terrain: Terrain; pillars: { x: number; z: number; r: number }[];
  portals: { x: number; z: number; label: string; active: boolean }[];
  point: { x: number; z: number; r: number } | null; zone: number | null;
  peds: MiniPed[];
  me: { x: number; z: number; dx: number; dz: number; alive: boolean };
  allies: { x: number; z: number }[]; foes: { x: number; z: number; boss: boolean }[];
}

/** Quanto do mapa um inimigo precisa estar perto para aparecer (sem "radar" completo). */
export const MINI_SIGHT = 34;

/** Dados do minimapa, lidos a cada ~15 Hz. Só inimigos próximos (ou chefes) aparecem. */
export function miniData(m: Match): MiniData {
  const w = m.world, p = m.player, t = w.time, M = m.cfg.mode;
  const d = yawDir(p.yaw);
  const peds: MiniPed[] = m.orbs.map((o) => {
    const ready = o.active && t >= o.readyAt;
    const pct = ready ? 1 : isFinite(o.readyAt) && o.total > 0 ? Math.max(0, Math.min(1, 1 - (o.readyAt - t) / o.total)) : 0;
    return { x: o.pos.x, z: o.pos.z, kind: o.kind, state: !o.active ? "off" : ready ? "ready" : "cooling", pct, warn: !!o.every && o.active && isFinite(o.readyAt) && o.readyAt - t <= 5 && o.readyAt - t > 0 };
  });
  const allies: MiniData["allies"] = [], foes: MiniData["foes"] = [];
  for (const c of w.combatants) {
    if (c === p || !c.alive || c.hero === "dummy" && !c.cls) continue;
    if (c.team === p.team && p.team !== "solo") { allies.push({ x: c.pos.x, z: c.pos.z }); continue; }
    if (Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) <= MINI_SIGHT || c.boss) foes.push({ x: c.pos.x, z: c.pos.z, boss: !!c.boss });
  }
  return {
    radius: m.map.viewRadius ?? m.map.radius, terrain: m.map.terrain, pillars: m.map.obstacles,
    portals: m.map.portals.map((q) => ({ ...q, active: m.waveSpawn.includes(q.label) })),
    point: M === "dominacao" ? m.map.point : null, zone: m.zoneRadius, peds,
    me: { x: p.pos.x, z: p.pos.z, dx: d.x, dz: d.z, alive: p.alive }, allies, foes,
  };
}
