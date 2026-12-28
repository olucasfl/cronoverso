// Busca pôsteres e sinopses oficiais no TMDB. Roda antes do build; sem token, não faz nada.
import { readFileSync, writeFileSync } from "node:fs";

try { process.loadEnvFile(new URL("../.env.local", import.meta.url)); } catch {}
const token = process.env.TMDB_READ_ACCESS_TOKEN;
if (!token) { console.log("TMDB: sem TMDB_READ_ACCESS_TOKEN, mantendo data/tmdb.json."); process.exit(0); }

const titulos = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
const saida = {};
for (const t of titulos) {
  const tipo = t.tipo === "filme" ? "movie" : "tv";
  const busca = new URLSearchParams({ query: t.original, language: "pt-BR" });
  const resposta = await fetch(`https://api.themoviedb.org/3/search/${tipo}?${busca}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!resposta.ok) throw new Error(`TMDB respondeu ${resposta.status} em ${t.original}`);
  const { results } = await resposta.json();
  // Mesmo nome pode ter várias versões: vale a que estreou no ano certo.
  const ano = t.lancamento.slice(0, 4);
  const achado = results.find((r) => (r.release_date ?? r.first_air_date ?? "").startsWith(ano));
  if (!achado?.poster_path) { console.warn("TMDB: sem pôster para", t.original); continue; }
  saida[t.id] = { poster: `https://image.tmdb.org/t/p/w500${achado.poster_path}`, sinopse: achado.overview || null };
}
writeFileSync(new URL("../data/tmdb.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log("TMDB:", Object.keys(saida).length, "de", titulos.length);
