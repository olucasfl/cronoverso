import type { Titulo } from "@/lib/cronoverso";

export const resumo = (t: Titulo) =>
  [
    { filme: "Filme", serie: "Série", especial: "Especial", curta: "Curta" }[t.tipo],
    t.lancamento.slice(0, 4),
    t.minutos ? `${t.minutos} min` : null,
    t.episodios ? `${t.episodios} episódios` : null,
    t.opcional ? "Opcional" : null,
  ]
    .filter(Boolean)
    .join(" · ");
