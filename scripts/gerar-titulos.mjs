// Gera data/titulos.json a partir da MCUAPI (github.com/AugustoMarcelo/mcuapi, MIT).
import { writeFile } from "node:fs/promises";
import { juntarExtras } from "../data/extras.mjs";

const BASE = "https://cdn.jsdelivr.net/gh/AugustoMarcelo/mcuapi@master/data";
const ler = async (nome) => {
  const resposta = await fetch(`${BASE}/${nome}.json`);
  if (!resposta.ok) throw new Error(`${nome}: HTTP ${resposta.status}`);
  const dados = await resposta.json();
  return Array.isArray(dados) ? dados : Object.values(dados).find(Array.isArray);
};

const PT = {
  "Eyes of Wakanda": "Olhos de Wakanda",
  "Captain America: The First Avenger": "Capitão América: O Primeiro Vingador",
  "Captain Marvel": "Capitã Marvel",
  "Iron Man": "Homem de Ferro",
  "Iron Man 2": "Homem de Ferro 2",
  "The Incredible Hulk": "O Incrível Hulk",
  "The Avengers": "Os Vingadores",
  "Thor: The Dark World": "Thor: O Mundo Sombrio",
  "Iron Man 3": "Homem de Ferro 3",
  "Captain America: The Winter Soldier": "Capitão América: O Soldado Invernal",
  "Guardians of the Galaxy": "Guardiões da Galáxia",
  "Guardians of the Galaxy Vol. 2": "Guardiões da Galáxia Vol. 2",
  "I Am Groot": "Eu Sou Groot",
  "Avengers: Age of Ultron": "Vingadores: Era de Ultron",
  "Ant-Man": "Homem-Formiga",
  "Captain America: Civil War": "Capitão América: Guerra Civil",
  "Black Widow": "Viúva Negra",
  "Black Panther": "Pantera Negra",
  "Spider-Man: Homecoming": "Homem-Aranha: De Volta ao Lar",
  "Doctor Strange": "Doutor Estranho",
  "Ant-Man and The Wasp": "Homem-Formiga e a Vespa",
  "Avengers: Infinity War": "Vingadores: Guerra Infinita",
  "Avengers: Endgame": "Vingadores: Ultimato",
  "Shang-Chi and The Legend of The Ten Rings": "Shang-Chi e a Lenda dos Dez Anéis",
  "The Falcon and The Winter Soldier": "Falcão e o Soldado Invernal",
  "Spider-Man: Far From Home": "Homem-Aranha: Longe de Casa",
  "Eternals": "Eternos",
  "Spider-Man: No Way Home": "Homem-Aranha: Sem Volta para Casa",
  "Doctor Strange in the Multiverse of Madness": "Doutor Estranho no Multiverso da Loucura",
  "Hawkeye": "Gavião Arqueiro",
  "Moon Knight": "Cavaleiro da Lua",
  "Black Panther: Wakanda Forever": "Pantera Negra: Wakanda para Sempre",
  "Echo": "Eco",
  "She Hulk: Attorney at Law": "Mulher-Hulk: Defensora de Heróis",
  "Thor: Love and Thunder": "Thor: Amor e Trovão",
  "Ironheart": "Coração de Ferro",
  "Werewolf By Night": "Lobisomem na Noite",
  "The Guardians of the Galaxy Holiday Special": "Guardiões da Galáxia: Especial de Festas",
  "Ant-Man and The Wasp: Quantumania": "Homem-Formiga e a Vespa: Quantumania",
  "Guardians of the Galaxy Vol. 3": "Guardiões da Galáxia Vol. 3",
  "Secret Invasion": "Invasão Secreta",
  "The Marvels": "As Marvels",
  "Agatha All Along": "Agatha Desde Sempre",
  "Daredevil: Born Again": "Demolidor: Renascido",
  "Captain America: Brave New World": "Capitão América: Admirável Mundo Novo",
  "The Fantastic Four: First Steps": "Quarteto Fantástico: Primeiros Passos",
  "Wonder Man": "Magnum",
  "Marvel Zombies": "Zumbis Marvel",
  "Your Friendly Neighborhood Spider-Man": "Seu Amigão da Vizinhança: Homem-Aranha",
  "Avengers: Doomsday": "Vingadores: Doutor Destino",
  "Avengers: Secret Wars": "Vingadores: Guerras Secretas",
  "Spider-Man: Brand New Day": "Homem-Aranha: Um Novo Dia",
};

// Correção nossa: a fonte coloca este filme depois de Guerras Secretas.
const POSICAO = { "Spider-Man: Brand New Day": 94.5 };
const ESPECIAIS = ["Werewolf By Night", "The Guardians of the Galaxy Holiday Special", "The Punisher: One Last Kill"];

const [filmes, series, linhas] = await Promise.all([ler("movies"), ler("tvshows"), ler("timeline")]);
const porId = {
  movie: new Map(filmes.map((f) => [f.id, f])),
  tvshow: new Map(series.map((s) => [s.id, s])),
};

const titulos = linhas
  .filter((linha) => linha.continuity === "MCU")
  .flatMap((linha) => linha.entries)
  .map((entrada) => {
    const item = porId[entrada.type].get(entrada.id);
    const especial = ESPECIAIS.includes(item.title);
    const filme = entrada.type === "movie";
    const temporada = item.season > 1 ? ` (${item.season}ª temporada)` : "";
    return {
      id: `${filme ? "filme" : "serie"}-${item.id}`,
      titulo: (PT[item.title] ?? item.title) + temporada,
      original: item.title,
      tipo: filme ? "filme" : especial ? "especial" : "serie",
      lancamento: item.release_date,
      minutos: filme && item.duration ? item.duration : null,
      episodios: !filme && !especial && item.number_episodes ? item.number_episodes : null,
      fase: item.phase ?? null,
      historia: POSICAO[item.title] ?? entrada.chronology_order,
      estudio: item.studio,
    };
  })
  // Só Marvel Studios, com data de estreia até o fim de 2027.
  .filter((t) => t.estudio === "Marvel Studios" && t.lancamento && t.lancamento <= "2027-12-31")
  .map((t) => ({ ...t, estudio: undefined }))
  .sort((a, b) => a.historia - b.historia);

const completo = juntarExtras(titulos);
await writeFile("data/titulos.json", JSON.stringify(completo, null, 2) + "\n");
console.log(`${completo.length} títulos gravados`);
