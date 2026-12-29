import type { OnlineSlot } from "../core/match.ts";
import type { Team } from "../core/kit.ts";
import type { HeroId } from "../core/types";
import type { Membro, Quem, Sala } from "./tipos.ts";

export type PartidaOnline = {
  role: "host" | "guest" | "spectator";
  myId: string; hostId: string; roomId: string;
  hero: HeroId; slots: OnlineSlot[]; names: Record<string, string>;
  /** Todo mundo conectado que precisa receber snapshots (inclui espectadores). */
  clients: string[];
};

const nomeDe = (m: Membro, quem: Record<string, Quem>) =>
  m.bot_name ?? (m.user_id ? quem[m.user_id]?.display_name || (quem[m.user_id]?.username ? `@${quem[m.user_id].username}` : "Jogador") : "Jogador");

/**
 * Traduz a sala para a partida: o time do anfitrião vira sempre "a" (a simulação é vista do lado dele)
 * e todos os navegadores montam a mesma lista, na mesma ordem, para os ids baterem.
 */
export function partidaDaSala(sala: Sala, membros: Membro[], quem: Record<string, Quem>, eu: string): PartidaOnline | null {
  const meu = membros.find((m) => m.user_id === eu);
  const dono = membros.find((m) => m.user_id === sala.host);
  if (!meu || !dono) return null;
  const dois = sala.mode === "duelo" || sala.mode === "arena2v2" || sala.mode === "dominacao";
  const flip = dois && dono.team === "b";
  const time = (t: Membro["team"]): Team | null => {
    if (t === "spec") return null;
    if (t === "ffa") return "solo";
    if (t === "coop") return "a";
    return flip ? (t === "a" ? "b" : "a") : t;
  };
  const ordem = [...membros].sort((x, y) => (x.slot ?? 99) - (y.slot ?? 99) || x.joined_at.localeCompare(y.joined_at));
  const names: Record<string, string> = {};
  const slots: OnlineSlot[] = [];
  for (const m of ordem) {
    const id = m.user_id ?? m.id;
    names[id] = nomeDe(m, quem);
    const t = time(m.team);
    if (!t || m.user_id === sala.host) continue;
    slots.push({ id, name: names[id], hero: m.hero, team: t, human: !!m.user_id });
  }
  return {
    role: sala.host === eu ? "host" : meu.team === "spec" ? "spectator" : "guest",
    myId: eu, hostId: sala.host, roomId: sala.id, hero: dono.hero, slots, names,
    clients: membros.flatMap((m) => (m.user_id && m.user_id !== sala.host ? [m.user_id] : [])),
  };
}
