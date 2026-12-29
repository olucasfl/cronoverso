import type { Membro, Sala, TimeSala } from "./tipos.ts";

export type Aviso = { tipo: "sistema"; texto: string };

const TIME: Record<TimeSala, string> = { a: "o Time Azul", b: "o Time Vermelho", ffa: "a partida", coop: "o Time Cooperativo", spec: "" };
const MODO: Record<string, string> = { duelo: "Duelo 1v1", arena2v2: "Arena 2v2", dominacao: "Dominação", caos: "Caos", horda: "Horda" };

/**
 * Compara dois retratos da sala e devolve as mensagens automáticas do chat.
 * Todo mundo calcula o mesmo resultado a partir do mesmo estado, então ninguém precisa transmitir avisos.
 */
export function avisosDaSala(
  antes: { sala: Sala | null; membros: Membro[] } | null,
  depois: { sala: Sala | null; membros: Membro[] },
  nome: (m: Membro) => string,
): Aviso[] {
  if (!antes?.sala || !depois.sala) return [];
  const out: Aviso[] = [];
  const old = new Map(antes.membros.map((m) => [m.id, m]));
  const now = new Map(depois.membros.map((m) => [m.id, m]));

  for (const m of depois.membros) {
    const o = old.get(m.id);
    if (!o) { out.push({ tipo: "sistema", texto: `${nome(m)} entrou na sala` }); continue; }
    if (o.team !== m.team) {
      out.push({ tipo: "sistema", texto: m.team === "spec" ? `${nome(m)} foi para Espectador` : `${nome(m)} entrou em ${TIME[m.team]}` });
    }
  }
  for (const o of antes.membros) if (!now.has(o.id)) out.push({ tipo: "sistema", texto: `${nome(o)} saiu da sala` });

  if (antes.sala.mode !== depois.sala.mode) out.push({ tipo: "sistema", texto: `O Host mudou o modo para ${MODO[depois.sala.mode] ?? depois.sala.mode}` });
  else if (antes.sala.map !== depois.sala.map) out.push({ tipo: "sistema", texto: "O Host mudou o mapa" });

  const jogadores = depois.membros.filter((m) => m.team !== "spec");
  const antesProntos = antes.membros.filter((m) => m.team !== "spec").every((m) => m.ready);
  if (jogadores.length > 1 && jogadores.every((m) => m.ready) && !antesProntos) {
    out.push({ tipo: "sistema", texto: "Todos os jogadores estão PRONTOS!" });
  }
  return out;
}

/** Limite simples: no máximo `max` mensagens por `janelaMs`, e nunca duas com menos de `minGapMs`. */
export function podeEnviar(enviadas: number[], agora: number, max = 5, janelaMs = 6000, minGapMs = 600): boolean {
  const recentes = enviadas.filter((t) => agora - t < janelaMs);
  if (recentes.length >= max) return false;
  return !(recentes.length && agora - recentes[recentes.length - 1] < minGapMs);
}

export const limparTexto = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 200);
