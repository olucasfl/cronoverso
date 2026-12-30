/**
 * Um som por entrada no botão. `pointerover`/`pointerout` também disparam ao passar entre os filhos do botão (ícone, texto, selo),
 * então só vale quando o ponteiro vem de FORA do botão e só se reabilita quando ele sai de verdade.
 * Genérico em `E` (elemento) para rodar nos testes sem DOM.
 */
export interface HoverGuard<E> {
  over(botao: E, veioDe: E | null, tipo?: string): boolean;
  out(botao: E, foiPara: E | null): void;
}

export function criarHoverGuard<E>(contem: (pai: E, no: E) => boolean, agora: () => number, intervaloMs = 120): HoverGuard<E> {
  let ultimo: E | null = null, ultimoT = -1e9;
  return {
    over(botao, veioDe, tipo) {
      if (tipo === "touch") return false; // toque não tem "passar por cima": o clique já tem som
      if (veioDe && contem(botao, veioDe)) return false; // veio de um filho do mesmo botão
      if (botao === ultimo) return false;
      ultimo = botao;
      const t = agora();
      if (t - ultimoT < intervaloMs) return false; // varrer vários botões rápido não vira metralhadora
      ultimoT = t;
      return true;
    },
    out(botao, foiPara) {
      if (botao !== ultimo) return;
      if (foiPara && contem(botao, foiPara)) return; // continua dentro do botão
      ultimo = null;
    },
  };
}
