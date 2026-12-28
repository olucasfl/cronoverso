// Onde assistir cada título no Brasil (TMDB, com dados da JustWatch). Rode para atualizar data/onde.json.
import { readFileSync, writeFileSync } from "node:fs";

try { process.loadEnvFile(new URL("../.env.local", import.meta.url)); } catch {}
const token = process.env.TMDB_READ_ACCESS_TOKEN;
if (!token) { console.log("Onde assistir: sem TMDB_READ_ACCESS_TOKEN, mantendo data/onde.json."); process.exit(0); }

const titulos = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));
const pedir = async (caminho, params = {}) => {
  const r = await fetch(`https://api.themoviedb.org/3/${caminho}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`TMDB respondeu ${r.status}`);
  return r.json();
};

/** Mesma busca dos pôsteres: nome original e ano; temporada seguinte usa a série que estreou antes. */
async function achar(t) {
  const tipo = t.tipo === "serie" ? "tv" : "movie";
  const nome = t.original.replace(/^Marvel One-Shot: /, "");
  const { results } = await pedir(`search/${tipo}`, { query: nome });
  const ano = Number(t.lancamento.slice(0, 4));
  const anoDe = (r) => Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4));
  const achado = results.find((r) => anoDe(r) === ano);
  if (achado) return `${tipo}/${achado.id}`;
  if (tipo !== "tv") return null;
  const igual = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const serie = results.find((r) => igual(r.original_name ?? "") === igual(nome) && anoDe(r) < ano);
  if (!serie) return null;
  const { seasons } = await pedir(`tv/${serie.id}`);
  const temporada = seasons.find((s) => s.season_number > 0 && (s.air_date ?? "").startsWith(String(ano)));
  return temporada ? `tv/${serie.id}/season/${temporada.season_number}` : null;
}

// Planos com anúncio e canais revendidos repetem o mesmo serviço.
const limpar = (lista = []) => {
  const vistos = new Set();
  return [...lista].sort((a, b) => a.display_priority - b.display_priority).flatMap((p) => {
    if (/(amazon|apple tv) channel/i.test(p.provider_name)) return [];
    const nome = p.provider_name.replace(/ (Standard )?with Ads$/i, "").replace(/ Plus$/, "+");
    if (vistos.has(nome)) return [];
    vistos.add(nome);
    return [{ nome, logo: `https://image.tmdb.org/t/p/w92${p.logo_path}` }];
  });
};

const titulosSaida = {};
for (const t of titulos) {
  const caminho = await achar(t);
  if (!caminho) { console.warn("sem ficha:", t.original); continue; }
  const br = (await pedir(`${caminho}/watch/providers`)).results?.BR;
  if (!br) continue;
  const item = { assinatura: limpar([...(br.flatrate ?? []), ...(br.free ?? []), ...(br.ads ?? [])]), aluguel: limpar(br.rent), compra: limpar(br.buy), link: br.link ?? null };
  if (item.assinatura.length || item.aluguel.length || item.compra.length) titulosSaida[t.id] = item;
}
writeFileSync(new URL("../data/onde.json", import.meta.url), JSON.stringify({ consultado: new Date().toISOString().slice(0, 10), titulos: titulosSaida }) + "\n");
console.log("Onde assistir:", Object.keys(titulosSaida).length, "de", titulos.length);
