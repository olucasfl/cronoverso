import notas from "../data/nota-oficial.json" with { type: "json" };
import votos from "../data/votos.json" with { type: "json" };
import { MCU, type NoMcu } from "../data/mcuRanking.ts";

export const LISTAS = votos;
export const ATRIBUTOS_OFICIAIS = ["Inteligência", "Força", "Velocidade", "Resistência", "Projeção de energia", "Luta"];
export const GRUPOS = {
  votos: "Ordem da votação dos fãs",
  oficial: "Sem votação: nota oficial da Marvel (quadrinhos)",
  nenhum: "Sem votação e sem nota",
};

export type NaTela = NoMcu & {
  /** 0 quando não há de onde tirar uma posição. */
  posicao: number;
  grupo: keyof typeof GRUPOS;
  listas: { titulo: string; url: string; posicao: number; total: number }[];
  oficial?: { pagina: string; valores: number[]; soma: number };
};

/**
 * Cada lista compara os nomes que tem entre si: quem está acima vence.
 * A força de cada um sai dessas disputas (Bradley-Terry), então listas de tamanhos diferentes
 * e só de heróis ou só de vilões se juntam sem ninguém precisar escolher a ordem.
 */
export function porVotos(listas: string[][]): string[] {
  const nomes = [...new Set(listas.flat())];
  const vitorias = new Map<string, number>(), duelos = new Map<string, Map<string, number>>();
  const soma = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  for (const l of listas) l.forEach((a, i) => l.slice(i + 1).forEach((b) => {
    soma(vitorias, a, 1);
    for (const [x, y] of [[a, b], [b, a]]) soma(duelos.get(x) ?? duelos.set(x, new Map()).get(x)!, y, 1);
  }));
  let forca = new Map(nomes.map((n) => [n, 1]));
  for (let volta = 0; volta < 200; volta++) {
    // Um empate contra um adversário médio evita força infinita de quem nunca perde, ou zero de quem nunca ganha.
    forca = new Map(nomes.map((n) => {
      let base = 1 / (forca.get(n)! + 1);
      for (const [o, q] of duelos.get(n)!) base += q / (forca.get(n)! + forca.get(o)!);
      return [n, ((vitorias.get(n) ?? 0) + 0.5) / base];
    }));
  }
  return nomes.sort((a, b) => forca.get(b)! - forca.get(a)!);
}

const OFICIAL = notas as Record<string, { pagina: string; valores: number[] } | undefined>;

export function rankingDasTelas(): NaTela[] {
  const votados = porVotos(votos.map((l) => l.ordem));
  const todos = MCU.map((x) => {
    const n = OFICIAL[x.nome];
    return {
      ...x,
      listas: votos.flatMap((l) => { const i = l.ordem.indexOf(x.nome); return i < 0 ? [] : [{ titulo: l.titulo, url: l.url, posicao: i + 1, total: l.ordem.length }]; }),
      oficial: n && { ...n, soma: n.valores.reduce((s, v) => s + v, 0) },
    };
  });
  const grupo = (x: (typeof todos)[number]) => (x.listas.length ? "votos" : x.oficial ? "oficial" : "nenhum") as keyof typeof GRUPOS;
  const ordem = { votos: 0, oficial: 1, nenhum: 2 };
  return todos
    .map((x) => ({ ...x, grupo: grupo(x) }))
    .sort((a, b) => ordem[a.grupo] - ordem[b.grupo]
      || (a.grupo === "votos" ? votados.indexOf(a.nome) - votados.indexOf(b.nome) : (b.oficial?.soma ?? 0) - (a.oficial?.soma ?? 0))
      || a.nome.localeCompare(b.nome, "pt-BR"))
    .map((x, i) => ({ ...x, posicao: x.grupo === "nenhum" ? 0 : i + 1 }));
}
