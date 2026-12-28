import { aparicaoLiberada, jaEstreou, podeMostrar, type Ordem, type Titulo } from "./cronoverso.ts";

// Regras puras do perfil e das preferências.

export type Prefs = {
  ordem: Ordem; // ordem em que a trilha abre
  opcionais: boolean; // mostrar histórias opcionais na trilha
  protecao: boolean; // proteção contra spoiler
  semAnimacao: boolean;
  favorito?: string;
};

export const PADRAO: Prefs = { ordem: "historia", opcionais: true, protecao: true, semAnimacao: false };

/** Aceita o que veio da conta ou do aparelho. Na dúvida, a proteção fica ligada. */
export function lerPrefs(bruto: unknown): Prefs {
  const v = (bruto && typeof bruto === "object" ? bruto : {}) as Partial<Record<keyof Prefs, unknown>>;
  return {
    ordem: v.ordem === "lancamento" ? "lancamento" : "historia",
    opcionais: v.opcionais !== false,
    protecao: v.protecao !== false,
    semAnimacao: v.semAnimacao === true,
    ...(typeof v.favorito === "string" ? { favorito: v.favorito } : {}),
  };
}

/** O que o escudo de spoiler libera. Com a proteção desligada, tudo. */
export const liberacao = (vistos: Set<string>, protecao: boolean) => ({
  titulo: (id: string) => !protecao || vistos.has(id),
  todos: (ids: string[]) => !protecao || podeMostrar(ids, vistos),
  aparicao: (a: { titulo: string; surpresa?: boolean }) => !protecao || aparicaoLiberada(a, vistos),
});

/** Progresso por fase: o que já estreou e conta na trilha (sem os opcionais). */
export function porFase(titulos: Titulo[], vistos: Set<string>, hoje: string) {
  const fases = new Map<number, { fase: number; feitos: number; total: number }>();
  for (const t of titulos) {
    if (t.opcional || t.fase === null || !jaEstreou(t, hoje)) continue;
    const f = fases.get(t.fase) ?? { fase: t.fase, feitos: 0, total: 0 };
    f.total++;
    if (vistos.has(t.id)) f.feitos++;
    fases.set(t.fase, f);
  }
  return [...fases.values()].sort((a, b) => a.fase - b.fase);
}

/** Os últimos marcados, do mais novo para o mais antigo (a lista guarda a ordem das marcas). */
export const recentes = (ids: string[], quantos: number) => ids.slice(-quantos).reverse();
