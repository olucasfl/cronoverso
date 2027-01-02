/** O que um amigo está fazendo agora, em texto e em ordem. Sem dependências: roda nos testes e no navegador. */
export type TipoAtividade = "lobby" | "sala" | "partida" | "site";
export type Detalhe = { atividade: TipoAtividade; modo?: string; heroi?: string };

/** Quanto mais específico o que a pessoa faz, mais alto: "em partida" vence "no site". */
const PESO: Record<TipoAtividade, number> = { site: 0, lobby: 1, sala: 2, partida: 3 };
export const pesoDaAtividade = (a: TipoAtividade) => PESO[a];

type Nomes = { modo?: (id: string) => string | undefined; heroi?: (id: string) => string | undefined };

/** "Jogando Horda com Thor", "Na sala de Duelo", "No lobby da Arena", "Navegando no Cronoverso". */
export function textoDaAtividade(d: Detalhe, nomes: Nomes = {}): string {
  const modo = d.modo ? (nomes.modo?.(d.modo) ?? d.modo) : null;
  const heroi = d.heroi ? (nomes.heroi?.(d.heroi) ?? d.heroi) : null;
  switch (d.atividade) {
    case "partida": return modo ? `Jogando ${modo}${heroi ? ` com ${heroi}` : ""}` : "Jogando na Arena";
    case "sala": return modo ? `Na sala de ${modo}` : "Em uma sala da Arena";
    case "lobby": return "No lobby da Arena";
    default: return "Navegando no Cronoverso";
  }
}

/** Texto curto para a etiqueta do cartão (sem o herói). */
export const rotuloDaAtividade = (a: TipoAtividade) => ({ partida: "Em partida", sala: "Em sala", lobby: "No lobby", site: "No Cronoverso" })[a];

/** Quem está mais envolvido primeiro (partida, sala, lobby, site); empate pelo nome. */
export function ordenarOnline<T extends { id: string }>(lista: readonly T[], det: Record<string, Detalhe | undefined>, nome: (x: T) => string): T[] {
  const p = (x: T) => (det[x.id] ? PESO[det[x.id]!.atividade] : -1);
  return [...lista].sort((a, b) => p(b) - p(a) || nome(a).localeCompare(nome(b), "pt-BR"));
}

/** Entre as publicações de uma mesma pessoa (várias abas), vale a mais específica; o detalhe acompanha a vencedora. */
export function detalheEfetivo(lista: readonly Detalhe[]): Detalhe | null {
  let melhor: Detalhe | null = null;
  for (const d of lista) if (melhor === null || PESO[d.atividade] > PESO[melhor.atividade]) melhor = d;
  return melhor;
}

/** Nomes dos heróis para o texto da atividade (lista própria para a página do site não carregar o motor 3D só por causa disso). */
export const NOMES_HEROIS: Record<string, string> = { armadura: "Homem de Ferro", tecelao: "Homem-Aranha", bastiao: "Capitão América", estrondo: "Thor", colosso: "Hulk", optimus: "Optimus Prime" };
