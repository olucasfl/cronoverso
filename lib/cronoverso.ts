export type Titulo = {
  id: string;
  titulo: string;
  original: string;
  tipo: "filme" | "serie" | "especial";
  lancamento: string; // AAAA-MM-DD
  minutos: number | null;
  episodios: number | null;
  fase: number | null;
  historia: number;
};

export type Ponte = {
  antesDe: string; // título que a explicação prepara
  exige: string[]; // só aparece se todos estes já foram vistos
  texto: string;
};

export type Ordem = "historia" | "lancamento";

export const ordenar = (titulos: Titulo[], ordem: Ordem) =>
  [...titulos].sort((a, b) =>
    ordem === "historia" ? a.historia - b.historia : a.lancamento.localeCompare(b.lancamento),
  );

export const jaEstreou = (titulo: Titulo, hoje: string) => titulo.lancamento <= hoje;

// Escudo de spoiler: se faltar um título, a explicação fica escondida.
export const podeMostrar = (exige: string[], vistos: Set<string>) =>
  exige.every((id) => vistos.has(id));

export const proximo = (titulos: Titulo[], vistos: Set<string>, hoje: string) =>
  titulos.find((t) => jaEstreou(t, hoje) && !vistos.has(t.id));

export function progresso(titulos: Titulo[], vistos: Set<string>, hoje: string) {
  const disponiveis = titulos.filter((t) => jaEstreou(t, hoje));
  const feitos = disponiveis.filter((t) => vistos.has(t.id)).length;
  const minutosRestantes = disponiveis
    .filter((t) => !vistos.has(t.id))
    .reduce((soma, t) => soma + (t.minutos ?? 0), 0);
  return { feitos, total: disponiveis.length, minutosRestantes };
}
