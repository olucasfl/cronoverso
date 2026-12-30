"use client";

import { Preferencias } from "./Preferencias";
import { useEffect, useState } from "react";
import type { MatchConfig } from "@/lib/arena/core/match";
import { MAPS, DEFAULT_MAP } from "@/lib/arena/core/maps";
import { MODES, MODE_RULES } from "@/lib/arena/core/modes";
import type { GameModeId, HeroId } from "@/lib/arena/core/types";
import type { Bindings } from "@/lib/arena/core/keybinds";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { meuEstado } from "@/lib/arena/online/salas";
import type { Membro, Quem, Sala, TimeSala } from "@/lib/arena/online/tipos";
import { ControlsPanel } from "./ControlsPanel";
import { HeroPhoto } from "./HeroPhoto";

export type Qualidade = "padrao" | "performance";
/** Dados da sala que o Esc online precisa (vêm do ArenaShell). */
export interface SalaInfo {
  eu: string | null; sala: Sala; membros: Membro[]; quem: Record<string, Quem>;
  mutados: Set<string>; mutar(id: string): void; souHost: boolean; onEncerrar(): void;
}
interface Props {
  cfg: MatchConfig; room: SalaInfo; heroAtual: HeroId;
  sound: { muted: boolean; volume: number }; sens: number; binds: Bindings; onBinds(b: Bindings): void;
  fps: boolean; onFps(v: boolean): void; qualidade: Qualidade; onQualidade(q: Qualidade): void;
  onResume(): void; onExit(): void; onMuted(m: boolean): void; onVolume(v: number): void; onSens(s: number): void; onAjustarToque?(): void;
}

const TIMES: Partial<Record<GameModeId, { id: TimeSala; nome: string }[]>> = {
  duelo: [{ id: "a", nome: "Time Azul" }, { id: "b", nome: "Time Vermelho" }],
  arena2v2: [{ id: "a", nome: "Time Azul" }, { id: "b", nome: "Time Vermelho" }],
  dominacao: [{ id: "a", nome: "Time Azul" }, { id: "b", nome: "Time Vermelho" }],
};
const CAP = (mode: GameModeId, t: TimeSala) => (t === "spec" ? 8 : mode === "duelo" ? 1 : mode === "arena2v2" || mode === "dominacao" ? 2 : 4);
const ESPERA = 15_000;
const troca = { t: 0 }; // sobrevive ao fechar/abrir o menu; o banco confere de verdade
const marcarTroca = () => { troca.t = Date.now(); };

export function EscMenu(p: Props) {
  const { room, cfg } = p;
  const mode = MODES.find((m) => m.id === cfg.mode);
  const map = MAPS[cfg.map ?? DEFAULT_MAP[cfg.mode]];
  const [aba, setAba] = useState<"partida" | "heroi" | "ajustes">("partida");
  const [view, setView] = useState<"menu" | "controls">("menu");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [rede, setRede] = useState({ ping: 0, route: "—" });
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      const n = (window as unknown as { __arenaNet?: { ping: number; route: string } }).__arenaNet;
      if (n) setRede({ ping: n.ping, route: n.route });
      setAgora(Date.now());
    }, 500);
    return () => clearInterval(t);
  }, []);

  const meu = room.membros.find((m) => m.user_id === room.eu);
  const espectador = meu?.team === "spec";
  const times = TIMES[cfg.mode] ?? [];
  const nomeDe = (m: Membro) => m.bot_name ?? (m.user_id ? room.quem[m.user_id]?.display_name || `@${room.quem[m.user_id]?.username ?? "jogador"}` : "Jogador");
  const faltam = Math.max(0, Math.ceil((troca.t + ESPERA - agora) / 1000));
  const nEspec = room.membros.filter((m) => m.team === "spec").length;

  const aplicar = async (hero: HeroId | null, team: TimeSala | null, ok: string) => {
    setBusy(true); setMsg("");
    const r = await meuEstado(hero, team, null);
    setBusy(false);
    if (r.ok && team) marcarTroca();
    setMsg(r.ok ? ok : r.aviso);
  };
  const virarJogador = async () => {
    setBusy(true); setMsg("");
    const alvos: TimeSala[] = cfg.mode === "caos" ? ["ffa"] : cfg.mode === "horda" ? ["coop"] : ["a", "b"];
    let aviso = "";
    for (const t of alvos) {
      const r = await meuEstado(null, t, null);
      if (r.ok) { marcarTroca(); setBusy(false); setMsg("Você entra como jogador no próximo round."); return; }
      aviso = r.aviso;
    }
    setBusy(false); setMsg(aviso);
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/arena?sala=${room.sala.code}`); setMsg("Convite copiado."); } catch { setMsg("Não deu para copiar; passe o código a mão."); }
  };

  if (view === "controls") return (
    <div className="ar-esc" role="dialog" aria-modal="true" aria-label="Controles"><div className="ar-esc-card ar-esc-narrow">
      <ControlsPanel hero={p.heroAtual} binds={p.binds} onChange={p.onBinds} onBack={() => setView("menu")} />
    </div></div>
  );

  return (
    <div className="ar-esc" role="dialog" aria-modal="true" aria-label="Menu da partida">
      <div className="ar-esc-card">
        <header className="ar-esc-head">
          <p className="ar-eyebrow">Menu · a partida continua</p>
          <h2>{mode?.nome} <small>{map.nome}</small></h2>
        </header>
        <div className="ar-esc-tabs" role="tablist" aria-label="Seções do menu">
          {([["partida", "Partida"], ["heroi", "Herói & time"], ["ajustes", "Ajustes"]] as const).map(([id, nome]) => (
            <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}>{nome}</button>
          ))}
        </div>
        <div className="ar-esc-cols">
          {/* coluna 1: ações e sala */}
          <section className="ar-esc-col" data-on={aba === "partida" ? "1" : "0"} aria-label="Partida e sala">
            <button type="button" className="ar-btn ar-btn-main" autoFocus onClick={p.onResume}><span>Continuar</span></button>
            <div className="ar-esc-box">
              <h3>Sala online</h3>
              <div className="ar-esc-code"><b>{room.sala.code}</b><button type="button" onClick={() => void copiar()}>Copiar convite</button></div>
              <p className="ar-esc-net"><i data-ok={rede.route !== "—" ? "1" : "0"} aria-hidden="true" />{room.souHost ? "Anfitrião" : `${rede.ping} ms`} · {rede.route}</p>
              <ul className="ar-esc-players">
                {room.membros.map((m) => (
                  <li key={m.id} data-team={m.team}>
                    <span className="ar-esc-dot" aria-hidden="true" />
                    <span className="ar-esc-pn">{nomeDe(m)}{m.user_id === room.eu ? " (você)" : ""}{m.user_id === room.sala.host ? " · host" : ""}{m.team === "spec" ? " · espectador" : ""}</span>
                    {m.user_id && m.user_id !== room.eu && (
                      <button type="button" aria-pressed={room.mutados.has(m.user_id)} onClick={() => room.mutar(m.user_id!)}>{room.mutados.has(m.user_id) ? "Silenciado" : "Silenciar"}</button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <button type="button" className="ar-btn" onClick={() => setView("controls")}><span>Remapear controles</span></button>
            {room.souHost
              ? <button type="button" className="ar-btn ar-btn-warn" onClick={room.onEncerrar}><span>Encerrar para o lobby</span></button>
              : <button type="button" className="ar-btn" onClick={p.onExit}><span>Sair da partida</span></button>}
            {room.souHost && <p className="ar-esc-note">Como Host, sair encerra a partida para todos.</p>}
          </section>

          {/* coluna 2: herói e time */}
          <section className="ar-esc-col" data-on={aba === "heroi" ? "1" : "0"} aria-label="Herói e time">
            {!espectador && (
              <div className="ar-esc-box">
                <h3>Trocar de herói <em>Aplica no próximo respawn</em></h3>
                <div className="ar-esc-heroes">
                  {HERO_ORDER.map((id) => (
                    <button key={id} type="button" disabled={busy} aria-pressed={meu?.hero === id} style={{ ["--hc" as string]: HEROES[id].cor }}
                      onClick={() => void aplicar(id, null, `${HEROES[id].nome} no próximo renascimento.`)}>
                      <span className="ar-esc-hf"><HeroPhoto hero={id} /></span>
                      <b>{HEROES[id].nome}</b><small>{HEROES[id].codinome}</small><em>{HEROES[id].funcao}</em>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="ar-esc-box">
              <h3>Times {faltam > 0 && <em>Troca liberada em {faltam} s</em>}</h3>
              <div className="ar-esc-teams">
                {times.map((t) => {
                  const n = room.membros.filter((m) => m.team === t.id).length, cap = CAP(cfg.mode, t.id), cheio = n >= cap, meuTime = meu?.team === t.id;
                  return (
                    <button key={t.id} type="button" data-team={t.id} aria-pressed={meuTime} disabled={busy || meuTime || cheio || faltam > 0}
                      onClick={() => void (espectador ? virarJogadorEm(t.id) : aplicar(null, t.id, `Você troca para o ${t.nome} no próximo round.`))}>
                      <b>{t.nome}</b><span>{n}/{cap} vagas</span><small>{meuTime ? "Seu time" : cheio ? "Cheio" : faltam > 0 ? `${faltam} s` : "Entrar"}</small>
                    </button>
                  );
                })}
                <button type="button" className="ar-esc-spec" data-team="spec" aria-pressed={espectador} disabled={busy || faltam > 0}
                  onClick={() => void (espectador ? virarJogador() : aplicar(null, "spec", "Você vira espectador."))}>
                  <b>Modo espectador</b><span>{nEspec} {nEspec === 1 ? "espectador" : "espectadores"}</span><small>{espectador ? "Sair e jogar" : "Assistir"}</small>
                </button>
              </div>
            </div>
            {msg && <p className="ar-esc-msg" role="status">{msg}</p>}
          </section>

          {/* coluna 3: ajustes e regras */}
          <section className="ar-esc-col" data-on={aba === "ajustes" ? "1" : "0"} aria-label="Ajustes e regras">
            <div className="ar-esc-box ar-opts">
              <h3>Controles rápidos</h3>
              <label>Sensibilidade <b>{p.sens.toFixed(1)}x</b><input type="range" min="0.3" max="2.5" step="0.1" value={p.sens} onChange={(e) => p.onSens(Number(e.target.value))} /></label>
              <label>Volume dos efeitos <b>{p.sound.muted ? "Mudo" : `${Math.round(p.sound.volume * 100)}%`}</b><input type="range" min="0" max="1" step="0.05" value={p.sound.volume} onChange={(e) => p.onVolume(Number(e.target.value))} /></label>
              <label className="ar-check"><input type="checkbox" checked={p.sound.muted} onChange={(e) => p.onMuted(e.target.checked)} /> Silenciar áudio</label>
              <label className="ar-check"><input type="checkbox" checked={p.fps} onChange={(e) => p.onFps(e.target.checked)} /> Exibir FPS e ping na tela</label>
              <Preferencias onAjustarToque={p.onAjustarToque} />
              <div className="ar-esc-q" role="group" aria-label="Qualidade gráfica">
                <span>Qualidade gráfica</span>
                <button type="button" aria-pressed={p.qualidade === "padrao"} onClick={() => p.onQualidade("padrao")}>Padrão</button>
                <button type="button" aria-pressed={p.qualidade === "performance"} onClick={() => p.onQualidade("performance")}>Performance máxima</button>
              </div>
            </div>
            <div className="ar-esc-box">
              <h3>Modo atual</h3>
              <p className="ar-esc-mode"><b>{mode?.nome}</b> · {map.nome}</p>
              <ul className="ar-rules">{(MODE_RULES[cfg.mode] ?? []).map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );

  async function virarJogadorEm(t: TimeSala) { await aplicar(null, t, "Você entra como jogador no próximo round."); }
}
