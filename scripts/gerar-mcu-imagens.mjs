// Arte dos personagens do ranking de filmes e séries que a base de heróis não tem (Marvel Database, Fandom).
import { writeFileSync } from "node:fs";

// Nome no ranking → página. A versão dos quadrinhos; a das telas quando a personagem só existe nelas.
const PAGINAS = {
  Eternidade: "Eternity (Multiverse)", Arishem: "Arishem (First Cosmos)", Alioth: "Alioth", Surtur: "Surtur (Earth-616)",
  Gorr: "Gorr (Earth-616)", "Adam Warlock": "Adam Warlock (Earth-616)", Sersi: "Sersi (Earth-616)", Shuri: "Shuri (Earth-616)",
  "Franklin Richards": "Franklin Richards (Earth-616)", "A Anciã": "Ancient One (Earth-616)", "Doutor Estranho Supremo": "Stephen Strange (Earth-91233)",
  Ammit: "Ammit (Earth-199999)", Mefisto: "Mephisto (Earth-616)", Morte: "Death (Earth-616)", "Ultron Infinito": "Ultron (Earth-616)",
  Treinadora: "Antonia Dreykov (Earth-199999)", "Billy Maximoff": "William Kaplan (Earth-616)", "Fauce de Ébano": "Ebony Maw (Earth-616)",
  Vespa: "Janet Van Dyne (Earth-616)", "G'iah": "G'iah (Earth-616)", Okoye: "Okoye (Earth-616)", Zeus: "Zeus Panhellenios (Earth-616)",
  Thena: "Thena (Earth-616)", Ikaris: "Ikaris (Earth-616)", "America Chavez": "America Chavez (Earth-616)", "Barão Mordo": "Karl Mordo (Earth-616)",
  "Happy Hogan": "Harold Hogan (Earth-616)", "Titânia": "Mary MacPherran (Earth-616)", "Elsa Bloodstone": "Elsa Bloodstone (Earth-616)",
  "Misty Knight": "Mercedes Knight (Earth-616)", Davos: "Davos (Earth-616)", Heimdall: "Heimdall (Earth-616)", "Melina Vostokoff": "Melina Vostokoff (Earth-616)",
  "M'Baku": "M'Baku (Earth-616)", Fantasma: "Ava Starr (Earth-199999)", "Maria Hill": "Maria Hill (Earth-616)", "Billy Russo": "William Russo (Earth-616)",
  "Colleen Wing": "Colleen Wing (Earth-616)", "Karli Morgenthau": "Karl Morgenthau (Earth-616)", "Sharon Carter": "Sharon Carter (Earth-616)",
  "Valentina de Fontaine": "Valentina Allegra de Fontaine (Earth-616)", "Justin Hammer": "Justin Hammer (Earth-616)",
  "Aldrich Killian": "Aldrich Killian (Earth-616)", "Alexander Pierce": "Alexander Pierce (Earth-616)", "Arthur Harrow": "Arthur Harrow (Earth-616)",
  "Dar-Benn": "Dar-Benn (Earth-616)", Dreykov: "General Dreykov (Earth-199999)", Gravik: "Gravik (Earth-199999)", Kaecilius: "Kaecilius (Earth-616)",
  Katy: "Katy Chen (Earth-199999)", Korg: "Korg (Earth-616)", Kraglin: "Kraglin (Earth-616)", Lobisomem: "Jacob Russoff (Earth-616)",
  "Mercenário": "Bullseye (Lester) (Earth-616)", MJ: "Michelle Jones (Earth-199999)", Nakia: "Nakia (Earth-199999)", "Ned Leeds": "Edward Leeds (Earth-616)",
  Ramonda: "Ramonda (Earth-616)", Xialing: "Xu Xialing (Earth-199999)",
};

const titulos = Object.values(PAGINAS);
const imagemDe = new Map();
for (let i = 0; i < titulos.length; i += 40) {
  const q = new URLSearchParams({ action: "query", format: "json", redirects: "1", prop: "pageimages", piprop: "thumbnail", pithumbsize: "480", pilimit: "max", titles: titulos.slice(i, i + 40).join("|") });
  const r = await fetch(`https://marvel.fandom.com/api.php?${q}`, { headers: { "User-Agent": "Cronoverso/0.1" } });
  if (!r.ok) throw new Error(`Fandom respondeu ${r.status}`);
  const { pages, redirects = [], normalized = [] } = (await r.json()).query;
  const porTitulo = new Map(Object.values(pages).map((p) => [p.title, p.thumbnail?.source]));
  for (const t of titulos.slice(i, i + 40)) {
    const n = normalized.find((x) => x.from === t)?.to ?? t;
    imagemDe.set(t, porTitulo.get(redirects.find((x) => x.from === n)?.to ?? n));
  }
}

const saida = {};
for (const [nome, titulo] of Object.entries(PAGINAS)) {
  if (imagemDe.get(titulo)) saida[nome] = imagemDe.get(titulo);
  else console.warn("Sem imagem:", nome, "·", titulo);
}
writeFileSync(new URL("../data/mcu-imagens.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(Object.keys(saida).length, "imagens");
