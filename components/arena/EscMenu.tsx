"use client";

import { Opcoes, type OpcoesBase } from "./Opcoes";
import { useEffect, useState } from "react";
import type { MatchConfig } from "@/lib/arena/core/match";
import { MAPS, DEFAULT_MAP } from "@/lib/arena/core/maps";
import { MODES } from "@/lib/arena/core/modes";
import type { GameModeId, HeroId } from "@/lib/arena/core/types";
import type { Bindings } from "@/lib/arena/core/keybinds";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { meuEstado } from "@/lib/arena/online/salas";
import type { Membro, Quem, Sala, TimeSala } from "@/lib/arena/online/tipos";
import { ControlsPanel } from "./ControlsPanel";
import { HeroPhoto } from "./HeroPhoto";
import { EscShell, type EscItem } from "./ui/EscShell";
import { Keyboard, LogOut, Play, Repeat, Settings, Users } from "lucide-react";

/** Dados da sala que o Esc online precisa (vêm do ArenaShell). */
export interface SalaInfo {
  eu: string | null; sala: Sala; membros: Membro[]; quem: Record<string, Quem>;
  mutados: Set<string>; mutar(id: string): void; souHost: boolean; onEncerrar(): void;
}
interface Props {
  cfg: MatchConfig; room: SalaInfo; heroAtual: HeroId;
  binds: Bindings; onBinds(b: Bindings): void; opcoes: OpcoesBase;
  onResume(): void; onExit(): void;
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
  const [painel, setPainel] = useState<"heroi" | "sala" | null>(null);
  const [view, setView] = useState<"menu" | "controls">("menu");
  const [opcoes, setOpcoes] = useState(false);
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

  const itens: EscItem[] = [
    { id: "continuar", rotulo: "Continuar", Icone: Play, onClick: p.onResume, tom: "main" },
    { id: "heroi", rotulo: "Trocar herói", Icone: Repeat, ativo: painel === "heroi", onClick: () => setPainel(painel === "heroi" ? null : "heroi") },
    { id: "sala", rotulo: "Gerenciar sala / times", Icone: Users, ativo: painel === "sala", onClick: () => setPainel(painel === "sala" ? null : "sala") },
    { id: "opcoes", rotulo: "Opções", Icone: Settings, onClick: () => setOpcoes(true) },
    { id: "controles", rotulo: "Controles", Icone: Keyboard, onClick: () => setView("controls") },
    room.souHost
      ? { id: "sair", rotulo: "Encerrar para o lobby", Icone: LogOut, onClick: room.onEncerrar, tom: "warn" }
      : { id: "sair", rotulo: "Sair para o lobby", Icone: LogOut, onClick: p.onExit, tom: "warn" },
  ];

  const painelHeroi = (
    <>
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
      {espectador && <p className="ar-esc-note">Espectadores não trocam de herói. Entre em um time em &quot;Gerenciar sala / times&quot;.</p>}
      {msg && <p className="ar-esc-msg" role="status">{msg}</p>}
    </>
  );
  const painelSala = (
    <>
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
      {room.souHost && <p className="ar-esc-note">Como Host, encerrar leva todos de volta ao lobby.</p>}
      {msg && <p className="ar-esc-msg" role="status">{msg}</p>}
    </>
  );

  return (
    <>
      {opcoes && <Opcoes {...p.opcoes} onClose={() => setOpcoes(false)} />}
      <EscShell rotulo="Menu da partida" eyebrow="Pausa · a partida continua" titulo={mode?.nome ?? "Partida"} sub={map.nome} itens={itens}
        painel={painel === "heroi" ? painelHeroi : painel === "sala" ? painelSala : undefined} />
    </>
  );

  async function virarJogadorEm(t: TimeSala) { await aplicar(null, t, "Você entra como jogador no próximo round."); }
}
