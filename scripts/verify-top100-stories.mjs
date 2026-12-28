// Teste local: confere se cada um dos 100 primeiros tem artigo da Marvel na Wikipédia.
// Uso: npm run verificar   (atrás de proxy: NODE_USE_ENV_PROXY=1 npm run verificar)
// Repetir só alguns, devagar: npm run verificar -- --so=1,5,7 --pausa=4000
import { BASE_HEROIS, COM_HISTORIA, ranquear } from "../lib/heroesService.ts";
import { acharArtigo, criarPedir } from "../lib/wiki.ts";

const opcao = (nome) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.split("=")[1];
const pausa = Number(opcao("pausa") ?? 150);
const so = opcao("so")?.split(",").map(Number);
const base = criarPedir({}, 60);
const pedir = async (...a) => {
  await new Promise((ok) => setTimeout(ok, pausa));
  return base(...a);
};
const top = ranquear(await (await fetch(BASE_HEROIS)).json()).slice(0, COM_HISTORIA)
  .filter((h) => !so || so.includes(h.rank));
const pt = [], en = [], falhas = [];
for (const h of top) {
  process.stderr.write(`${h.rank}:${h.nome}; `);
  try {
    const artigo = await acharArtigo(h.nome, pedir);
    if (!artigo) falhas.push(`#${h.rank} ${h.nome} (${h.nomeReal}): sem artigo da Marvel`);
    else {
      const titulo = artigo.langlinks?.find((l) => l.lang === "pt")?.title;
      (titulo ? pt : en).push(`${h.nome} -> ${titulo ?? artigo.title}`);
    }
  } catch (e) {
    falhas.push(`#${h.rank} ${h.nome}: ${e.message}`);
  }
}
console.log(`\nPT-BR: ${pt.length}\nSó EN: ${en.length}\nFalhas: ${falhas.length} de ${top.length}`);
if (process.argv.includes("--detalhes")) console.log(`\n-- PT --\n${pt.join("\n")}\n-- EN --\n${en.join("\n")}`);
console.log(falhas.join("\n"));
