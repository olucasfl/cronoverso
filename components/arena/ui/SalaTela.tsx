"use client";
import { useEffect, useState } from "react";
import { ArrowLeftRight, Bot, Check, Copy, Crown, Eye, UserPlus, X } from "lucide-react";
import type { Difficulty, GameModeId, HeroId } from "@/lib/arena/core/types";
import { DIFFICULTIES, MODES } from "@/lib/arena/core/modes";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import type { Membro, Sala, TimeSala, Atividade as Ativ } from "@/lib/arena/online/tipos";
import { meusVinculos } from "@/lib/social/friends";
import type { Vinculo } from "@/lib/social/types";
import { HeroPhoto } from "../HeroPhoto";
import { MODE_THEME, ModeIcon } from "../ModeTheme";
import "./telas.css";

/** Quantos cabem em cada time; nos modos sem time a sala toda tem 4 vagas. */
const POR_TIME: Partial<Record<GameModeId, number>> = { duelo: 1, arena2v2: 2, dominacao: 3 };
const COM_TIME = (m: GameModeId) => m in POR_TIME;

export interface Ocupante { key: string; uid?: string; hero: HeroId; nome: string; host: boolean; ready: boolean; you: boolean; bot: boolean; team: TimeSala }

export interface SalaCtrl {
  sala: Sala | null; modo: GameModeId; dificuldade: Difficulty; lider: boolean; eu: string | null; codigo: string | null;
  ocupantes: Ocupante[]; presenca: Record<string, Ativ>; membros: Membro[];
  onModo(id: GameModeId): void; onDificuldade(d: Difficulty): void;
  onAddBot(h: HeroId, time: TimeSala): void; onConvidar(time: TimeSala): void; onConvidarAmigo(id: string): void;
  onHeroi(o: Ocupante, h: HeroId): void; onTime(chave: string, t: TimeSala): void; nomeDe(m: Membro): string; onRemover(o: Ocupante): void; onPromover(o: Ocupante): void;
  onMeuTime(t: TimeSala): void; onSair(): void; onVoltar(): void; onAviso(t: string): void;
}

function Cartao({ o, c, time }: { o: Ocupante; c: SalaCtrl; time: "a" | "b" | "ffa" | "coop" }) {
  const outro: TimeSala = time === "a" ? "b" : "a";
  const teams = COM_TIME(c.modo);
  return (
    <li className="ux-slot" data-time={time} data-you={o.you ? "1" : "0"}>
      <span className="ux-slot-foto"><HeroPhoto hero={o.hero} /></span>
      <div className="ux-slot-t">
        <b>{o.host && <Crown size={15} className="ux-crown" aria-label="Líder" />}{o.nome}{o.you && o.nome !== "Você" ? " (você)" : ""}</b>
        <small>{HEROES[o.hero].nome}{o.bot ? <> · <em className="ux-bottag">BOT · {DIFFICULTIES.find((d) => d.id === c.dificuldade)?.nome}</em></> : ""}{o.ready && !o.bot ? " · Pronto" : ""}</small>
      </div>
      {c.lider && (
        <div className="ux-slot-a">
          {o.bot && (
            <label className="ux-sel"><span className="ar-sr">Herói do bot</span>
              <select value={o.hero} onChange={(e) => c.onHeroi(o, e.target.value as HeroId)}>{HERO_ORDER.map((h) => <option key={h} value={h}>{HEROES[h].nome}</option>)}</select></label>
          )}
          {teams && !o.you && <button type="button" title={`Mover para o ${time === "a" ? "Time Vermelho" : "Time Azul"}`} aria-label="Mover de time" onClick={() => c.onTime(o.key, outro)}><ArrowLeftRight size={16} /></button>}
          {!o.bot && !o.you && c.sala && <button type="button" title="Mover para espectadores" aria-label="Mover para espectadores" onClick={() => c.onTime(o.key, "spec")}><Eye size={16} /></button>}
          {!o.bot && !o.you && c.sala && <button type="button" title="Promover a líder" aria-label="Promover a líder" onClick={() => c.onPromover(o)}><Crown size={16} /></button>}
          {!o.you && <button type="button" className="ux-x" title="Remover" aria-label={`Remover ${o.nome}`} onClick={() => c.onRemover(o)}><X size={16} /></button>}
        </div>
      )}
    </li>
  );
}

function Vaga({ c, time, h, setH }: { c: SalaCtrl; time: TimeSala; h: HeroId; setH(h: HeroId): void }) {
  if (!c.lider) return <li className="ux-vaga"><span>Vaga livre</span></li>;
  return (
    <li className="ux-vaga">
      <span>Vaga livre</span>
      <div>
        <button type="button" onClick={() => c.onConvidar(time)}><UserPlus size={15} /> Convidar</button>
        <label className="ux-sel"><span className="ar-sr">Herói do bot</span><select value={h} onChange={(e) => setH(e.target.value as HeroId)}>{HERO_ORDER.map((x) => <option key={x} value={x}>{HEROES[x].nome}</option>)}</select></label>
        <button type="button" onClick={() => c.onAddBot(h, time)}><Bot size={15} /> Bot</button>
      </div>
    </li>
  );
}

/** "Gerenciar sala e times": código e modo, time azul, time vermelho e espectadores numa única tela. */
export function SalaTela(c: SalaCtrl) {
  const [amigos, setAmigos] = useState<Vinculo[]>([]);
  const [copiado, setCopiado] = useState(false);
  const [botHero, setBotHero] = useState<HeroId>("armadura");
  useEffect(() => { let vivo = true; void meusVinculos().then((v) => { if (vivo) setAmigos(v.filter((x) => x.relation === "friend")); }); return () => { vivo = false; }; }, []);
  const teams = COM_TIME(c.modo), cap = teams ? POR_TIME[c.modo]! : 4;
  const azul = c.ocupantes.filter((o) => (teams ? o.team === "a" : true));
  const verm = c.ocupantes.filter((o) => teams && o.team === "b");
  const specs = c.membros.filter((m) => m.team === "spec");
  const online = amigos.filter((a) => c.presenca[a.id] && !c.membros.some((m) => m.user_id === a.id));
  const euMembro = c.membros.find((m) => m.user_id === c.eu);
  const souSpec = euMembro?.team === "spec";
  const nomeSpec = (m: Membro) => (m.user_id === c.eu ? "Você" : c.nomeDe(m));
  const vagas = (n: number) => Math.max(0, cap - n);
  const timeJogo: TimeSala = c.modo === "caos" ? "ffa" : c.modo === "horda" ? "coop" : "a";

  async function copiar() {
    if (!c.sala) return;
    try { await navigator.clipboard.writeText(`${window.location.origin}/arena?sala=${c.sala.code}`); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { c.onAviso(`Código da sala: ${c.sala.code}`); }
  }

  return (
    <section className="ux-gsala" aria-label="Gerenciar sala e times">
      <header className="ux-sec-head"><h1 className="ux-big">Gerenciar sala &amp; times</h1>{!c.lider && <p className="ux-hint2">Só o líder da sala mexe em vagas e modo.</p>}</header>

      <div className="ux-gs-col ux-gs-ctl">
        <h2 className="ux-h">Sala</h2>
        <div className="ux-codigo">
          {c.sala ? <><small>Código</small><b>{c.sala.code}</b><button type="button" onClick={copiar}>{copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? "Copiado" : "Copiar link"}</button></>
            : <p>Você está sozinho. Convide um amigo e a sala online é criada na hora.</p>}
        </div>
        <h2 className="ux-h">Modo</h2>
        <div className="ux-modo-chips" role="radiogroup" aria-label="Modo de jogo">
          {MODES.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={c.modo === m.id} disabled={!c.lider} onClick={() => c.onModo(m.id)} style={{ ["--mc" as string]: MODE_THEME[m.id].cor }}>
              <span className="ux-ml-ico"><ModeIcon id={m.id} /></span><b>{m.nome}</b>
            </button>
          ))}
        </div>
        <h2 className="ux-h">Bots</h2>
        <div className="ux-seg" role="radiogroup" aria-label="Dificuldade dos bots">
          {DIFFICULTIES.map((d) => <button key={d.id} type="button" role="radio" aria-checked={c.dificuldade === d.id} disabled={!c.lider} onClick={() => c.onDificuldade(d.id)} title={d.resumo}>{d.nome}</button>)}
        </div>
        <h2 className="ux-h">Amigos online <em>{online.length}</em></h2>
        <ul className="ux-amg">
          {online.map((a) => <li key={a.id}><span className="ux-dot2" aria-hidden="true" /><b>@{a.username ?? "amigo"}</b><button type="button" disabled={!c.lider} onClick={() => c.onConvidarAmigo(a.id)}><UserPlus size={14} /> Convidar</button></li>)}
          {online.length === 0 && <li className="ux-none">Nenhum amigo online agora.</li>}
        </ul>
      </div>

      <div className="ux-gs-col" data-time="a">
        <h2 className="ux-h ux-h-a">{teams ? "Time Azul" : c.modo === "caos" ? "Jogadores" : "Esquadrão"} <em>{azul.length}/{cap}</em></h2>
        <ul className="ux-slots">
          {azul.map((o) => <Cartao key={o.key} o={o} c={c} time={teams ? "a" : timeJogo === "ffa" ? "ffa" : "coop"} />)}
          {Array.from({ length: vagas(azul.length) }, (_, i) => <Vaga key={i} c={c} time={timeJogo} h={botHero} setH={setBotHero} />)}
        </ul>
      </div>

      <div className="ux-gs-col" data-time="b">
        {teams ? (
          <>
            <h2 className="ux-h ux-h-b">Time Vermelho <em>{verm.length}/{cap}</em></h2>
            <ul className="ux-slots">
              {verm.map((o) => <Cartao key={o.key} o={o} c={c} time="b" />)}
              {c.sala
                ? Array.from({ length: vagas(verm.length) }, (_, i) => <Vaga key={i} c={c} time="b" h={botHero} setH={setBotHero} />)
                : <li className="ux-none">Sem sala online, os rivais são completados com bots na hora de jogar.</li>}
            </ul>
          </>
        ) : null}
        <h2 className="ux-h ux-h-s">Assistindo <em>{specs.length}</em></h2>
        <ul className="ux-slots">
          {specs.map((m) => (
            <li key={m.id} className="ux-slot" data-time="spec">
              <span className="ux-slot-foto"><Eye size={22} /></span>
              <div className="ux-slot-t"><b>{nomeSpec(m)}</b><small>Espectador</small></div>
              {c.lider && m.user_id !== c.eu && <div className="ux-slot-a"><button type="button" title="Voltar para o time" aria-label="Voltar para o time" onClick={() => c.onTime(m.id, timeJogo)}><ArrowLeftRight size={16} /></button></div>}
            </li>
          ))}
          {specs.length === 0 && <li className="ux-none">Ninguém assistindo.</li>}
        </ul>
        {c.sala && euMembro && (
          <button type="button" className="ux-btn-ghost ux-spec-btn" onClick={() => c.onMeuTime(souSpec ? timeJogo : "spec")}><Eye size={16} /> {souSpec ? "Voltar para um time" : "Entrar como espectador"}</button>
        )}
      </div>

      <footer className="ux-sec-foot">
        <button type="button" className="ux-btn-ghost" onClick={c.onVoltar}>Voltar</button>
        {c.sala && <button type="button" className="ux-btn-ghost ux-danger" onClick={c.onSair}>Sair da sala</button>}
      </footer>
    </section>
  );
}
