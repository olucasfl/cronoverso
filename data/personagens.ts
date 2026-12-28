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
  }
];
