/** Grava as histórias dos 100 primeiros em data/historias.json, para o site não depender da Wikipédia a cada visita.
 *  Pode rodar várias vezes: só busca o que falta. */
import { readFileSync, writeFileSync } from "node:fs";
const { buscarRanking, COM_HISTORIA } = await import("../lib/heroesService.ts");
const { buscarHistoria, criarPedir } = await import("../lib/wiki.ts");

const ARQUIVO = new URL("../data/historias.json", import.meta.url);
let feitas = {};
try { feitas = JSON.parse(readFileSync(ARQUIVO, "utf8")); } catch {}
const pedir = criarPedir({}, 60);
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
let falhas = 0;
for (const heroi of (await buscarRanking()).slice(0, COM_HISTORIA)) {
  if (feitas[heroi.slug]) continue;
  try {
    feitas[heroi.slug] = await buscarHistoria(heroi.nome, pedir);
    writeFileSync(ARQUIVO, JSON.stringify(feitas));
    console.log("ok", heroi.nome, feitas[heroi.slug].source ?? "sem artigo");
    falhas = 0;
    await esperar(4000);
  } catch (e) {
    console.log("falhou", heroi.nome, e.message);
    if (++falhas >= 8) { console.log("A Wikipédia está recusando; rode de novo mais tarde."); break; }
    await esperar(60000);
  }
}
console.log(Object.keys(feitas).length, "gravadas");
