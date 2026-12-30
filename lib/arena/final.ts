// Regras puras da tela final: tipo de banner, pontuação, medalhas e música. Fica fora do React para ser testada em Node.
import type { Summary, SummaryRow } from "./core/match.ts";

export type Banner = { tipo: "vitoria" | "derrota" | "horda" | "recorde"; titulo: string; sub: string };

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/** Mesma conta que escolhe o MVP no `Match`: abates, dano, cura e bloqueio, menos mortes. Assistências valem pouco. */
export const pontuacao = (r: Pick<SummaryRow, "kills" | "deaths" | "damage" | "heal" | "blocked"> & { assists?: number }) => Math.round(r.kills * 100 + (r.assists ?? 0) * 40 + r.damage + r.heal * 0.5 + r.blocked * 0.2 - r.deaths * 50);

export function banner(s: Pick<Summary, "mode" | "result" | "seconds" | "wave" | "record">): Banner {
  if (s.mode === "horda") {
    const novo = !!s.record && (s.record.newWave || s.record.newKills);
    return { tipo: novo ? "recorde" : "horda", titulo: novo ? "RECORDE ALCANÇADO" : "FIM DA HORDA", sub: `Onda ${s.wave ?? 0} · ${mmss(s.seconds)} sobrevividos` };
  }
  return s.result === "win" ? { tipo: "vitoria", titulo: "VITÓRIA", sub: "" } : { tipo: "derrota", titulo: "DERROTA", sub: "" };
}

/** Trilha da tela final: fanfare na vitória e ao fim da Horda; música sombria só na derrota de modo competitivo. */
export function trilhaFinal(s: Pick<Summary, "mode" | "result">): "music/victory" | "music/defeat" {
  if (s.mode === "horda" || s.mode === "treino") return "music/victory";
  return s.result === "win" ? "music/victory" : "music/defeat";
}

export interface Medalha { chave: string; nome: string }
/** Até 3 medalhas por jogador; cada título vai para quem lidera a categoria (empate: quem aparece primeiro). */
export function medalhas(rows: SummaryRow[]): Map<string, Medalha[]> {
  const out = new Map<string, Medalha[]>(rows.map((r) => [r.id, []]));
  const lider = (valor: (r: SummaryRow) => number, min: number, m: Medalha) => {
    let b: SummaryRow | undefined; for (const r of rows) if (valor(r) >= min && (!b || valor(r) > valor(b))) b = r;
    if (b) out.get(b.id)!.push(m);
  };
  lider((r) => r.damage, 1, { chave: "dano", nome: "Maior dano" });
  lider((r) => r.kills, 1, { chave: "abates", nome: "Mais abates" });
  lider((r) => r.assists, 2, { chave: "assist", nome: "Parceria" });
  lider((r) => r.blocked, 50, { chave: "muralha", nome: "Muralha" });
  lider((r) => r.heal, 50, { chave: "suporte", nome: "Suporte" });
  lider((r) => (r.kills >= 2 ? r.accuracy : 0), 0.4, { chave: "mira", nome: "Mira afiada" });
  lider((r) => (r.deaths === 0 && r.kills >= 1 ? r.kills : 0), 1, { chave: "intocavel", nome: "Intocável" });
  for (const [k, v] of out) out.set(k, v.slice(0, 3));
  return out;
}
