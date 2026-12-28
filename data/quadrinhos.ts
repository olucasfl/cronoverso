/** Guia de leitura. Texto nosso, sem contar o final de nenhum arco. */
export type Arco = {
  nome: string;
  ano: number; // primeira publicação nos EUA
  autores: string; // roteiro / desenho
  porque: string;
  titulos: string[]; // ids de titulos.json
  personagens: string[]; // ids de personagens.ts
};

export type Grupo = { nome: string; arcos: Arco[] };

const arco = (nome: string, ano: number, autores: string, porque: string, titulos: string[], personagens: string[]): Arco =>
  ({ nome, ano, autores, porque, titulos, personagens });

export const QUADRINHOS: Grupo[] = [
  {
    nome: "Para começar",
    arcos: [
      arco("Homem de Ferro: Extremis", 2005, "Warren Ellis / Adi Granov", "Curto e direto, atualiza a origem de Tony Stark e o coloca diante de uma tecnologia que muda o corpo humano. Muito do visual e das ideias dos filmes passa por aqui.", ["filme-1", "filme-7"], ["tony-stark"]),
      arco("Os Supremos", 2002, "Mark Millar / Bryan Hitch", "Reapresenta os Vingadores do zero, em outro universo, com ritmo de cinema. Não exige nenhuma leitura anterior.", ["filme-6"], ["tony-stark", "steve-rogers", "thor", "bruce", "fury"]),
      arco("Capitão América: O Soldado Invernal", 2005, "Ed Brubaker / Steve Epting", "Uma história de espionagem em que o passado de Steve Rogers volta para cobrar. Funciona mesmo para quem nunca leu o Capitão.", ["filme-9"], ["steve-rogers", "bucky", "sam", "caveira"]),
      arco("Gavião Arqueiro: Minha Vida como uma Arma", 2012, "Matt Fraction / David Aja", "Mostra o que Clint Barton faz quando não está com os Vingadores, com humor e um desenho fora do padrão. Kate Bishop divide o protagonismo.", ["serie-5"], ["clint"]),
      arco("Ms. Marvel: Nada Normal", 2014, "G. Willow Wilson / Adrian Alphona", "A estreia de Kamala Khan como heroína, leve e pensada para quem está chegando agora.", ["serie-7", "filme-33"], ["carol"]),
    ],
  },
  {
    nome: "Grandes eventos",
    arcos: [
      arco("A Guerra Kree-Skrull", 1971, "Roy Thomas / Sal Buscema, Neal Adams e John Buscema", "Coloca a Terra no meio da briga entre dois impérios alienígenas. É um clássico dos Vingadores e a base dessa rivalidade.", ["filme-21", "serie-12"], ["visao"]),
      arco("Guerras Secretas", 1984, "Jim Shooter / Mike Zeck", "Heróis e vilões são levados para um mundo criado só para que lutem. Simples, grande e influente.", ["filme-40"], ["steve-rogers", "peter-parker", "bruce", "thor"]),
      arco("Desafio Infinito", 1991, "Jim Starlin / George Pérez e Ron Lim", "Thanos com as Joias do Infinito contra o universo inteiro. É a leitura essencial antes ou depois de Guerra Infinita.", ["filme-19", "filme-22"], ["thanos", "steve-rogers", "strange"]),
      arco("Dinastia M", 2005, "Brian Michael Bendis / Olivier Coipel", "O mundo amanhece diferente, e a Feiticeira Escarlate está no centro disso. Ajuda a entender o alcance dos poderes dela.", ["serie-1", "filme-28"], ["wanda"]),
      arco("Guerra Civil", 2006, "Mark Millar / Steve McNiven", "Uma lei de registro divide os heróis entre Tony Stark e Steve Rogers. A escala é bem maior que a do filme.", ["filme-13"], ["tony-stark", "steve-rogers", "peter-parker"]),
      arco("Invasão Secreta", 2008, "Brian Michael Bendis / Leinil Francis Yu", "Os Skrulls vêm se passando por gente conhecida, e ninguém sabe em quem confiar. A premissa é a mesma da série, o rumo é outro.", ["serie-12"], ["fury", "tony-stark"]),
      arco("Era de Ultron", 2013, "Brian Michael Bendis / Bryan Hitch, Brandon Peterson e Carlos Pacheco", "Começa em um mundo já dominado por Ultron. Divide o nome com o filme, mas conta outra história.", ["filme-11"], ["ultron"]),
      arco("Infinito", 2013, "Jonathan Hickman / Jim Cheung, Jerome Opeña e Dustin Weaver", "Os Vingadores lutam no espaço enquanto Thanos ataca a Terra. Apresenta a Ordem Negra ao grande público.", ["filme-19"], ["thanos"]),
      arco("Guerras Secretas", 2015, "Jonathan Hickman / Esad Ribic", "O multiverso desmorona e o que sobra passa a ser governado pelo Doutor Destino. Ajuda a entender os filmes mais recentes dos Vingadores.", ["filme-39", "filme-40"], ["strange"]),
    ],
  },
  {
    nome: "Por personagem",
    arcos: [
      arco("Homem-Aranha: Se Este É Meu Destino", 1965, "Stan Lee / Steve Ditko", "Três edições que definem a teimosia de Peter Parker. Uma cena daqui é homenageada em De Volta ao Lar.", ["filme-16"], ["peter-parker"]),
      arco("Pantera Negra: A Fúria do Pantera", 1973, "Don McGregor / Rich Buckler e Billy Graham", "T'Challa volta a Wakanda e encontra o país ameaçado por Killmonger, que estreia aqui.", ["filme-18"], ["tchalla", "killmonger"]),
      arco("Homem de Ferro: O Demônio na Garrafa", 1979, "David Michelinie e Bob Layton / John Romita Jr.", "Tony enfrenta o alcoolismo, um inimigo que a armadura não resolve.", ["filme-3"], ["tony-stark"]),
      arco("Thor, por Walt Simonson", 1983, "Walt Simonson", "A fase mais celebrada do Thor, com mitologia nórdica em tom épico. Ragnarok deve muito a ela.", ["filme-8", "filme-17"], ["thor", "loki", "hela"]),
      arco("Demolidor: A Queda de Murdock", 1986, "Frank Miller / David Mazzucchelli", "O Rei do Crime descobre quem é o Demolidor e passa a desmontar a vida dele. Uma das histórias mais elogiadas da Marvel.", ["rua-demolidor", "serie-17"], []),
      arco("Pantera Negra, por Christopher Priest", 1998, "Christopher Priest / Mark Texeira", "Faz de T'Challa um rei estrategista, sempre alguns passos à frente. Traz as Dora Milaje para o centro da ação.", ["filme-18"], ["tchalla"]),
      arco("Planeta Hulk", 2006, "Greg Pak / Carlo Pagulayan e Aaron Lopresti", "Exilado em um planeta distante, o Hulk vira gladiador. Parte disso aparece em Ragnarok.", ["filme-17"], ["bruce"]),
      arco("Doutor Estranho: O Juramento", 2006, "Brian K. Vaughan / Marcos Martín", "Um mistério enxuto que junta o lado médico e o lado místico de Stephen Strange.", ["filme-14"], ["strange"]),
      arco("Guardiões da Galáxia", 2008, "Dan Abnett e Andy Lanning / Paul Pelletier", "A formação da equipe que inspirou os filmes, com aventura espacial e muita discussão interna.", ["filme-10", "filme-15"], ["quill", "gamora"]),
      arco("Capitã Marvel, por Kelly Sue DeConnick", 2012, "Kelly Sue DeConnick / Dexter Soy", "Carol Danvers assume o nome de Capitã Marvel. É a melhor porta de entrada para a personagem.", ["filme-21", "filme-33"], ["carol"]),
      arco("Thor: O Carniceiro dos Deuses", 2012, "Jason Aaron / Esad Ribic", "Thor, em três épocas diferentes, caça quem está matando deuses. Apresenta Gorr.", ["filme-29"], ["thor"]),
      arco("Visão", 2015, "Tom King / Gabriel Hernández Walta", "O Visão tenta viver como um pai de família no subúrbio. Estranho, tenso e fechado em si mesmo.", ["serie-1", "serie-53"], ["visao"]),
    ],
  },
];
