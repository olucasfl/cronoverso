import type { DifficultyInfo, GameModeInfo } from "./types";

/** Regras resumidas de cada modo: aparecem no cartão do lobby e no menu de pausa. */
export const MODE_RULES: Record<string, string[]> = {
  treino: ["Sem tempo: vida e recargas voltam depois de 2 s fora de combate.", "H troca de herói na hora; U enche a Ultimate; T liga a recarga rápida (recargas 5× mais depressa).", "3 alvos a 12, 18 e 24 m: um parado, um em zigue-zague e um que atira.", "Dano total e DPS aparecem em cima de cada alvo."],
  duelo: ["Melhor de 3: 2 rodadas vencem.", "90 s por rodada, com contagem 3, 2, 1, LUTEM!", "Sem vencedor no tempo: Morte Súbita, um anel de energia fecha a arena.", "Orbe de cura no centro (+100 HP) e 2 orbes de Ultimate (+25%)."],
  arena2v2: ["Melhor de 3: 2 rodadas vencem.", "120 s por rodada e Morte Súbita se o tempo acabar.", "Aliado caído deixa um sinalizador por 6 s: fique perto 2,5 s sem tomar dano para reviver com 50% de vida.", "2 orbes de cura (+100 HP) e 1 de Ultimate (+30%) no centro."],
  dominacao: ["4 minutos ou 100% de controle.", "Segure sozinho a zona central de 8 m: +1,5% por segundo.", "Os dois times dentro: zona em disputa, ninguém pontua.", "Renasce na base em 5 s com 2 s de proteção.", "Prorrogação se o rival estiver na zona quando você chegar a 99%."],
  caos: ["Você contra 3 rivais: 12 abates ou mais abates em 3 minutos.", "Renasce em 3 s, longe da briga.", "Cada abate cura 60 HP e reduz 2 s das recargas.", "Derrubar o líder dá +15% de Ultimate."],
  horda: ["Você e 3 aliados contra ondas sem fim.", "Batedores rápidos, atiradores que flutuam e blindados com escudo frontal.", "A cada 5 ondas, chefes: variantes sombrias dos heróis com 3x de vida.", "Intervalo de 8 s entre ondas: orbes e aliados caídos voltam.", "O recorde de onda e de abates fica salvo."],
};

export const MODES: GameModeInfo[] = [
  { id: "treino", nome: "Treino livre", resumo: "Sala de simulação com bonecos, medidor de DPS e vida que se regenera.", jogadores: "Solo" },
  { id: "duelo", nome: "Duelo 1v1", resumo: "Você contra um herói controlado pela máquina. Melhor de 3 rodadas.", jogadores: "1v1" },
  { id: "arena2v2", nome: "Arena 2v2", resumo: "Dupla com um aliado da máquina contra outra dupla. Aliados caídos podem ser revividos.", jogadores: "2v2" },
  { id: "dominacao", nome: "Dominação", resumo: "Segure a zona central para encher a barra antes do outro time. 4 minutos.", jogadores: "3v3" },
  { id: "caos", nome: "Caos todos contra todos", resumo: "Quatro heróis, ninguém é aliado. Vence quem chegar primeiro a 12 abates.", jogadores: "1x3" },
  { id: "horda", nome: "Horda infinita", resumo: "Você e 3 aliados contra ondas e chefes. Quanto vocês aguentam?", jogadores: "4 aliados" },
];

export const DIFFICULTIES: DifficultyInfo[] = [
  { id: "facil", nome: "Fácil", resumo: "Reage devagar, erra a mira e quase não usa guarda." },
  { id: "medio", nome: "Médio", resumo: "Reação humana, mira razoável, usa esquiva e guarda." },
  { id: "dificil", nome: "Difícil", resumo: "Reage rápido, mira bem e guarda a Ultimate para o momento certo." },
];

export interface RosterSlot { nome: string; hero: import("./types").HeroId | null; team: "ally" | "foe" | "solo"; rotulo: string }

const ORDER: import("./types").HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo", "colosso", "optimus"];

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
    case "caos": return [you, bot(0, "solo"), bot(1, "solo"), bot(2, "solo")];
    case "horda": return [you, bot(0, "ally", "Aliado"), bot(1, "ally", "Aliado"), bot(2, "ally", "Aliado"), { nome: "Ondas de inimigos", hero: null, team: "foe", rotulo: "Horda" }];
  }
}
