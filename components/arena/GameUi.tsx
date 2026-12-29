"use client";
import { useState } from "react";
import type { Alert, Banner, HudSnap, KillEntry, MatchConfig, Summary } from "@/lib/arena/core/match";
import { MAPS } from "@/lib/arena/core/maps";
import { DEFAULT_MAP } from "@/lib/arena/core/maps";
import { MODES, MODE_RULES } from "@/lib/arena/core/modes";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";
import { codeLabel, shortLabel, type Action, type Bindings } from "@/lib/arena/core/keybinds";
import { ControlsPanel } from "./ControlsPanel";
import { HeroPhoto } from "./HeroPhoto";

export interface Pop { id: number; amount: number; kill: boolean; x: number; y: number; on: boolean }

const ACTION_OF: Record<AbilityKey, Action> = { Q: "Q", E: "E", SHIFT: "SHIFT", V: "V", R: "R", RMB: "rmb" };
const STATUS_LABEL: Record<string, string> = { slow: "Lento", root: "Preso", stun: "Atordoado", flightLock: "Voo bloqueado", dmgReduce: "Escudo", intangible: "Esquiva", lifted: "No ar" };
const heroName = (h: HeroId | "dummy") => (h === "dummy" ? "Boneco" : HEROES[h].nome);
const heroColor = (h: HeroId | "dummy") => (h === "dummy" ? "#d24a3a" : HEROES[h].cor);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Ícones vetoriais dos heróis: sem dependência de imagem externa. */
function HeroIcon({ hero }: { hero: HeroId | "dummy" }) {
  const common = { viewBox: "0 0 48 48", fill: "currentColor", "aria-hidden": true } as const;
  if (hero === "armadura") return (
    <svg {...common}><path d="M24 4c-9 0-15 7-15 17v9c0 3 2 6 5 7l6 4h8l6-4c3-1 5-4 5-7v-9C39 11 33 4 24 4Zm-10 18h20v6l-3 2H17l-3-2v-6Z" /><path d="M16 23.5h6.5v3H17l-1-1ZM25.5 23.5H32l-1 2.5-1 .5h-4.5Z" fill="#0b0f18" /><circle cx="24" cy="38" r="2.3" fill="#7fe8ff" /></svg>
  );
  if (hero === "tecelao") return (
    <svg {...common}><path d="M24 4c-9 0-16 8-16 18 0 9 6 18 16 22 10-4 16-13 16-22C40 12 33 4 24 4Z" /><path d="M10.5 19c3-1 7 2 10 5-3 3-7 3-9.5 1-1-2-1-4-.5-6ZM37.5 19c-3-1-7 2-10 5 3 3 7 3 9.5 1 1-2 1-4 .5-6Z" fill="#0b0f18" /><path d="M24 5v36M24 14 13 11M24 14l11-3M24 25 11 30M24 25l13 5" stroke="#0b0f18" strokeWidth="1" fill="none" opacity=".55" /></svg>
  );
  if (hero === "bastiao") return (
    <svg {...common}><path d="M24 3 8 9v13c0 11 7 19 16 23 9-4 16-12 16-23V9L24 3Z" /><circle cx="24" cy="24" r="10.5" fill="#0b0f18" /><circle cx="24" cy="24" r="7.5" /><path d="m24 17.5 1.9 4.2 4.6.5-3.4 3.1 1 4.5-4.1-2.4-4.1 2.4 1-4.5-3.4-3.1 4.6-.5L24 17.5Z" fill="#0b0f18" /></svg>
  );
  if (hero === "estrondo") return (
    <svg {...common}><path d="M10 7h24a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3Z" /><path d="M20 22h4v20a2 2 0 0 1-4 0V22Z" /><path d="m27 9-6 7h4l-3 6 8-8h-4l3-5h-2Z" fill="#0b0f18" /></svg>
  );
  return <svg {...common}><circle cx="24" cy="24" r="10" /></svg>;
}

function Portrait({ hero, size = "md" }: { hero: HeroId | "dummy"; size?: "sm" | "md" }) {
  const icon = <b className="ar-por-ic"><HeroIcon hero={hero} /></b>;
  return (
    <span className="ar-por" data-size={size} style={{ ["--cor" as string]: heroColor(hero) }} aria-hidden="true">
      {hero === "dummy" ? icon : <HeroPhoto hero={hero} className="ar-foto" fallback={icon} />}
    </span>
  );
}

function Pips({ n, of }: { n: number; of: number }) {
  return <span className="ar-pips" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} data-on={i < n ? "1" : "0"} />)}</span>;
}

/** Cada modo tem o seu próprio placar no topo da tela. */
function ScoreBoard({ snap }: { snap: HudSnap }) {
  const ot = snap.overtime;
  switch (snap.mode) {
    case "treino":
      return (
        <div className="ar-score" data-mode="treino">
          <p className="ar-score-wave">Treino livre</p>
          <p className="ar-score-target">H troca de herói · U enche a Ultimate · sem tempo</p>
        </div>
      );
    case "duelo":
    case "arena2v2":
      return (
        <div className="ar-score" data-mode={snap.mode}>
          <div className="ar-score-row">
            <div className="ar-score-side" data-side="a"><small>{snap.mode === "duelo" ? "Você" : "Sua dupla"}</small><Pips n={snap.scoreA} of={snap.target} /></div>
            <div className="ar-score-mid" data-ot={ot ? "1" : "0"}>{ot ? "SÚBITA" : mmss(snap.timer ?? 0)}</div>
            <div className="ar-score-side" data-side="b"><Pips n={snap.scoreB} of={snap.target} /><small>{snap.mode === "duelo" ? "Rival" : "Rivais"}</small></div>
          </div>
          <p className="ar-score-target">Round {snap.round} · melhor de 3</p>
        </div>
      );
    case "dominacao": {
      const c = snap.control!;
      const state = c.overtime ? "PRORROGAÇÃO" : c.contested ? "ZONA EM DISPUTA" : c.team === "a" ? "ZONA SUA" : c.team === "b" ? "ZONA RIVAL" : "ZONA NEUTRA";
      return (
        <div className="ar-score" data-mode="dominacao">
          <div className="ar-score-row">
            <div className="ar-dom-side" data-side="a"><b>{Math.floor(c.pctA)}%</b><i><u style={{ transform: `scaleX(${c.pctA / 100})` }} /></i></div>
            <div className="ar-score-mid">{mmss(snap.timer ?? 0)}</div>
            <div className="ar-dom-side" data-side="b"><b>{Math.floor(c.pctB)}%</b><i><u style={{ transform: `scaleX(${c.pctB / 100})` }} /></i></div>
          </div>
          <p className="ar-zone" data-state={c.overtime ? "ot" : c.contested ? "contested" : c.team ?? "none"}>{state}</p>
        </div>
      );
    }
    case "caos":
      return (
        <div className="ar-score" data-mode="caos">
          <div className="ar-board-head"><b>{mmss(snap.timer ?? 0)}</b><span>{ot ? "Prorrogação: o próximo abate decide" : `Primeiro a ${snap.target} abates`}</span></div>
          <ol className="ar-board">
            {snap.board.map((r) => (
              <li key={r.id} data-you={r.you ? "1" : "0"} data-leader={r.leader ? "1" : "0"}>
                <span>{r.leader && <em className="ar-crown">Líder</em>}{r.you ? "Você" : r.nome}</span><b>{r.kills}</b>
              </li>
            ))}
          </ol>
        </div>
      );
    case "horda":
      return (
        <div className="ar-score" data-mode="horda">
          <p className="ar-score-wave">{snap.breakIn !== undefined ? `Onda ${(snap.wave ?? 0) + 1} em ${snap.breakIn}s` : `Onda ${snap.wave}`}</p>
          <p className="ar-score-target">{snap.breakIn !== undefined ? "Intervalo tático: pegue as orbes" : `${snap.enemiesLeft} inimigos`} · {snap.kills} abates</p>
        </div>
      );
  }
}


export function Hud({ snap, cfg, kills, banners, alerts, pops, pad, binds }: { binds: Bindings; snap: HudSnap; cfg: MatchConfig; kills: KillEntry[]; banners: Banner[]; alerts: Alert[]; pops: Pop[]; pad: boolean }) {
  const h = HEROES[cfg.hero];
  const ready = snap.ult >= 100;
  const segs = Math.ceil(snap.maxHp / 25);
  const myBeacon = snap.beacons.find((b) => b.mine);
  const active = Object.keys(snap.statuses ?? []).length ? snap.statuses : [];
  const hpPct = Math.max(0, snap.hp / snap.maxHp);
  return (
    <div className="ar-hud" data-hit={snap.hitmarker > 0.05 ? "1" : "0"} data-low={hpPct < 0.3 && snap.alive ? "1" : "0"}>
      <div className="ar-hurt" style={{ opacity: Math.min(0.7, snap.damageTaken * 0.7) }} />

      <ScoreBoard snap={snap} />
      {snap.supremeIn !== undefined && <p className="ar-supreme" key={snap.supremeIn}>Orbe Supremo abre em <b>{snap.supremeIn}</b></p>}
      {snap.portals && snap.portals.length > 0 && snap.mode === "horda" && (
        <p className="ar-portals" aria-label="Portais da onda">Invasão: {snap.portals.map((p) => <b key={p}>{p}</b>)}</p>
      )}
      {snap.boss && (
        <div className="ar-boss" data-fury={snap.boss.fury ? "1" : "0"} aria-label={`Chefe: ${snap.boss.nome}`}>
          <b>{snap.boss.nome}<em>{snap.boss.fury ? "Fase 2 · Fúria" : "Fase 1"}</em></b>
          <i><u style={{ transform: `scaleX(${Math.max(0, snap.boss.hp / snap.boss.max)})` }} /></i>
        </div>
      )}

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
            <Portrait hero={k.killerHero} size="sm" /><em>{k.killerName}</em>
            <span className="ar-feed-ico" aria-hidden="true">{k.tag || "Golpe"}</span>
            <em>{k.victimName}</em><Portrait hero={k.victimHero} size="sm" />
          </li>
        ))}
      </ul>

      {/* mira */}
      <div className="ar-cross" data-kill={snap.killmarker > 0.05 ? "1" : "0"} aria-hidden="true"><i /><i /><i /><i /><u /></div>

      {/* avisos de estado */}
      <ul className="ar-alerts" aria-live="polite">{alerts.slice(-3).map((a) => <li key={a.id} data-tone={a.tone}>{a.text}</li>)}</ul>
      {myBeacon && <div className="ar-revive"><span>Reviver aliado: fique perto do sinalizador ({myBeacon.left.toFixed(0)}s)</span><i><u style={{ transform: `scaleX(${myBeacon.progress})` }} /></i></div>}
      {snap.shielded && <p className="ar-shield">Proteção de renascimento</p>}
      {snap.mode === "treino" && <p className="ar-chips"><kbd>H</kbd> Trocar herói <kbd>U</kbd> Ultimate 100%</p>}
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
                <span className="ar-ab-box"><b>{shortLabel(binds[ACTION_OF[a.key]])}</b>{!on && <i style={{ transform: `scaleY(${Math.min(1, a.remaining / a.total)})` }} />}{!on && <u>{a.remaining >= 10 ? Math.ceil(a.remaining) : a.remaining.toFixed(1)}</u>}</span>
                <small>{h.habilidades.find((x) => x.key === a.key)?.nome ?? ""}</small>
              </div>
            );
          })}
          <div className="ar-ult" data-ready={ready ? "1" : "0"}>
            <span className="ar-ult-d"><b>{ready ? shortLabel(binds.R) : `${Math.floor(snap.ult)}%`}</b></span>
            <small>{ready ? "Ultimate pronta" : "Ultimate"}</small>
          </div>
        </div>
      </div>
      {pad && <p className="ar-padnote">Controle conectado</p>}
    </div>
  );
}

export function PauseMenu({ extra, cfg, sound, sens, binds, onBinds, onResume, onExit, onRematch, onMuted, onVolume, onSens }: {
  /** Menu online (trocar herói/time/espectador): a partida NÃO pausa para quem está nela. */
  extra?: React.ReactNode;
  cfg: MatchConfig; sound: { muted: boolean; volume: number }; sens: number; binds: Bindings; onBinds(b: Bindings): void;
  onResume(): void; onExit(): void; onRematch(): void; onMuted(m: boolean): void; onVolume(v: number): void; onSens(s: number): void;
}) {
  const mode = MODES.find((m) => m.id === cfg.mode);
  const map = MAPS[cfg.map ?? DEFAULT_MAP[cfg.mode]];
  const [view, setView] = useState<"menu" | "controls">("menu");
  if (view === "controls") return (
    <div className="ar-pause" role="dialog" aria-modal="true" aria-label="Controles"><div className="ar-pause-card ar-pause-wide"><ControlsPanel hero={cfg.hero} binds={binds} onChange={onBinds} onBack={() => setView("menu")} /></div></div>
  );
  return (
    <div className="ar-pause" role="dialog" aria-modal="true" aria-label="Pausa">
      <div className="ar-pause-card">
        <p className="ar-eyebrow">{extra ? "Menu · a partida continua" : "Pausado"}</p>
        <h2>{mode?.nome}</h2>
        <p className="ar-pause-sub">{map.nome} · {HEROES[cfg.hero].nome}</p>
        <ul className="ar-rules">{(MODE_RULES[cfg.mode] ?? []).map((r) => <li key={r}>{r}</li>)}</ul>
        <button type="button" className="ar-btn ar-btn-main" autoFocus onClick={onResume}><span>Continuar</span></button>
        <button type="button" className="ar-btn" onClick={() => setView("controls")}><span>Controles</span></button>
        {extra}
        {!extra && <button type="button" className="ar-btn" onClick={onRematch}><span>Reiniciar partida</span></button>}
        <button type="button" className="ar-btn" onClick={onExit}><span>{extra ? "Sair da partida" : "Voltar ao lobby"}</span></button>
        <div className="ar-opts">
          <label>Sensibilidade <b>{sens.toFixed(1)}x</b><input type="range" min="0.3" max="2.5" step="0.1" value={sens} onChange={(e) => onSens(Number(e.target.value))} /></label>
          <label>Volume <b>{sound.muted ? "Mudo" : `${Math.round(sound.volume * 100)}%`}</b><input type="range" min="0" max="1" step="0.05" value={sound.volume} onChange={(e) => onVolume(Number(e.target.value))} /></label>
          <label className="ar-check"><input type="checkbox" checked={sound.muted} onChange={(e) => onMuted(e.target.checked)} /> Silenciar efeitos</label>
        </div>
        <p className="ar-keys">{codeLabel(binds.forward)}{codeLabel(binds.left)}{codeLabel(binds.back)}{codeLabel(binds.right)} mover · {codeLabel(binds.jump)} pular · {codeLabel(binds.lmb)} atacar · {codeLabel(binds.rmb)} defender · {[binds.Q, binds.E, binds.SHIFT, binds.V].map(codeLabel).join(" ")} poderes · {codeLabel(binds.R)} Ultimate · Esc pausa</p>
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

      {summary.record && (
        <div className="ar-record" data-new={summary.record.newWave || summary.record.newKills ? "1" : "0"}>
          <b>{summary.record.newWave || summary.record.newKills ? "Novo recorde!" : "Recordes"}</b>
          <span>Maior onda: {summary.record.bestWave}{summary.record.newWave ? " (nova)" : ""}</span>
          <span>Mais abates: {summary.record.bestKills}{summary.record.newKills ? " (novo)" : ""}</span>
          <span>Nesta partida: onda {summary.wave} · {summary.kills} abates</span>
        </div>
      )}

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
