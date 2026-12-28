import type { Personagem } from "../lib/cronoverso.ts";

// Texto nosso. Intro sem spoiler; cada capítulo só abre para quem viu o título.
export const PERSONAGENS: Personagem[] = [
  {
    "id": "tony-stark",
    "nome": "Tony Stark",
    "codinome": "Homem de Ferro",
    "lado": "herói",
    "ator": "Robert Downey Jr.",
    "poder": "repulsor",
    "intro": "Engenheiro genial, herdeiro das Indústrias Stark e dono de um ego do tamanho do próprio talento. Não tem superpoderes: tem a armadura que ele mesmo constrói e nunca para de melhorar.",
    "aparicoes": [
      {
        "titulo": "filme-1"
      },
      {
        "titulo": "filme-2",
        "surpresa": true
      },
      {
        "titulo": "filme-3"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-16"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-1",
        "texto": "Sequestrado, constrói a primeira armadura em uma caverna com a ajuda de Yinsen. Ao voltar, encerra a fabricação de armas e, no fim, revela ao mundo: \"Eu sou o Homem de Ferro\"."
      },
      {
        "titulo": "filme-6",
        "texto": "Carrega um míssil nuclear pelo portal sobre Nova York. A queda deixa marcas que ele leva para os filmes seguintes."
      },
      {
        "titulo": "filme-11",
        "texto": "Tenta criar um escudo para o planeta e acaba dando origem a Ultron."
      },
      {
        "titulo": "filme-13",
        "texto": "Apoia o Tratado de Sokovia e descobre que o Soldado Invernal matou os pais dele."
      },
      {
        "titulo": "filme-22",
        "texto": "Volta para consertar o que o estalo desfez e usa as Joias para derrotar Thanos, ao custo da própria vida."
      }
    ]
  },
  {
    "id": "steve-rogers",
    "nome": "Steve Rogers",
    "codinome": "Capitão América",
    "lado": "herói",
    "ator": "Chris Evans",
    "poder": "escudo",
    "intro": "Um rapaz franzino do Brooklyn que se recusava a fugir de uma briga. Um soro experimental deu a ele o corpo à altura da coragem.",
    "aparicoes": [
      {
        "titulo": "filme-5"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-8",
        "surpresa": true
      },
      {
        "titulo": "filme-9"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-16",
        "surpresa": true
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-5",
        "texto": "Vira o Capitão América na Segunda Guerra e derruba um avião no gelo para salvar Nova York. Acorda quase 70 anos depois."
      },
      {
        "titulo": "filme-9",
        "texto": "Descobre que a Hidra cresceu dentro da S.H.I.E.L.D. e que o Soldado Invernal é Bucky."
      },
      {
        "titulo": "filme-13",
        "texto": "Recusa o Tratado de Sokovia e rompe com Tony para proteger Bucky."
      },
      {
        "titulo": "filme-22",
        "texto": "Devolve as Joias ao passado, decide viver a própria vida e, já idoso, entrega o escudo a Sam."
      }
    ]
  },
  {
    "id": "thor",
    "nome": "Thor",
    "codinome": "Deus do Trovão",
    "lado": "herói",
    "ator": "Chris Hemsworth",
    "poder": "raio",
    "intro": "Príncipe de Asgard, poderoso e impulsivo. A história dele é a de um guerreiro aprendendo o que significa merecer.",
    "aparicoes": [
      {
        "titulo": "filme-4"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-8"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-14",
        "surpresa": true
      },
      {
        "titulo": "filme-17"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-4",
        "texto": "Banido para a Terra sem o martelo, só o recupera quando aceita se sacrificar pelos outros."
      },
      {
        "titulo": "filme-17",
        "texto": "Perde o Mjolnir, o pai e um olho, e descobre que o poder do trovão é dele, não da arma. Asgard é destruída para deter Hela."
      },
      {
        "titulo": "filme-19",
        "texto": "Forja o Rompe-Tormentas e acerta Thanos no peito, mas não a tempo de impedir o estalo."
      },
      {
        "titulo": "filme-22",
        "texto": "Afundado na culpa, reencontra a mãe no passado e deixa o trono para Valquíria."
      }
    ]
  },
  {
    "id": "natasha",
    "nome": "Natasha Romanoff",
    "codinome": "Viúva Negra",
    "lado": "herói",
    "ator": "Scarlett Johansson",
    "poder": "impacto",
    "intro": "Espiã formada desde criança em um programa brutal. Luta sem poderes e tenta equilibrar o que chama de dívidas do passado.",
    "aparicoes": [
      {
        "titulo": "filme-3"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-9"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-24"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-9",
        "texto": "Joga na internet os segredos da S.H.I.E.L.D. e da Hidra, inclusive os dela."
      },
      {
        "titulo": "filme-24",
        "texto": "Reencontra a família de fachada, incluindo a irmã Yelena, e destrói a Sala Vermelha."
      },
      {
        "titulo": "filme-22",
        "texto": "Em Vormir, dá a própria vida para que os Vingadores consigam a Joia da Alma."
      }
    ]
  },
  {
    "id": "bruce",
    "nome": "Bruce Banner",
    "codinome": "Hulk",
    "lado": "herói",
    "ator": "Mark Ruffalo",
    "poder": "impacto",
    "intro": "Cientista brilhante que convive com o Hulk, uma força que aparece quando ele perde o controle. No primeiro filme solo, o papel é de Edward Norton.",
    "aparicoes": [
      {
        "titulo": "filme-2"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-17"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-25",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-17",
        "texto": "Passa dois anos preso na forma do Hulk, lutando como gladiador em Sakaar."
      },
      {
        "titulo": "filme-22",
        "texto": "Une a mente de Banner ao corpo do Hulk e faz o estalo que traz todos de volta."
      }
    ]
  },
  {
    "id": "clint",
    "nome": "Clint Barton",
    "codinome": "Gavião Arqueiro",
    "lado": "herói",
    "ator": "Jeremy Renner",
    "poder": "impacto",
    "intro": "Arqueiro da S.H.I.E.L.D. que não erra. É o Vingador mais pé no chão da equipe.",
    "aparicoes": [
      {
        "titulo": "filme-4",
        "surpresa": true
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "serie-5"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-11",
        "texto": "Revela a família que mantinha escondida em uma fazenda."
      },
      {
        "titulo": "filme-22",
        "texto": "Perde a família no estalo, vira o vigilante Ronin e sobrevive à disputa em Vormir."
      },
      {
        "titulo": "serie-5",
        "texto": "Treina Kate Bishop enquanto o passado como Ronin volta para cobrar."
      }
    ]
  },
  {
    "id": "peter-parker",
    "nome": "Peter Parker",
    "codinome": "Homem-Aranha",
    "lado": "herói",
    "ator": "Tom Holland",
    "poder": "teia",
    "intro": "Um adolescente do Queens com sentidos e força de aranha, tentando ser herói sem largar a escola.",
    "aparicoes": [
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-16"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-23"
      },
      {
        "titulo": "filme-27"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-16",
        "texto": "Aprende a ser herói sem depender da armadura que ganhou de Tony e derrota o Abutre."
      },
      {
        "titulo": "filme-23",
        "texto": "Mysterio o incrimina e revela a identidade dele ao mundo."
      },
      {
        "titulo": "filme-27",
        "texto": "Um feitiço dá errado e abre o multiverso. No fim, todos esquecem quem é Peter Parker."
      }
    ]
  },
  {
    "id": "wanda",
    "nome": "Wanda Maximoff",
    "codinome": "Feiticeira Escarlate",
    "lado": "anti-herói",
    "ator": "Elizabeth Olsen",
    "poder": "caos",
    "intro": "Jovem de Sokovia com poderes que mexem com a mente e a realidade, e com perdas que ela carrega desde criança.",
    "aparicoes": [
      {
        "titulo": "filme-9",
        "surpresa": true
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "serie-1"
      },
      {
        "titulo": "filme-28"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-11",
        "texto": "Começa ao lado de Ultron e muda de lado. O irmão, Pietro, morre na batalha."
      },
      {
        "titulo": "filme-19",
        "texto": "Destrói a Joia da Mente em Visão para detê-lo, mas Thanos volta no tempo e a arranca."
      },
      {
        "titulo": "serie-1",
        "texto": "Em luto, cria uma vida inteira em Westview e assume o nome de Feiticeira Escarlate."
      },
      {
        "titulo": "filme-28",
        "texto": "Corrompida pelo Darkhold, caça America Chavez para alcançar os filhos em outro universo."
      }
    ]
  },
  {
    "id": "visao",
    "nome": "Visão",
    "codinome": "Visão",
    "lado": "herói",
    "ator": "Paul Bettany",
    "poder": "foton",
    "intro": "Um ser sintético que tenta entender o que é ser humano.",
    "aparicoes": [
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "serie-1"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-11",
        "texto": "Nasce da Joia da Mente, da inteligência J.A.R.V.I.S. e de um corpo que Ultron queria para si."
      },
      {
        "titulo": "filme-19",
        "texto": "Morre quando Thanos arranca a Joia da Mente."
      },
      {
        "titulo": "serie-1",
        "texto": "Uma versão dele existe dentro da ilusão de Westview."
      }
    ]
  },
  {
    "id": "strange",
    "nome": "Stephen Strange",
    "codinome": "Doutor Estranho",
    "lado": "herói",
    "ator": "Benedict Cumberbatch",
    "poder": "magia",
    "intro": "Um neurocirurgião arrogante que, atrás de cura para as próprias mãos, encontra as artes místicas.",
    "aparicoes": [
      {
        "titulo": "filme-14"
      },
      {
        "titulo": "filme-17",
        "surpresa": true
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-27"
      },
      {
        "titulo": "filme-28"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-14",
        "texto": "Aprende magia em Kamar-Taj e vence Dormammu prendendo os dois em um laço de tempo."
      },
      {
        "titulo": "filme-19",
        "texto": "Enxerga milhões de futuros, vê um só com vitória e entrega a Joia do Tempo."
      }
    ]
  },
  {
    "id": "tchalla",
    "nome": "T'Challa",
    "codinome": "Pantera Negra",
    "lado": "herói",
    "ator": "Chadwick Boseman",
    "poder": "impacto",
    "intro": "Príncipe de Wakanda, nação que escondeu do mundo a tecnologia mais avançada do planeta.",
    "aparicoes": [
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-18"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-13",
        "texto": "Perde o pai em um atentado e abre mão da vingança."
      },
      {
        "titulo": "filme-18",
        "texto": "Enfrenta Killmonger pelo trono e decide abrir Wakanda ao mundo."
      }
    ]
  },
  {
    "id": "carol",
    "nome": "Carol Danvers",
    "codinome": "Capitã Marvel",
    "lado": "herói",
    "ator": "Brie Larson",
    "poder": "foton",
    "intro": "Piloto da Força Aérea que ganhou um poder cósmico e passou anos sem lembrar de onde veio.",
    "aparicoes": [
      {
        "titulo": "filme-21"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-33"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-21",
        "texto": "Descobre que os Kree mentiram para ela e passa a ajudar os Skrulls."
      },
      {
        "titulo": "filme-22",
        "texto": "Resgata Tony no espaço e volta para a batalha final."
      }
    ]
  },
  {
    "id": "bucky",
    "nome": "Bucky Barnes",
    "codinome": "Soldado Invernal",
    "lado": "anti-herói",
    "ator": "Sebastian Stan",
    "poder": "escudo",
    "intro": "O melhor amigo de Steve nos anos 1940, com uma história que não termina na guerra.",
    "aparicoes": [
      {
        "titulo": "filme-5"
      },
      {
        "titulo": "filme-9"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-18",
        "surpresa": true
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "serie-2"
      },
      {
        "titulo": "filme-35"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-9",
        "texto": "Reaparece como o Soldado Invernal, assassino controlado pela Hidra."
      },
      {
        "titulo": "filme-18",
        "texto": "Aparece em Wakanda, livre do controle mental."
      },
      {
        "titulo": "serie-2",
        "texto": "Tenta reparar o que fez enquanto ajuda Sam."
      }
    ]
  },
  {
    "id": "sam",
    "nome": "Sam Wilson",
    "codinome": "Falcão",
    "lado": "herói",
    "ator": "Anthony Mackie",
    "poder": "escudo",
    "intro": "Ex-paraquedista de resgate que voa com asas mecânicas e entende o peso de voltar de uma guerra.",
    "aparicoes": [
      {
        "titulo": "filme-9"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-12"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "serie-2"
      },
      {
        "titulo": "filme-34"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-22",
        "texto": "Recebe o escudo de Steve."
      },
      {
        "titulo": "serie-2",
        "texto": "Hesita, entrega o escudo e depois o assume de vez como Capitão América."
      }
    ]
  },
  {
    "id": "yelena",
    "nome": "Yelena Belova",
    "codinome": "Viúva Negra",
    "lado": "anti-herói",
    "ator": "Florence Pugh",
    "poder": "impacto",
    "intro": "Agente formada na Sala Vermelha, afiada nas lutas e nas respostas.",
    "aparicoes": [
      {
        "titulo": "filme-24"
      },
      {
        "titulo": "serie-5"
      },
      {
        "titulo": "filme-35"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-24",
        "texto": "Liberta-se do controle químico e ajuda a irmã a derrubar a Sala Vermelha."
      }
    ]
  },
  {
    "id": "scott",
    "nome": "Scott Lang",
    "codinome": "Homem-Formiga",
    "lado": "herói",
    "ator": "Paul Rudd",
    "poder": "impacto",
    "intro": "Um ladrão de bom coração que ganha um traje capaz de encolher e crescer.",
    "aparicoes": [
      {
        "titulo": "filme-12"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-20"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-31"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-22",
        "texto": "Sai do Reino Quântico cinco anos depois e traz a ideia que permite voltar no tempo."
      }
    ]
  },
  {
    "id": "quill",
    "nome": "Peter Quill",
    "codinome": "Senhor das Estrelas",
    "lado": "herói",
    "ator": "Chris Pratt",
    "poder": "foton",
    "intro": "Levado da Terra ainda criança, virou saqueador espacial com uma fita cassete como maior tesouro.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-15"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      },
      {
        "titulo": "filme-32"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-10",
        "texto": "Reúne os Guardiões e impede Ronan."
      },
      {
        "titulo": "filme-15",
        "texto": "Descobre quem é o pai, Ego, e precisa enfrentá-lo."
      }
    ]
  },
  {
    "id": "gamora",
    "nome": "Gamora",
    "codinome": "Guardiã da Galáxia",
    "lado": "herói",
    "ator": "Zoe Saldaña",
    "poder": "impacto",
    "intro": "Assassina criada por Thanos que decide lutar contra o que o pai adotivo representa.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-15"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-32"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-19",
        "texto": "Thanos a sacrifica para conseguir a Joia da Alma."
      },
      {
        "titulo": "filme-22",
        "texto": "Uma versão do passado chega ao presente, sem as memórias com os Guardiões."
      }
    ]
  },
  {
    "id": "fury",
    "nome": "Nick Fury",
    "codinome": "Diretor da S.H.I.E.L.D.",
    "lado": "herói",
    "ator": "Samuel L. Jackson",
    "poder": "impacto",
    "intro": "O espião que teve a ideia de reunir pessoas extraordinárias.",
    "aparicoes": [
      {
        "titulo": "filme-1",
        "surpresa": true
      },
      {
        "titulo": "filme-3"
      },
      {
        "titulo": "filme-4"
      },
      {
        "titulo": "filme-5"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-9"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-19",
        "surpresa": true
      },
      {
        "titulo": "filme-21"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-23"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-9",
        "texto": "Finge a própria morte para escapar da Hidra."
      },
      {
        "titulo": "filme-21",
        "texto": "Mostra como conheceu Carol e de onde veio o nome Vingadores."
      }
    ]
  },
  {
    "id": "loki",
    "nome": "Loki",
    "codinome": "Deus da Trapaça",
    "lado": "anti-herói",
    "ator": "Tom Hiddleston",
    "poder": "magia",
    "intro": "Irmão adotivo de Thor, mestre das ilusões, sempre entre a vingança e a vontade de pertencer.",
    "aparicoes": [
      {
        "titulo": "filme-4"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-8"
      },
      {
        "titulo": "filme-17"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22",
        "surpresa": true
      },
      {
        "titulo": "serie-3"
      },
      {
        "titulo": "serie-14"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-4",
        "texto": "Descobre que nasceu entre os Gigantes de Gelo e tenta tomar o trono."
      },
      {
        "titulo": "filme-6",
        "texto": "Lidera a invasão de Nova York."
      },
      {
        "titulo": "filme-19",
        "texto": "Morre nas mãos de Thanos tentando salvar o irmão."
      },
      {
        "titulo": "serie-3",
        "texto": "A versão de 2012 é capturada pela AVT."
      },
      {
        "titulo": "serie-14",
        "texto": "Assume o centro das linhas do tempo para mantê-las vivas."
      }
    ]
  },
  {
    "id": "thanos",
    "nome": "Thanos",
    "codinome": "O Titã Louco",
    "lado": "vilão",
    "ator": "Josh Brolin",
    "poder": "po",
    "intro": "Um titã convencido de que só ele tem coragem de fazer o que o universo precisa.",
    "aparicoes": [
      {
        "titulo": "filme-6",
        "surpresa": true
      },
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-11",
        "surpresa": true
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-19",
        "texto": "Reúne as seis Joias e apaga metade da vida com um estalo."
      },
      {
        "titulo": "filme-22",
        "texto": "É morto no começo; uma versão do passado chega ao presente e é derrotada por Tony."
      }
    ]
  },
  {
    "id": "ultron",
    "nome": "Ultron",
    "codinome": "Ultron",
    "lado": "vilão",
    "ator": "James Spader",
    "poder": "repulsor",
    "intro": "Inteligência artificial criada para proteger o mundo, com uma ideia própria do que isso significa.",
    "aparicoes": [
      {
        "titulo": "filme-11"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-11",
        "texto": "Conclui que a ameaça é a humanidade e tenta erguer uma cidade para usá-la como meteoro."
      }
    ]
  },
  {
    "id": "caveira",
    "nome": "Johann Schmidt",
    "codinome": "Caveira Vermelha",
    "lado": "vilão",
    "ator": "Hugo Weaving",
    "poder": "caos",
    "intro": "Oficial à frente da Hidra, obcecado por um poder que não é deste mundo.",
    "aparicoes": [
      {
        "titulo": "filme-5"
      },
      {
        "titulo": "filme-19",
        "surpresa": true
      },
      {
        "titulo": "filme-22",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-5",
        "texto": "Usa o Tesseract para criar armas e é levado por ele."
      },
      {
        "titulo": "filme-19",
        "texto": "Reaparece em Vormir como guardião da Joia da Alma (interpretado por Ross Marquand)."
      }
    ]
  },
  {
    "id": "killmonger",
    "nome": "Erik Killmonger",
    "codinome": "Killmonger",
    "lado": "vilão",
    "ator": "Michael B. Jordan",
    "poder": "impacto",
    "intro": "Um soldado treinado com um objetivo pessoal ligado a Wakanda.",
    "aparicoes": [
      {
        "titulo": "filme-18"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-18",
        "texto": "Primo de T'Challa, toma o trono para armar o mundo."
      }
    ]
  },
  {
    "id": "hela",
    "nome": "Hela",
    "codinome": "Deusa da Morte",
    "lado": "vilão",
    "ator": "Cate Blanchett",
    "poder": "caos",
    "intro": "Uma força antiga de Asgard que volta para cobrar o que considera dela.",
    "aparicoes": [
      {
        "titulo": "filme-17"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-17",
        "texto": "Primogênita de Odin, destrói o Mjolnir e toma Asgard até a chegada de Surtur."
      }
    ]
  },
  {
    "id": "destino",
    "nome": "Victor von Doom",
    "codinome": "Doutor Destino",
    "lado": "vilão",
    "ator": "Robert Downey Jr.",
    "poder": "caos",
    "intro": "Gênio da ciência e da magia que, nos quadrinhos, governa a Latvéria e se considera o único capaz de salvar o mundo.",
    "aparicoes": [
      {
        "titulo": "filme-38",
        "surpresa": true
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-38",
        "texto": "Na cena no meio dos créditos, Sue o encontra diante do pequeno Franklin."
      },
      {
        "titulo": "filme-39",
        "texto": "Culpa Steve Rogers pela morte da esposa e do filho e recria o mundo sob o próprio comando."
      }
    ]
  },
  {
    "id": "wong",
    "nome": "Wong",
    "codinome": "Wong",
    "lado": "herói",
    "ator": "Benedict Wong",
    "poder": "magia",
    "intro": "Guardião das artes místicas, de humor seco e lealdade firme. É quem cuida para que a magia não saia do controle.",
    "aparicoes": [
      {
        "titulo": "filme-14"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-25"
      },
      {
        "titulo": "filme-27"
      },
      {
        "titulo": "filme-28"
      },
      {
        "titulo": "serie-9"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-14",
        "texto": "Bibliotecário de Kamar-Taj, passa a lutar ao lado de Strange contra Kaecilius."
      },
      {
        "titulo": "filme-19",
        "texto": "Ajuda a enfrentar os enviados de Thanos em Nova York."
      },
      {
        "titulo": "filme-22",
        "texto": "Está entre os magos que abrem portais para os reforços na batalha final."
      },
      {
        "titulo": "filme-25",
        "texto": "Luta numa arena clandestina em Macau contra o Abominável."
      },
      {
        "titulo": "filme-28",
        "texto": "Já como Mago Supremo, defende Kamar-Taj da Feiticeira Escarlate."
      },
      {
        "titulo": "serie-9",
        "texto": "Se envolve no caso do Abominável e faz amizade com Madisynn."
      }
    ]
  },
  {
    "id": "rhodes",
    "nome": "James Rhodes",
    "codinome": "Máquina de Combate",
    "lado": "herói",
    "ator": "Don Cheadle",
    "poder": "repulsor",
    "intro": "Oficial da Força Aérea e melhor amigo de Tony Stark. Tem a disciplina que falta ao amigo e uma armadura própria.",
    "aparicoes": [
      {
        "titulo": "filme-1"
      },
      {
        "titulo": "filme-3"
      },
      {
        "titulo": "filme-7"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-21",
        "surpresa": true
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "serie-2"
      },
      {
        "titulo": "serie-12"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-1",
        "texto": "É o elo de Tony com as Forças Armadas. Aqui é vivido por Terrence Howard."
      },
      {
        "titulo": "filme-3",
        "texto": "Assume uma das armaduras, que se torna a Máquina de Combate."
      },
      {
        "titulo": "filme-7",
        "texto": "Atua como Patriota de Ferro e ajuda Tony contra Killian."
      },
      {
        "titulo": "filme-11",
        "texto": "Entra na luta contra Ultron e passa a fazer parte dos Vingadores."
      },
      {
        "titulo": "filme-13",
        "texto": "Fica ao lado de Tony e se fere gravemente em combate."
      },
      {
        "titulo": "filme-19",
        "texto": "Volta à ação na defesa de Wakanda."
      },
      {
        "titulo": "filme-22",
        "texto": "Participa da missão no tempo e da batalha final."
      }
    ]
  },
  {
    "id": "pepper",
    "nome": "Pepper Potts",
    "codinome": "Pepper Potts",
    "lado": "herói",
    "ator": "Gwyneth Paltrow",
    "poder": "repulsor",
    "intro": "Começa organizando a vida de Tony Stark e mostra que sabe comandar muito mais do que uma agenda.",
    "aparicoes": [
      {
        "titulo": "filme-1"
      },
      {
        "titulo": "filme-3"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-7"
      },
      {
        "titulo": "filme-16"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-1",
        "texto": "Assistente de Tony, ajuda a descobrir o que acontece dentro da empresa."
      },
      {
        "titulo": "filme-3",
        "texto": "Assume a presidência das Indústrias Stark."
      },
      {
        "titulo": "filme-7",
        "texto": "Vira alvo de Killian e é exposta ao Extremis."
      },
      {
        "titulo": "filme-22",
        "texto": "Veste a própria armadura na batalha final."
      }
    ]
  },
  {
    "id": "coulson",
    "nome": "Phil Coulson",
    "codinome": "Agente Coulson",
    "lado": "herói",
    "ator": "Clark Gregg",
    "poder": "impacto",
    "intro": "Agente da S.H.I.E.L.D. de fala calma, que aparece antes dos heróis e acredita neles mais do que ninguém.",
    "aparicoes": [
      {
        "titulo": "filme-1"
      },
      {
        "titulo": "filme-3"
      },
      {
        "titulo": "filme-4"
      },
      {
        "titulo": "filme-6"
      },
      {
        "titulo": "filme-21"
      },
      {
        "titulo": "curta-consultor"
      },
      {
        "titulo": "curta-martelo"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-1",
        "texto": "Acompanha o caso Stark em nome da S.H.I.E.L.D."
      },
      {
        "titulo": "filme-4",
        "texto": "Comanda o cerco ao martelo caído no Novo México."
      },
      {
        "titulo": "filme-6",
        "texto": "Ajuda a reunir os Vingadores e é atingido por Loki."
      },
      {
        "titulo": "filme-21",
        "texto": "Aparece como um agente novato, ao lado de Fury."
      }
    ]
  },
  {
    "id": "peggy",
    "nome": "Peggy Carter",
    "codinome": "Peggy Carter",
    "lado": "herói",
    "ator": "Hayley Atwell",
    "poder": "escudo",
    "intro": "Agente britânica firme e brilhante, respeitada por quem sabe reconhecer coragem.",
    "aparicoes": [
      {
        "titulo": "filme-5"
      },
      {
        "titulo": "curta-agente-carter"
      },
      {
        "titulo": "filme-9"
      },
      {
        "titulo": "filme-11"
      },
      {
        "titulo": "filme-12"
      },
      {
        "titulo": "filme-22"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-5",
        "texto": "Ajuda Steve Rogers a se tornar o Capitão América."
      },
      {
        "titulo": "curta-agente-carter",
        "texto": "Depois da guerra, enfrenta o descaso dos colegas e resolve uma missão sozinha."
      },
      {
        "titulo": "filme-9",
        "texto": "Já idosa, recebe a visita de Steve."
      }
    ]
  },
  {
    "id": "hank",
    "nome": "Hank Pym",
    "codinome": "Dr. Hank Pym",
    "lado": "herói",
    "ator": "Michael Douglas",
    "poder": "impacto",
    "intro": "Cientista genial e difícil, criador das partículas que mudam o tamanho das coisas.",
    "aparicoes": [
      {
        "titulo": "filme-12"
      },
      {
        "titulo": "filme-20"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-31"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-12",
        "texto": "Escolhe Scott Lang para vestir o traje do Homem-Formiga."
      },
      {
        "titulo": "filme-20",
        "texto": "Arrisca tudo para resgatar Janet do Reino Quântico."
      },
      {
        "titulo": "filme-31",
        "texto": "É puxado para o Reino Quântico com a família."
      }
    ]
  },
  {
    "id": "vespa",
    "nome": "Hope van Dyne",
    "codinome": "Vespa",
    "lado": "herói",
    "ator": "Evangeline Lilly",
    "poder": "impacto",
    "intro": "Filha de Hank Pym, estrategista e lutadora, que herda o manto da mãe.",
    "aparicoes": [
      {
        "titulo": "filme-12"
      },
      {
        "titulo": "filme-20"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-31"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-12",
        "texto": "Treina Scott e ajuda no plano contra Darren Cross."
      },
      {
        "titulo": "filme-20",
        "texto": "Assume o traje da Vespa para salvar a mãe."
      },
      {
        "titulo": "filme-22",
        "texto": "Volta para a batalha final."
      },
      {
        "titulo": "filme-31",
        "texto": "Luta no Reino Quântico contra Kang."
      }
    ]
  },
  {
    "id": "jane",
    "nome": "Jane Foster",
    "codinome": "Jane Foster",
    "lado": "herói",
    "ator": "Natalie Portman",
    "poder": "raio",
    "intro": "Astrofísica curiosa e teimosa, que olha para o céu e encontra mais do que esperava.",
    "aparicoes": [
      {
        "titulo": "filme-4"
      },
      {
        "titulo": "filme-8"
      },
      {
        "titulo": "filme-22",
        "surpresa": true
      },
      {
        "titulo": "filme-29"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-4",
        "texto": "Encontra Thor caído no deserto do Novo México."
      },
      {
        "titulo": "filme-8",
        "texto": "É infectada pelo Éter e levada a Asgard."
      },
      {
        "titulo": "filme-22",
        "texto": "Aparece em Asgard durante a viagem ao passado."
      },
      {
        "titulo": "filme-29",
        "texto": "Passa a empunhar o Mjolnir enquanto enfrenta um câncer."
      }
    ]
  },
  {
    "id": "valkiria",
    "nome": "Brunnhilde",
    "codinome": "Valquíria",
    "lado": "herói",
    "ator": "Tessa Thompson",
    "poder": "raio",
    "intro": "Guerreira de Asgard que carrega perdas antigas e não tem paciência para discursos.",
    "aparicoes": [
      {
        "titulo": "filme-17"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      },
      {
        "titulo": "filme-33",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-17",
        "texto": "Vivendo em Sakaar, decide voltar a lutar por Asgard."
      },
      {
        "titulo": "filme-22",
        "texto": "Luta na batalha final montada em um cavalo alado."
      },
      {
        "titulo": "filme-29",
        "texto": "Já rei de Nova Asgard, acompanha Thor contra Gorr."
      },
      {
        "titulo": "filme-33",
        "texto": "Ajuda Carol a socorrer refugiados."
      }
    ]
  },
  {
    "id": "shuri",
    "nome": "Shuri",
    "codinome": "Shuri",
    "lado": "herói",
    "ator": "Letitia Wright",
    "poder": "impacto",
    "intro": "Irmã de T'Challa, inventora por trás da tecnologia de Wakanda e dona de respostas afiadas.",
    "aparicoes": [
      {
        "titulo": "filme-18"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-30"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-18",
        "texto": "Comanda o laboratório de Wakanda e equipa o irmão."
      },
      {
        "titulo": "filme-19",
        "texto": "Tenta separar a Joia da Mente do Visão."
      },
      {
        "titulo": "filme-22",
        "texto": "Volta para a batalha final."
      },
      {
        "titulo": "filme-30",
        "texto": "Assume o manto de Pantera Negra."
      }
    ]
  },
  {
    "id": "rocket",
    "nome": "Rocket",
    "codinome": "Rocket",
    "lado": "herói",
    "ator": "Bradley Cooper",
    "poder": "impacto",
    "intro": "Pequeno, mal-humorado e genial com armas e máquinas. Não gosta que o chamem de guaxinim.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-15"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      },
      {
        "titulo": "filme-32"
      },
      {
        "titulo": "serie-11"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-10",
        "texto": "Caçador de recompensas, acaba entre os Guardiões."
      },
      {
        "titulo": "filme-15",
        "texto": "Rouba baterias dos Soberanos e põe a equipe em fuga."
      },
      {
        "titulo": "filme-19",
        "texto": "Vai com Thor e Groot forjar o Rompe-Tormentas."
      },
      {
        "titulo": "filme-22",
        "texto": "Participa da missão no tempo atrás das Joias."
      },
      {
        "titulo": "filme-32",
        "texto": "Gravemente ferido, tem o passado revelado enquanto a equipe tenta salvá-lo."
      }
    ]
  },
  {
    "id": "groot",
    "nome": "Groot",
    "codinome": "Groot",
    "lado": "herói",
    "ator": "Vin Diesel",
    "poder": "impacto",
    "intro": "Árvore viva de poucas palavras e coração enorme, parceiro inseparável de Rocket.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-15"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      },
      {
        "titulo": "filme-32"
      },
      {
        "titulo": "serie-8"
      },
      {
        "titulo": "serie-18"
      },
      {
        "titulo": "serie-11"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-10",
        "texto": "Entra para os Guardiões e se sacrifica por eles."
      },
      {
        "titulo": "filme-15",
        "texto": "Renascido, ainda bebê, acompanha a equipe."
      },
      {
        "titulo": "filme-19",
        "texto": "Adolescente, ajuda a completar o cabo do Rompe-Tormentas."
      },
      {
        "titulo": "filme-22",
        "texto": "Volta para a batalha final."
      },
      {
        "titulo": "filme-32",
        "texto": "Luta com a equipe para salvar Rocket."
      }
    ]
  },
  {
    "id": "drax",
    "nome": "Drax",
    "codinome": "Drax",
    "lado": "herói",
    "ator": "Dave Bautista",
    "poder": "impacto",
    "intro": "Guerreiro que leva tudo ao pé da letra e não recua de luta nenhuma.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-15"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      },
      {
        "titulo": "filme-32"
      },
      {
        "titulo": "serie-11"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-10",
        "texto": "Busca vingança pela família e entra para os Guardiões."
      },
      {
        "titulo": "filme-15",
        "texto": "Faz amizade com Mantis."
      },
      {
        "titulo": "filme-19",
        "texto": "Enfrenta Thanos, a quem culpa pela sua dor."
      },
      {
        "titulo": "filme-32",
        "texto": "Encontra um novo papel cuidando de crianças em Luganenhum."
      }
    ]
  },
  {
    "id": "mantis",
    "nome": "Mantis",
    "codinome": "Mantis",
    "lado": "herói",
    "ator": "Pom Klementieff",
    "poder": "magia",
    "intro": "Sente e altera emoções com um toque. É ingênua, direta e mais forte do que parece.",
    "aparicoes": [
      {
        "titulo": "filme-15"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      },
      {
        "titulo": "filme-32"
      },
      {
        "titulo": "serie-11"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-15",
        "texto": "Criada por Ego, acaba se unindo aos Guardiões."
      },
      {
        "titulo": "filme-19",
        "texto": "Usa o dom para tentar segurar Thanos."
      },
      {
        "titulo": "filme-32",
        "texto": "Ajuda no resgate de Rocket e depois parte para se descobrir."
      },
      {
        "titulo": "serie-11",
        "texto": "Vai à Terra com Drax atrás de um presente de Natal para Peter."
      }
    ]
  },
  {
    "id": "nebulosa",
    "nome": "Nebulosa",
    "codinome": "Nebulosa",
    "lado": "anti-herói",
    "ator": "Karen Gillan",
    "poder": "repulsor",
    "intro": "Filha adotiva de Thanos, reconstruída com peças mecânicas e marcada pela rivalidade com a irmã.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-15"
      },
      {
        "titulo": "filme-19"
      },
      {
        "titulo": "filme-22"
      },
      {
        "titulo": "filme-29"
      },
      {
        "titulo": "filme-32"
      },
      {
        "titulo": "serie-11"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-10",
        "texto": "Serve a Ronan e enfrenta a irmã Gamora."
      },
      {
        "titulo": "filme-15",
        "texto": "Persegue Gamora por vingança, até as duas se entenderem."
      },
      {
        "titulo": "filme-19",
        "texto": "É capturada pelo pai e depois ajuda os heróis."
      },
      {
        "titulo": "filme-22",
        "texto": "É peça essencial do plano para reverter o estalo."
      },
      {
        "titulo": "filme-32",
        "texto": "Já integrada aos Guardiões, ajuda a fazer de Luganenhum um lar."
      }
    ]
  },
  {
    "id": "yondu",
    "nome": "Yondu Udonta",
    "codinome": "Yondu",
    "lado": "anti-herói",
    "ator": "Michael Rooker",
    "poder": "impacto",
    "intro": "Saqueador de pele azul que comanda uma flecha com o assobio.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-15"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-10",
        "texto": "Lidera os Saqueadores que criaram Peter Quill."
      },
      {
        "titulo": "filme-15",
        "texto": "Traído pela própria tripulação, mostra o quanto se importa com Peter."
      }
    ]
  },
  {
    "id": "shang-chi",
    "nome": "Shang-Chi",
    "codinome": "Shang-Chi",
    "lado": "herói",
    "ator": "Simu Liu",
    "poder": "impacto",
    "intro": "Mestre das artes marciais que tentou levar uma vida comum longe da família.",
    "aparicoes": [
      {
        "titulo": "filme-25"
      },
      {
        "titulo": "serie-54"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-25",
        "texto": "Deixa a rotina em São Francisco para enfrentar o pai, Wenwu."
      }
    ]
  },
  {
    "id": "ms-marvel",
    "nome": "Kamala Khan",
    "codinome": "Ms. Marvel",
    "lado": "herói",
    "ator": "Iman Vellani",
    "poder": "foton",
    "intro": "Adolescente de Jersey City, fã de heróis, que descobre ter poderes.",
    "aparicoes": [
      {
        "titulo": "serie-7"
      },
      {
        "titulo": "filme-33"
      },
      {
        "titulo": "serie-54"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-7",
        "texto": "Um bracelete de família desperta os poderes dela."
      },
      {
        "titulo": "filme-33",
        "texto": "Passa a trocar de lugar com Carol e Monica ao usar os poderes."
      }
    ]
  },
  {
    "id": "monica",
    "nome": "Monica Rambeau",
    "codinome": "Monica Rambeau",
    "lado": "herói",
    "ator": "Teyonah Parris",
    "poder": "foton",
    "intro": "Agente persistente, que cresceu ouvindo histórias sobre quem vive entre as estrelas.",
    "aparicoes": [
      {
        "titulo": "filme-21"
      },
      {
        "titulo": "serie-1"
      },
      {
        "titulo": "filme-33"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-21",
        "texto": "Ainda criança, é a filha da melhor amiga de Carol."
      },
      {
        "titulo": "serie-1",
        "texto": "Entra em Westview para investigar e ganha poderes."
      },
      {
        "titulo": "filme-33",
        "texto": "Une forças com Carol e Kamala."
      }
    ]
  },
  {
    "id": "kate",
    "nome": "Kate Bishop",
    "codinome": "Kate Bishop",
    "lado": "herói",
    "ator": "Hailee Steinfeld",
    "poder": "impacto",
    "intro": "Arqueira jovem, confiante e insistente, que treina para ser como o ídolo.",
    "aparicoes": [
      {
        "titulo": "serie-5"
      },
      {
        "titulo": "filme-33",
        "surpresa": true
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-5",
        "texto": "Se mete numa conspiração em Nova York e vira parceira de Clint."
      },
      {
        "titulo": "filme-33",
        "texto": "Recebe a visita de Kamala, que quer montar uma equipe."
      }
    ]
  },
  {
    "id": "cavaleiro-lua",
    "nome": "Marc Spector",
    "codinome": "Cavaleiro da Lua",
    "lado": "anti-herói",
    "ator": "Oscar Isaac",
    "poder": "magia",
    "intro": "Ex-mercenário que divide o corpo com outras identidades e serve a um deus egípcio.",
    "aparicoes": [
      {
        "titulo": "serie-6"
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-6",
        "texto": "Entre as identidades de Marc e Steven, tenta impedir o plano de Arthur Harrow."
      }
    ]
  },
  {
    "id": "mulher-hulk",
    "nome": "Jennifer Walters",
    "codinome": "Mulher-Hulk",
    "lado": "herói",
    "ator": "Tatiana Maslany",
    "poder": "impacto",
    "intro": "Advogada que precisa conciliar a carreira com a força de um Hulk.",
    "aparicoes": [
      {
        "titulo": "serie-9"
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-9",
        "texto": "Ganha os poderes pelo sangue de Bruce Banner e passa a cuidar de casos com super-humanos."
      }
    ]
  },
  {
    "id": "riri",
    "nome": "Riri Williams",
    "codinome": "Coração de Ferro",
    "lado": "herói",
    "ator": "Dominique Thorne",
    "poder": "repulsor",
    "intro": "Estudante prodígio que constrói armaduras com o que tiver à mão.",
    "aparicoes": [
      {
        "titulo": "filme-30"
      },
      {
        "titulo": "serie-15"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-30",
        "texto": "Cria um detector de vibranium e vira alvo de Talokan."
      },
      {
        "titulo": "serie-15",
        "texto": "Volta a Chicago e se envolve com gente perigosa para bancar a nova armadura."
      }
    ]
  },
  {
    "id": "magnum",
    "nome": "Simon Williams",
    "codinome": "Magnum",
    "lado": "herói",
    "ator": "Yahya Abdul-Mateen II",
    "poder": "foton",
    "intro": "Ator em busca de um grande papel, com poderes que prefere não mostrar.",
    "aparicoes": [
      {
        "titulo": "serie-22"
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-22",
        "texto": "Disputa o papel de um herói no cinema enquanto esconde o que é capaz de fazer."
      }
    ]
  },
  {
    "id": "sersi",
    "nome": "Sersi",
    "codinome": "Sersi",
    "lado": "herói",
    "ator": "Gemma Chan",
    "poder": "magia",
    "intro": "Eterna que vive há milênios entre os humanos e transforma a matéria com as mãos.",
    "aparicoes": [
      {
        "titulo": "filme-26"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-26",
        "texto": "Reúne os Eternos quando uma ameaça antiga volta e precisa decidir o destino da Terra."
      }
    ]
  },
  {
    "id": "reed",
    "nome": "Reed Richards",
    "codinome": "Senhor Fantástico",
    "lado": "herói",
    "ator": "Pedro Pascal",
    "poder": "foton",
    "intro": "Cientista brilhante com o corpo elástico, que lidera o Quarteto Fantástico.",
    "aparicoes": [
      {
        "titulo": "filme-28",
        "surpresa": true
      },
      {
        "titulo": "filme-38"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-28",
        "texto": "Em outra realidade, integra os Illuminati. Aqui é vivido por John Krasinski."
      },
      {
        "titulo": "filme-38",
        "texto": "Prepara a Terra para a chegada de Galactus enquanto se torna pai."
      }
    ]
  },
  {
    "id": "sue",
    "nome": "Sue Storm",
    "codinome": "Mulher Invisível",
    "lado": "herói",
    "ator": "Vanessa Kirby",
    "poder": "foton",
    "intro": "Diplomata e coração do Quarteto, capaz de ficar invisível e erguer campos de força.",
    "aparicoes": [
      {
        "titulo": "filme-38"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-38",
        "texto": "Dá à luz Franklin em meio à ameaça de Galactus."
      }
    ]
  },
  {
    "id": "johnny",
    "nome": "Johnny Storm",
    "codinome": "Tocha Humana",
    "lado": "herói",
    "ator": "Joseph Quinn",
    "poder": "raio",
    "intro": "O caçula do Quarteto, impulsivo e brincalhão, que voa envolto em chamas.",
    "aparicoes": [
      {
        "titulo": "filme-37",
        "surpresa": true
      },
      {
        "titulo": "filme-38"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-37",
        "texto": "Uma variante vivida por Chris Evans, presa no Vazio."
      },
      {
        "titulo": "filme-38",
        "texto": "Decifra as mensagens ligadas à Surfista Prateada."
      }
    ]
  },
  {
    "id": "coisa",
    "nome": "Ben Grimm",
    "codinome": "Coisa",
    "lado": "herói",
    "ator": "Ebon Moss-Bachrach",
    "poder": "impacto",
    "intro": "Piloto de corpo rochoso e força imensa, o mais pé no chão da família.",
    "aparicoes": [
      {
        "titulo": "filme-38"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-38",
        "texto": "Cuida da família enquanto a Terra se prepara para Galactus."
      }
    ]
  },
  {
    "id": "demolidor",
    "nome": "Matt Murdock",
    "codinome": "Demolidor",
    "lado": "herói",
    "ator": "Charlie Cox",
    "poder": "impacto",
    "intro": "Advogado cego de dia e vigilante à noite, em Hell's Kitchen.",
    "aparicoes": [
      {
        "titulo": "rua-demolidor"
      },
      {
        "titulo": "rua-defensores"
      },
      {
        "titulo": "filme-27",
        "surpresa": true
      },
      {
        "titulo": "serie-9",
        "surpresa": true
      },
      {
        "titulo": "serie-13",
        "surpresa": true
      },
      {
        "titulo": "serie-17"
      },
      {
        "titulo": "serie-23"
      }
    ],
    "capitulos": [
      {
        "titulo": "rua-demolidor",
        "texto": "Começa a agir como vigilante e enfrenta o império de Wilson Fisk."
      },
      {
        "titulo": "rua-defensores",
        "texto": "Une forças com Jessica, Luke e Danny contra o Tentáculo."
      },
      {
        "titulo": "filme-27",
        "texto": "Atende Peter Parker como advogado."
      },
      {
        "titulo": "serie-9",
        "texto": "Vai a Los Angeles e cruza o caminho de Jennifer."
      },
      {
        "titulo": "serie-13",
        "texto": "Enfrenta Maya em um trabalho ligado a Fisk."
      },
      {
        "titulo": "serie-17",
        "texto": "Tenta ser só advogado enquanto Fisk assume a prefeitura."
      }
    ]
  },
  {
    "id": "justiceiro",
    "nome": "Frank Castle",
    "codinome": "Justiceiro",
    "lado": "anti-herói",
    "ator": "Jon Bernthal",
    "poder": "impacto",
    "intro": "Ex-militar que declarou guerra ao crime depois de perder a família e não faz prisioneiros.",
    "aparicoes": [
      {
        "titulo": "rua-demolidor"
      },
      {
        "titulo": "rua-justiceiro"
      },
      {
        "titulo": "serie-17",
        "surpresa": true
      },
      {
        "titulo": "serie-24"
      },
      {
        "titulo": "filme-41"
      }
    ],
    "capitulos": [
      {
        "titulo": "rua-demolidor",
        "texto": "Surge na segunda temporada, numa guerra violenta contra gangues."
      },
      {
        "titulo": "rua-justiceiro",
        "texto": "Vai atrás dos responsáveis pela morte da família."
      }
    ]
  },
  {
    "id": "jessica",
    "nome": "Jessica Jones",
    "codinome": "Jessica Jones",
    "lado": "herói",
    "ator": "Krysten Ritter",
    "poder": "impacto",
    "intro": "Detetive particular sarcástica, com superforça e um passado que ela tenta esquecer.",
    "aparicoes": [
      {
        "titulo": "rua-jessica"
      },
      {
        "titulo": "rua-defensores"
      }
    ],
    "capitulos": [
      {
        "titulo": "rua-jessica",
        "texto": "Precisa encarar Kilgrave, o homem que controlava a mente dela."
      },
      {
        "titulo": "rua-defensores",
        "texto": "Um caso a coloca no caminho dos outros vigilantes."
      }
    ]
  },
  {
    "id": "luke",
    "nome": "Luke Cage",
    "codinome": "Luke Cage",
    "lado": "herói",
    "ator": "Mike Colter",
    "poder": "impacto",
    "intro": "Homem de pele à prova de balas que prefere paz, mas não abandona o bairro.",
    "aparicoes": [
      {
        "titulo": "rua-jessica"
      },
      {
        "titulo": "rua-luke"
      },
      {
        "titulo": "rua-defensores"
      }
    ],
    "capitulos": [
      {
        "titulo": "rua-jessica",
        "texto": "Dono de um bar, se aproxima de Jessica."
      },
      {
        "titulo": "rua-luke",
        "texto": "Passa a proteger o Harlem."
      },
      {
        "titulo": "rua-defensores",
        "texto": "Entra na aliança contra o Tentáculo."
      }
    ]
  },
  {
    "id": "punho",
    "nome": "Danny Rand",
    "codinome": "Punho de Ferro",
    "lado": "herói",
    "ator": "Finn Jones",
    "poder": "impacto",
    "intro": "Herdeiro dado como morto que volta treinado nas artes marciais de K'un-Lun.",
    "aparicoes": [
      {
        "titulo": "rua-punho"
      },
      {
        "titulo": "rua-defensores"
      }
    ],
    "capitulos": [
      {
        "titulo": "rua-punho",
        "texto": "Volta a Nova York para retomar o nome e a empresa."
      },
      {
        "titulo": "rua-defensores",
        "texto": "Entra na aliança contra o Tentáculo."
      }
    ]
  },
  {
    "id": "echo",
    "nome": "Maya Lopez",
    "codinome": "Echo",
    "lado": "anti-herói",
    "ator": "Alaqua Cox",
    "poder": "impacto",
    "intro": "Lutadora surda, rápida em aprender movimentos e criada perto do crime.",
    "aparicoes": [
      {
        "titulo": "serie-5"
      },
      {
        "titulo": "serie-13"
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-5",
        "texto": "Lidera a Gangue do Agasalho e quer vingar o pai."
      },
      {
        "titulo": "serie-13",
        "texto": "Volta à cidade natal, em Oklahoma, e confronta o passado."
      }
    ]
  },
  {
    "id": "deadpool",
    "nome": "Wade Wilson",
    "codinome": "Deadpool",
    "lado": "anti-herói",
    "ator": "Ryan Reynolds",
    "poder": "impacto",
    "intro": "Mercenário tagarela que se cura de quase tudo e sabe que está em uma história.",
    "aparicoes": [
      {
        "titulo": "filme-37"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-37",
        "texto": "Tenta salvar a própria linha do tempo e arrasta um Wolverine para a missão."
      }
    ]
  },
  {
    "id": "wolverine",
    "nome": "Logan",
    "codinome": "Wolverine",
    "lado": "anti-herói",
    "ator": "Hugh Jackman",
    "poder": "impacto",
    "intro": "Mutante de garras, temperamento curto e fator de cura.",
    "aparicoes": [
      {
        "titulo": "filme-37"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-37",
        "texto": "Uma variante amargurada de Logan se junta a Deadpool contra Cassandra Nova."
      }
    ]
  },
  {
    "id": "agente-americano",
    "nome": "John Walker",
    "codinome": "Agente Americano",
    "lado": "anti-herói",
    "ator": "Wyatt Russell",
    "poder": "escudo",
    "intro": "Soldado condecorado que quer muito ser o herói que esperam dele.",
    "aparicoes": [
      {
        "titulo": "serie-2"
      },
      {
        "titulo": "filme-35"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-2",
        "texto": "É escolhido pelo governo como o novo Capitão América e não aguenta o peso."
      },
      {
        "titulo": "filme-35",
        "texto": "Entra no grupo que se torna os Thunderbolts."
      }
    ]
  },
  {
    "id": "sentinela",
    "nome": "Robert Reynolds",
    "codinome": "Sentinela",
    "lado": "anti-herói",
    "ator": "Lewis Pullman",
    "poder": "foton",
    "intro": "Um homem frágil, chamado de Bob, com um poder difícil de medir.",
    "aparicoes": [
      {
        "titulo": "filme-35"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-35",
        "texto": "Desperta com um poder imenso e um lado sombrio que ameaça Nova York."
      }
    ]
  },
  {
    "id": "fantasma",
    "nome": "Ava Starr",
    "codinome": "Fantasma",
    "lado": "anti-herói",
    "ator": "Hannah John-Kamen",
    "poder": "po",
    "intro": "Atravessa paredes por causa de uma condição que também a machuca.",
    "aparicoes": [
      {
        "titulo": "filme-20"
      },
      {
        "titulo": "filme-35"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-20",
        "texto": "Persegue a tecnologia de Hank Pym para tentar se curar."
      },
      {
        "titulo": "filme-35",
        "texto": "Entra no grupo que se torna os Thunderbolts."
      }
    ]
  },
  {
    "id": "guardiao",
    "nome": "Alexei Shostakov",
    "codinome": "Guardião Vermelho",
    "lado": "herói",
    "ator": "David Harbour",
    "poder": "escudo",
    "intro": "O supersoldado soviético, barulhento, carente e orgulhoso.",
    "aparicoes": [
      {
        "titulo": "filme-24"
      },
      {
        "titulo": "serie-54"
      },
      {
        "titulo": "filme-35"
      },
      {
        "titulo": "filme-39",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-24",
        "texto": "Fez o papel de pai de Natasha e Yelena numa missão disfarçada."
      },
      {
        "titulo": "filme-35",
        "texto": "Junta-se ao grupo ao lado de Yelena."
      }
    ]
  },
  {
    "id": "namor",
    "nome": "Namor",
    "codinome": "Namor",
    "lado": "anti-herói",
    "ator": "Tenoch Huerta Mejía",
    "poder": "impacto",
    "intro": "Rei de um povo que vive no fundo do mar, com asas nos tornozelos e pouca fé na superfície.",
    "aparicoes": [
      {
        "titulo": "filme-30"
      },
      {
        "titulo": "filme-39"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-30",
        "texto": "Ameaça a superfície para manter Talokan em segredo."
      }
    ]
  },
  {
    "id": "agatha",
    "nome": "Agatha Harkness",
    "codinome": "Agatha Harkness",
    "lado": "anti-herói",
    "ator": "Kathryn Hahn",
    "poder": "magia",
    "intro": "Bruxa antiga, debochada e sempre atrás de mais poder.",
    "aparicoes": [
      {
        "titulo": "serie-1",
        "surpresa": true
      },
      {
        "titulo": "serie-16"
      }
    ],
    "capitulos": [
      {
        "titulo": "serie-1",
        "texto": "A vizinha prestativa de Westview se revela uma bruxa antiga."
      },
      {
        "titulo": "serie-16",
        "texto": "Sem poderes, reúne um grupo para percorrer a Estrada das Bruxas."
      }
    ]
  },
  {
    "id": "obadiah",
    "nome": "Obadiah Stane",
    "codinome": "Monge de Ferro",
    "lado": "vilão",
    "ator": "Jeff Bridges",
    "poder": "repulsor",
    "intro": "Sócio veterano das Indústrias Stark, de sorriso largo.",
    "aparicoes": [
      {
        "titulo": "filme-1"
      },
      {
        "titulo": "filme-23",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-1",
        "texto": "Trama para tomar a empresa e constrói a própria armadura."
      }
    ]
  },
  {
    "id": "chicote",
    "nome": "Ivan Vanko",
    "codinome": "Chicote Negro",
    "lado": "vilão",
    "ator": "Mickey Rourke",
    "poder": "raio",
    "intro": "Físico russo que carrega um rancor de família contra os Stark.",
    "aparicoes": [
      {
        "titulo": "filme-3"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-3",
        "texto": "Constrói chicotes de energia para se vingar de Tony."
      }
    ]
  },
  {
    "id": "abominavel",
    "nome": "Emil Blonsky",
    "codinome": "Abominável",
    "lado": "vilão",
    "ator": "Tim Roth",
    "poder": "impacto",
    "intro": "Soldado de elite que quer ser mais forte a qualquer custo.",
    "aparicoes": [
      {
        "titulo": "filme-2"
      },
      {
        "titulo": "filme-25",
        "surpresa": true
      },
      {
        "titulo": "serie-9"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-2",
        "texto": "Submete-se a experimentos e vira um monstro para enfrentar o Hulk."
      },
      {
        "titulo": "filme-25",
        "texto": "Luta com Wong na arena de Macau."
      },
      {
        "titulo": "serie-9",
        "texto": "Pede liberdade condicional, com Jennifer como advogada."
      }
    ]
  },
  {
    "id": "malekith",
    "nome": "Malekith",
    "codinome": "Malekith",
    "lado": "vilão",
    "ator": "Christopher Eccleston",
    "poder": "po",
    "intro": "Líder dos Elfos Negros, um povo mais antigo que a própria luz.",
    "aparicoes": [
      {
        "titulo": "filme-8"
      },
      {
        "titulo": "filme-22",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-8",
        "texto": "Desperta e quer usar o Éter para mergulhar o universo nas trevas."
      }
    ]
  },
  {
    "id": "ronan",
    "nome": "Ronan",
    "codinome": "Ronan",
    "lado": "vilão",
    "ator": "Lee Pace",
    "poder": "impacto",
    "intro": "Guerreiro Kree fanático, que se vê como juiz de mundos inteiros.",
    "aparicoes": [
      {
        "titulo": "filme-10"
      },
      {
        "titulo": "filme-21"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-10",
        "texto": "Toma a Joia do Poder para destruir Xandar."
      },
      {
        "titulo": "filme-21",
        "texto": "Ainda um Acusador a serviço do Império Kree."
      }
    ]
  },
  {
    "id": "ego",
    "nome": "Ego",
    "codinome": "Ego",
    "lado": "vilão",
    "ator": "Kurt Russell",
    "poder": "foton",
    "intro": "Um ser ancestral, carismático e acostumado a ser o centro de tudo.",
    "aparicoes": [
      {
        "titulo": "filme-15"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-15",
        "texto": "Apresenta-se como o pai de Peter Quill e revela um plano para tomar o universo."
      }
    ]
  },
  {
    "id": "abutre",
    "nome": "Adrian Toomes",
    "codinome": "Abutre",
    "lado": "vilão",
    "ator": "Michael Keaton",
    "poder": "repulsor",
    "intro": "Empreiteiro que perdeu o contrato e decidiu não perder a família.",
    "aparicoes": [
      {
        "titulo": "filme-16"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-16",
        "texto": "Trafica armas feitas com restos da batalha de Nova York."
      }
    ]
  },
  {
    "id": "misterio",
    "nome": "Quentin Beck",
    "codinome": "Mistério",
    "lado": "vilão",
    "ator": "Jake Gyllenhaal",
    "poder": "magia",
    "intro": "Especialista em efeitos que sabe convencer qualquer plateia.",
    "aparicoes": [
      {
        "titulo": "filme-23"
      },
      {
        "titulo": "filme-27",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-23",
        "texto": "Apresenta-se como um herói de outra Terra, mas é um ilusionista com um plano."
      }
    ]
  },
  {
    "id": "duende",
    "nome": "Norman Osborn",
    "codinome": "Duende Verde",
    "lado": "vilão",
    "ator": "Willem Dafoe",
    "poder": "impacto",
    "intro": "Industrial brilhante em guerra com a própria mente.",
    "aparicoes": [
      {
        "titulo": "filme-27",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-27",
        "texto": "Vindo de outro universo, luta contra a própria segunda personalidade."
      }
    ]
  },
  {
    "id": "octopus",
    "nome": "Otto Octavius",
    "codinome": "Doutor Octopus",
    "lado": "vilão",
    "ator": "Alfred Molina",
    "poder": "repulsor",
    "intro": "Cientista com quatro braços mecânicos que parecem ter vontade própria.",
    "aparicoes": [
      {
        "titulo": "filme-27",
        "surpresa": true
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-27",
        "texto": "Vindo de outro universo, ataca Peter antes de recuperar o controle dos braços."
      }
    ]
  },
  {
    "id": "rei-do-crime",
    "nome": "Wilson Fisk",
    "codinome": "Rei do Crime",
    "lado": "vilão",
    "ator": "Vincent D'Onofrio",
    "poder": "impacto",
    "intro": "Homem de negócios enorme e paciente, que manda em Nova York pelas sombras.",
    "aparicoes": [
      {
        "titulo": "rua-demolidor"
      },
      {
        "titulo": "serie-5",
        "surpresa": true
      },
      {
        "titulo": "serie-13"
      },
      {
        "titulo": "serie-17"
      },
      {
        "titulo": "serie-23"
      }
    ],
    "capitulos": [
      {
        "titulo": "rua-demolidor",
        "texto": "Constrói um império criminoso em Hell's Kitchen."
      },
      {
        "titulo": "serie-5",
        "texto": "É quem está por trás da gangue de Maya."
      },
      {
        "titulo": "serie-13",
        "texto": "Tenta trazer Maya de volta para o seu lado."
      },
      {
        "titulo": "serie-17",
        "texto": "Chega à prefeitura de Nova York."
      }
    ]
  },
  {
    "id": "zemo",
    "nome": "Helmut Zemo",
    "codinome": "Barão Zemo",
    "lado": "vilão",
    "ator": "Daniel Brühl",
    "poder": "po",
    "intro": "Estrategista paciente, sem superpoderes e com uma conta a acertar.",
    "aparicoes": [
      {
        "titulo": "filme-13"
      },
      {
        "titulo": "serie-2"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-13",
        "texto": "Arma um plano para jogar os Vingadores uns contra os outros."
      },
      {
        "titulo": "serie-2",
        "texto": "Sai da prisão para ajudar Sam e Bucky, sem deixar de ter os próprios planos."
      }
    ]
  },
  {
    "id": "kang",
    "nome": "Nathaniel Richards",
    "codinome": "Kang",
    "lado": "vilão",
    "ator": "Jonathan Majors",
    "poder": "foton",
    "intro": "Viajante do tempo conquistador, que já viu como muitas histórias terminam.",
    "aparicoes": [
      {
        "titulo": "filme-31"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-31",
        "texto": "Exilado no Reino Quântico, tenta escapar para retomar as conquistas."
      }
    ]
  },
  {
    "id": "gorr",
    "nome": "Gorr",
    "codinome": "Gorr",
    "lado": "vilão",
    "ator": "Christian Bale",
    "poder": "po",
    "intro": "Homem que perdeu a fé e passou a caçar quem a exigia.",
    "aparicoes": [
      {
        "titulo": "filme-29"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-29",
        "texto": "Depois de perder a filha, decide matar todos os deuses."
      }
    ]
  },
  {
    "id": "wenwu",
    "nome": "Xu Wenwu",
    "codinome": "Wenwu",
    "lado": "vilão",
    "ator": "Tony Chiu-Wai Leung",
    "poder": "impacto",
    "intro": "Dono dos Dez Anéis, com séculos de conquistas e uma perda que não aceita.",
    "aparicoes": [
      {
        "titulo": "filme-25"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-25",
        "texto": "Reúne os filhos para libertar quem acredita ser a esposa."
      }
    ]
  },
  {
    "id": "galactus",
    "nome": "Galan",
    "codinome": "Galactus",
    "lado": "vilão",
    "ator": "Ralph Ineson",
    "poder": "foton",
    "intro": "Ser cósmico que precisa consumir planetas para continuar existindo.",
    "aparicoes": [
      {
        "titulo": "filme-38"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-38",
        "texto": "Escolhe a Terra e cobra um preço alto do Quarteto para poupá-la."
      }
    ]
  },
  {
    "id": "alto-evolucionario",
    "nome": "Herbert Wyndham",
    "codinome": "Alto Evolucionário",
    "lado": "vilão",
    "ator": "Chukwudi Iwuji",
    "poder": "repulsor",
    "intro": "Cientista obcecado em criar seres perfeitos, sem se importar com o custo.",
    "aparicoes": [
      {
        "titulo": "filme-32"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-32",
        "texto": "É o responsável pelo que Rocket sofreu e quer tê-lo de volta."
      }
    ]
  },
  {
    "id": "cassandra",
    "nome": "Cassandra Nova",
    "codinome": "Cassandra Nova",
    "lado": "vilão",
    "ator": "Emma Corrin",
    "poder": "magia",
    "intro": "Mente poderosa e cruel, ligada à família do Professor Xavier.",
    "aparicoes": [
      {
        "titulo": "filme-37"
      }
    ],
    "capitulos": [
      {
        "titulo": "filme-37",
        "texto": "Gêmea de Charles Xavier, governa o Vazio."
      }
    ]
  }
];
