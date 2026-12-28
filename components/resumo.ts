import type { Titulo } from "@/lib/cronoverso";

export const resumo = (t: Titulo) =>
  [
    t.tipo === "filme" ? "Filme" : t.tipo === "serie" ? "Série" : "Especial",
    t.lancamento.slice(0, 4),
    t.minutos ? `${t.minutos} min` : null,
    t.episodios ? `${t.episodios} episódios` : null,
  ]
    .filter(Boolean)
    .join(" · ");
