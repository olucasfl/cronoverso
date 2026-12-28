import notas from "../data/nota-hq.json" with { type: "json" };
import type { Heroi } from "./heroesService.ts";

const NOTAS = notas as Record<string, { pagina: string; valores: number[] } | undefined>;

/** As seis notas oficiais da Marvel para a versão dos quadrinhos, se houver. */
export const notaDe = (slug: string) => NOTAS[slug]?.valores;

/** Reordena pela nota oficial da Marvel (seis notas de 1 a 7). Quem não tem nota vai para o fim, sem posição. */
export function peloOficial(herois: Heroi[]): Heroi[] {
  return herois
    .map((h) => {
      const n = NOTAS[h.slug];
      return { ...h, nota: n?.valores, powerScore: n ? n.valores.reduce((s, v) => s + v, 0) : 0 };
    })
    .sort((a, b) => b.powerScore - a.powerScore || a.nome.localeCompare(b.nome))
    .map((h, i) => ({ ...h, rank: h.nota ? i + 1 : 0 }));
}
