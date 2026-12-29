import { emptyInput, type Input } from "../../core/kit.ts";
import type { Match } from "../../core/match.ts";
import type { Authority } from "./session.ts";

/** Liga a Match inteira (modos, rounds, bots, pedestais) ao servidor da rede: o anfitrião joga e serve ao mesmo tempo. */
export function matchAuthority(match: Match, hostInput: () => Input = emptyInput): Authority {
  return {
    tick(inputs) {
      for (const [id, inp] of inputs) match.remoteInputs.set(id, inp);
      match.step(hostInput());
    },
    time: () => match.world.time,
    netState: () => match.netState(),
    netEvents: () => match.netEvents,
    acting: () => match.phase === "live" || match.phase === "suddenDeath",
    bodies: () => match.world.combatants,
    kitState: (id) => {
      const c = match.world.combatants.find((o) => o.id === id);
      return c ? (JSON.parse(JSON.stringify(c.kit)) as Record<string, unknown>) : undefined;
    },
  };
}
