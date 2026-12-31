"use client";
import { Crown, DoorOpen, Medal, RotateCcw, Star, Trophy } from "lucide-react";
import { banner, medalhas, ordemPodio, pontuacao } from "@/lib/arena/final";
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
  const groups = (["a", "b", "solo"] as const).map((t) => ({ t, rows: summary.rows.filter((r) => r.team === t) })).filter((g) => g.rows.length);
  const sorted = (rows: Summary["rows"]) => [...rows].sort((a, b) => pontuacao(b) - pontuacao(a));

  const podio = ordemPodio(summary.rows);
  const rank = new Map([...summary.rows].sort((x, y) => pontuacao(y) - pontuacao(x)).map((r, i) => [r.id, i + 1]));
  const novoRec = !!summary.record && (summary.record.newWave || summary.record.newKills);

  return (
    <div className="ux-fim" data-view={view} data-result={summary.result} data-banner={ban.tipo}>
      <i className="ux-fim-reveal" aria-hidden="true" />
      {view === "podium" ? (
        <header className="ux-fim-top">
          <div className="ux-fim-titulo">
            <h1 data-result={summary.result} data-banner={ban.tipo}>{ban.titulo}</h1>
            <small>{horda ? `Horda · ${MAPS[summary.map].nome}` : `${MODES.find((m) => m.id === summary.mode)?.nome ?? ""} · ${MAPS[summary.map].nome}`} · {mmss(summary.seconds)}</small>
            {dica && <p>{dica}</p>}
            {horda && (
              <ul className="ux-fim-stats" aria-label="Resultado da horda">
                <li><b>{summary.wave ?? 0}</b><small>Onda</small></li>
                <li><b>{mmss(summary.seconds)}</b><small>Sobrevivido</small></li>
                <li><b>{summary.rows.reduce((n, r) => n + r.kills, 0)}</b><small>Abates</small></li>
              </ul>
            )}
            {summary.record && <p className="ux-fim-rec" data-new={novoRec ? "1" : "0"}><Trophy size={16} aria-hidden="true" /><b>{novoRec ? "Novo recorde" : "Recorde"}</b> onda {summary.record.bestWave} · {summary.record.bestKills} abates</p>}
          </div>
          <div className="ux-fim-tabs" role="tablist" aria-label="Seções da tela final">
            <button type="button" role="tab" aria-selected="true" onClick={() => onView("podium")}>Resumo</button>
            <button type="button" role="tab" aria-selected="false" onClick={() => onView("table")}>Placar completo</button>
          </div>
        </header>
      ) : (
        <header className="ux-fim-head">
          <small>{horda ? `Horda · ${MAPS[summary.map].nome}` : `${MODES.find((m) => m.id === summary.mode)?.nome ?? ""} · ${MAPS[summary.map].nome}`} · {mmss(summary.seconds)}</small>
          <h1 data-result={summary.result} data-banner={ban.tipo}>{ban.titulo}</h1>
          <div className="ux-fim-tabs" role="tablist" aria-label="Seções da tela final">
            <button type="button" role="tab" aria-selected="false" onClick={() => onView("podium")}>Resumo</button>
            <button type="button" role="tab" aria-selected="true" onClick={() => onView("table")}>Placar completo</button>
          </div>
        </header>
      )}

      {view === "podium" && (
        <>
        <div className="ux-fim-tags" aria-hidden="true">
          {podio.map((r, i) => (
            <div key={r.id} className="ux-fim-etq" data-ptag={r.id} data-you={r.you ? "1" : "0"} data-mvp={r.mvp ? "1" : "0"} style={{ ["--i" as string]: i }}>
              <b>{r.nome}</b><small>{heroName(r.hero)}</small>
            </div>
          ))}
        </div>
        <div className="ux-fim-cards">
          {podio.map((r, i) => {
            const m = (meds.get(r.id) ?? [])[0];
            return (
              <article key={r.id} className="ux-fim-card" data-pid={r.id} data-you={r.you ? "1" : "0"} data-mvp={r.mvp ? "1" : "0"} style={{ ["--i" as string]: i }}>
                {r.mvp ? <em className="ux-fim-tag" data-k="mvp"><Trophy size={14} aria-hidden="true" />{horda ? "MVP da Horda" : "MVP"}</em>
                  : r.svp ? <em className="ux-fim-tag" data-k="svp"><Star size={14} aria-hidden="true" />SVP</em>
                  : r.you ? <em className="ux-fim-tag" data-k="you">Você</em> : null}
                <span className="ux-fim-rank">{rank.get(r.id)}º</span>
                <b className="ux-fim-nome">{r.nome}</b>
                <strong className="ux-fim-pts">{num(pontuacao(r))}<small>pts</small></strong>
                <span className="ux-fim-kda" aria-label={`${r.kills} abates, ${r.deaths} mortes, ${r.assists} assistências`}><b>{r.kills}</b> / {r.deaths} / {r.assists}</span>
                {m && <span className="ux-fim-medalha"><Medal size={12} aria-hidden="true" />{m.nome}</span>}
              </article>
            );
          })}
        </div>
        </>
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
