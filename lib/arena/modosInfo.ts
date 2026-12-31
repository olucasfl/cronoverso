import type { GameModeId } from "./core/types";

/** Texto completo de cada modo para a tela "Modos": objetivo em uma frase, números-chave, passo a passo e dicas. */
export interface ModoInfo { objetivo: string; chaves: { rotulo: string; valor: string }[]; passos: string[]; dicas: string[] }

export const MODO_INFO: Record<GameModeId, ModoInfo> = {
  treino: {
    objetivo: "Aprender o herói sem pressão: sem tempo, sem placar e sem contagem.",
    chaves: [{ rotulo: "Jogadores", valor: "Solo" }, { rotulo: "Tempo", valor: "Livre" }, { rotulo: "Alvos", valor: "3 bonecos" }],
    passos: ["Você entra jogando, sem contagem.", "Três alvos: um parado (12 m), um em zigue-zague (18 m) e um que atira (24 m).", "Vida e recargas voltam depois de 2 s fora de combate.", "H troca de herói na hora e U enche a Ultimate para testar."],
    dicas: ["Use o medidor de DPS para comparar combinações.", "Treino é solo: com gente na sala ele fica bloqueado."],
  },
  duelo: {
    objetivo: "Vencer duas rodadas de um contra um.",
    chaves: [{ rotulo: "Jogadores", valor: "1v1" }, { rotulo: "Rodada", valor: "90 s" }, { rotulo: "Vence com", valor: "2 rodadas" }],
    passos: ["Cada rodada começa com contagem 3, 2, 1.", "Quem zerar a vida do rival ganha a rodada.", "Sem vencedor no tempo: Morte Súbita, com um anel de energia fechando a arena.", "Orbe de cura no centro (+100 HP) e duas orbes de Ultimate (+25%)."],
    dicas: ["Controle o centro: a orbe de cura decide trocações longas.", "Guarde a Ultimate para a Morte Súbita."],
  },
  arena2v2: {
    objetivo: "Vencer duas rodadas em dupla, reanimando o parceiro.",
    chaves: [{ rotulo: "Jogadores", valor: "2v2" }, { rotulo: "Rodada", valor: "120 s" }, { rotulo: "Vence com", valor: "2 rodadas" }],
    passos: ["Aliado caído deixa um sinalizador por 6 s.", "Fique perto dele por 2,5 s sem tomar dano para reviver com 50% de vida.", "Duas orbes de cura (+100 HP) e orbes de Ultimate espalhadas.", "Se o tempo acabar, Morte Súbita como no duelo."],
    dicas: ["Revive só quando o inimigo está longe ou ocupado.", "Combine poderes de controle com o dano do parceiro."],
  },
  dominacao: {
    objetivo: "Encher a barra de controle da zona central antes do outro time.",
    chaves: [{ rotulo: "Jogadores", valor: "3v3" }, { rotulo: "Partida", valor: "4 min" }, { rotulo: "Meta", valor: "100%" }],
    passos: ["Segure sozinho a zona central de 8 m: +1,5% por segundo.", "Os dois times dentro: zona em disputa, ninguém pontua.", "Quem cai renasce na base em 5 s, com 2 s de proteção.", "Prorrogação se o rival ainda estiver pontuando no fim do tempo."],
    dicas: ["Não entre na zona sozinho: espere o time.", "Poderes de área valem muito dentro da zona."],
  },
  caos: {
    objetivo: "Ser o primeiro a chegar a 12 abates, ou ter mais abates em 3 minutos.",
    chaves: [{ rotulo: "Jogadores", valor: "4 (todos contra todos)" }, { rotulo: "Partida", valor: "3 min" }, { rotulo: "Meta", valor: "12 abates" }],
    passos: ["Cada abate cura 60 HP e reduz 2 s das recargas.", "Renasce em 3 s, longe da briga.", "Derrubar o líder dá +15% de Ultimate.", "Prorrogação: o próximo abate decide."],
    dicas: ["Deixe dois lutarem e entre no fim.", "O líder vira alvo de todo mundo: não precisa ser o primeiro cedo."],
  },
  horda: {
    objetivo: "Sobreviver ao maior número de ondas com o esquadrão.",
    chaves: [{ rotulo: "Jogadores", valor: "Até 4 aliados" }, { rotulo: "Intervalo", valor: "8 s" }, { rotulo: "Chefes", valor: "a cada 5 ondas" }],
    passos: ["Batedores rápidos, atiradores que flutuam e blindados com escudo frontal.", "A cada 5 ondas aparecem chefes: variantes sombrias dos heróis com 3x de vida.", "No intervalo de 8 s pegue as orbes e se reposicione.", "Se todos caírem, a partida termina e o recorde é salvo."],
    dicas: ["Fique perto dos aliados: o sinalizador revive.", "Cada portão da arena solta um tipo de inimigo: observe o aviso."],
  },
};
