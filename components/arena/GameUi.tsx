"use client";

import type { Alert, Banner, HudSnap, KillEntry, MatchConfig, Summary } from "@/lib/arena/core/match";
import { MAPS } from "@/lib/arena/core/maps";
import { DEFAULT_MAP } from "@/lib/arena/core/maps";
import { MODES } from "@/lib/arena/core/modes";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";

export interface Pop { id: number; amount: number; kill: boolean; x: number; y: number; on: boolean }

const KEY_LABEL: Record<AbilityKey, string> = { Q: "Q", E: "E", SHIFT: "Shift", V: "V", R: "R" };
const STATUS_LABEL: Record<string, string> = { slow: "Lento", root: "Preso", stun: "Atordoado", flightLock: "Voo bloqueado", dmgReduce: "Escudo", intangible: "Esquiva", lifted: "No ar" };
const heroName = (h: HeroId | "dummy") => (h === "dummy" ? "Boneco" : HEROES[h].nome);
const heroColor = (h: HeroId | "dummy") => (h === "dummy" ? "#d24a3a" : HEROES[h].cor);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Portrait({ hero, size = "md" }: { hero: HeroId | "dummy"; size?: "sm" | "md" }) {
  return (
    <span className="ar-por" data-size={size} style={{ ["--cor" as string]: heroColor(hero) }} aria-hidden="true">
      <b>{heroName(hero).slice(0, 1)}</b>
    </span>
  );
}

function modeLabels(snap: HudSnap): { a: string; b: string } {
  if (snap.mode === "caos") return { a: "Você", b: "Líder rival" };
  if (snap.mode === "dominacao") return { a: "Aliados", b: "Rivais" };
  return { a: "Aliados", b: "Rivais" };
}

export function Hud({ snap, cfg, kills, banners, alerts, pops, pad }: { snap: HudSnap; cfg: MatchConfig; kills: KillEntry[]; banners: Banner[]; alerts: Alert[]; pops: Pop[]; pad: boolean }) {
  const h = HEROES[cfg.hero];
  const ready = snap.ult >= 100;
  const lab = modeLabels(snap);
  const segs = Math.ceil(snap.maxHp / 25);
  const active = Object.keys(snap.statuses ?? []).length ? snap.statuses : [];
  const hpPct = Math.max(0, snap.hp / snap.maxHp);
  return (
    <div className="ar-hud" data-hit={snap.hitmarker > 0.05 ? "1" : "0"} data-low={hpPct < 0.3 && snap.alive ? "1" : "0"}>
      <div className="ar-hurt" style={{ opacity: Math.min(0.7, snap.damageTaken * 0.7) }} />

      {/* placar e relógio */}
      <div className="ar-score" data-mode={snap.mode}>
        {snap.scoreLabel && snap.mode !== "treino" && <p className="ar-score-wave">{snap.scoreLabel}</p>}
        {snap.mode === "treino" ? <p className="ar-score-wave">TREINO LIVRE</p> : snap.mode === "horda" ? <p className="ar-score-wave">{snap.scoreLabel}</p> : (
          <div className="ar-score-row">
            <div className="ar-score-side" data-side="a"><small>{lab.a}</small><b>{snap.scoreA}</b></div>
            <div className="ar-score-mid">{snap.timer !== null ? mmss(snap.timer) : "SÚBITA"}</div>
            <div className="ar-score-side" data-side="b"><b>{snap.scoreB}</b><small>{lab.b}</small></div>
          </div>
        )}
        {snap.target > 0 && <p className="ar-score-target">{snap.mode === "dominacao" ? `Primeiro a ${snap.target} pontos` : snap.mode === "caos" ? `Primeiro a ${snap.target} abates` : `Melhor de ${snap.target * 2 - 1}`}</p>}
        {snap.control && (
          <div className="ar-point" data-team={snap.control.contested ? "contested" : snap.control.team ?? "none"}>
            <span>{snap.control.contested ? "PONTO EM DISPUTA" : snap.control.team === "a" ? "PONTO SEU" : snap.control.team === "b" ? "PONTO RIVAL" : "PONTO LIVRE"}</span>
            <i><b style={{ transform: `scaleX(${snap.control.progress})` }} /></i>
          </div>
        )}
      </div>

      {/* tira de retratos */}
      <ul className="ar-strip" aria-label="Lutadores">
        {snap.strip.map((s) => (
          <li key={s.id} data-team={s.team === "b" || (s.team === "solo" && !s.you) ? "foe" : "ally"} data-dead={s.alive ? "0" : "1"} data-you={s.you ? "1" : "0"} style={{ ["--cor" as string]: heroColor(s.hero) }}>
            <Portrait hero={s.hero} size="sm" />
            <i><b style={{ transform: `scaleX(${s.hpPct})` }} /></i>
          </li>
        ))}
      </ul>

      {/* killfeed */}
      <ul className="ar-feed" aria-label="Abates">
        {kills.slice(-5).map((k) => (
          <li key={k.id} data-mine={k.mine ? "1" : "0"} data-me={k.me ? "1" : "0"} data-side={k.killerTeam === "b" ? "foe" : "ally"}>
            <Portrait hero={k.killerHero} size="sm" /><em>{k.killer === "player" ? "Você" : heroName(k.killerHero)}</em>
            <span className="ar-feed-ico" aria-hidden="true">{k.tag || "Golpe"}</span>
            <em>{k.victim === "player" ? "Você" : heroName(k.victimHero)}</em><Portrait hero={k.victimHero} size="sm" />
          </li>
        ))}
      </ul>

      {/* mira */}
      <div className="ar-cross" data-kill={snap.killmarker > 0.05 ? "1" : "0"} aria-hidden="true"><i /><i /><i /><i /><u /></div>

      {/* avisos de estado */}
      <ul className="ar-alerts" aria-live="polite">{alerts.slice(-3).map((a) => <li key={a.id} data-tone={a.tone}>{a.text}</li>)}</ul>
      {active.length > 0 && <ul className="ar-status">{active.map((s) => <li key={s}>{STATUS_LABEL[s] ?? s}</li>)}</ul>}

      {/* números de dano flutuantes */}
      {pops.map((p) => <span key={p.id} className="ar-pop" data-kill={p.kill ? "1" : "0"} style={{ left: p.x, top: p.y }}>{p.amount}</span>)}

      {/* banners cinematográficos */}
      {banners.slice(-1).map((b) => (
        <div key={b.id} className="ar-banner" data-kind={b.kind}>
          <div className="ar-beam" /><h2>{b.text}</h2>{b.sub && <p>{b.sub}</p>}
        </div>
      ))}
      {snap.phase === "countdown" && snap.countdown > 0 && <div className="ar-count" key={snap.countdown}>{snap.countdown}</div>}
      {!snap.alive && snap.phase !== "over" && <div className="ar-dead"><b>Eliminado</b>{snap.respawnIn > 0 && <span>Volta em {Math.ceil(snap.respawnIn)}</span>}</div>}

      {/* medidor de DPS no treino */}
      {snap.dps && (
        <aside className="ar-dps" aria-label="Medidor de dano">
          <small>Dano por segundo</small><b>{Math.round(snap.dps.now)}</b>
          <span>Pico {Math.round(snap.dps.peak)} · Total {Math.round(snap.dps.total)}</span>
        </aside>
      )}

      {/* barra inferior */}
      <div className="ar-dock">
        <div className="ar-dock-l" style={{ ["--cor" as string]: h.cor }}>
          <Portrait hero={cfg.hero} />
          <div><b>{h.nome}</b><small>Passiva · {h.passiva.nome}</small></div>
        </div>
        <div className="ar-dock-c">
          {snap.resources.length > 0 && (
            <div className="ar-res">{snap.resources.map((r) => <span key={r.label}><small>{r.label}</small><i><b style={{ transform: `scaleX(${Math.min(1, r.value / r.max)})` }} /></i></span>)}</div>
          )}
          <div className="ar-hp" data-low={hpPct < 0.3 ? "1" : "0"} style={{ ["--segs" as string]: segs }}>
            <i style={{ transform: `scaleX(${hpPct})` }} />
            <em />
          </div>
          <p className="ar-hp-n"><b>{Math.ceil(snap.hp)}</b> / {snap.maxHp}</p>
        </div>
        <div className="ar-dock-r">
          {snap.abilities.map((a) => {
            const on = a.remaining <= 0.05;
            return (
              <div key={a.key} className="ar-ab" data-ready={on ? "1" : "0"}>
                <span className="ar-ab-box"><b>{KEY_LABEL[a.key]}</b>{!on && <i style={{ transform: `scaleY(${Math.min(1, a.remaining / a.total)})` }} />}{!on && <u>{a.remaining >= 10 ? Math.ceil(a.remaining) : a.remaining.toFixed(1)}</u>}</span>
                <small>{h.habilidades.find((x) => x.key === a.key)?.nome ?? ""}</small>
              </div>
            );
          })}
          <div className="ar-ult" data-ready={ready ? "1" : "0"}>
            <span className="ar-ult-d"><b>{ready ? "R" : `${Math.floor(snap.ult)}%`}</b></span>
            <small>{ready ? "Ultimate pronta" : "Ultimate"}</small>
          </div>
        </div>
      </div>
      {pad && <p className="ar-padnote">Controle conectado</p>}
    </div>
  );
}

export function PauseMenu({ cfg, sound, sens, onResume, onExit, onRematch, onMuted, onVolume, onSens }: {
  cfg: MatchConfig; sound: { muted: boolean; volume: number }; sens: number;
  onResume(): void; onExit(): void; onRematch(): void; onMuted(m: boolean): void; onVolume(v: number): void; onSens(s: number): void;
}) {
  const mode = MODES.find((m) => m.id === cfg.mode);
  const map = MAPS[cfg.map ?? DEFAULT_MAP[cfg.mode]];
  return (
    <div className="ar-pause" role="dialog" aria-modal="true" aria-label="Pausa">
      <div className="ar-pause-card">
        <p className="ar-eyebrow">Pausado</p>
        <h2>{mode?.nome}</h2>
        <p className="ar-pause-sub">{map.nome} · {HEROES[cfg.hero].nome}</p>
        <button type="button" className="ar-btn ar-btn-main" autoFocus onClick={onResume}><span>Continuar</span></button>
        <button type="button" className="ar-btn" onClick={onRematch}><span>Reiniciar partida</span></button>
        <button type="button" className="ar-btn" onClick={onExit}><span>Voltar ao lobby</span></button>
        <div className="ar-opts">
          <label>Sensibilidade <b>{sens.toFixed(1)}x</b><input type="range" min="0.3" max="2.5" step="0.1" value={sens} onChange={(e) => onSens(Number(e.target.value))} /></label>
          <label>Volume <b>{sound.muted ? "Mudo" : `${Math.round(sound.volume * 100)}%`}</b><input type="range" min="0" max="1" step="0.05" value={sound.volume} onChange={(e) => onVolume(Number(e.target.value))} /></label>
          <label className="ar-check"><input type="checkbox" checked={sound.muted} onChange={(e) => onMuted(e.target.checked)} /> Silenciar efeitos</label>
        </div>
        <p className="ar-keys">WASD mover · Espaço pular · Mouse mirar · Clique atacar · Q E Shift V habilidades · R Ultimate · Esc pausa</p>
      </div>
    </div>
  );
}

const TEAM_TITLE: Record<string, string> = { a: "Sua equipe", b: "Rivais", solo: "Todos contra todos" };

export function SummaryView({ summary, view, onView, onRematch, onExit }: { summary: Summary; view: "podium" | "table"; onView(v: "podium" | "table"): void; onRematch(): void; onExit(): void }) {
  const win = summary.result === "win";
  const groups = (["a", "b", "solo"] as const).map((t) => ({ t, rows: summary.rows.filter((r) => r.team === t) })).filter((g) => g.rows.length);
  const sorted = (rows: Summary["rows"]) => [...rows].sort((a, b) => b.kills - a.kills || b.damage - a.damage);
  return (
    <div className="ar-sum" data-view={view} data-result={summary.result}>
      <div className="ar-sum-head">
        <h2 data-result={summary.result}>{summary.label}</h2>
        <p>{summary.wave !== undefined ? `Você chegou à onda ${summary.wave}` : `${MODES.find((m) => m.id === summary.mode)?.nome ?? ""} · ${MAPS[summary.map].nome} · ${mmss(summary.seconds)}`}</p>
        <div className="ar-sum-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={view === "podium"} onClick={() => onView("podium")}>Pódio</button>
          <button type="button" role="tab" aria-selected={view === "table"} onClick={() => onView("table")}>Estatísticas</button>
        </div>
      </div>

      {view === "podium" && (
        <ul className="ar-podium-tags" aria-label="Destaques">
          {summary.rows.filter((r) => r.mvp || r.svp).map((r) => <li key={r.id} data-kind={r.mvp ? "mvp" : "svp"}><b>{r.mvp ? "MVP" : "SVP"}</b><span>{r.nome} · {heroName(r.hero)}</span></li>)}
        </ul>
      )}

      {view === "table" && (
        <div className="ar-table-wrap">
          {groups.map((g) => (
            <table key={g.t} className="ar-table" data-team={g.t === "b" ? "foe" : "ally"}>
              <caption>{TEAM_TITLE[g.t]}</caption>
              <thead><tr><th>Jogador</th><th>Abates</th><th>Mortes</th><th>Dano causado</th><th>Dano bloqueado</th><th>Cura</th><th>Precisão</th></tr></thead>
              <tbody>
                {sorted(g.rows).map((r) => (
                  <tr key={r.id} data-you={r.you ? "1" : "0"}>
                    <th scope="row"><Portrait hero={r.hero} size="sm" /><span>{r.nome}<small>{heroName(r.hero)}</small></span>{r.mvp && <em data-k="mvp">MVP</em>}{r.svp && <em data-k="svp">SVP</em>}</th>
                    <td>{r.kills}</td><td>{r.deaths}</td><td>{r.damage.toLocaleString("pt-BR")}</td><td>{r.blocked.toLocaleString("pt-BR")}</td><td>{r.heal.toLocaleString("pt-BR")}</td><td>{Math.round(r.accuracy * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      )}

      <div className="ar-sum-actions">
        <button type="button" className="ar-btn" onClick={onExit}><span>Voltar ao lobby</span></button>
        <button type="button" className="ar-play ar-play-sm" onClick={onRematch} autoFocus><span>{win ? "Jogar novamente" : "Tentar de novo"}</span></button>
      </div>
      <span hidden>{win ? "vitória" : "fim"}</span>
    </div>
  );
}
