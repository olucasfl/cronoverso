import type { HeroId } from "../core/types";

/** Texto da aba Lore do lobby: a história resumida do herói, a visão geral de como ele joga e os pontos fortes e fracos. */
export interface HeroLore {
  /** Um parágrafo por item, curtos. */
  historia: string[];
  /** Linha de destaque sob o título (quem ele é fora da luta). */
  identidade: string;
  estilo: string;
  dificuldade: "Fácil" | "Média" | "Difícil";
  /** Com quem combina e quem atrapalha. */
  combina: string;
  sofre: string;
  fortes: string[];
  fracos: string[];
  curiosidade: string;
}

export const LORE: Record<HeroId, HeroLore> = {
  optimus: {
    identidade: "Optimus Prime · o comandante que vira caminhão",
    historia: [
      "Na Arena, ele chega como um robô de combate com dois equipamentos: um canhão de íons para a distância e um machado de energon para o corpo a corpo. A troca leva um instante, então vale escolher a arma antes da luta.",
      "Quando o espaço aperta, ele se transforma em caminhão: atravessa a luta em linha reta, lança quem estiver no caminho e volta ao robô do outro lado.",
    ],
    estilo: "Versátil e direto. Escolhe a arma pela distância e usa o caminhão para atravessar a luta e lançar quem estiver no caminho.",
    dificuldade: "Média",
    combina: "Heróis que seguram o inimigo no lugar: o Atropelar e o Machado no Chão acertam melhor em alvos presos.",
    sofre: "Quem se mexe de lado e atira de longe: o Atropelar vai em linha reta e o caminhão não desvia.",
    fortes: ["Canhão e machado cobrem todas as distâncias", "Atropelar lança os inimigos para o alto e reposiciona", "Comboio Supremo dá velocidade, resistência e imunidade a controle"],
    fracos: ["Não voa e não tem defesa: o Rolamento é a única saída", "A troca de arma leva 0,35 s sem atacar", "O Atropelar e o Comboio são previsíveis em linha reta"],
    curiosidade: "A transformação do jogo usa os próprios painéis do modelo: rodas, cabine e braços deslizam até virar o caminhão.",
  },
  bastiao: {
    identidade: "Steve Rogers · o soldado que virou símbolo",
    historia: [
      "Steve Rogers era um garoto franzino do Brooklyn que tentou se alistar na Segunda Guerra e foi recusado várias vezes. O Dr. Erskine viu nele o que importava: coragem e caráter. O soro do Supersoldado deu ao corpo o que o coração já tinha.",
      "Ele lutou na frente de batalha com um escudo de vibranium, até cair no gelo do Ártico. Setenta anos depois acordou em um mundo que não conhecia, e foi ali que virou o líder que reúne os Vingadores quando tudo desaba.",
    ],
    estilo: "Linha de frente. Apanha no escudo, devolve na hora e segura o espaço para o time avançar.",
    dificuldade: "Média",
    combina: "Qualquer herói de dano que precise de cobertura: ele abre a luta e protege quem vem atrás.",
    sofre: "Atiradores aéreos que nunca chegam perto, e alvos rápidos que não esperam o golpe do escudo.",
    fortes: ["Muita vida e defesa: a Muralha de Vibranium absorve e devolve o dano", "Escudo que ricocheteia e acerta mais de um alvo", "Controla o espaço e dá cobertura ao time"],
    fracos: ["Não voa", "O ataque básico tem alcance curto", "Com o escudo quebrado fica exposto por 6 s"],
    curiosidade: "O escudo não é lançado só para causar dano: bem usado, serve também como parede e como resposta ao que vem de frente.",
  },
  estrondo: {
    identidade: "Thor Odinson · o trovão de Asgard",
    historia: [
      "Thor é o filho de Odin, herdeiro do trono de Asgard e portador do Mjölnir, um martelo forjado em uma estrela que só aceita quem for digno. Orgulhoso e impetuoso, foi enviado à Terra como castigo para aprender humildade.",
      "Foi entre os humanos que ele entendeu o que é proteger os outros antes de si mesmo. Desde então luta ao lado dos Vingadores, chamando raios e tempestades contra qualquer ameaça aos Nove Reinos.",
    ],
    estilo: "Lutador de dano em área. Acumula carga elétrica nos inimigos e detona tudo de uma vez.",
    dificuldade: "Média",
    combina: "Times que seguram os inimigos juntos: quanto mais gente no mesmo lugar, maior o estrago.",
    sofre: "Inimigos que se espalham e se escondem: a Carga Estática dura só 4 s e some fora do alcance.",
    fortes: ["O maior índice de dano do elenco, com dano em área", "Voo do Martelo em linha quase reta para entrar e sair da luta", "Barreira de Tempestade bloqueia boa parte do dano frontal"],
    fracos: ["Depende de acumular pilhas de Carga Estática para o dano alto", "O Golpe Trovão e a Ultimate mostram o círculo no chão 0,6 s antes: dá tempo de esquivar", "Com o martelo arremessado, o ataque básico fica indisponível"],
    curiosidade: "Com 3 pilhas no alvo, o Golpe Trovão ou o Arremesso do Mjölnir causam quase o dobro do dano.",
  },
  colosso: {
    identidade: "Bruce Banner · o cientista que não pode ficar com raiva",
    historia: [
      "Bruce Banner era um físico nuclear brilhante, até que um experimento com raios gama saiu errado e ele se jogou na frente da explosão para salvar um garoto. Sobreviveu, mas algo ficou dentro dele: quando a raiva sobe, o corpo cresce, a pele fica verde e quem aparece é o Hulk.",
      "Os dois nunca concordaram sobre nada. Bruce quer paz; o Hulk quer que o deixem em paz. Com o tempo, os Vingadores aprenderam que o melhor lugar para ele é bem na frente de tudo o que é grande e perigoso demais para os outros.",
    ],
    estilo: "Brigador de perto. Anda direto para cima, aguenta o que vier e fica mais forte a cada soco que dá e que leva.",
    dificuldade: "Fácil",
    combina: "Times com quem atira de longe: ele puxa a atenção, quebra a formação inimiga e abre espaço para os outros.",
    sofre: "Quem atira e se afasta: ele não tem nenhum ataque à distância, só saltos e investidas que dá para ler.",
    fortes: ["A maior vida do elenco e golpes que atingem em área", "A Fúria cresce com o combate e vira dano e velocidade", "Salto Esmagador e Investida fecham a distância rápido", "O Agarrão tira um inimigo da luta e o usa como projétil"],
    fracos: ["Nenhum ataque à distância", "O círculo do Salto aparece desde o início: dá para sair", "Bater na parede com a Investida o deixa atordoado", "Corpo grande: é fácil de acertar"],
    curiosidade: "Correr em linha reta enche o Embalo e vale até 30% de velocidade; virar de lado joga tudo fora.",
  },
  armadura: {
    identidade: "Tony Stark · gênio, bilionário e inventor",
    historia: [
      "Tony Stark herdou uma fábrica de armas e a vida de excessos que vem com ela. Capturado e ferido no Afeganistão, construiu com os próprios destroços a primeira armadura para escapar e, de quebra, um reator que mantém seu coração funcionando.",
      "Ao voltar, abandonou o ramo de armas e passou a aperfeiçoar a armadura. O Homem de Ferro nasceu como uma forma de consertar o que a sua própria empresa causou.",
    ],
    estilo: "Atirador aéreo. Fica no ar, mantém distância e escolhe o momento de cada rajada.",
    dificuldade: "Difícil",
    combina: "Times com um tanque na frente: ele atira por cima enquanto o aliado segura os inimigos.",
    sofre: "Quem alcança o ar e quem cola nele: sem cobertura, ele é um alvo grande.",
    fortes: ["Voo e alcance: dá para escolher onde lutar", "Poderes voltam mais rápido no ar", "Unibeam e Micro-Mísseis resolvem trocas decisivas"],
    fracos: ["Combustível limitado no voo", "Sem cobertura, fica exposto", "Exige boa mira e boa gestão de poderes"],
    curiosidade: "O Overdrive acelera os poderes por alguns segundos: guarde para a luta que decide o round.",
  },
  tecelao: {
    identidade: "Peter Parker · o vizinho amigo",
    historia: [
      "Peter Parker era um estudante de Nova York, esperto e meio deslocado, até ser picado por uma aranha radioativa. Ganhou força, reflexos e o sentido de perigo que o avisa antes de o golpe chegar.",
      "Perdeu o tio Ben por não agir quando podia, e daí vem a frase que o guia: com grandes poderes vêm grandes responsabilidades. Entre as aulas e as contas, ele balança pelos prédios para ajudar quem precisa.",
    ],
    estilo: "Assassino e mobilidade. Marca, entra rápido, fecha o golpe e sai antes da resposta.",
    dificuldade: "Difícil",
    combina: "Qualquer time: ele isola o alvo mais frágil e cria espaço para quem atira.",
    sofre: "Alvos com muita vida que ficam juntos de aliados, e quem tem área para pegar quem entra.",
    fortes: ["A melhor mobilidade do jogo: balanço de teia, esquiva e escalada", "Campo de Teia impede o voo de quem tenta escapar", "Aderência permite lutar em paredes e tetos"],
    fracos: ["A menor vida do elenco (235 HP)", "A teia não impede de atirar", "Exige leitura do mapa e bom tempo de entrada"],
    curiosidade: "Marque com o Casulo, entre com o Estilingue e feche com o golpe: é a sequência clássica dele.",
  },
};
