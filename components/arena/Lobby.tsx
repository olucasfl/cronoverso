"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Difficulty, GameModeId, HeroId } from "@/lib/arena/core/types";
import { DIFFICULTIES, MODES, MODE_RULES, rosterFor } from "@/lib/arena/core/modes";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { HeroPhoto } from "./HeroPhoto";
import { ExitLink } from "./ExitLink";
import { Lobby3D, type SlotView } from "./Lobby3D";
import { getDirector } from "@/lib/arena/director";
import { SocialDrawer } from "./SocialDrawer";
import { SalaChat } from "./SalaChat";
import { configurarSala, criarSala, iniciarSala, meuEstado } from "@/lib/arena/online/salas";
import type { useSala } from "@/lib/arena/online/useSala";
import type { Atividade } from "@/lib/arena/online/tipos";

interface Props {
  hero: HeroId; mode: GameModeId; difficulty: Difficulty;
  onHero(id: HeroId): void; onMode(id: GameModeId): void; onDifficulty(d: Difficulty): void;
  onPlay(): void; onReady(): void;
  online: ReturnType<typeof useSala>; presenca: Record<string, Atividade>; logado: boolean; onAviso(t: string): void;
}

/** Modo Diretor (?director=1): esquadrão fictício de 4 heróis, todos prontos, para a tomada do lobby do trailer. */
const DIRECTOR_SQUAD: SlotView[] = (["armadura", "tecelao", "bastiao", "estrondo"] as const).map((hero, i) => ({ key: `dir${i}`, hero, team: "coop", nome: HEROES[hero].nome.toUpperCase(), host: i === 0, ready: true, you: i === 0, bot: false }));

type Tab = "jogar" | "herois";
type AbId = "P" | "LMB" | "RMB" | "Q" | "E" | "SHIFT" | "V" | "R";
const AB_ORDER: AbId[] = ["P", "LMB", "RMB", "Q", "E", "SHIFT", "V", "R"];
const AB_LABEL: Record<AbId, string> = { P: "Passiva", LMB: "LMB", RMB: "RMB", Q: "Q", E: "E", SHIFT: "Shift", V: "V", R: "R" };

function Bar({ rotulo, valor, max, texto }: { rotulo: string; valor: number; max: number; texto: string }) {
  return (
    <div className="ar-stat">
      <span>{rotulo}</span>
      <i className="ar-bar"><b style={{ transform: `scaleX(${Math.min(1, valor / max)})` }} /></i>
      <em>{texto}</em>
    </div>
  );
}

export function Lobby({ hero, mode, difficulty, onHero, onMode, onDifficulty, onPlay, onReady, online, presenca, logado, onAviso }: Props) {
  const h = HEROES[hero];
  const m = MODES.find((x) => x.id === mode) ?? MODES[0];
  const d = DIFFICULTIES.find((x) => x.id === difficulty) ?? DIFFICULTIES[1];
  const [tab, setTab] = useState<Tab>("jogar");
  const [sel, setSel] = useState<{ hero: HeroId; ab: AbId }>({ hero, ab: "P" });
  const ab: AbId = sel.hero === hero ? sel.ab : "P";
  const setAb = (a: AbId) => setSel({ hero, ab: a });
  const [drawer, setDrawer] = useState(false);
  const [fps, setFps] = useState(0);
  const roster = rosterFor(mode, hero);
  const { sala, membros, quem, eu, souHost } = online;
  const [social, setSocial] = useState(false);
  const [lista, setLista] = useState(false);
  const [detalhe, setDetalhe] = useState(false);
  const [aba, setAba] = useState<"geral" | "habilidades" | "comandos" | "lore">("geral");
  const [classe, setClasse] = useState("todas");
  const classes = [...new Set(HERO_ORDER.map((id) => HEROES[id].funcao))];
  const meu = membros.find((x) => x.user_id === eu);
  const nomeM = (x: (typeof membros)[number]) => online.nomeDe(x);
  const jogadores = membros.filter((x) => x.team !== "spec").sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9));
  const squad: SlotView[] | null = sala
    ? Array.from({ length: 4 }, (_, i) => {
        const x = jogadores[i];
        const t = x?.team === "a" || x?.team === "b" ? x.team : (sala.mode === "caos" ? "ffa" : "coop");
        return x ? { key: x.id, hero: x.hero, team: t, nome: nomeM(x), host: x.user_id === sala.host, ready: x.ready, you: x.user_id === eu, bot: !!x.bot_name } : { key: `vazio${i}`, hero: null, team: "ffa" as const, nome: "", host: false, ready: false, you: false, bot: false };
      })
    : getDirector() ? DIRECTOR_SQUAD : null;
  const faltam = jogadores.filter((x) => !x.ready).length;

  async function criar() {
    const r = await criarSala(mode, null, difficulty, hero);
    if (!r.ok) onAviso(r.aviso); else await online.recarregar();
  }
  async function escolherHeroi(id: HeroId) { onHero(id); if (sala) { const r = await meuEstado(id, null, null); if (!r.ok) onAviso(r.aviso); } }
  async function escolherModo(id: GameModeId) { onMode(id); if (sala && souHost) { const r = await configurarSala(id, null, null); if (!r.ok) onAviso(r.aviso); } }
  async function alternarPronto() { const r = await meuEstado(null, null, !meu?.ready); if (!r.ok) onAviso(r.aviso); }
  async function iniciar() { const r = await iniciarSala(); onAviso(r.ok ? "Partida online sincronizada chega na próxima etapa." : r.aviso); }

  useEffect(() => {
    if (!drawer) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [drawer]);

  const info = (() => {
    if (ab === "P") return { nome: h.passiva.nome, tag: "Passiva", texto: h.passiva.texto, nums: "" };
    if (ab === "LMB") return { nome: h.basico.nome, tag: "Ataque básico", texto: h.basico.texto, nums: `${h.basico.dano} de dano` };
    const a = h.habilidades.find((x) => x.key === ab)!;
    return { nome: a.nome, tag: a.recarga ? `${AB_LABEL[ab]} · recarga ${a.recarga} s` : `${AB_LABEL[ab]} · Ultimate`, texto: a.texto, nums: a.numeros };
  })();

  return (
    <div className="ar-lobby" data-director={getDirector() ? "1" : undefined} data-tab={tab} data-detalhe={tab === "herois" && detalhe ? "1" : "0"} style={{ ["--cor" as string]: h.cor }}>
      <Lobby3D perfil={tab === "herois" && detalhe} heroId={hero} squad={squad} onSlot={() => setSocial(true)} onReady={onReady} onFps={setFps} />
      <div className="ar-vignette" aria-hidden="true" />

      <header className="ar-top">
        <ExitLink />
        <nav className="ar-tabs" aria-label="Menu da arena">
          <button type="button" aria-current={tab === "jogar" ? "page" : undefined} onClick={() => setTab("jogar")}>Jogar</button>
          <button type="button" aria-current={tab === "herois" ? "page" : undefined} onClick={() => { setTab("herois"); setDetalhe(false); }}>Heróis</button>
          <button type="button" onClick={() => setDrawer(true)}>Modos</button>
          <button type="button" className="ar-soc-open" onClick={() => setSocial(true)}>Social</button>
          <Link href="/arena/creditos">Créditos</Link>
        </nav>
        <span className="ar-fps" aria-label="Quadros por segundo">{fps ? `${fps} FPS` : ""}</span>
      </header>

      <section className="ar-left">
        <div className="ar-pick" data-open={lista ? "1" : "0"} style={{ ["--cor" as string]: h.cor }}>
          <button type="button" className="ar-pick-cur" aria-haspopup="listbox" aria-expanded={lista} onClick={() => setLista((v) => !v)}>
            <span className="ar-chip-foto"><HeroPhoto hero={hero} /></span>
            <span>{h.nome}</span>
            <i className="ar-pick-arrow" aria-hidden="true" />
          </button>
          {lista && (
            <div className="ar-picker" role="listbox" aria-label="Escolha seu herói">
              {HERO_ORDER.map((id) => {
                const x = HEROES[id];
                return (
                  <button key={id} type="button" role="option" aria-selected={hero === id} className="ar-chip" onClick={() => { void escolherHeroi(id); setLista(false); }} style={{ ["--cor" as string]: x.cor }}>
                    <span className="ar-chip-foto"><HeroPhoto hero={id} /></span>
                    <span>{x.nome}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="ar-squad" aria-label="Esquadrão e adversários">
          <h2>Esquadrão{sala && <small className="ar-room-code"> · sala {sala.code}</small>}</h2>
          {sala ? (
            <ul>
              {membros.map((x) => (
                <li key={x.id} data-team={x.team} data-you={x.user_id === eu ? "1" : undefined} style={{ ["--cor" as string]: HEROES[x.hero].cor }}>
                  <span className="ar-slot-ico"><HeroPhoto hero={x.hero} /></span>
                  <b>{x.user_id === sala.host && <i className="ar-crown">♛</i>}{nomeM(x)}</b>
                  <small>{HEROES[x.hero].nome} · {x.team === "spec" ? "Espectador" : x.ready ? "PRONTO" : "Aguardando"}</small>
                </li>
              ))}
            </ul>
          ) : (
          <ul>
            {roster.map((r, i) => (
              <li key={`${r.nome}${i}`} data-team={r.team} data-you={i === 0 ? "1" : undefined} style={r.hero ? { ["--cor" as string]: HEROES[r.hero].cor } : undefined}>
                <span className="ar-slot-ico">{r.hero ? <HeroPhoto hero={r.hero} /> : <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></svg>}</span>
                <b>{r.nome}</b>
                <small>{r.hero ? HEROES[r.hero].nome : r.rotulo}{i > 0 && r.hero ? ` · ${r.rotulo}` : ""}</small>
              </li>
            ))}
          </ul>
          )}
          {!sala && <button type="button" className="ar-invite-btn" onClick={async () => { if (logado) await criar(); setSocial(true); }}><span aria-hidden="true">+</span> Jogar com amigos</button>}
        </div>
      </section>

      {tab === "herois" && !detalhe && (
        <section className="ar-hgrid" aria-label="Heróis">
          <header>
            <nav className="ar-hgrid-tabs" aria-label="Seção"><span aria-current="page">Heróis</span></nav>
            <label className="ar-hgrid-filter"><span className="ar-sr">Filtrar por classe</span>
              <select value={classe} onChange={(e) => setClasse(e.target.value)}>
                <option value="todas">Todas as classes</option>
                {classes.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </header>
          <div className="ar-hgrid-list">
            {HERO_ORDER.filter((id) => classe === "todas" || HEROES[id].funcao === classe).map((id) => {
              const x = HEROES[id];
              return (
                <button key={id} type="button" className="ar-hcard" style={{ ["--cor" as string]: x.cor }} onClick={() => { void escolherHeroi(id); setAba("geral"); setDetalhe(true); }}>
                  <span className="ar-hcard-foto"><HeroPhoto hero={id} /></span>
                  <span className="ar-hcard-label"><b>{x.nome}</b></span>
                  <small className="ar-sr">{x.funcao}</small>
                </button>
              );
            })}
          </div>
          <button type="button" className="ar-hgrid-back" onClick={() => setTab("jogar")}>Voltar</button>
        </section>
      )}

      {tab === "herois" && detalhe && (
      <section className="ar-prof" aria-label={`Perfil de ${h.nome}`}>
        <div className="ar-prof-bg" aria-hidden="true"><i className="ar-prof-photo"><HeroPhoto hero={hero} /></i><span>{h.nome}</span></div>
        <nav className="ar-prof-tabs" role="tablist" aria-label="Seções do perfil">
          {(["geral", "habilidades", "comandos", "lore"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={aba === k} onClick={() => setAba(k)}>{{ geral: "Visão geral", habilidades: "Habilidades", comandos: "Comandos", lore: "Lore" }[k]}</button>
          ))}
        </nav>
        <div className="ar-prof-panel">
          <div className="ar-prof-title">
            <i className="ar-prof-badge"><HeroPhoto hero={hero} /></i>
            <div>
              <small>{h.funcao}</small>
              <h1>{h.nome}</h1>
            </div>
          </div>
          <div className="ar-prof-alias">{h.codinome}</div>
          {aba === "geral" && (
            <div className="ar-prof-body">
              <div className="ar-stats">
                <Bar rotulo="Vida" valor={h.hp} max={400} texto={`${h.hp} HP`} />
                <Bar rotulo="Velocidade" valor={h.velocidade} max={9} texto={`${h.velocidade.toLocaleString("pt-BR")} m/s`} />
                <Bar rotulo="Dano" valor={h.danoIndice} max={5} texto={`${h.danoIndice}/5`} />
              </div>
              <div className="ar-prof-text"><b>{h.passiva.nome}</b><p>{h.passiva.texto}</p></div>
              <div className="ar-prof-text"><b>Dica</b><p>{h.dica}</p></div>
            </div>
          )}
          {aba === "habilidades" && (
            <div className="ar-prof-body">
              <div className="ar-abils" role="tablist" aria-label="Habilidades">
                {AB_ORDER.map((k) => (
                  <button key={k} type="button" role="tab" aria-selected={ab === k} data-ult={k === "R" ? "1" : undefined} onClick={() => setAb(k)}><span>{AB_LABEL[k]}</span></button>
                ))}
              </div>
              <div className="ar-abil-card" role="tabpanel">
                <small>{info.tag}</small>
                <b>{info.nome}</b>
                <p>{info.texto}</p>
                {info.nums && <em>{info.nums}</em>}
              </div>
            </div>
          )}
          {aba === "comandos" && (
            <div className="ar-prof-body">
              <ul className="ar-prof-cmds">
                {AB_ORDER.filter((k) => k !== "P").map((k) => {
                  const a = k === "LMB" ? h.basico.nome : h.habilidades.find((x) => x.key === (k as string))?.nome;
                  return <li key={k}><kbd>{AB_LABEL[k]}</kbd><span>{a ?? "—"}</span></li>;
                })}
                <li><kbd>Espaço</kbd><span>Pular (toque duplo no ar: impulso)</span></li>
                <li><kbd>Esc</kbd><span>Menu e personalização de teclas</span></li>
              </ul>
            </div>
          )}
          {aba === "lore" && (
            <div className="ar-prof-body">
              <div className="ar-prof-text"><b>Pontos fortes</b><p>{h.contraJogo.vantagem}</p></div>
              <div className="ar-prof-text"><b>Pontos fracos</b><p>{h.contraJogo.desvantagem}</p></div>
              <ul className="ar-prof-rules">{h.contraJogo.regras.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          )}
        </div>
        <button type="button" className="ar-prof-back" onClick={() => setDetalhe(false)}>Voltar</button>
      </section>
      )}

      <section className="ar-action">
        <div className="ar-mode-now">
          <div><small>Modo</small><b>{m.nome} · {d.nome}</b></div>
          <button type="button" disabled={!!sala && !souHost} onClick={() => setDrawer(true)}>Alterar modo</button>
        </div>
        <ul className="ar-rules-card" aria-label={`Regras: ${m.nome}`}>
          {(MODE_RULES[m.id] ?? []).map((r) => <li key={r}>{r}</li>)}
        </ul>
        {sala ? (
          <>
            <button type="button" className="ar-play" data-ready={meu?.ready ? "1" : "0"} onClick={alternarPronto} disabled={!meu || meu.team === "spec"}><span>{meu?.ready ? "Pronto ✓" : "Pronto"}</span></button>
            {souHost && <button type="button" className="ar-start" onClick={iniciar} disabled={faltam > 0}>{faltam > 0 ? `Aguardando ${faltam} ${faltam === 1 ? "jogador" : "jogadores"}` : "Iniciar partida"}</button>}
          </>
        ) : (
          <button type="button" className="ar-play" onClick={onPlay}><span>Jogar</span></button>
        )}
        <p className="ar-touch-note">A partida precisa de teclado e mouse. No celular você escolhe o herói e vê as habilidades.</p>
      </section>

      {social && <SocialDrawer logado={logado} eu={eu} sala={sala} membros={membros} hero={hero} souHost={souHost} presenca={presenca} criar={criar} onClose={() => setSocial(false)} onAviso={onAviso} />}
      {sala && <SalaChat msgs={online.msgs} quem={quem} eu={eu} mutados={online.mutados} onMutar={online.mutar} onEnviar={online.enviarChat} />}

      {drawer && (
        <div className="ar-drawer-bg" onClick={() => setDrawer(false)}>
          <div className="ar-drawer" role="dialog" aria-modal="true" aria-label="Escolher modo e dificuldade" onClick={(e) => e.stopPropagation()}>
            <header><h2>Modo de jogo</h2><button type="button" onClick={() => setDrawer(false)} aria-label="Fechar">Fechar</button></header>
            <div className="ar-modes" role="radiogroup" aria-label="Modo de jogo">
              {MODES.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={mode === x.id} onClick={() => void escolherModo(x.id)}>
                  <b>{x.nome}</b><small>{x.jogadores}</small><p>{x.resumo}</p><ul className="ar-rules-mini">{(MODE_RULES[x.id] ?? []).slice(0, 3).map((r) => <li key={r}>{r}</li>)}</ul>
                </button>
              ))}
            </div>
            <h3>Dificuldade dos bots</h3>
            <div className="ar-diff" role="radiogroup" aria-label="Dificuldade dos bots">
              {DIFFICULTIES.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={difficulty === x.id} onClick={() => onDifficulty(x.id)}><b>{x.nome}</b><small>{x.resumo}</small></button>
              ))}
            </div>
            <button type="button" className="ar-drawer-ok" onClick={() => setDrawer(false)}>Confirmar</button>
          </div>
        </div>
      )}
    </div>
  );
}
