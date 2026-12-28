/** Ranking editorial do Cronoverso (não é oficial da Marvel). A ordem é a posição. */
export type Posicao = { id: string; titulo: string; motivo: string };

export const HEROIS: Posicao[] = [
  { id: "wanda", titulo: "filme-19", motivo: "Destrói uma Joia do Infinito enquanto segura Thanos com a outra mão." },
  { id: "thor", titulo: "filme-17", motivo: "Descobre que o trovão vem dele, e não do martelo." },
  { id: "carol", titulo: "filme-21", motivo: "Ao se livrar do inibidor, voa no espaço e derruba sozinha uma ofensiva de mísseis e naves." },
  { id: "strange", titulo: "filme-14", motivo: "Prende Dormammu num ciclo de tempo até ele desistir." },
  { id: "bruce", titulo: "filme-6", motivo: "Como Hulk, derruba naves gigantes e resolve a briga com Loki em segundos." },
  { id: "visao", titulo: "filme-11", motivo: "Nasce com a Joia da Mente e levanta o martelo do Thor." },
  { id: "loki", titulo: "filme-6", motivo: "Lidera a invasão de Nova York com um exército e um cetro poderoso." },
  { id: "tony-stark", titulo: "filme-22", motivo: "Sem superpoderes, usa as Joias do Infinito e encerra a guerra." },
  { id: "peter-parker", titulo: "filme-16", motivo: "Preso sob toneladas de escombros, levanta tudo sozinho." },
  { id: "tchalla", titulo: "filme-18", motivo: "Retoma o trono depois de ser dado como morto." },
  { id: "gamora", titulo: "filme-10", motivo: "Criada como arma por Thanos, é temida pela galáxia inteira." },
  { id: "steve-rogers", titulo: "filme-22", motivo: "Levanta o Mjölnir e enfrenta Thanos de frente." },
  { id: "bucky", titulo: "filme-9", motivo: "Como Soldado Invernal, quase vence o Capitão América." },
  { id: "scott", titulo: "filme-13", motivo: "Vira um gigante e segura sozinho metade do time adversário." },
  { id: "quill", titulo: "filme-10", motivo: "Segura uma Joia do Infinito com a ajuda da equipe e sobrevive." },
  { id: "natasha", titulo: "filme-6", motivo: "Engana o próprio deus da trapaça e arranca o plano dele." },
  { id: "yelena", titulo: "filme-24", motivo: "Treinada como Viúva Negra, ajuda a derrubar a Sala Vermelha." },
  { id: "sam", titulo: "filme-9", motivo: "Com as asas, muda uma batalha no ar sem nenhum poder." },
  { id: "clint", titulo: "filme-6", motivo: "Na batalha de Nova York, guia o time do alto e não desperdiça flecha." },
  { id: "fury", titulo: "filme-6", motivo: "Não tem poder nenhum, mas é quem consegue juntar os Vingadores." },
];

export const VILOES: Posicao[] = [
  { id: "destino", titulo: "filme-39", motivo: "Recria o mundo inteiro sob o próprio comando." },
  { id: "thanos", titulo: "filme-19", motivo: "Reúne as seis Joias e apaga metade da vida com um estalar de dedos." },
  { id: "hela", titulo: "filme-17", motivo: "Destrói o Mjölnir com uma das mãos." },
  { id: "ultron", titulo: "filme-11", motivo: "Vive em vários corpos e ergue uma cidade inteira do chão." },
  { id: "killmonger", titulo: "filme-18", motivo: "Vence o Pantera Negra em combate e toma Wakanda." },
  { id: "caveira", titulo: "filme-5", motivo: "Domina o Tesseract e fabrica armas muito à frente da época." },
];
