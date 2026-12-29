import type { DifficultyInfo, GameModeInfo } from "./types";

export const MODES: GameModeInfo[] = [
  { id: "treino", nome: "Treino livre", resumo: "Sala de simulação com bonecos, medidor de DPS e vida que se regenera.", jogadores: "Solo" },
  { id: "duelo", nome: "Duelo 1v1", resumo: "Você contra um herói controlado pela máquina. Melhor de 3 rodadas.", jogadores: "1v1" },
  { id: "arena2v2", nome: "Arena 2v2", resumo: "Dupla com um aliado da máquina contra outra dupla. Orbes de cura nos cantos.", jogadores: "2v2" },
  { id: "dominacao", nome: "Dominação", resumo: "Segure a zona central para encher a barra antes do outro time.", jogadores: "3v3" },
  { id: "caos", nome: "Caos todos contra todos", resumo: "Cinco heróis, ninguém é aliado. Vence quem chegar primeiro a 10 abates.", jogadores: "1x4" },
  { id: "horda", nome: "Horda infinita", resumo: "Ondas cada vez maiores de inimigos. Quanto você aguenta?", jogadores: "Solo" },
];

export const DIFFICULTIES: DifficultyInfo[] = [
  { id: "facil", nome: "Fácil", resumo: "Reage devagar, erra a mira e quase não usa guarda." },
  { id: "medio", nome: "Médio", resumo: "Reação humana, mira razoável, usa esquiva e guarda." },
  { id: "dificil", nome: "Difícil", resumo: "Reage rápido, mira bem e guarda a Ultimate para o momento certo." },
];

export interface RosterSlot { nome: string; hero: import("./types").HeroId | null; team: "ally" | "foe" | "solo"; rotulo: string }

const ORDER: import("./types").HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo"];

/** Quem aparece na partida de cada modo: o jogador e os bots (heróis escolhidos em sequência, sem repetir o seu). */
export function rosterFor(mode: import("./types").GameModeId, hero: import("./types").HeroId): RosterSlot[] {
  const others = ORDER.filter((h) => h !== hero);
  const bot = (i: number, team: RosterSlot["team"], label = ""): RosterSlot => ({ nome: `Bot ${i + 1}`, hero: others[i % others.length], team, rotulo: label });
  const you: RosterSlot = { nome: "Você", hero, team: "ally", rotulo: "Você" };
  switch (mode) {
    case "treino": return [you, { nome: "Boneco de treino", hero: null, team: "foe", rotulo: "Alvo" }, { nome: "Boneco de treino", hero: null, team: "foe", rotulo: "Alvo" }];
    case "duelo": return [you, bot(0, "foe", "Rival")];
    case "arena2v2": return [you, bot(0, "ally", "Aliado"), bot(1, "foe", "Rival"), bot(2, "foe", "Rival")];
    case "dominacao": return [you, bot(0, "ally", "Aliado"), bot(1, "ally", "Aliado"), bot(2, "foe", "Rival"), bot(0, "foe", "Rival"), bot(1, "foe", "Rival")];
    case "caos": return [you, bot(0, "solo"), bot(1, "solo"), bot(2, "solo"), bot(0, "solo")];
    case "horda": return [you, { nome: "Ondas de inimigos", hero: null, team: "foe", rotulo: "Horda" }];
  }
}
