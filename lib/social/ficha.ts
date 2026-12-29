import type { FichaPublica } from "./types";

type Arena = NonNullable<FichaPublica["arena"]>;

/** Números prontos para a tela; evita dividir por zero. */
export function resumoArena(a: Arena) {
  const taxa = a.matches > 0 ? Math.round((a.wins / a.matches) * 100) : 0;
  const kd = a.deaths > 0 ? Math.round((a.kills / a.deaths) * 100) / 100 : a.kills;
  return { taxa, kd };
}

/** Porcentagem da trilha vista, 0 a 100. */
export const porcentagemTrilha = (vistos: number, total: number) => (total > 0 ? Math.min(100, Math.round((vistos / total) * 100)) : 0);

export function entrouEm(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}
