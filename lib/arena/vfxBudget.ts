/**
 * Orçamento de efeitos por qualidade gráfica. Puro (sem three nem DOM) para ter teste.
 *
 * Cada partícula é um sprite (uma chamada de desenho) e cada efeito de herói emite dezenas por segundo; sem teto, os efeitos novos
 * dos quatro heróis derrubam o FPS em aparelho fraco. A regra é uma só: o gameplay nunca muda (hitbox, dano, aviso), só a quantidade
 * de enfeite. Efeitos que carregam informação (telégrafo de área, anel de aviso) usam `essencial` e nunca são cortados.
 */
import type { Qualidade } from "./graficos.ts";

export interface OrcamentoVfx {
  /** Fração das partículas decorativas que são emitidas (1 = todas). */
  particulas: number;
  /** Teto de rastros/fios simultâneos por herói (Aranha: fios de teia, Armadura: trilhas). */
  rastros: number;
  /** Fração de luzes pontuais dinâmicas permitidas (flash de tiro etc.). */
  luzes: number;
}

export const ORCAMENTO: Record<Qualidade, OrcamentoVfx> = {
  performance: { particulas: 0.35, rastros: 8, luzes: 0 },
  medio: { particulas: 0.65, rastros: 14, luzes: 0.5 },
  alto: { particulas: 1, rastros: 24, luzes: 1 },
};

let atual: OrcamentoVfx = ORCAMENTO.medio;
export const definirOrcamento = (q: Qualidade) => { atual = ORCAMENTO[q]; resto = 0; };
export const orcamentoAtual = (): OrcamentoVfx => atual;

let resto = 0;
/**
 * Quantas partículas decorativas emitir de `n` pedidas. Determinístico (acumula o resto, sem aleatório): com 0,35, a cada 20 pedidas saem 7.
 * Sempre devolve pelo menos 1 quando n ≥ 1 e o orçamento > 0 acumulou uma unidade; nunca devolve mais que n.
 */
export function contarParticulas(n: number, escala = atual.particulas): number {
  if (n <= 0 || escala <= 0) return 0;
  if (escala >= 1) return n;
  resto += n * escala;
  const out = Math.min(n, Math.floor(resto));
  resto -= out;
  return out;
}

/** Marca de efeito essencial (aviso ao inimigo, área de dano): passa sempre inteiro, em qualquer qualidade. */
export const essencial = (n: number) => n;
