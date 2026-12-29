import type { Difficulty, GameModeId, HeroId } from "../core/types";

export type TimeSala = "a" | "b" | "ffa" | "coop" | "spec";

export type Sala = {
  id: string; code: string; host: string; mode: GameModeId; map: string | null; difficulty: Difficulty;
  status: "lobby" | "playing" | "closed"; round_live?: boolean;
};

/** Uma vaga da sala: pessoa (user_id) ou bot (bot_name). */
export type Membro = {
  id: string; room_id: string; user_id: string | null; bot_name: string | null; hero: HeroId;
  team: TimeSala; slot: number | null; ready: boolean; joined_at: string;
};

export type Convite = { id: string; room_id: string; from_user: string; to_user: string; status: string; created_at: string };

/** Quem é quem na tela: nome e foto vêm de `social.profiles`. */
export type Quem = { id: string; username: string | null; display_name: string; avatar: string | null };

export type Atividade = "lobby" | "sala" | "partida" | "site";
