import { detalheEfetivo, type Detalhe } from "../../social/atividade.ts";
import type { Atividade } from "./tipos";

/** Quanto mais específica a atividade, mais alta: quem está na Arena aparece como "Em partida", não como "No Cronoverso". */
const PRIORIDADE: Record<Atividade, number> = { site: 0, lobby: 1, sala: 2, partida: 3 };

/** A atividade que vale quando a mesma pessoa publica mais de uma (várias telas ou várias abas abertas). */
export function atividadeEfetiva(lista: readonly Atividade[]): Atividade | null {
  let melhor: Atividade | null = null;
  for (const a of lista) if (melhor === null || PRIORIDADE[a] > PRIORIDADE[melhor]) melhor = a;
  return melhor;
}

/** Estado bruto do Realtime Presence -> quem está online e fazendo o quê. Quem não publicou atividade conta como "site". */
export function mapaDePresenca(estado: Record<string, { atividade?: Atividade }[]>): Record<string, Atividade> {
  const mapa: Record<string, Atividade> = {};
  for (const [id, metas] of Object.entries(estado)) {
    const a = atividadeEfetiva(metas.map((m) => m.atividade ?? "site"));
    if (a) mapa[id] = a;
  }
  return mapa;
}

/** Igual a `mapaDePresenca`, mas com o que a pessoa joga (modo e herói) quando a atividade vencedora publicou isso. */
export function detalhesDePresenca(estado: Record<string, { atividade?: Atividade; modo?: string; heroi?: string }[]>): Record<string, Detalhe> {
  const out: Record<string, Detalhe> = {};
  for (const [id, metas] of Object.entries(estado)) {
    const d = detalheEfetivo(metas.map((m) => ({ atividade: m.atividade ?? "site", modo: m.modo, heroi: m.heroi })));
    if (d) out[id] = d;
  }
  return out;
}
