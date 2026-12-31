"use client";

import { modoParaSala } from "@/lib/arena/online/modoSala";
import { RodaGestos } from "./ui/RodaGestos";
import { EMOTES } from "@/lib/arena/emotes";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Difficulty, GameModeId, HeroId } from "@/lib/arena/core/types";
import { DIFFICULTIES, MODES, MODE_RULES } from "@/lib/arena/core/modes";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { LORE } from "@/lib/arena/heroes/lore";
import { HeroPhoto } from "./HeroPhoto";
import { ExitLink } from "./ExitLink";
import { Lobby3D, type SlotView } from "./Lobby3D";
import { SalaChat } from "./SalaChat";
import { adicionarBot, configurarMembro, configurarSala, criarSala, iniciarSala, meuEstado, promoverLider, quemSao, removerMembro, sairDaSala } from "@/lib/arena/online/salas";
import { SlotManager, type Alvo } from "./SlotManager";
import { ModosTela } from "./ui/ModosTela";
import { SocialTela } from "./ui/SocialTela";
import { convidarComChecagem } from "@/lib/arena/online/convidar";
import { SalaTela, type Ocupante, type SalaCtrl } from "./ui/SalaTela";
import { useAudioDoMotor } from "./AudioPanel";
import { BotaoOpcoes, Opcoes } from "./Opcoes";
import { carregarPrefs } from "@/lib/arena/prefs";
import { PerfilPopup } from "./PerfilPopup";
import { MODE_THEME, ModeIcon } from "./ModeTheme";
import type { useSala } from "@/lib/arena/online/useSala";
import type { Atividade } from "@/lib/arena/online/tipos";

interface Props {
  hero: HeroId; mode: GameModeId; difficulty: Difficulty;
  onHero(id: HeroId): void; onMode(id: GameModeId): void; onDifficulty(d: Difficulty): void;
  onPlay(allies?: HeroId[]): void; onReady(): void;
  online: ReturnType<typeof useSala>; presenca: Record<string, Atividade>; logado: boolean; onAviso(t: string): void;
}

type Tab = "jogar" | "herois" | "modos" | "social" | "sala";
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
  const { sala, membros, quem, eu, souHost } = online;
  const [lista, setLista] = useState(false);
  const [detalhe, setDetalhe] = useState(false);
  const [aba, setAba] = useState<"geral" | "habilidades" | "comandos" | "lore">("geral");
  const [classe, setClasse] = useState("todas");
  const classes = [...new Set(HERO_ORDER.map((id) => HEROES[id].funcao))];
  const meu = membros.find((x) => x.user_id === eu);
  const nomeM = (x: (typeof membros)[number]) => online.nomeDe(x);
  const jogadores = membros.filter((x) => x.team !== "spec").sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9));
  // meu nome em cima do meu personagem (a sala já sabe; fora dela busco uma vez)
  const [meuPerfil, setMeuPerfil] = useState<{ username: string | null; nome: string } | null>(null);
  useEffect(() => {
    if (!eu) return;
    let vivo = true;
    void quemSao([eu]).then((q) => { const p = q[eu]; if (vivo && p) setMeuPerfil({ username: p.username ?? null, nome: p.username ? `@${p.username}` : p.display_name || "Você" }); });
    return () => { vivo = false; };
  }, [eu]);
  const meuNome = meuPerfil?.nome ?? "Você";
  // sempre começa vazio: você no centro e 3 vagas. Sem sala, "+" adiciona um bot ou chama um amigo; ao iniciar sem ninguém, a partida completa com bots.
  const [botHeroes, setBotHeroes] = useState<HeroId[]>([]);
  const bots = botHeroes.length;
  const [perfilAberto, setPerfilAberto] = useState<SlotView | null>(null);
  const aliados = HERO_ORDER.filter((x) => x !== hero);
  const vazio = (i: number): SlotView => ({ key: `vazio${i}`, hero: null, team: "ffa", nome: "", host: false, ready: false, you: false, bot: false });
  const euSlot: SlotView = { key: "eu", uid: eu ?? undefined, hero, team: "ffa", nome: meuNome, host: !sala || souHost, ready: !!meu?.ready, you: true, bot: false, offline: !sala, username: meuPerfil?.username ?? undefined };
  const squad: SlotView[] = sala
    ? ([
        { ...euSlot, hero: meu?.hero ?? hero },
        ...jogadores.filter((x) => x.user_id !== eu).map((x): SlotView => ({ key: x.id, uid: x.user_id ?? undefined, hero: x.hero, team: x.team === "a" || x.team === "b" ? x.team : sala.mode === "caos" ? "ffa" : "coop", nome: nomeM(x), host: x.user_id === sala.host, ready: x.ready, you: false, bot: !!x.bot_name, username: x.user_id ? quem[x.user_id]?.username ?? undefined : undefined })),
      ] as SlotView[]).concat(Array.from({ length: 4 }, (_, i) => vazio(i))).slice(0, 4)
    : [euSlot, ...Array.from({ length: Math.min(3, bots) }, (_, i): SlotView => ({ key: `bot${i}`, hero: botHeroes[i] ?? aliados[i % aliados.length], team: "coop", nome: `Bot ${i + 1}`, host: false, ready: true, you: false, bot: true, offline: true })), ...Array.from({ length: 3 - Math.min(3, bots) }, (_, i) => vazio(i + 1 + bots))];
  // líder = quem criou a sala (ou você mesmo, jogando sem sala). Só ele mexe em vagas e modo.
  const lider = !sala || souHost;
  const [alvo, setAlvo] = useState<{ a: Alvo; key: string } | null>(null);
  const [opcoes, setOpcoes] = useState(false);
  const painelAudio = useAudioDoMotor();
  const [mostrarFps, setMostrarFps] = useState(() => carregarPrefs().mostrarFps);
  function aoClicarVaga() {
    if (!lider) { onAviso("Só o líder da sala convida amigos ou adiciona bots."); return; }
    setAlvo({ a: { tipo: "vazio" }, key: "" });
  }
  function aoClicarSlot(s: SlotView) {
    if (!lider) { if (s.username) setPerfilAberto(s); return; }
    if (s.you) { if (s.username) setPerfilAberto(s); return; }
    setAlvo({ a: s.bot ? { tipo: "bot", s } : { tipo: "jogador", s }, key: s.key });
  }
  const outroTime = (t: string): "a" | "b" => (t === "a" ? "b" : "a");
  const acoes = {
    convidar: () => setTab("social"), // sempre a aba Social em tela cheia (a gaveta lateral foi removida)
    adicionarBot: async (h: HeroId) => {
      if (!sala) { setBotHeroes((l) => (l.length >= 3 ? l : [...l, h])); return; }
      const r = await adicionarBot(h, null); if (!r.ok) onAviso(r.aviso); else await online.recarregar();
    },
    promover: async () => { if (!alvo) return; const r = await promoverLider(alvo.key); onAviso(r.ok ? "Liderança passada." : r.aviso); await online.recarregar(); },
    trocarTime: async () => {
      if (!alvo || !sala) return; const s = (alvo.a as { s: SlotView }).s;
      const r = await configurarMembro(alvo.key, null, outroTime(s.team)); if (!r.ok) onAviso(r.aviso); else await online.recarregar();
    },
    remover: async () => {
      if (!alvo) return;
      if (!sala) { setBotHeroes((l) => l.filter((_, k) => k !== Number(alvo.key.replace("bot", "")))); return; }
      const r = await removerMembro(alvo.key); if (!r.ok) onAviso(r.aviso); else await online.recarregar();
    },
    trocarHeroi: async (h: HeroId) => {
      if (!alvo) return;
      if (!sala) { const i = Number(alvo.key.replace("bot", "")); setBotHeroes((l) => l.map((x, k) => (k === i ? h : x))); setAlvo({ a: { tipo: "bot", s: { ...(alvo.a as { s: SlotView }).s, hero: h } }, key: alvo.key }); return; }
      const r = await configurarMembro(alvo.key, h, null); if (!r.ok) onAviso(r.aviso); else await online.recarregar();
    },
    perfil: () => { if (alvo && alvo.a.tipo !== "vazio") setPerfilAberto(alvo.a.s); },
  };
  // bot nunca fica "pronto" sozinho (trocar modo ou dificuldade zera o pronto de todos): só as pessoas contam
  const faltam = jogadores.filter((x) => !x.ready && !x.bot_name).length;

  async function criar() {
    // o Treino é solo e o banco não aceita esse modo numa sala: convidar do Treino cria a sala em Caos
    const modo = modoParaSala(mode);
    const r = await criarSala(modo, null, difficulty, hero);
    if (!r.ok) { onAviso(r.aviso); return false; }
    if (modo !== mode) onMode(modo);
    await online.recarregar(); return true;
  }
  async function escolherHeroi(id: HeroId) { onHero(id); if (sala) { const r = await meuEstado(id, null, null); if (!r.ok) onAviso(r.aviso); } }
  // a dificuldade só importa quando há bot na partida: sempre fora da sala (o que faltar é completado com bots, menos no treino) e, na sala, só se alguém adicionou um
  const temBots = sala ? membros.some((x) => !!x.bot_name) : mode !== "treino";
  async function mudarDificuldade(x: Difficulty) { onDifficulty(x); if (sala && souHost) { const r = await configurarSala(null, null, x); if (!r.ok) onAviso(r.aviso); } }
  async function escolherModo(id: GameModeId) {
    if (!lider) return;
    // o Treino livre é solo: com a sala aberta ele não entra (o banco também não aceita esse modo numa sala)
    if (id === "treino" && sala) { onAviso(membros.length > 1 ? "Tem gente na sua sala: não dá para entrar no Treino livre. Escolha outro modo." : "Você está em uma sala. Saia da sala para treinar sozinho."); return; }
    onMode(id); if (sala && souHost) { const r = await configurarSala(id, null, null); if (!r.ok) onAviso(r.aviso); } }
  async function alternarPronto() { const r = await meuEstado(null, null, !meu?.ready); if (!r.ok) onAviso(r.aviso); }
  async function sairDoGrupo() {
    if (souHost && membros.some((x) => x.user_id && x.user_id !== eu) && !window.confirm("Sair da sala? Você volta para uma sala solo.")) return;
    await sairDaSala();
    await online.recarregar();
    setBotHeroes([]); setAlvo(null);
    onAviso("Você saiu da sala. Sala solo limpa.");
  }
  const timesNoModo = mode === "duelo" || mode === "arena2v2" || mode === "dominacao";
  const ocupantes: Ocupante[] = sala
    ? jogadores.map((x): Ocupante => ({ key: x.id, uid: x.user_id ?? undefined, hero: x.user_id === eu ? (meu?.hero ?? hero) : x.hero, nome: x.user_id === eu ? meuNome : nomeM(x), host: x.user_id === sala.host, ready: x.ready, you: x.user_id === eu, bot: !!x.bot_name, team: timesNoModo ? (x.team === "b" ? "b" : "a") : x.team }))
    : [{ key: "eu", hero, nome: meuNome, host: true, ready: false, you: true, bot: false, team: "a" }, ...botHeroes.map((h, i): Ocupante => ({ key: `bot${i}`, hero: h, nome: `Bot ${i + 1}`, host: false, ready: true, you: false, bot: true, team: "a" }))];
  const refazer = async (r: { ok: boolean; aviso?: string }) => { if (!r.ok) onAviso(r.aviso ?? "Não deu certo."); else await online.recarregar(); };
  const salaCtrl: SalaCtrl = {
    sala, modo: mode, dificuldade: difficulty, lider, eu, codigo: sala?.code ?? null, ocupantes, presenca, membros,
    onModo: (id) => void escolherModo(id), onDificuldade: (d) => void mudarDificuldade(d),
    onAddBot: (h, t) => { if (!sala) { setBotHeroes((l) => (l.length >= 3 ? l : [...l, h])); return; } void adicionarBot(h, timesNoModo ? t : null).then(refazer); },
    onConvidar: () => setTab("social"),
    onConvidarAmigo: (id) => { void (async () => { if (!sala && !(await criar())) return; const r = await convidarComChecagem(sala, membros, id); onAviso(r.ok ? "Convite enviado." : r.aviso); })(); },
    onHeroi: (o, h) => { if (!sala) { const i = Number(o.key.replace("bot", "")); setBotHeroes((l) => l.map((x, k) => (k === i ? h : x))); return; } void configurarMembro(o.key, h, null).then(refazer); },
    onTime: (key, t) => { if (sala) void configurarMembro(key, null, t).then(refazer); }, nomeDe: nomeM,
    onRemover: (o) => { if (!sala) { setBotHeroes((l) => l.filter((_, k) => k !== Number(o.key.replace("bot", "")))); return; } void removerMembro(o.key).then(refazer); },
    onPromover: (o) => { void promoverLider(o.key).then((r) => { onAviso(r.ok ? "Liderança passada." : r.aviso); void online.recarregar(); }); },
    onMeuTime: (t) => { void meuEstado(null, t, null).then(refazer); },
    onSair: () => { void sairDoGrupo(); setTab("jogar"); }, onVoltar: () => setTab("jogar"), onAviso,
  };
  async function iniciar() { const r = await iniciarSala(); onAviso(r.ok ? "Partida online sincronizada chega na próxima etapa." : r.aviso); }

  // entradas, saídas, troca de time/modo e "todos prontos" ficam só no chat da sala (SalaChat); não viram pílula no topo da tela

  // quem não é o líder segue o modo e a dificuldade que o líder escolheu (antes o cartão do convidado ficava no modo antigo)
  useEffect(() => {
    if (!sala || souHost) return;
    if (sala.mode !== mode) onMode(sala.mode);
    if (sala.difficulty !== difficulty) onDifficulty(sala.difficulty);
  }, [sala, souHost, mode, difficulty, onMode, onDifficulty]);

  // ESC abre as Opções, a menos que outro painel esteja aberto (esse usa o ESC para fechar a si mesmo; com as Opções abertas, quem fecha é o próprio modal)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !opcoes && !drawer && !alvo && !perfilAberto) setOpcoes(true); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [opcoes, drawer, alvo, perfilAberto]);
  useEffect(() => {
    if (!drawer) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [drawer]);

  // roda de gestos (B segurado; soltar usa): só com o palco à vista
  const [roda, setRoda] = useState<number | null>(null);
  const [emoteReq, setEmoteReq] = useState<{ i: number; n: number } | null>(null);
  const palcoCoberto = opcoes || drawer || tab === "modos" || tab === "social" || tab === "sala";
  const rodaRef = useRef<number | null>(null);
  useEffect(() => { rodaRef.current = roda; }, [roda]);
  const usarGesto = useCallback((i: number) => { setRoda(null); if (EMOTES[i]) setEmoteReq({ i, n: Date.now() }); }, []);
  useEffect(() => {
    const campo = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable);
    const kd = (e: KeyboardEvent) => {
      if (campo(e.target)) return;
      if (e.code === "KeyB" && !e.repeat && !palcoCoberto) { setRoda((r) => (r === null ? -1 : r)); e.preventDefault(); return; }
      if (rodaRef.current === null) return;
      if (e.code === "Escape") { setRoda(null); e.preventDefault(); return; }
      const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
      if (m) { usarGesto(Number(m[1]) - 1); e.preventDefault(); }
    };
    const ku = (e: KeyboardEvent) => { if (e.code === "KeyB" && rodaRef.current !== null) { const i = rodaRef.current; if (i >= 0) usarGesto(i); else setRoda(null); } };
    const sai = () => setRoda(null);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); window.addEventListener("blur", sai);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", sai); };
  }, [palcoCoberto, usarGesto]);

  const info = (() => {
    if (ab === "P") return { nome: h.passiva.nome, tag: "Passiva", texto: h.passiva.texto, nums: "" };
    if (ab === "LMB") return { nome: h.basico.nome, tag: "Ataque básico", texto: h.basico.texto, nums: `${h.basico.dano} de dano` };
    const a = h.habilidades.find((x) => x.key === ab)!;
    return { nome: a.nome, tag: a.recarga ? `${AB_LABEL[ab]} · recarga ${a.recarga} s` : `${AB_LABEL[ab]} · Ultimate`, texto: a.texto, nums: a.numeros };
  })();

  return (
    <div className="ar-lobby" data-tab={tab} data-detalhe={tab === "herois" && detalhe ? "1" : "0"} style={{ ["--cor" as string]: h.cor }}>
      <Lobby3D emoteReq={emoteReq} onGesto={online.enviarGesto} gesto={online.gesto} perfil={tab === "herois" && detalhe} coberto={opcoes || drawer || tab === "modos" || tab === "social" || tab === "sala"} heroId={hero} modo={mode} titulo={tab === "herois" ? undefined : ""} squad={tab === "jogar" ? squad : null} onSlot={aoClicarVaga} onPerfil={aoClicarSlot} onReady={onReady} onFps={setFps} />
      <div className="ar-vignette" aria-hidden="true" />
      {roda !== null && <RodaGestos livre sel={roda} onSel={setRoda} onUsar={usarGesto} onFechar={() => setRoda(null)} />}

      <header className="ar-top">
        <ExitLink />
        <nav className="ar-tabs" aria-label="Menu da arena">
          <button type="button" aria-current={tab === "jogar" ? "page" : undefined} onClick={() => setTab("jogar")}>Jogar</button>
          <button type="button" aria-current={tab === "herois" ? "page" : undefined} onClick={() => { setTab("herois"); setDetalhe(false); }}>Heróis</button>
          <button type="button" aria-current={tab === "modos" ? "page" : undefined} onClick={() => setTab("modos")}>Modos</button>
          <button type="button" className="ar-soc-open" aria-current={tab === "social" ? "page" : undefined} onClick={() => setTab("social")}>Social</button>
        </nav>
        <span className="ar-fps" aria-label="Quadros por segundo">{fps && mostrarFps ? `${fps} FPS` : ""}</span>
        <BotaoOpcoes aberto={opcoes} onToggle={() => setOpcoes((v) => !v)} />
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
              <dl className="ar-lore-vis">
                <div><dt>Função</dt><dd>{h.funcao}</dd></div>
                <div><dt>Estilo</dt><dd>{LORE[hero].estilo}</dd></div>
                <div><dt>Dificuldade</dt><dd>{LORE[hero].dificuldade}</dd></div>
                <div><dt>Combina com</dt><dd>{LORE[hero].combina}</dd></div>
                <div><dt>Sofre contra</dt><dd>{LORE[hero].sofre}</dd></div>
              </dl>
              <div className="ar-lore-fa">
                <div data-k="forte"><b>Pontos fortes</b><ul>{LORE[hero].fortes.map((x) => <li key={x}>{x}</li>)}</ul></div>
                <div data-k="fraco"><b>Pontos fracos</b><ul>{LORE[hero].fracos.map((x) => <li key={x}>{x}</li>)}</ul></div>
              </div>
              <div className="ar-prof-text"><b>Como enfrentar</b><p>{h.contraJogo.vantagem}. {h.contraJogo.desvantagem}.</p></div>
              <ul className="ar-prof-rules">{h.contraJogo.regras.map((r) => <li key={r}>{r}</li>)}</ul>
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
            <div className="ar-prof-body ar-lore">
              <p className="ar-lore-id">{LORE[hero].identidade}</p>
              <div className="ar-prof-text"><b>História</b>{LORE[hero].historia.map((t) => <p key={t}>{t}</p>)}</div>
              <div className="ar-prof-text"><b>Curiosidade</b><p>{LORE[hero].curiosidade}</p></div>
            </div>
          )}
        </div>
        <button type="button" className="ar-prof-back" onClick={() => setDetalhe(false)}>Voltar</button>
      </section>
      )}

      {tab === "modos" && (
        <ModosTela mode={mode} onVoltar={() => setTab("jogar")}
          bloqueio={(id) => (!lider ? "Só o líder da sala troca o modo." : id === "treino" && sala ? (membros.length > 1 ? "Tem gente na sua sala: o Treino livre é solo." : "Saia da sala para treinar sozinho.") : null)}
          onUsar={(id) => { void escolherModo(id); setTab("jogar"); }} />
      )}

      {tab === "social" && (
        <SocialTela logado={logado} eu={eu} sala={sala} membros={membros} hero={hero} souHost={souHost} presenca={presenca} convites={online.convites} quem={quem}
          criar={criar} onAviso={onAviso} onVoltar={() => setTab("jogar")} recarregarSala={online.recarregar} />
      )}

      {tab === "sala" && <SalaTela {...salaCtrl} />}

      <section className="ar-action">
        <div className="ar-mode-now" style={{ ["--mc" as string]: MODE_THEME[m.id].cor, ["--mc2" as string]: MODE_THEME[m.id].cor2 }}>
          <button type="button" className="ar-mode-card" disabled={!!sala && !souHost} onClick={() => setDrawer(true)} aria-label={`Modo ${m.nome}, dificuldade ${d.nome}. Trocar modo`}>
            <span className="ar-mode-ico"><ModeIcon id={m.id} /></span>
            <span className="ar-mode-txt"><small>Modo · {d.nome}</small><b>{m.nome}</b><em>{MODE_THEME[m.id].frase}</em></span>
            <span className="ar-mode-swap" aria-hidden="true">Trocar</span>
          </button>
          <ul className="ar-mode-tip" role="tooltip" aria-label={`Regras: ${m.nome}`}>
            <li className="ar-tip-head">{m.resumo}</li>
            {(MODE_RULES[m.id] ?? []).map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
        <button type="button" className="ar-manage" onClick={() => setTab("sala")}>Gerenciar sala / times</button>
        {temBots && (
          <div className="ar-diff-row" role="radiogroup" aria-label="Dificuldade dos bots" data-lock={!!sala && !souHost ? "1" : undefined}>
            <small>Bots</small>
            {DIFFICULTIES.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={difficulty === x.id} data-d={x.id} title={x.resumo} disabled={!!sala && !souHost} onClick={() => void mudarDificuldade(x.id)}>{x.nome}</button>
            ))}
          </div>
        )}
        {sala ? (
          <>
            <button type="button" className="ar-play" data-ready={meu?.ready ? "1" : "0"} onClick={alternarPronto} disabled={!meu || meu.team === "spec"}><span>{meu?.ready ? "Pronto ✓" : "Pronto"}</span></button>
            {souHost && <button type="button" className="ar-start" onClick={iniciar} disabled={faltam > 0}>{faltam > 0 ? `Aguardando ${faltam} ${faltam === 1 ? "jogador" : "jogadores"}` : "Iniciar partida"}</button>}
          </>
        ) : (
          <button type="button" className="ar-play" onClick={() => onPlay(botHeroes)}><span>Jogar</span></button>
        )}
        <p className="ar-touch-note">No celular, jogue com o aparelho deitado: joystick à esquerda, arraste à direita para mirar.</p>
      </section>

      {alvo && (
        <SlotManager alvo={alvo.a} difficulty={difficulty} onDifficulty={(x) => void mudarDificuldade(x)} podeTime={!!sala && (sala.mode === "duelo" || sala.mode === "arena2v2" || sala.mode === "dominacao")}
          temPerfil={alvo.a.tipo !== "vazio" && !!alvo.a.s.username} padrao={aliados[0]} acoes={acoes} onClose={() => setAlvo(null)} />
      )}
      {opcoes && (
        <Opcoes onClose={() => setOpcoes(false)} audio={painelAudio.audio} onAudio={painelAudio.onAudio} onPreview={painelAudio.onPreview} onResetAudio={painelAudio.onReset}
          onFps={setMostrarFps} username={meuPerfil?.username ?? null}
          atalhos={[
            ...(meuPerfil?.username ? [{ nome: "Meu perfil", onClick: () => setPerfilAberto({ ...euSlot, hero }) }] : []),
            { nome: "Amigos e convites", onClick: () => { setOpcoes(false); setTab("social"); } },
          ]} />
      )}
      {/* "Sair da sala" é do grupo: canto inferior esquerdo, longe do botão de jogar (direita) e do "< Sair da arena" do topo (que deixa o jogo) */}
      {sala && membros.length > 1 && (
        <button type="button" className="ar-leave ar-leave-sala" onClick={() => void sairDoGrupo()}>Sair da sala</button>
      )}
      {perfilAberto?.hero && perfilAberto.username && <PerfilPopup username={perfilAberto.username} nome={perfilAberto.nome} hero={perfilAberto.hero} onClose={() => setPerfilAberto(null)} />}
      {sala && <SalaChat msgs={online.msgs} quem={quem} eu={eu} mutados={online.mutados} onMutar={online.mutar} onEnviar={online.enviarChat} />}

      {drawer && (
        <div className="ar-drawer-bg" onClick={() => setDrawer(false)}>
          <div className="ar-drawer" role="dialog" aria-modal="true" aria-label="Escolher modo e dificuldade" onClick={(e) => e.stopPropagation()}>
            <header><h2>Modo de jogo</h2><button type="button" onClick={() => setDrawer(false)} aria-label="Fechar">Fechar</button></header>
            <div className="ar-modes" role="radiogroup" aria-label="Modo de jogo">
              {MODES.map((x) => {
                const t = MODE_THEME[x.id];
                return (
                  <button key={x.id} type="button" role="radio" aria-checked={mode === x.id} onClick={() => void escolherModo(x.id)} style={{ ["--mc" as string]: t.cor, ["--mc2" as string]: t.cor2 }} title={x.resumo}>
                    <span className="ar-mc-ico"><ModeIcon id={x.id} /></span>
                    <span className="ar-mc-tag">{x.jogadores}</span>
                    <b>{x.nome}</b>
                    <em>{t.frase}</em>
                    <small>{t.mapa}</small>
                  </button>
                );
              })}
            </div>
            <button type="button" className="ar-drawer-ok" onClick={() => setDrawer(false)}>Confirmar</button>
          </div>
        </div>
      )}
    </div>
  );
}
