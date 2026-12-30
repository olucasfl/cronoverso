"use client";
import { Crown, DoorOpen, HeartHandshake, Medal, RotateCcw, Skull, Star, Swords, Trophy, Zap } from "lucide-react";
import { banner, medalhas, pontuacao } from "@/lib/arena/final";
import { dicaFinal } from "@/lib/arena/dica";
import type { Summary } from "@/lib/arena/core/match";
import { MAPS } from "@/lib/arena/core/maps";
import { MODES } from "@/lib/arena/core/modes";
import { Portrait, heroName } from "./Portrait";
import "./telas.css";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const TEAM_TITLE: Record<string, string> = { a: "Sua equipe", b: "Rivais", solo: "Todos contra todos" };
const num = (n: number) => n.toLocaleString("pt-BR");

/** Tela final da partida: resultado, desempenho, destaques e placar. As ações levam de volta ao lobby ou a uma nova partida. */
export function FimTela({ summary, view, onView, onRematch, onExit }: { summary: Summary; view: "podium" | "table"; onView(v: "podium" | "table"): void; onRematch(): void; onExit(): void }) {
  const win = summary.result === "win";
  const ban = banner(summary);
  const horda = summary.mode === "horda";
  const dica = dicaFinal(summary);
  const meds = medalhas(summary.rows);
  const eu = summary.rows.find((r) => r.you);
  const mvp = summary.rows.find((r) => r.mvp), svp = summary.rows.find((r) => r.svp);
  const meusSelos = eu ? meds.get(eu.id) ?? [] : [];
  const outrasMedalhas = summary.rows.filter((r) => !r.you).flatMap((r) => (meds.get(r.id) ?? []).map((m) => ({ ...m, quem: r.nome })));
  const groups = (["a", "b", "solo"] as const).map((t) => ({ t, rows: summary.rows.filter((r) => r.team === t) })).filter((g) => g.rows.length);
  const sorted = (rows: Summary["rows"]) => [...rows].sort((a, b) => pontuacao(b) - pontuacao(a));

  return (
    <div className="ux-fim" data-view={view} data-result={summary.result} data-banner={ban.tipo}>
      <header className="ux-fim-head">
        <small>{horda ? `Horda · ${MAPS[summary.map].nome}` : `${MODES.find((m) => m.id === summary.mode)?.nome ?? ""} · ${MAPS[summary.map].nome}`} · {mmss(summary.seconds)}</small>
        <h1 data-result={summary.result} data-banner={ban.tipo}>{ban.titulo}</h1>
        {view === "podium" && dica && <p>{dica}</p>}
        <div className="ux-fim-tabs" role="tablist" aria-label="Seções da tela final">
          <button type="button" role="tab" aria-selected={view === "podium"} onClick={() => onView("podium")}>Resumo</button>
          <button type="button" role="tab" aria-selected={view === "table"} onClick={() => onView("table")}>Placar completo</button>
        </div>
      </header>

      {view === "podium" && (
        <div className="ux-fim-body">
          {horda && (
            <ul className="ux-fim-stats" aria-label="Resultado da horda">
              <li><small>Onda alcançada</small><b>{summary.wave ?? 0}</b></li>
              <li><small>Tempo sobrevivido</small><b>{mmss(summary.seconds)}</b></li>
              <li><small>Abates do esquadrão</small><b>{summary.rows.reduce((n, r) => n + r.kills, 0)}</b></li>
            </ul>
          )}
          {summary.record && (
            <div className="ux-fim-rec" data-new={summary.record.newWave || summary.record.newKills ? "1" : "0"}>
              <Trophy size={18} aria-hidden="true" /><b>{summary.record.newWave || summary.record.newKills ? "Novo recorde!" : "Recordes"}</b>
              <span>Maior onda: {summary.record.bestWave}{summary.record.newWave ? " (nova)" : ""}</span>
              <span>Mais abates: {summary.record.bestKills}{summary.record.newKills ? " (novo)" : ""}</span>
            </div>
          )}
          {eu && (
            <section className="ux-fim-eu" aria-label="Seu desempenho">
              <Portrait hero={eu.hero} size="sm" />
              <div className="ux-fim-eu-t"><b>{eu.nome}</b><small>{heroName(eu.hero)}{eu.lider ? " · Líder" : ""}</small></div>
              <ul>
                <li><Swords size={16} aria-hidden="true" /><b>{eu.kills}</b><small>Abates</small></li>
                <li><Skull size={16} aria-hidden="true" /><b>{eu.deaths}</b><small>Mortes</small></li>
                <li><HeartHandshake size={16} aria-hidden="true" /><b>{eu.assists}</b><small>Assist.</small></li>
                <li><Zap size={16} aria-hidden="true" /><b>{num(eu.damage)}</b><small>Dano</small></li>
                <li data-k="pts"><Star size={16} aria-hidden="true" /><b>{num(pontuacao(eu))}</b><small>Pontos</small></li>
              </ul>
            </section>
          )}
          {(mvp || svp) && (
            <ul className="ux-fim-dest" aria-label="Destaques">
              {mvp && <li data-kind="mvp"><Trophy size={20} aria-hidden="true" /><div><small>{horda ? "MVP da Horda" : "MVP"}</small><b>{mvp.nome}</b><span>{heroName(mvp.hero)}</span></div></li>}
              {svp && <li data-kind="svp"><Star size={20} aria-hidden="true" /><div><small>SVP</small><b>{svp.nome}</b><span>{heroName(svp.hero)}</span></div></li>}
            </ul>
          )}
          {(meusSelos.length > 0 || outrasMedalhas.length > 0) && (
            <ul className="ux-fim-med" aria-label="Medalhas de desempenho">
              {meusSelos.map((m) => <li key={`eu${m.chave}`} data-you="1"><Medal size={15} aria-hidden="true" /><b>{m.nome}</b><span>Você</span></li>)}
              {outrasMedalhas.map((m) => <li key={`${m.quem}${m.chave}`}><Medal size={15} aria-hidden="true" /><b>{m.nome}</b><span>{m.quem}</span></li>)}
            </ul>
          )}
        </div>
      )}

      {view === "table" && (
        <div className="ux-fim-tab-wrap">
          {groups.map((g) => (
            <table key={g.t} className="ux-fim-table" data-team={g.t === "b" ? "foe" : "ally"}>
              <caption>{horda ? "Esquadrão" : TEAM_TITLE[g.t]}</caption>
              <thead><tr><th>Jogador</th><th>K / D / A</th><th>Dano</th><th>{horda ? `Pontos · onda ${summary.wave ?? 0}` : "Pontos"}</th></tr></thead>
              <tbody>
                {sorted(g.rows).map((r) => (
                  <tr key={r.id} data-you={r.you ? "1" : "0"}>
                    <th scope="row"><Portrait hero={r.hero} size="sm" /><span><b>{r.nome}</b><small>{heroName(r.hero)}</small></span>
                      {r.lider && <em><Crown size={12} aria-label="Líder" /></em>}{r.bot && <em>BOT</em>}{r.mvp && <em data-k="mvp">MVP</em>}{r.svp && <em data-k="svp">SVP</em>}</th>
                    <td>{r.kills} / {r.deaths} / {r.assists}</td><td>{num(r.damage)}</td><td>{num(pontuacao(r))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      )}

      <footer className="ux-fim-acoes">
        <button type="button" className="ux-btn-ghost" onClick={onExit}><DoorOpen size={18} aria-hidden="true" /> Voltar ao lobby</button>
        <button type="button" className="ux-btn-main" onClick={onRematch} autoFocus><RotateCcw size={18} aria-hidden="true" /> {win || horda ? "Jogar novamente" : "Tentar de novo"}</button>
      </footer>
    </div>
  );
}
