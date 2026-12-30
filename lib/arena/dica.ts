import type { Summary, SummaryRow } from "./core/match.ts";

/**
 * Uma dica curta para a tela final, tirada dos números da partida do jogador. Só diz o que os dados mostram:
 * muitas mortes, mira solta ou uma partida dominada. Sem dados suficientes (treino, partida curta), não diz nada.
 */
export function dicaFinal(summary: Pick<Summary, "mode" | "seconds" | "rows">): string | null {
  const eu: SummaryRow | undefined = summary.rows.find((r) => r.you);
  if (!eu || summary.mode === "treino" || summary.seconds < 30) return null;
  if (eu.deaths >= 4 && eu.kills < eu.deaths) {
    return `Você caiu ${eu.deaths} vezes. Entre um confronto e outro, passe por trás de colunas e muretas em vez de cruzar o campo aberto.`;
  }
  const precisao = Math.round(eu.accuracy * 100);
  if (eu.damage > 0 && eu.accuracy < 0.25) {
    return `Sua precisão foi ${precisao}%. Atire em rajadas curtas e mire no peito do alvo antes de se mover.`;
  }
  if (eu.kills >= 5 && eu.deaths <= 1) {
    return "Partida dominada. Que tal subir a dificuldade dos bots para ela ficar mais apertada?";
  }
  return null;
}
