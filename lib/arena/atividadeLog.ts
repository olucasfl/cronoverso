/** Histórico dos avisos sociais (entrou, saiu, convite, amizade): alimenta a aba "Atividade" da tela Social. Só na memória da aba. */
export type TipoAtividade = "sala" | "convite" | "amizade" | "sistema";
export interface Atividade { id: number; t: number; tipo: TipoAtividade; texto: string }

let lista: Atividade[] = [];
let seq = 0;
const ouvintes = new Set<() => void>();

export function registrar(texto: string, tipo: TipoAtividade = "sistema") {
  if (!texto) return;
  lista = [{ id: ++seq, t: Date.now(), tipo, texto }, ...lista].slice(0, 60);
  ouvintes.forEach((f) => f());
}
export const assinarAtividade = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const atividades = () => lista;

/** Cor do aviso: vermelho para recusa e perda, azul para o que deu certo, neutro no resto. */
export function tomDoAviso(t: string): "good" | "bad" | "info" {
  if (/cheio|cheia|não|nao|removeu|removido|expuls|recusad|encerrad|saiu|erro|falh|espere/i.test(t)) return "bad";
  if (/entrou|enviado|aceit|agora você|amigos|copiado|promov|pronto/i.test(t)) return "good";
  return "info";
}

/** Classifica o texto de um aviso para o histórico. */
export function tipoDoAviso(t: string): TipoAtividade {
  if (/convit/i.test(t)) return "convite";
  if (/amig|pedido|remov/i.test(t)) return "amizade";
  if (/sala|entrou|saiu|espectador|time|pronto|host|modo/i.test(t)) return "sala";
  return "sistema";
}
