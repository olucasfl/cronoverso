import { makeCombatant } from "../../core/world.ts";
import type { Combatant } from "../../core/kit.ts";
import type { HeroId } from "../../core/types";
import type { Team } from "../../core/kit.ts";
import { HEROES } from "../../heroes/index.ts";
import { jsonSafe, revive } from "../../core/netstate.ts";
import type { Match } from "../../core/match.ts";
import type { BodyState } from "./protocol.ts";
import { applyBody } from "./protocol.ts";
import type { ClientSession } from "./session.ts";

/** Eventos que só o servidor pode decidir (dano, morte...). Os demais, do meu próprio corpo, aparecem na hora pela previsão local. */
const SERVER_ONLY = new Set(["hit", "death", "hitstop", "orb", "respawn", "boss_fury", "bastiao_parry", "spidersense", "swap", "telegraph_hit"]);

/** Liga a réplica (uma Match que não simula) ao cliente de rede: a cada quadro copia o estado do servidor, interpolado. */
export class ReplicaDriver {
  /** Jogador que a câmera acompanha enquanto espectador (null = o meu corpo). */
  private match: Match; private cs: ClientSession; private myId: string | null;
  constructor(match: Match, cs: ClientSession, myId: string | null) { this.match = match; this.cs = cs; this.myId = myId; }

  frame(now: number, dt: number) {
    const m = this.match, w = m.world, snap = this.cs.buffer.latest;
    this.cs.decay(dt);
    if (!snap) return;
    const mine = this.myId;
    // eventos do meu corpo previstos localmente: entram agora, e o eco do servidor é descartado
    const local = mine ? this.cs.pred.drainEvents() : [];
    if (m.replica && snap.m) m.applyNet(snap.m, (snap.ev ?? []).filter((e) => !(e.o === mine && !SERVER_ONLY.has(e.k))), snap.time);
    this.sync(snap.bodies, now, mine);
    for (const e of local) {
      if (e.owner !== mine || SERVER_ONLY.has(e.kind)) continue;
      const data = revive(jsonSafe(e.data), (id) => w.combatants.find((c) => c.id === id)) as Record<string, unknown>;
      w.events.push({ kind: e.kind, t: w.time, owner: e.owner, data });
    }
    m.tickPresentation(dt);
  }

  private sync(bodies: BodyState[], now: number, mine: string | null) {
    const w = this.match.world, seen = new Set<string>();
    const latest = this.cs.buffer.latest;
    for (const b of bodies) {
      seen.add(b.id);
      let c = w.combatants.find((o) => o.id === b.id);
      if (!c) {
        const hero = (b.hero === "dummy" ? "dummy" : b.hero) as HeroId | "dummy";
        c = w.add(makeCombatant(b.id, hero, b.team as Team, b.maxHp, { x: b.x, y: b.y, z: b.z }, b.ctrl as Combatant["ctrl"]));
        c.cls = b.cls as Combatant["cls"]; c.boss = b.boss; c.elite = b.elite; c.scale = b.scale;
        if (b.cls || b.boss || b.elite) { c.radius = 0.5; }
        if (b.hero !== "dummy") c.height = c.height || 1.8;
      }
      c.team = b.team as Team;
      if (b.id === mine) {
        const me = this.cs.me, p = this.cs.renderPos();
        const keep = { hp: b.hp, maxHp: b.maxHp, alive: b.alive, ult: b.ult };
        c.pos = p; c.vel = { ...me.vel }; c.yaw = me.yaw; c.grounded = me.grounded; c.cd = { ...me.cd }; c.status = { ...me.status }; c.kit = me.kit;
        Object.assign(c, keep);
        if (c.hero !== b.hero) c.hero = b.hero as HeroId;
        continue;
      }
      const s = this.cs.buffer.sample(b.id, now) ?? b;
      const old = c.status;
      applyBody(c, { ...(latest?.bodies.find((o) => o.id === b.id) ?? b), x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, yaw: s.yaw, grounded: s.grounded }, w.time);
      void old;
      if (b.k) c.kit = revive(b.k, (id) => w.combatants.find((o) => o.id === id)) as Record<string, unknown>;
      if (c.hero !== b.hero && b.hero !== "dummy") { c.hero = b.hero as HeroId; c.maxHp = HEROES[b.hero as HeroId].hp; }
    }
    for (const c of [...w.combatants]) if (!seen.has(c.id) && c.id !== mine) w.remove(c.id);
  }
}
