"use client";

import { Opcoes, type OpcoesBase } from "./Opcoes";
import { useEffect, useState } from "react";
import type { MatchConfig } from "@/lib/arena/core/match";
import { MAPS, DEFAULT_MAP } from "@/lib/arena/core/maps";
import { MODES } from "@/lib/arena/core/modes";
import type { GameModeId, HeroId } from "@/lib/arena/core/types";
import type { Bindings } from "@/lib/arena/core/keybinds";
import { HEROES } from "@/lib/arena/heroes";
import { meuEstado } from "@/lib/arena/online/salas";
import type { Atividade, Membro, Quem, Sala, TimeSala } from "@/lib/arena/online/tipos";
import { ControlsPanel } from "./ControlsPanel";
import { HeroPhoto } from "./HeroPhoto";
import { EscShell, type EscItem } from "./ui/EscShell";
import { Ban, Copy, DoorOpen, Eye, Flag, Keyboard, LogOut, Play, Settings, UserPlus, UserX, Users, Volume2, VolumeX, Check } from "lucide-react";
import { convidarComChecagem } from "@/lib/arena/online/convidar";
import { lotacao } from "@/lib/arena/online/lotacao";
import { meusVinculos } from "@/lib/social/friends";
import type { Vinculo } from "@/lib/social/types";

/** Dados da sala que o Esc online precisa (vêm do ArenaShell e do Game). */
export interface SalaInfo {
  eu: string | null; sala: Sala; membros: Membro[]; quem: Record<string, Quem>;
  mutados: Set<string>; mutar(id: string): void; souHost: boolean;
  presenca: Record<string, Atividade>;
  /** Líder: encerra a partida e leva todos de volta ao lobby, sem tela final. */
  onEncerrar(): void;
  /** Qualquer um: deixa a sala (o comando passa ao humano mais antigo; se era o líder, a partida termina). */
  onSair(): void;
  /** Líder: termina agora com o placar de agora e mostra a tela final para todos. */
  onFinalizar(): void;
  /** Líder: tira alguém da sala. */
  onExpulsar(m: Membro, nome: string): void;
  onAviso(texto: string): void;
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
const NOME_TIME: Record<TimeSala, string> = { a: "Time Azul", b: "Time Vermelho", ffa: "Todos contra todos", coop: "Cooperativo", spec: "Espectador" };

type Painel = "sala" | null;
type Confirma = "finalizar" | "encerrar" | "sair" | null;
const CONFIRMA: Record<Exclude<Confirma, null>, { t: string; d: (host: boolean) => string; ok: string }> = {
  finalizar: { t: "Finalizar a partida?", d: () => "A partida termina agora e vale o placar de agora. Todos veem a tela final.", ok: "Finalizar agora" },
  encerrar: { t: "Encerrar e voltar ao lobby?", d: () => "Todos voltam para o lobby da sala, sem tela final.", ok: "Encerrar para todos" },
  sair: { t: "Sair da partida?", d: (host) => (host ? "Você deixa a sala. Como líder, a partida termina para todos e o comando passa para outro jogador." : "Você deixa a sala e volta ao lobby. A partida continua para os outros."), ok: "Sair da partida" },
};

export function EscMenu(p: Props) {
  const { room, cfg } = p;
  const mode = MODES.find((m) => m.id === cfg.mode);
  const map = MAPS[cfg.map ?? DEFAULT_MAP[cfg.mode]];
  const meu = room.membros.find((m) => m.user_id === room.eu);
  const espectador = meu?.team === "spec";
  // quem assiste abre direto no painel da sala: é lá que ele entra em um time
  const [painel, setPainel] = useState<Painel>(espectador ? "sala" : null);
  const [confirma, setConfirma] = useState<Confirma>(null);
  const [view, setView] = useState<"menu" | "controls">("menu");
  const [opcoes, setOpcoes] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [rede, setRede] = useState({ ping: 0, route: "—" });
  const [agora, setAgora] = useState(() => Date.now());
  const [amigos, setAmigos] = useState<Vinculo[]>([]);
  const [convidados, setConvidados] = useState<Set<string>>(new Set());
  const [expulsar, setExpulsar] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    const t = setInterval(() => {
      const n = (window as unknown as { __arenaNet?: { ping: number; route: string } }).__arenaNet;
      if (n) setRede({ ping: n.ping, route: n.route });
      setAgora(Date.now());
    }, 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { let vivo = true; void meusVinculos().then((v) => { if (vivo) setAmigos(v.filter((x) => x.relation === "friend")); }); return () => { vivo = false; }; }, []);

  const times = TIMES[cfg.mode] ?? [];
  const nomeDe = (m: Membro) => m.bot_name ?? (m.user_id ? (room.quem[m.user_id]?.username ? `@${room.quem[m.user_id]!.username}` : room.quem[m.user_id]?.display_name || "Jogador") : "Jogador");
  const faltam = Math.max(0, Math.ceil((troca.t + ESPERA - agora) / 1000));
  const nEspec = room.membros.filter((m) => m.team === "spec").length;
  const lot = lotacao(room.sala, room.membros);
  const onlineFora = amigos.filter((a) => room.presenca[a.id] && !room.membros.some((m) => m.user_id === a.id));

  const aplicar = async (team: TimeSala, ok: string) => {
    setBusy(true); setMsg("");
    const r = await meuEstado(null, team, null);
    setBusy(false);
    if (r.ok) marcarTroca();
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
    try { await navigator.clipboard.writeText(`${window.location.origin}/arena?sala=${room.sala.code}`); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { setMsg(`Código da sala: ${room.sala.code}`); }
  };
  const convidar = async (a: Vinculo) => {
    const r = await convidarComChecagem(room.sala, room.membros, a.id);
    if (r.ok) { setConvidados((s) => new Set(s).add(a.id)); room.onAviso(`Convite enviado para @${a.username ?? "amigo"}. Ele entra como espectador.`); }
    else room.onAviso(r.aviso);
  };

  if (view === "controls") return (
    <div className="ar-esc" role="dialog" aria-modal="true" aria-label="Controles"><div className="ar-esc-card ar-esc-narrow">
      <ControlsPanel hero={p.heroAtual} binds={p.binds} onChange={p.onBinds} onBack={() => setView("menu")} />
    </div></div>
  );

  const abrirConfirma = (c: Confirma) => { setPainel(null); setConfirma(c); };
  const itens: EscItem[] = [
    { id: "continuar", rotulo: "Continuar", Icone: Play, onClick: p.onResume, tom: "main" },
    { id: "sala", rotulo: "Sala e jogadores", Icone: Users, ativo: painel === "sala", onClick: () => { setConfirma(null); setPainel(painel === "sala" ? null : "sala"); } },
    { id: "opcoes", rotulo: "Opções", Icone: Settings, onClick: () => setOpcoes(true) },
    { id: "controles", rotulo: "Controles", Icone: Keyboard, onClick: () => setView("controls") },
    ...(room.souHost ? [
      { id: "finalizar", rotulo: "Finalizar partida", Icone: Flag, ativo: confirma === "finalizar", onClick: () => abrirConfirma("finalizar") },
      { id: "encerrar", rotulo: "Encerrar para o lobby", Icone: DoorOpen, ativo: confirma === "encerrar", onClick: () => abrirConfirma("encerrar"), tom: "warn" as const },
    ] : []),
    { id: "sair", rotulo: "Sair da partida", Icone: LogOut, ativo: confirma === "sair", onClick: () => abrirConfirma("sair"), tom: "warn" },
  ];

  const painelConfirma = confirma && (
    <div className="ux-confirma" role="alertdialog" aria-label={CONFIRMA[confirma].t}>
      <h3>{CONFIRMA[confirma].t}</h3>
      <p>{CONFIRMA[confirma].d(room.souHost)}</p>
      <div>
        <button type="button" className="ux-btn-main" onClick={() => { const c = confirma; setConfirma(null); if (c === "finalizar") room.onFinalizar(); else if (c === "encerrar") room.onEncerrar(); else room.onSair(); }}>{CONFIRMA[confirma].ok}</button>
        <button type="button" className="ux-btn-ghost" autoFocus onClick={() => setConfirma(null)}>Cancelar</button>
      </div>
    </div>
  );

  const painelSala = (
    <>
      <section className="ux-pl-sec">
        <h3>Sala <em>{room.sala.code}</em></h3>
        <div className="ux-pl-linha">
          <button type="button" className="ux-btn-ghost ux-sm" onClick={() => void copiar()}>{copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? "Copiado" : "Copiar link"}</button>
          <span className="ux-pl-net"><i data-ok={rede.route !== "—" ? "1" : "0"} aria-hidden="true" />{room.souHost ? "Anfitrião" : `${rede.ping} ms`} · {rede.route}</span>
        </div>
      </section>

      <section className="ux-pl-sec">
        <h3>Jogadores <em>{lot.jogadores} jogando · {lot.espectadores} assistindo</em></h3>
        <ul className="ux-slots">
          {room.membros.map((m) => {
            const eu = m.user_id === room.eu, host = m.user_id === room.sala.host;
            return (
              <li key={m.id} className="ux-slot" data-time={m.team === "b" ? "b" : m.team === "spec" ? "spec" : "a"} data-you={eu ? "1" : "0"}>
                <span className="ux-slot-foto">{m.team === "spec" ? <Eye size={20} /> : <HeroPhoto hero={m.hero} />}</span>
                <div className="ux-slot-t">
                  <b>{host && <span className="ux-crown-t">LÍDER</span>}{nomeDe(m)}{eu ? " (você)" : ""}</b>
                  <small>{m.team === "spec" ? "Espectador" : `${HEROES[m.hero].nome} · ${NOME_TIME[m.team]}`}</small>
                </div>
                <div className="ux-slot-a">
                  {m.user_id && !eu && (
                    <button type="button" aria-pressed={room.mutados.has(m.user_id)} title={room.mutados.has(m.user_id) ? "Reativar o chat dele" : "Silenciar o chat dele"} aria-label={room.mutados.has(m.user_id) ? `Reativar ${nomeDe(m)}` : `Silenciar ${nomeDe(m)}`} onClick={() => room.mutar(m.user_id!)}>
                      {room.mutados.has(m.user_id) ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
                  )}
                  {room.souHost && !eu && (expulsar === m.id
                    ? <span className="ux-conf">Expulsar?<button type="button" className="ux-btn-main ux-sm" onClick={() => { setExpulsar(null); room.onExpulsar(m, nomeDe(m)); }}>Sim</button><button type="button" className="ux-btn-ghost ux-sm" onClick={() => setExpulsar(null)}>Não</button></span>
                    : <button type="button" className="ux-x" title="Expulsar da sala" aria-label={`Expulsar ${nomeDe(m)}`} onClick={() => setExpulsar(m.id)}>{m.bot_name ? <Ban size={16} /> : <UserX size={16} />}</button>)}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="ux-pl-sec">
        <h3>{espectador ? "Entrar em um time" : "Meu lugar"} {faltam > 0 && <em>Troca liberada em {faltam} s</em>}</h3>
        <div className="ar-esc-teams">
          {times.map((t) => {
            const n = room.membros.filter((m) => m.team === t.id).length, cap = CAP(cfg.mode, t.id), cheio = n >= cap, meuTime = meu?.team === t.id;
            return (
              <button key={t.id} type="button" data-team={t.id} aria-pressed={meuTime} disabled={busy || meuTime || cheio || faltam > 0}
                onClick={() => void (espectador ? virarJogadorEm(t.id) : aplicar(t.id, `Você troca para o ${t.nome} no próximo round.`))}>
                <b>{t.nome}</b><span>{n}/{cap} vagas</span><small>{meuTime ? "Seu time" : cheio ? "Cheio" : faltam > 0 ? `${faltam} s` : "Entrar"}</small>
              </button>
            );
          })}
          {times.length === 0 && espectador && (
            <button type="button" data-team="a" disabled={busy || faltam > 0 || lot.jogadores >= 4} onClick={() => void virarJogador()}>
              <b>Entrar na partida</b><span>{lot.jogadores}/4 jogadores</span><small>{lot.jogadores >= 4 ? "Cheio" : "Entrar"}</small>
            </button>
          )}
          <button type="button" className="ar-esc-spec" data-team="spec" aria-pressed={espectador} disabled={busy || faltam > 0}
            onClick={() => void (espectador ? virarJogador() : aplicar("spec", "Você vira espectador."))}>
            <b>Modo espectador</b><span>{nEspec} {nEspec === 1 ? "espectador" : "espectadores"}</span><small>{espectador ? "Sair e jogar" : "Assistir"}</small>
          </button>
        </div>
        {msg && <p className="ar-esc-msg" role="status">{msg}</p>}
      </section>

      <section className="ux-pl-sec">
        <h3>Convidar amigos <em>{onlineFora.length} online</em></h3>
        <p className="ux-pl-nota">Quem entra com a partida rolando assiste como espectador e pode pegar uma vaga se houver.</p>
        <ul className="ux-amg">
          {onlineFora.map((a) => (
            <li key={a.id}><span className="ux-dot2" aria-hidden="true" /><b>@{a.username ?? "amigo"}</b>
              <button type="button" disabled={convidados.has(a.id) || lot.cheia} onClick={() => void convidar(a)}><UserPlus size={14} /> {convidados.has(a.id) ? "Convidado" : "Convidar"}</button></li>
          ))}
          {onlineFora.length === 0 && <li className="ux-none">Nenhum amigo online fora da sala.</li>}
        </ul>
        {lot.cheia && <p className="ar-esc-msg" role="status">{lot.aviso}</p>}
      </section>
    </>
  );

  return (
    <>
      {opcoes && <Opcoes {...p.opcoes} onClose={() => setOpcoes(false)} />}
      <EscShell rotulo="Menu da partida" eyebrow={`Pausa · ${espectador ? "assistindo" : "a partida continua"}`} titulo={mode?.nome ?? "Partida"} sub={`${map.nome} · ${HEROES[meu?.hero ?? p.heroAtual].nome}`} itens={itens}
        painel={confirma ? painelConfirma : painel === "sala" ? painelSala : undefined} />
    </>
  );

  async function virarJogadorEm(t: TimeSala) { await aplicar(t, "Você entra como jogador no próximo round."); }
}
