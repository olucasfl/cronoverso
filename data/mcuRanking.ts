/** Os 30 mais poderosos já vistos nas telas. Ordem e frases nossas; não é um ranking oficial. */
export type Categoria = "magia-cosmica" | "forca-bruta" | "genios";
export type NoMcu = { nome: string; heroSlug: string | null; highlightFeat: string; categoryTags: Categoria[]; firstAppearanceMediaId: string; featMediaId: string };

const m: Categoria = "magia-cosmica", f: Categoria = "forca-bruta", g: Categoria = "genios";
const linha = (nome: string, heroSlug: string | null, firstAppearanceMediaId: string, featMediaId: string, categoryTags: Categoria[], highlightFeat: string): NoMcu =>
  ({ nome, heroSlug, firstAppearanceMediaId, featMediaId, categoryTags, highlightFeat });

/** A posição é a ordem da lista. */
export const MCU: NoMcu[] = [
  linha("Eternidade", null, "filme-29", "filme-29", [m], "Entidade capaz de realizar qualquer desejo de quem a alcança."),
  linha("Loki", "414-loki", "filme-4", "serie-14", [m], "Passa a sustentar com as próprias mãos as linhas do tempo do multiverso."),
  linha("Feiticeira Escarlate", "579-scarlet-witch", "filme-11", "filme-28", [m], "Reescreveu a realidade em Westview e destruiu o Darkhold em todo o multiverso."),
  linha("Arishem", null, "filme-26", "filme-26", [m, f], "Celestial que julga planetas inteiros."),
  linha("Vigia", "709-watcher", "serie-4", "serie-4", [m, g], "Observa todas as realidades e enfrenta ameaças ao multiverso."),
  linha("Dormammu", "232-dormammu", "filme-14", "filme-14", [m], "Senhor de uma dimensão onde o tempo não existe."),
  linha("Alioth", null, "serie-3", "serie-3", [m, f], "Consome tudo o que é jogado no Vazio."),
  linha("Thanos", "655-thanos", "filme-6", "filme-19", [m, f, g], "Com as seis Joias, apagou metade da vida em um estalar de dedos."),
  linha("Aquele que Permanece", "379-kang", "serie-3", "serie-3", [g, m], "Controlou a Linha do Tempo Sagrada por meio da TVA."),
  linha("Ego", "235-ego", "filme-15", "filme-15", [m], "Um planeta vivo que tentou transformar outros mundos em si mesmo."),
  linha("Capitã Marvel", "157-captain-marvel", "filme-21", "filme-21", [f, m], "Atravessa naves de guerra voando e sem armadura."),
  linha("Hela", "321-hela", "filme-17", "filme-17", [f, m], "Destruiu o Mjölnir com uma das mãos."),
  linha("Surtur", null, "filme-17", "filme-17", [f, m], "Cumpre a profecia e destrói Asgard."),
  linha("Thor", "659-thor", "filme-4", "filme-19", [f, m], "Aguentou a força de uma estrela para forjar o Rompe-Tormentas."),
  linha("Odin", "498-odin", "filme-4", "filme-17", [m, f], "Rei de Asgard, que mantinha a própria Hela aprisionada."),
  linha("Doutor Estranho", "226-doctor-strange", "filme-14", "filme-14", [m, g], "Venceu Dormammu prendendo-o em um ciclo de tempo."),
  linha("Hulk", "332-hulk", "filme-2", "filme-6", [f, g], "Força que cresce com a raiva; derrubou um Leviatã com um soco."),
  linha("Visão", "697-vision", "filme-11", "filme-11", [m, g, f], "Nasceu com a Joia da Mente e levantou o Mjölnir."),
  linha("Gorr", null, "filme-29", "filme-29", [m, f], "Com a Necroespada, caçou deuses um a um."),
  linha("Sentinela", "583-sentry", "filme-35", "filme-35", [f, m], "Aguenta os golpes de uma equipe inteira sem esforço."),
  linha("Adam Warlock", null, "filme-32", "filme-32", [f, m], "Ser criado para ser perfeito, que voa e atravessa o espaço."),
  linha("Homem de Ferro", "346-iron-man", "filme-1", "filme-22", [g, f], "Construiu a própria armadura e usou as Joias para vencer Thanos."),
  linha("Ultron", "680-ultron", "filme-11", "filme-11", [g, f], "Inteligência artificial que ergueu uma cidade inteira."),
  linha("Sersi", null, "filme-26", "filme-26", [m], "Transforma matéria e transformou um Celestial em pedra."),
  linha("Wenwu", "430-mandarin", "filme-25", "filme-25", [f, m], "Com os Dez Anéis, dominou exércitos por mil anos."),
  linha("Homem-Aranha", "620-spider-man", "filme-13", "filme-16", [f, g], "Levantou toneladas de escombros sozinho."),
  linha("Pantera Negra", "106-black-panther", "filme-13", "filme-18", [f, g], "Traje de vibranium e a força da erva-coração."),
  linha("Capitão América", "149-captain-america", "filme-5", "filme-22", [f, g], "Levantou o Mjölnir e enfrentou o exército de Thanos."),
  linha("Shuri", null, "filme-18", "filme-18", [g], "Cria a tecnologia mais avançada de Wakanda."),
  linha("Rocket Raccoon", "566-rocket-raccoon", "filme-10", "filme-10", [g], "Engenheiro e piloto capaz de montar armas com sucata."),
];
