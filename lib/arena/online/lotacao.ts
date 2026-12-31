import type { Membro, Sala } from "./tipos.ts";

/** No lobby cabem 4 (pessoas e bots juntos); com a partida rolando, quem chega vira espectador, até 8. */
export const MAX_JOGADORES = 4;
export const MAX_ESPECTADORES = 8;

export interface Lotacao { jogadores: number; espectadores: number; cheia: boolean; aviso: string }

export function lotacao(sala: Pick<Sala, "status"> | null, membros: Pick<Membro, "team">[]): Lotacao {
  const espectadores = membros.filter((m) => m.team === "spec").length;
  const jogadores = membros.length - espectadores;
  const naPartida = sala?.status === "playing";
  const cheia = naPartida ? espectadores >= MAX_ESPECTADORES : jogadores >= MAX_JOGADORES;
  const aviso = naPartida ? `A sala já tem ${MAX_ESPECTADORES} espectadores.` : `O grupo está cheio (${MAX_JOGADORES}/${MAX_JOGADORES}). Remova alguém para convidar.`;
  return { jogadores, espectadores, cheia, aviso };
}
