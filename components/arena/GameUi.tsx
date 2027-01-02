"use client";
import { Opcoes, type OpcoesBase } from "./Opcoes";
import { PORTAL_INFO } from "@/lib/arena/core/maps";
import { isTouchDevice } from "@/lib/arena/touch";
import { useEffect, useRef, useState } from "react";
import type { Alert, Banner, HudSnap, KillEntry, MatchConfig, Summary, TableRow } from "@/lib/arena/core/match";
import { MAPS } from "@/lib/arena/core/maps";
import { DEFAULT_MAP } from "@/lib/arena/core/maps";
import { MODES, MODE_RULES } from "@/lib/arena/core/modes";
import type { HeroId } from "@/lib/arena/core/types";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { codeLabel, type Bindings } from "@/lib/arena/core/keybinds";
import { ControlsPanel } from "./ControlsPanel";
import { HeroPhoto } from "./HeroPhoto";
import { Portrait, heroColor } from "./ui/Portrait";
import { HealthPlate } from "./ui/HealthPlate";
import { AbilityBar } from "./ui/AbilityBar";
import { KillFeed } from "./ui/KillFeed";
import { Announcer, ToastStack } from "./ui/Announcer";
import { DeathBanner } from "./ui/DeathBanner";
import { EnergyBar, ResourceChip } from "./ui/ResourceChip";
import "./ui/ux.css";
import "./ui/telas.css";
import { EscShell, type EscItem } from "./ui/EscShell";
import { FimTela } from "./ui/FimTela";
import { Keyboard, LogOut, Play, Repeat, RotateCcw, Settings, Timer, Zap } from "lucide-react";

export interface Pop { id: number; amount: number; kill: boolean; kind?: "shield" | "back"; x: number; y: number; on: boolean }

const STATUS_LABEL: Record<string, string> = { slow: "Lento", root: "Preso", stun: "Atordoado", unstoppable: "Imparável", dmgBoost: "Dano extra", haste: "Velocidade", flightLock: "Voo bloqueado", dmgReduce: "Escudo", intangible: "Esquiva", lifted: "No ar", entangled: "Marcado", enredo: "Enredado" };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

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
          <p className="ar-score-target">H troca de herói · U enche a Ultimate · poderes {snap.infinito ? "infinitos" : "normais"} (Pausa muda)</p>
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
          <p className="ar-score-wave">{snap.breakIn !== undefined ? `Onda ${(snap.wave ?? 0) + 1}` : `Onda ${snap.wave}`}</p>
          <p className="ar-score-target">{snap.breakIn !== undefined ? "Intervalo tático: pegue as orbes" : `${snap.enemiesLeft} inimigos`} · {snap.kills} abates</p>
        </div>
      );
  }
}


const pct = (n: number) => `${Math.round(n * 100)}%`;
const sum = (rows: TableRow[], k: "kills" | "deaths" | "damage" | "heal" | "blocked") => rows.reduce((s, r) => s + r[k], 0);

function TabRows({ rows, solo }: { rows: TableRow[]; solo?: boolean }) {
  return (
    <table className="ar-tab-table">
      <thead><tr><th>{solo ? "#" : ""}</th><th>Jogador</th><th>Abates</th><th>Mortes</th><th>Dano</th><th>Bloqueio</th><th>Cura</th><th>Precisão</th></tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id} data-you={r.you ? "1" : "0"} data-dead={r.alive ? "0" : "1"}>
            <td className="ar-tab-hero">{solo ? <b>{i + 1}</b> : null}<span><HeroPhoto hero={r.hero as HeroId} /></span></td>
            <td className="ar-tab-name"><b>{r.nome}{r.you ? " (você)" : ""}</b><small>{HEROES[r.hero as HeroId]?.nome ?? ""}{r.bot ? " · bot" : ""}{r.alive ? "" : r.respawnIn > 0 ? ` · volta em ${Math.ceil(r.respawnIn)} s` : " · caído"}</small><i style={{ width: `${Math.round(r.hpPct * 100)}%` }} /></td>
            <td><b>{r.kills}</b></td><td>{r.deaths}</td><td>{r.damage}</td><td>{r.blocked}</td><td>{r.heal}</td><td>{r.accuracy > 0 ? pct(r.accuracy) : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Tabela do Tab: tudo do modo atual, seu time e o adversário. */
export function TabBoard({ snap }: { snap: HudSnap }) {
  const mode = MODES.find((m) => m.id === snap.mode)?.nome ?? "";
  const map = MAPS[snap.mapId as keyof typeof MAPS]?.nome ?? "";
  const rows = snap.table;
  const mine = rows.filter((r) => r.team === snap.mineTeam), foe = rows.filter((r) => r.team !== snap.mineTeam);
  const teamMode = snap.mode === "duelo" || snap.mode === "arena2v2" || snap.mode === "dominacao";
  const head = (() => {
    switch (snap.mode) {
      case "duelo": case "arena2v2": return [{ l: "Rounds", v: `${snap.scoreA} x ${snap.scoreB}` }, { l: "Round", v: String(snap.round) }, { l: "Vence com", v: `${snap.target} rounds` }];
      case "dominacao": return [{ l: "Seu time", v: `${Math.floor(snap.control?.pctA ?? snap.scoreA)}%` }, { l: "Adversário", v: `${Math.floor(snap.control?.pctB ?? snap.scoreB)}%` }, { l: "Meta", v: `${snap.target}%` }];
      case "caos": return [{ l: "Meta", v: `${snap.target} abates` }, { l: "Líder", v: snap.board[0]?.nome ?? "—" }, { l: "Tempo", v: snap.modeTimer !== null ? mmss(snap.modeTimer) : "—" }];
      case "horda": return [{ l: "Onda", v: String(snap.wave ?? 1) }, { l: "Inimigos", v: String(snap.enemiesLeft ?? 0) }, { l: "Abates", v: String(snap.kills ?? 0) }, ...(snap.boss ? [{ l: "Chefe", v: `${Math.ceil((snap.boss.hp / snap.boss.max) * 100)}%` }] : [])];
      default: return [{ l: "Dano total", v: String(Math.round(snap.dps?.total ?? 0)) }, { l: "DPS agora", v: String(Math.round(snap.dps?.now ?? 0)) }, { l: "Pico", v: String(Math.round(snap.dps?.peak ?? 0)) }];
    }
  })();
  const side = (titulo: string, list: TableRow[], tone: "me" | "foe") => (
    <section className="ar-tab-side" data-tone={tone}>
      <h3><span>{titulo}</span><em>{sum(list, "kills")} abates · {sum(list, "damage")} de dano{sum(list, "heal") ? ` · ${sum(list, "heal")} de cura` : ""}</em></h3>
      <TabRows rows={list} />
    </section>
  );
  return (
    <div className="ar-tab" role="dialog" aria-label="Tabela da partida">
      <div className="ar-tab-card">
        <header>
          <div><small>{mode}</small><h2>{map}</h2></div>
          <ul>{head.map((h) => <li key={h.l}><small>{h.l}</small><b>{h.v}</b></li>)}<li><small>Tempo de partida</small><b>{mmss(snap.elapsed)}</b></li><li><small>Jogadores</small><b>{snap.humans}</b></li></ul>
        </header>
        {teamMode ? <>{side("Seu time", mine, "me")}{side("Time adversário", foe, "foe")}</>
          : snap.mode === "caos" ? <section className="ar-tab-side" data-tone="me"><h3><span>Todos contra todos</span><em>primeiro a {snap.target} abates</em></h3><TabRows rows={rows} solo /></section>
          : <section className="ar-tab-side" data-tone="me"><h3><span>{snap.mode === "horda" ? "Esquadrão" : "Treino"}</span><em>{sum(rows, "kills")} abates · {sum(rows, "damage")} de dano</em></h3><TabRows rows={rows} /></section>}
        <footer>Solte Tab para fechar</footer>
      </div>
    </div>
  );
}

export function Hud({ snap, cfg, kills, banners, alerts, pops, pad, binds, tab, onReplay }: { onReplay?: () => void; tab?: boolean; binds: Bindings; snap: HudSnap; cfg: MatchConfig; kills: KillEntry[]; banners: Banner[]; alerts: Alert[]; pops: Pop[]; pad: boolean }) {
  // "LUTEM!" ocupa o lugar do contador por ~1 s quando a contagem termina (o banner antigo ficava fora do foco)
  const [lutem, setLutem] = useState(false);
  const fase = useRef(snap.phase);
  useEffect(() => {
    const veio = fase.current === "countdown" && snap.phase === "live" && cfg.mode !== "treino";
    fase.current = snap.phase;
    if (!veio) return;
    setLutem(true);
    const id = window.setTimeout(() => setLutem(false), 1100);
    return () => window.clearTimeout(id);
  }, [snap.phase, cfg.mode]);
  const myBeacon = snap.beacons.find((b) => b.mine);
  // a vida bônus ("tempHp") já tem a faixa azul na barra de vida: não repete como etiqueta
  const active = (snap.statuses ?? []).filter((s) => s !== "tempHp");
  const hpPct = Math.max(0, snap.hp / snap.maxHp);
  return (
    <div className="ar-hud" data-hit={snap.hitmarker > 0.05 ? (snap.hitHeavy ? "2" : "1") : "0"} data-low={hpPct < 0.3 && snap.alive ? "1" : "0"}>
      <div className="ar-hurt" style={{ opacity: Math.min(0.7, snap.damageTaken * 0.7) }} />

      <ScoreBoard snap={snap} />
      {tab && <TabBoard snap={snap} />}
      {snap.supremeIn !== undefined && <p className="ar-supreme" key={snap.supremeIn}>Orbe Supremo abre em <b>{snap.supremeIn}</b></p>}
      {/* modo Horda: onda, missão e chefe numa coluna só, de cima para baixo. Antes cada um tinha posição própria e se sobrepunham */}
      {snap.mode === "horda" && (
        <div className="ar-hz">
        {snap.objective && !snap.preview && (
          <div key={snap.objective.idx ?? snap.objective.kind} className={`ar-mis ar-obj-${snap.objective.kind}${snap.objective.failed ? " is-failed" : ""}`} role="status">
            <small>Missão{snap.objective.rounds && snap.objective.rounds > 0 ? ` · ${snap.objective.rounds === 1 ? "esta rodada" : `${snap.objective.rounds} rodadas`}` : ""}</small>
            <b>{snap.objective.title}</b>
            <i style={{ ["--p" as string]: String(Math.max(0, Math.min(1, snap.objective.pct))) }} aria-hidden="true" />
            <span>
              {snap.objective.kind === "purge" ? `${snap.objective.count ?? 0}/${snap.objective.target ?? 0} abatidos` : snap.objective.kind === "generators" ? `${snap.objective.nodes.filter((n) => n.pct >= 1).length}/${snap.objective.nodes.length} ativados` : `Torre: ${Math.round(snap.objective.pct * 100)}%`}
              {snap.objective.roundsLeft !== undefined && <em data-urgent={snap.objective.roundsLeft <= 1 ? "1" : "0"}>{snap.objective.roundsLeft <= 1 ? "Última rodada" : `${snap.objective.roundsLeft} rodadas restantes`}</em>}
            </span>
            <u>{snap.objective.detail}</u>
          </div>
        )}
        {snap.preview && snap.breakIn !== undefined && (<>
          <div className="ar-pre" data-boss={snap.preview.boss ? "1" : "0"} role="status" aria-live="polite">
            <div className="ar-pre-wave" key={snap.preview.wave}>
              <small>{snap.preview.boss ? "Prepare-se · chefe a caminho" : "Próxima onda"}</small>
              <h2>Onda {snap.preview.wave}</h2>
              <p><b>{snap.preview.total}</b> inimigos · Horda {snap.preview.theme}</p>
              <div className="ar-pre-count"><span>Começa em</span><b key={snap.breakIn}>{snap.breakIn}</b><em>pegue as orbes</em></div>
            </div>
          </div>
          {snap.preview.mission && (
            <div key={`pre${snap.preview.mission.idx}`} className={`ar-mis ar-mis-pre ar-obj-${snap.preview.mission.kind}`} role="status">
              <small>Missão nova · {snap.preview.mission.rounds === 1 ? "esta rodada" : `${snap.preview.mission.rounds} rodadas`}</small>
              <b>{snap.preview.mission.title}</b>
              <i style={{ ["--p" as string]: "0" }} aria-hidden="true" />
              <u>{snap.preview.mission.detail}</u>
            </div>
          )}
        </>)}
        {!snap.objective && !snap.preview && snap.nextMission && snap.breakIn !== undefined && (
          <p className="ar-mis-next">Próxima missão na onda {snap.nextMission}</p>
        )}
        {snap.boss && (
          <div className="ar-boss" data-fury={snap.boss.fury ? "1" : "0"} aria-label={`Chefe: ${snap.boss.nome}`}>
            <b>{snap.boss.nome}<em>{snap.boss.fury ? "Fase 2 · Fúria" : "Fase 1"}</em></b>
            <i><u style={{ transform: `scaleX(${Math.max(0, snap.boss.hp / snap.boss.max)})` }} /></i>
          </div>
        )}
        </div>
      )}
      {snap.portals && snap.portals.length > 0 && snap.mode === "horda" && (
        <p className="ar-portals" aria-label="Portais da onda">Invasão: {snap.portals.map((p) => <b key={p} title={PORTAL_INFO[p]?.nome} style={PORTAL_INFO[p] ? { background: PORTAL_INFO[p].cor, color: "#10131c" } : undefined}>{p}</b>)}</p>
      )}
      {snap.boss && snap.mode !== "horda" && (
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

      <KillFeed kills={kills} />

      {/* mira */}
      <div className="ar-cross" data-kill={snap.killmarker > 0.05 ? "1" : "0"} aria-hidden="true"><i /><i /><i /><i /><u /></div>

      <ToastStack className="ux-toasts-hud" items={alerts.slice(-3)} />
      <ResourceChip hero={snap.hero} resources={snap.resources} />
      <EnergyBar hero={snap.hero} resources={snap.resources} />
      {myBeacon && <div className="ar-revive"><span>Reviver aliado: fique perto do sinalizador ({myBeacon.left.toFixed(0)}s)</span><i><u style={{ transform: `scaleX(${myBeacon.progress})` }} /></i></div>}
      {snap.shielded && <p className="ar-shield">Proteção de renascimento</p>}
      {snap.mode === "treino" && <p className="ar-chips"><kbd>H</kbd> Trocar herói <kbd>U</kbd> Ultimate 100% Poderes {snap.infinito ? "infinitos" : "normais"}</p>}
      {active.length > 0 && <ul className="ar-status">{active.map((s) => <li key={s}>{STATUS_LABEL[s] ?? s}</li>)}</ul>}

      {/* números de dano flutuantes */}
      {pops.map((p) => <span key={p.id} className="ar-pop" data-kill={p.kill ? "1" : "0"} data-kind={p.kind ?? ""} style={{ left: p.x, top: p.y }}>{p.kind === "back" && <small>CRÍTICO!</small>}{p.amount}</span>)}

      <Announcer banners={banners} />
      {snap.phase === "countdown" && snap.countdown > 0 && !(snap.mode === "horda" && snap.preview) && <div className="ar-count" key={snap.countdown}>{snap.countdown}</div>}
      {lutem && <div className="ar-count" data-go="1" key="go">LUTEM!</div>}
      {!snap.alive && snap.phase !== "over" && <DeathBanner kills={kills} respawnIn={snap.respawnIn} onReplay={onReplay} />}

      {/* medidor de DPS no treino */}
      {snap.dps && (
        <aside className="ar-dps" aria-label="Medidor de dano">
          <small>Dano por segundo</small><b>{Math.round(snap.dps.now)}</b>
          <span>Pico {Math.round(snap.dps.peak)} · Total {Math.round(snap.dps.total)}</span>
        </aside>
      )}

      {/* barra inferior: vida à esquerda, poderes à direita; o centro fica livre para a mira */}
      <HealthPlate hero={cfg.hero} hp={snap.hp} maxHp={snap.maxHp} bonus={snap.bonus} />
      <AbilityBar hero={cfg.hero} snap={snap} binds={binds} />
      {pad && <p className="ar-padnote">Controle conectado</p>}
    </div>
  );
}

export function PauseMenu({ cfg, binds, onBinds, onResume, onExit, onRematch, opcoes, treino }: {
  cfg: MatchConfig; binds: Bindings; onBinds(b: Bindings): void;
  onResume(): void; onExit(): void; onRematch(): void; opcoes: OpcoesBase;
  /** Treino livre: os atalhos de teste (herói, Suprema, recarga rápida, inimigos passivos) moram aqui, não na tela. */
  treino?: { hero: HeroId; infinito: boolean; onHero(h: HeroId): void; onUlt(): void; onInf(): void };
}) {
  const [abrirOpcoes, setAbrirOpcoes] = useState(false);
  const [inf, setInf] = useState(treino?.infinito ?? true), [escolher, setEscolher] = useState(false), [heroi, setHeroi] = useState<HeroId>(treino?.hero ?? cfg.hero);
  const mode = MODES.find((m) => m.id === cfg.mode);
  const map = MAPS[cfg.map ?? DEFAULT_MAP[cfg.mode]];
  const [view, setView] = useState<"menu" | "controls">("menu");
  const celular = typeof window !== "undefined" && isTouchDevice();
  if (view === "controls") return (
    <div className="ar-pause" role="dialog" aria-modal="true" aria-label="Controles"><div className="ar-pause-card ar-pause-wide"><ControlsPanel hero={cfg.hero} binds={binds} onChange={onBinds} onBack={() => setView("menu")} /></div></div>
  );
  const itens: EscItem[] = [
    { id: "continuar", rotulo: "Continuar", Icone: Play, onClick: onResume, tom: "main" },
    ...(treino ? [
      // no PC esses dois têm tecla (H e U): só o celular, que não tem teclado, precisa deles no menu
      ...(celular ? [
        { id: "heroi", rotulo: `Trocar de herói · ${HEROES[heroi].nome}`, Icone: Repeat, ativo: escolher, onClick: () => setEscolher((v) => !v) },
        { id: "suprema", rotulo: "Carregar Suprema", Icone: Zap, onClick: () => { treino.onUlt(); onResume(); } },
      ] : []),
      { id: "poderes", rotulo: `Poderes: ${inf ? "infinitos" : "normais"}`, Icone: Timer, ativo: inf, onClick: () => { treino.onInf(); setInf((v) => !v); } },
    ] : []),
    { id: "reiniciar", rotulo: "Reiniciar partida", Icone: RotateCcw, onClick: onRematch },
    { id: "opcoes", rotulo: "Opções", Icone: Settings, onClick: () => setAbrirOpcoes(true) },
    { id: "controles", rotulo: "Controles", Icone: Keyboard, onClick: () => setView("controls") },
    { id: "sair", rotulo: "Sair para o lobby", Icone: LogOut, onClick: onExit, tom: "warn" },
  ];
  return (
    <>
      {abrirOpcoes && <Opcoes {...opcoes} onClose={() => setAbrirOpcoes(false)} />}
      <EscShell rotulo="Pausa" eyebrow="Pausado" titulo={mode?.nome ?? "Partida"} sub={`${map.nome} · ${HEROES[cfg.hero].nome}`} itens={itens}
        painel={treino && celular && escolher ? (
          <div className="ar-pick-heroi" role="group" aria-label="Escolher herói">
            {HERO_ORDER.map((id) => (
              <button key={id} type="button" data-on={id === heroi ? "1" : "0"} style={{ ["--cor" as string]: HEROES[id].cor }} onClick={() => { treino.onHero(id); setHeroi(id); setEscolher(false); onResume(); }}>
                <b>{HEROES[id].nome}</b><small>{HEROES[id].funcao}</small>
              </button>
            ))}
          </div>
        ) : <ul className="ar-rules">{(MODE_RULES[cfg.mode] ?? []).map((r) => <li key={r}>{r}</li>)}</ul>}
        rodape={<p className="ar-keys">{codeLabel(binds.forward)}{codeLabel(binds.left)}{codeLabel(binds.back)}{codeLabel(binds.right)} mover · {codeLabel(binds.jump)} pular · {codeLabel(binds.lmb)} atacar</p>} />
    </>
  );
}

export function SummaryView(props: { summary: Summary; view: "podium" | "table"; onView(v: "podium" | "table"): void; onRematch(): void; onExit(): void }) {
  return <FimTela {...props} />;
}
