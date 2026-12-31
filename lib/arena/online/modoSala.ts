import type { GameModeId } from "../core/types.ts";

/** Modos que o banco aceita numa sala (`rooms_mode_chk` na migration 002). O Treino é solo e fica de fora. */
export const MODOS_DE_SALA: readonly GameModeId[] = ["duelo", "arena2v2", "dominacao", "caos", "horda"];

/** Modo da sala criada ao convidar alguém: o do lobby, ou Caos (o padrão do banco) quando o lobby está no Treino. */
export function modoParaSala(mode: GameModeId): GameModeId {
  return MODOS_DE_SALA.includes(mode) ? mode : "caos";
}
