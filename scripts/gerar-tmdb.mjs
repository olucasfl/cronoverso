// Busca pôsteres antes do build: TMDB (preferido, sinopse em português) ou OMDb (notas).
// Sem chave nenhuma, não faz nada e mantém data/tmdb.json.
import { readFileSync, writeFileSync } from "node:fs";

try { process.loadEnvFile(new URL("../.env.local", import.meta.url)); } catch {}
const { TMDB_READ_ACCESS_TOKEN: token, OMDB_API_KEY: omdb } = process.env;
if (!token && !omdb) { console.log("Pôsteres: sem TMDB_READ_ACCESS_TOKEN nem OMDB_API_KEY, mantendo data/tmdb.json."); process.exit(0); }

const titulos = JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8"));

const pedirTmdb = async (caminho, params = {}) => {
  const resposta = await fetch(`https://api.themoviedb.org/3/${caminho}?${new URLSearchParams({ language: "pt-BR", ...params })}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!resposta.ok) throw new Error(`TMDB respondeu ${resposta.status}`);
  return resposta.json();
};
const IMG = "https://image.tmdb.org/t/p";
/** Pôster e sinopse, mais fundo, trailer e elenco principal. */
async function ficha(tipo, id, poster, sinopse) {
  if (!poster) return null;
  const d = await pedirTmdb(`${tipo}/${id}`, { append_to_response: "videos,credits", include_video_language: "pt,en" });
  const videos = (d.videos?.results ?? []).filter((v) => v.site === "YouTube" && ["Trailer", "Teaser"].includes(v.type));
  const nota = (v) => (v.type === "Trailer" ? 4 : 0) + (v.iso_639_1 === "pt" ? 2 : 0) + (v.official ? 1 : 0);
  return {
    poster: `${IMG}/w500${poster}`,
    sinopse: sinopse || null,
    fundo: d.backdrop_path ? `${IMG}/w1280${d.backdrop_path}` : null,
    trailer: videos.sort((a, b) => nota(b) - nota(a))[0]?.key ?? null,
    elenco: (d.credits?.cast ?? []).slice(0, 8).map((c) => ({ ator: c.name, papel: c.character, foto: c.profile_path ? `${IMG}/w185${c.profile_path}` : null })),
  };
}

async function doTmdb(t) {
  const tipo = t.tipo === "serie" ? "tv" : "movie";
  const nome = t.original.replace(/^Marvel One-Shot: /, "");
  const { results } = await pedirTmdb(`search/${tipo}`, { query: nome });
  // Mesmo nome pode ter várias versões: vale a que estreou no ano certo (com um ano de folga para especiais).
  const ano = Number(t.lancamento.slice(0, 4));
  const anoDe = (r) => Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4));
  const achado = results.find((r) => anoDe(r) === ano);
  if (achado) return ficha(tipo, achado.id, achado.poster_path, achado.overview);
  if (tipo !== "tv") return null;
  // Temporada seguinte: a série estreou antes; o pôster e a sinopse são os da temporada daquele ano.
  const igual = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const serie = results.find((r) => igual(r.original_name ?? "") === igual(nome) && anoDe(r) < ano);
  if (!serie) return null;
  const { seasons } = await pedirTmdb(`tv/${serie.id}`);
  const temporada = seasons.find((s) => s.season_number > 0 && (s.air_date ?? "").startsWith(String(ano)));
  return temporada ? ficha("tv", serie.id, temporada.poster_path ?? serie.poster_path, temporada.overview || serie.overview) : null;
}

async function doOmdb(t) {
  const busca = new URLSearchParams({ apikey: omdb, t: t.original, y: t.lancamento.slice(0, 4), type: t.tipo === "serie" ? "series" : "movie" });
  const resposta = await fetch(`https://www.omdbapi.com/?${busca}`);
  if (!resposta.ok) throw new Error(`OMDb respondeu ${resposta.status}`);
  const r = await resposta.json();
  if (r.Response !== "True") return null;
  const notas = (r.Ratings ?? []).map((n) => ({ fonte: n.Source, nota: n.Value }));
  // A sinopse da OMDb vem em inglês, então não entra.
  return { poster: r.Poster?.startsWith("http") ? r.Poster : null, sinopse: null, notas };
}

const saida = {};
let falhas = 0;
for (const t of titulos) {
  try {
    const a = token ? await doTmdb(t) : null;
    const b = omdb ? await doOmdb(t) : null;
    const poster = a?.poster ?? b?.poster;
    if (!poster && !b?.notas?.length) { console.warn("Pôsteres: nada para", t.original); continue; }
    saida[t.id] = { ...a, poster: poster ?? null, sinopse: a?.sinopse ?? null, notas: b?.notas ?? [] };
  } catch (e) {
    // Uma falha da fonte não pode derrubar o deploy. A mensagem não leva a URL, que tem a chave.
    console.warn("Pôsteres:", t.original, "-", e.message);
    if (++falhas >= 5) { console.warn("Pôsteres: muitas falhas, mantendo data/tmdb.json."); process.exit(0); }
  }
}
if (Object.keys(saida).length) writeFileSync(new URL("../data/tmdb.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log("Pôsteres:", Object.keys(saida).length, "de", titulos.length);
