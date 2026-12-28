export type Titulo = {
  id: string;
  titulo: string;
  original: string;
  tipo: "filme" | "serie" | "especial" | "curta";
  opcional?: boolean; // história paralela: aparece na trilha, mas não conta no progresso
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
  titulos.find((t) => !t.opcional && jaEstreou(t, hoje) && !vistos.has(t.id));

export function progresso(titulos: Titulo[], vistos: Set<string>, hoje: string) {
  const disponiveis = titulos.filter((t) => !t.opcional && jaEstreou(t, hoje));
  const feitos = disponiveis.filter((t) => vistos.has(t.id)).length;
  const minutosRestantes = disponiveis
    .filter((t) => !vistos.has(t.id))
    .reduce((soma, t) => soma + (t.minutos ?? 0), 0);
  return { feitos, total: disponiveis.length, minutosRestantes };
}

export type Poder = "repulsor" | "raio" | "teia" | "magia" | "caos" | "escudo" | "po" | "foton" | "impacto";

export type Personagem = {
  id: string;
  nome: string;
  codinome: string;
  lado: "herói" | "vilão" | "anti-herói";
  ator: string;
  poder: Poder;
  intro: string; // sem spoiler
  aparicoes: { titulo: string; surpresa?: boolean }[];
  capitulos: { titulo: string; texto: string }[]; // spoiler do próprio título
};

export const COR_PODER: Record<Poder, string> = {
  repulsor: "#35d0ee", raio: "#4d7cff", teia: "#e8262f", magia: "#ff9d1f", caos: "#e3164b",
  escudo: "#2f6bff", po: "#8b45e0", foton: "#ffb800", impacto: "#ff5a1f",
};

// Participação surpresa só aparece para quem já viu o título (ou pede para revelar).
export const aparicaoLiberada = (aparicao: { titulo: string; surpresa?: boolean }, vistos: Set<string>) =>
  !aparicao.surpresa || vistos.has(aparicao.titulo);
