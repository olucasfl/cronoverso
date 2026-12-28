// Gera data/grade.json com a grade de poder (1 a 7) reproduzida pela Marvel Database (Fandom, CC BY-SA).
import { writeFileSync } from "node:fs";
import { PERSONAGENS } from "../data/personagens.ts";

const PAGINAS = {
  "tony-stark": "Anthony Stark", "steve-rogers": "Steven Rogers", thor: "Thor Odinson", natasha: "Natalia Romanova",
  bruce: "Bruce Banner", clint: "Clinton Barton", "peter-parker": "Peter Parker", wanda: "Wanda Maximoff",
  visao: "Vision", strange: "Stephen Strange", tchalla: "T'Challa", carol: "Carol Danvers", bucky: "James Barnes",
  sam: "Samuel Wilson", yelena: "Yelena Belova", scott: "Scott Lang", quill: "Peter Quill", gamora: "Gamora",
  fury: "Nicholas Fury", loki: "Loki", thanos: "Thanos", ultron: "Ultron", caveira: "Johann Shmidt",
  killmonger: "Erik Killmonger", hela: "Hela", destino: "Victor von Doom",
};
const ATRIBUTOS = ["Intelligence", "Strength", "Speed", "Durability", "Energy Projection", "Fighting Skills"];

const saida = {};
for (const { id } of PERSONAGENS) {
  const busca = new URLSearchParams({ action: "parse", prop: "text", format: "json", redirects: "1", page: `${PAGINAS[id]} (Earth-616)` });
  const r = await (await fetch(`https://marvel.fandom.com/api.php?${busca}`)).json();
  if (r.error) { console.warn(id, "-", r.error.info); continue; }
  const texto = r.parse.text["*"].replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<sup[\s\S]*?<\/sup>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#\d+;|&\w+;/g, " ").replace(/\s+/g, " ");
  // Os seis valores aparecem em sequência; quem não tem a tabela fica de fora.
  const achado = texto.match(new RegExp(ATRIBUTOS.map((a) => `${a} ([1-7])(?: \\d)?`).join(" ")));
  if (!achado) { console.warn(id, "- sem grade na página"); continue; }
  saida[id] = { notas: achado.slice(1).map(Number), url: `https://marvel.fandom.com/wiki/${encodeURIComponent(r.parse.title.replaceAll(" ", "_"))}` };
  await new Promise((ok) => setTimeout(ok, 500));
}
writeFileSync(new URL("../data/grade.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(Object.keys(saida).length, "de", PERSONAGENS.length);
