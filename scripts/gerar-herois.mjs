// Gera data/herois.json com as imagens dos personagens (akabab/superhero-api, sem chave).
import { writeFileSync } from "node:fs";
import { PERSONAGENS } from "../data/personagens.ts";

const BASE = "https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api";
const NOMES = {
  "tony-stark": "Iron Man", "steve-rogers": "Captain America", thor: "Thor", natasha: "Black Widow", bruce: "Hulk",
  clint: "Hawkeye", "peter-parker": "Spider-Man", wanda: "Scarlet Witch", visao: "Vision", strange: "Doctor Strange",
  tchalla: "Black Panther", carol: "Captain Marvel", bucky: "Winter Soldier", sam: "Falcon", yelena: "Yelena Belova",
  scott: "Ant-Man", quill: "Star-Lord", gamora: "Gamora", fury: "Nick Fury", loki: "Loki", thanos: "Thanos",
  ultron: "Ultron", caveira: "Red Skull", killmonger: "Killmonger", hela: "Hela", destino: "Doctor Doom",
};

// A base tem o campo "editora" errado ou o nome repetido nestes: vale o número.
const POR_NUMERO = { thor: 659, clint: 313, visao: 697, carol: 157, scott: 31 };

const todos = await (await fetch(`${BASE}/all.json`)).json();
const marvel = todos.filter((h) => h.biography.publisher?.includes("Marvel"));
const saida = {};
const atributos = {};
for (const { id } of PERSONAGENS) {
  const heroi = todos.find((h) => h.id === POR_NUMERO[id]) ?? marvel.find((h) => h.name.toLowerCase() === NOMES[id]?.toLowerCase());
  if (!heroi) { console.warn("sem imagem:", id); continue; }
  saida[id] = heroi.images.lg;
  atributos[id] = heroi.powerstats;
}
writeFileSync(new URL("../data/herois.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
writeFileSync(new URL("../data/atributos.json", import.meta.url), JSON.stringify(atributos, null, 2) + "\n");
console.log(Object.keys(saida).length, "de", PERSONAGENS.length);
