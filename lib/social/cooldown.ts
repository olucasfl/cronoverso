/** Espera entre dois convites (ou pedidos) para a mesma pessoa. Funções puras sobre um mapa id -> instante do último envio. */
export const ESPERA_CONVITE_MS = 30_000;
export const ESPERA_PEDIDO_MS = 15_000;

export type Registro = Map<string, number>;

/** Milissegundos que faltam para poder enviar de novo (0 = livre). */
export function faltaMs(reg: Registro, id: string, agora: number, janela: number): number {
  const t = reg.get(id);
  return t === undefined ? 0 : Math.max(0, t + janela - agora);
}
export function marcar(reg: Registro, id: string, agora: number): void { reg.set(id, agora); }
/** Apaga o que já venceu, para o mapa não crescer numa sessão longa. */
export function limpar(reg: Registro, agora: number, janela: number): void {
  for (const [id, t] of reg) if (t + janela <= agora) reg.delete(id);
}
/** "30 s", "5 s": sempre arredonda para cima, para nunca mostrar "0 s" com o botão ainda travado. */
export const segundos = (ms: number) => `${Math.max(1, Math.ceil(ms / 1000))} s`;
