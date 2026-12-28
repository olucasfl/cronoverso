import locais from "../data/herois.json" with { type: "json" };
import listasHq from "../data/votos-hq.json" with { type: "json" };
import type { Categoria, NoMcu } from "../data/mcuRanking.ts";
import type { Heroi } from "./heroesService.ts";
import { peloOficial } from "./rankingHq.ts";
import { porVotos, rankingDasTelas } from "./rankingTelas.ts";

/** Os dois rankings, sem misturar: um dos quadrinhos, outro dos filmes, séries e curtas. */
export type NoRanking = {
  chave: string; nome: string;
  /** 0 quando não há de onde tirar uma posição. */
  posicao: number;
  heroi?: Heroi; mcu?: NoMcu; categorias: Categoria[]; nasTelas: boolean;
};

const imagemDe = locais as Record<string, string>;

/** A posição de origem continua em "rank": é ela que diz quem tem história gravada. */
function comNota(base: Heroi[]): Heroi[] {
  const notas = new Map(peloOficial(base).map((h) => [h.slug, h]));
  return base.map((h) => ({ ...h, nota: notas.get(h.slug)!.nota, powerScore: notas.get(h.slug)!.powerScore }));
}

const porCategoria = (h: Heroi): Categoria[] => {
  const [inteligencia = 0, forca = 0, , , energia = 0, luta = 0] = h.nota ?? [];
  return [...(energia >= 5 ? ["magia-cosmica" as const] : []), ...(forca >= 5 || luta >= 5 ? ["forca-bruta" as const] : []), ...(inteligencia >= 5 ? ["genios" as const] : [])];
};

/** Primeiro a média das listas de poder; quem não está nelas segue pela soma da nota oficial da Marvel. */
export function dosQuadrinhos(base: Heroi[]): NoRanking[] {
  const herois = comNota(base);
  const porNome = new Map<string, Heroi>();
  for (const h of [...herois].sort((a, b) => a.rank - b.rank)) if (!porNome.has(h.nome)) porNome.set(h.nome, h);
  const listados = porVotos(listasHq.map((l) => l.ordem.filter((n) => porNome.has(n)))).map((n) => porNome.get(n)!);
  const fora = new Set(listados.map((h) => h.slug));
  const demais = herois.filter((h) => !fora.has(h.slug)).sort((a, b) => b.powerScore - a.powerScore || a.nome.localeCompare(b.nome));

  const tela = rankingDasTelas();
  return [...listados, ...demais].map((h, i) => {
    const x = tela.find((t) => t.heroSlug === h.slug || (t.id !== null && imagemDe[t.id] === h.imagemGrande));
    return {
      chave: h.slug, nome: x?.nome ?? h.nome, heroi: h, categorias: porCategoria(h), nasTelas: !!x,
      posicao: fora.has(h.slug) || h.nota ? i + 1 : 0,
    };
  });
}

/** A ordem de lib/rankingTelas.ts; a base só empresta a imagem e o nome civil. */
export function dosFilmes(base: Heroi[]): NoRanking[] {
  const porSlug = new Map(base.map((h) => [h.slug, h]));
  const porImagem = new Map(base.map((h) => [h.imagemGrande, h]));
  return rankingDasTelas().map((x) => ({
    chave: x.nome, nome: x.nome, posicao: x.posicao, mcu: x as NoMcu, categorias: x.categoryTags, nasTelas: true,
    heroi: (x.heroSlug ? porSlug.get(x.heroSlug) : undefined) ?? (x.id ? porImagem.get(imagemDe[x.id]) : undefined),
  }));
}
