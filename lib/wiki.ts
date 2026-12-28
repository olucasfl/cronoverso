import { HERO_WIKI_OVERRIDES } from "../data/heroWikiOverrides.ts";

export type Secao = { title: string; content: string };
export type Historia = {
  found: boolean; source: "Wikipedia PT" | "Wikipedia EN" | "Marvel Database" | null; url: string | null; sections: Secao[];
  license?: string; // das entradas gravadas; "Marvel Database" é sempre em inglês
};
export type Idioma = "pt" | "en";
type Pagina = {
  title: string; missing?: boolean; extract?: string; fullurl?: string;
  pageprops?: { disambiguation?: string }; langlinks?: { lang: string; title: string }[];
};
type Resposta = {
  query?: { pages?: Pagina[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[]; search?: { title: string }[] };
};
export type Pedir = (idioma: Idioma, params: Record<string, string>) => Promise<Resposta>;

const AGENTE = "Cronoverso/0.1 (guia de fã sem fins lucrativos; baixo volume)";

/** Chamada à Wikipédia que respeita o Retry-After quando ela pede calma. */
export function criarPedir(opcoes: RequestInit = {}, esperaMaxima = 5): Pedir {
  return async (idioma, params) => {
    const busca = new URLSearchParams({ format: "json", formatversion: "2", ...params });
    for (let tentativa = 0; ; tentativa++) {
      const r = await fetch(`https://${idioma}.wikipedia.org/w/api.php?${busca}`, { ...opcoes, headers: { "User-Agent": AGENTE } });
      if (r.ok) return (await r.json()) as Resposta;
      if (r.status !== 429 || tentativa >= 2) throw new Error(`Wikipédia respondeu ${r.status}`);
      const espera = Number(r.headers.get("retry-after")) || 2;
      if (espera > esperaMaxima) throw new Error(`Wikipédia pediu ${espera}s de espera`);
      await new Promise((ok) => setTimeout(ok, espera * 1000));
    }
  };
}

const chato = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

/** O artigo é mesmo deste personagem da Marvel? */
export function ehDoPersonagem(pagina: Pagina, nome: string) {
  if (pagina.missing || pagina.pageprops?.disambiguation !== undefined) return false;
  const inicio = (pagina.extract ?? "").slice(0, 700);
  // Página de desambiguação sem a marca de desambiguação.
  if (/may refer to|pode referir-se|pode se referir/i.test(inicio.slice(0, 120))) return false;
  const limpo = chato(nome.replace(/\s+(II|III|IV)$/, ""));
  // No texto, o nome precisa aparecer como nome próprio: "hybrid" solto não é o personagem Hybrid.
  const comoNome = new RegExp(`(^|[^\\p{L}])${nome.replace(/\s+(II|III|IV)$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`, "u");
  return /marvel/i.test(inicio) && (chato(pagina.title).includes(limpo) || comoNome.test(inicio));
}

async function conferir(nome: string, titulos: string[], pedir: Pedir): Promise<Pagina | null> {
  if (!titulos.length) return null;
  const { query } = await pedir("en", {
    action: "query", prop: "extracts|info|langlinks|pageprops", inprop: "url", exintro: "1", explaintext: "1",
    exlimit: "max", lllang: "pt", lllimit: "max", ppprop: "disambiguation", redirects: "1", titles: titulos.join("|"),
  });
  const seguir = (t: string) => {
    const normal = query?.normalized?.find((x) => x.from === t)?.to ?? t;
    return query?.redirects?.find((x) => x.from === normal)?.to ?? normal;
  };
  for (const titulo of titulos) {
    const pagina = query?.pages?.find((p) => p.title === seguir(titulo));
    if (pagina && ehDoPersonagem(pagina, nome)) return pagina;
  }
  return null;
}

export async function acharArtigo(nome: string, pedir: Pedir): Promise<Pagina | null> {
  const exato = HERO_WIKI_OVERRIDES[nome];
  const palpites = exato ? [exato] : [`${nome} (Marvel Comics)`, `${nome} (character)`, `${nome} (comics)`, nome];
  const direto = await conferir(nome, palpites, pedir);
  if (direto) return direto;
  const { query } = await pedir("en", { action: "query", list: "search", srsearch: `${nome} Marvel Comics`, srlimit: "5" });
  return conferir(nome, (query?.search ?? []).map((s) => s.title), pedir);
}

const LIMITE = 7000;
const cortar = (t: string) => (t.length <= LIMITE ? t : `${t.slice(0, t.lastIndexOf("\n", LIMITE) || LIMITE).trim()}\n…`);

/** No máximo três seções: resumo, origem/história e poderes. */
export function organizar(texto: string): Secao[] {
  const partes = texto.split(/^(={2,4})\s*(.+?)\s*\1\s*$/m);
  const blocos: { titulo: string; texto: string }[] = [];
  for (let i = 1; i < partes.length; i += 3) {
    const corpo = partes[i + 2].trim();
    if (partes[i].length === 2) blocos.push({ titulo: partes[i + 1], texto: corpo });
    else if (blocos.length && corpo) blocos.at(-1)!.texto += `\n\n${partes[i + 1]}\n${corpo}`;
  }
  const juntar = (quero: RegExp, evito?: RegExp) =>
    blocos.filter((b) => quero.test(b.titulo) && !evito?.test(b.titulo)).map((b) => b.texto.trim()).join("\n\n").trim();

  // Os títulos das seções são sempre em português, qualquer que seja o idioma do artigo.
  const nomes = ["Resumo", "Origem e História", "Poderes e Habilidades"];
  return [
    partes[0].trim(),
    juntar(/biografia|hist[oó]ria|origem|fictional|biography|history/i, /publica|publication|cria[cç]|creation/i),
    juntar(/poder|habilidad|powers|abilit/i),
  ].map((content, i) => ({ title: nomes[i], content: cortar(content) })).filter((s) => s.content);
}

export const SEM_HISTORIA: Historia = { found: false, source: null, url: null, sections: [] };

export async function buscarHistoria(nome: string, pedir: Pedir): Promise<Historia> {
  const artigo = await acharArtigo(nome, pedir);
  if (!artigo) return SEM_HISTORIA;
  const pt = artigo.langlinks?.find((l) => l.lang === "pt")?.title;
  for (const [idioma, titulo] of [["pt", pt], ["en", artigo.title]] as const) {
    if (!titulo) continue;
    const { query } = await pedir(idioma, { action: "query", prop: "extracts|info", inprop: "url", explaintext: "1", redirects: "1", titles: titulo });
    const pagina = query?.pages?.[0];
    // Artigo em português muito curto: melhor o inglês.
    if (!pagina?.extract || (idioma === "pt" && pagina.extract.length < 800)) continue;
    return { found: true, source: idioma === "pt" ? "Wikipedia PT" : "Wikipedia EN", url: pagina.fullurl ?? null, sections: organizar(pagina.extract) };
  }
  return SEM_HISTORIA;
}
