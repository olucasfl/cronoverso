// Arte dos personagens do ranking MCU que a base de heróis não tem (Marvel Database, Fandom).
import { writeFileSync } from "node:fs";

const PAGINAS = {
  Eternidade: "Eternity (Multiverse)", Arishem: "Arishem (First Cosmos)", Alioth: "Alioth", Surtur: "Surtur (Earth-616)",
  Gorr: "Gorr (Earth-616)", "Adam Warlock": "Adam Warlock (Earth-616)", Sersi: "Sersi (Earth-616)", Shuri: "Shuri (Earth-616)",
};
const q = new URLSearchParams({ action: "query", format: "json", redirects: "1", prop: "pageimages", piprop: "thumbnail", pithumbsize: "480", titles: Object.values(PAGINAS).join("|") });
const r = await fetch(`https://marvel.fandom.com/api.php?${q}`, { headers: { "User-Agent": "Cronoverso/0.1" } });
if (!r.ok) throw new Error(`Fandom respondeu ${r.status}`);
const paginas = Object.values((await r.json()).query.pages);
const saida = {};
for (const [nome, titulo] of Object.entries(PAGINAS)) {
  const imagem = paginas.find((p) => p.title === titulo)?.thumbnail?.source;
  if (imagem) saida[nome] = imagem;
  else console.warn("Sem imagem:", nome);
}
writeFileSync(new URL("../data/mcu-imagens.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(Object.keys(saida).length, "imagens");
