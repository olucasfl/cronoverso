"use client";

import { criarHoverGuard } from "@/lib/arena/audio/hoverGuard";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Difficulty, GameModeId, HeroId, ScreenState } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";
import { preloadAll } from "@/lib/arena/render/AssetPipeline";
import { loadPrefs, savePrefs, type ArenaPrefs } from "@/lib/arena/storage";
import "./arena.css";
import dynamic from "next/dynamic";
import type { MatchConfig } from "@/lib/arena/core/match";
import { Lobby } from "./Lobby";
import { useSessao } from "@/lib/conta";
import { useSala, usePresenca } from "@/lib/arena/online/useSala";
import { encerrarPartida, entrarPorCodigo, removerMembro, rodadaValendo, sairDaSala } from "@/lib/arena/online/salas";
import { partidaDaSala } from "@/lib/arena/online/partida";
import { LoadingScreen } from "./LoadingScreen";
import { ToastStack } from "./ui/Announcer";
import { registrar, tipoDoAviso, tomDoAviso } from "@/lib/arena/atividadeLog";
import "./ui/ux.css";
import { soundEngine } from "@/lib/arena/audio/SoundEngine";

const Game = dynamic(() => import("./Game"), { ssr: false });

/** Gerencia a tela atual: LOADING → LOBBY → (HERO_SELECT) → IN_MATCH → PAUSED → MATCH_SUMMARY. */
export default function ArenaShell() {
  const [screen, setScreen] = useState<ScreenState>("LOADING");
  const [prefs, setPrefs] = useState<ArenaPrefs>(() => loadPrefs());
  const [load, setLoad] = useState({ fraction: 0, label: "Carregando armaduras..." });
  const [assets, setAssets] = useState(false);
  // avisos de sala: pílulas que somem sozinhas em 2,5 s (nunca pedem clique)
  const [avisos, setAvisos] = useState<{ id: number; text: string; tone: "good" | "bad" | "info" }[]>([]);
  const avisoSeq = useRef(0);
  const setAviso = useCallback((text: string) => {
    if (!text) return;
    const id = ++avisoSeq.current;
    registrar(text, tipoDoAviso(text));
    // um aviso por vez: o novo troca o anterior (antes até três ficavam empilhados e se mexiam juntos)
    setAvisos([{ id, text, tone: tomDoAviso(text) }]);
    window.setTimeout(() => setAvisos((l) => l.filter((x) => x.id !== id)), 2600);
  }, []);
  const [match, setMatch] = useState<MatchConfig | null>(null);
  const [round, setRound] = useState(0);
  // transição escura de 250 ms entre Lobby, partida e resumo (sem corte seco); com "reduzir movimento" troca na hora
  const [fade, setFade] = useState(false);
  const emTransicao = useRef(false);
  const transicao = useCallback((fn: () => void) => {
    if (emTransicao.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { fn(); return; }
    emTransicao.current = true; setFade(true);
    window.setTimeout(() => { fn(); window.setTimeout(() => { setFade(false); emTransicao.current = false; }, 80); }, 250);
  }, []);
  const sessao = useSessao();
  const online = useSala();
  const presenca = usePresenca(match || (online.sala?.status === "playing") ? "partida" : online.sala ? "sala" : "lobby", online.eu, { modo: match?.mode ?? online.sala?.mode, heroi: match?.hero });
  const entrou = useRef(false);
  // partida online: monta sozinha quando a sala entra em "playing" (Host e Convidados); sair não remonta até a sala voltar ao lobby
  const [saiuDaSala, setSaiuDaSala] = useState<string | null>(null);
  const [comCorpo, setComCorpo] = useState(false);
  const [onlineKey, setOnlineKey] = useState(0);
  const sala = online.sala;
  const partida = sala && online.eu && sala.status === "playing" && saiuDaSala !== sala.id ? partidaDaSala(sala, online.membros, online.quem, online.eu) : null;
  // quem entrou na partida como jogador já nasce com corpo; quem era espectador só vira jogador quando o Host cria o corpo dele
  const [entrouComo, setEntrouComo] = useState<"host" | "guest" | "spectator" | null>(null);
  if (partida && !entrouComo) setEntrouComo(partida.role);
  if (!partida && entrouComo) setEntrouComo(null);
  const papel = partida ? (partida.role === "host" ? "host" : partida.role === "spectator" ? "spectator" : entrouComo === "guest" || comCorpo ? "guest" : "spectator") : null;
  // estados que voltam ao padrão quando a sala muda de fase (ajuste durante o render, sem efeito)
  if (sala?.status === "lobby" && saiuDaSala) setSaiuDaSala(null);
  if (comCorpo && !partida) setComCorpo(false);
  const cfgOnline = useMemo<MatchConfig | null>(() => (partida && sala && papel ? {
    mode: sala.mode, hero: partida.hero, difficulty: sala.difficulty,
    hostId: partida.hostId, online: partida.slots, names: partida.names, replica: papel !== "host", local: papel === "guest" ? partida.myId : undefined,
    seed: [...sala.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) || 11,
  } : null), [partida?.roomId, papel, sala?.mode, sala?.difficulty]); // eslint-disable-line react-hooks/exhaustive-deps
  // O herói NÃO entra nas dependências: ele só vale na montagem. Trocar de herói no meio da partida muda o membro da sala, e uma config nova
  // desmontaria o Game inteiro (relógio zerado, corpos refeitos, reconexão). A troca chega por `roster` e vale no próximo renascimento.
  const rosterSlots = partida?.slots;
  const clientsKey = partida?.clients.join(",") ?? "";
  const bootClients = useMemo(() => (clientsKey ? clientsKey.split(",") : []), [clientsKey]);
  const saindo = useCallback(() => {
    if (!sala) return;
    if (partida?.role === "host") void encerrarPartida();
    transicao(() => { setSaiuDaSala(sala.id); setScreen("LOBBY"); });
  }, [sala, partida?.role, transicao]);

  // Sair da partida: deixa a sala de verdade (o banco passa o comando e, se era o líder, encerra a partida para os outros)
  const saiuPorMim = useRef(false);
  const sairDaPartida = useCallback(async () => {
    if (!sala) return;
    saiuPorMim.current = true;
    const id = sala.id;
    const r = await sairDaSala();
    if (!r.ok) { saiuPorMim.current = false; setAviso(r.aviso); return; }
    await online.recarregar();
    transicao(() => { setSaiuDaSala(id); setScreen("LOBBY"); });
  }, [sala, online, transicao, setAviso]);
  const expulsar = useCallback(async (m: { id: string }, nome: string) => {
    const r = await removerMembro(m.id);
    if (r.ok) { setAviso(`${nome} foi removido da sala.`); void online.recarregar(); } else setAviso(r.aviso);
  }, [online, setAviso]);

  // avisos de quem está de fora do que aconteceu: removido pelo líder, ou partida encerrada por ele
  const salaAntes = useRef<typeof sala>(null);
  useEffect(() => {
    const antes = salaAntes.current; salaAntes.current = sala;
    if (antes && !sala) {
      if (!saiuPorMim.current) setAviso("O líder removeu você da sala.");
      saiuPorMim.current = false;
    } else if (antes?.status === "playing" && sala?.status === "lobby" && sala.host !== online.eu && saiuDaSala !== sala.id) {
      setAviso("A partida foi encerrada. Voltando para o lobby.");
    }
  }, [sala, online.eu, saiuDaSala, setAviso]);


  // link de convite: /arena?sala=ABC123 entra direto na sala
  useEffect(() => {
    if (entrou.current || !online.eu || online.sala) return;
    const code = new URLSearchParams(window.location.search).get("sala");
    if (!code) return;
    entrou.current = true;
    void entrarPorCodigo(code, prefs.hero).then((r) => { setAviso(r.ok ? "Você entrou na sala." : r.aviso); window.history.replaceState(null, "", "/arena"); if (r.ok) void online.recarregar(); });
  }, [online, prefs.hero, setAviso]);

  useEffect(() => {
    let vivo = true;
    preloadAll((p) => { if (vivo) setLoad(p); })
      .then(() => { if (vivo) { setAssets(true); setLoad({ fraction: 1, label: "Preparando arena..." }); } })
      .catch(() => { if (vivo) setLoad({ fraction: 0, label: "Não foi possível carregar os modelos. Recarregue a página." }); });
    return () => { vivo = false; };
  }, []);

  const heroiEm = useRef(-1e9);
  const update = useCallback((patch: Partial<ArenaPrefs>) => {
    setPrefs((p) => { const n = { ...p, ...patch }; savePrefs(n); return n; });
  }, []);

  // Música: só no lobby/seleção de heróis (laço). Ao entrar na partida desce em 1,5 s e fica em silêncio; a tela final traz o fanfare
  const emPartida = !!partida || screen === "IN_MATCH";
  useEffect(() => {
    if (!assets || screen === "LOADING") return;
    soundEngine().playMusic(emPartida ? null : "music/lobby", 1.5);
  }, [assets, screen, emPartida]);

  // Sair da Arena (voltar à Trilha, trocar de página): o motor de som é do app inteiro e sobrevive à troca de tela, então a música e os laços param aqui
  useEffect(() => () => { const e = soundEngine(); e.playMusic(null, 0.6); e.stopAllLoops(); }, []);

  // sons de interface em qualquer tela (lobby, menus, pausa): passar o mouse e clicar em botões; escolher herói tem som próprio
  useEffect(() => {
    const alvo = (e: Event) => (e.target as HTMLElement | null)?.closest?.("button, [role=tab], [role=radio], a[href], input[type=checkbox]") as HTMLElement | null;
    // um som por entrada no botão (ver hoverGuard.ts): o `relatedTarget` distingue "saiu do botão" de "mudou de filho"
    const guard = criarHoverGuard<Node>((p, n) => p.contains(n), () => performance.now());
    const over = (e: Event) => {
      const b = alvo(e); if (!b || (b as HTMLButtonElement).disabled) return;
      const pe = e as PointerEvent;
      if (guard.over(b, pe.relatedTarget as Node | null, pe.pointerType)) soundEngine().play("ui/hover", { own: true });
    };
    const out = (e: Event) => { const b = alvo(e); if (b) guard.out(b, (e as PointerEvent).relatedTarget as Node | null); };
    const click = (e: Event) => { const b = alvo(e); if (!b || (b as HTMLButtonElement).disabled) return; window.setTimeout(() => { if (performance.now() - heroiEm.current > 80) soundEngine().play("ui/click", { own: true }); }, 0); };
    document.addEventListener("pointerover", over); document.addEventListener("pointerout", out); document.addEventListener("click", click);
    return () => { document.removeEventListener("pointerover", over); document.removeEventListener("pointerout", out); document.removeEventListener("click", click); };
  }, []);

  const hero = HEROES[prefs.hero];
  const play = useCallback((allies?: HeroId[]) => {
    transicao(() => {
      setMatch({ mode: prefs.mode, hero: prefs.hero, difficulty: prefs.difficulty, allies });
      setRound((r) => r + 1);
      setScreen("IN_MATCH");
    });
  }, [prefs, transicao]);
  const leave = useCallback(() => { transicao(() => { setMatch(null); setScreen("LOBBY"); }); }, [transicao]);
  const ready = useCallback(() => setScreen((s) => (s === "LOADING" ? "LOBBY" : s)), []);

  return (
    <main className="ar-root">
      {assets && cfgOnline && partida && papel && (
        <Game key={`${sala!.id}-${papel}-${onlineKey}`} cfg={cfgOnline} onExit={saindo} onRematch={saindo} roster={rosterSlots}
          net={{ role: papel, myId: partida.myId, roomId: partida.roomId, clients: bootClients }}
          onRound={partida.role === "host" ? (live) => void rodadaValendo(live) : undefined}
          onBody={partida.role === "spectator" ? () => { setComCorpo(true); setOnlineKey((k) => k + 1); } : undefined}
          room={{ eu: online.eu, sala: sala!, membros: online.membros, quem: online.quem, mutados: online.mutados, mutar: online.mutar, souHost: partida.role === "host", presenca, onEncerrar: saindo, onSair: () => void sairDaPartida(), onExpulsar: (m, nome) => void expulsar(m, nome), onAviso: setAviso }} />
      )}
      {assets && !partida && screen === "IN_MATCH" && match && <Game key={round} cfg={match} onExit={leave} onRematch={() => transicao(() => { setMatch({ ...match }); setRound((r) => r + 1); })} />}
      {assets && !partida && screen !== "IN_MATCH" && (
        <Lobby
          hero={prefs.hero} mode={prefs.mode} difficulty={prefs.difficulty}
          onHero={(id: HeroId) => { heroiEm.current = performance.now(); soundEngine().play("ui/hero_select", { own: true }); update({ hero: id }); }}
          onMode={(id: GameModeId) => update({ mode: id })}
          onDifficulty={(d: Difficulty) => update({ difficulty: d })}
          onPlay={play}
          onReady={ready}
          online={online} presenca={presenca} logado={!!sessao || (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && !!(window as unknown as { __arenaTestUser?: string }).__arenaTestUser)} onAviso={setAviso}
        />
      )}
      {screen === "LOADING" && !(partida && assets) && <LoadingScreen fraction={load.fraction} label={load.label} hero={hero} />}
      <div className="ar-fade" data-on={fade ? "1" : "0"} aria-hidden="true" />
      <ToastStack className="ux-toasts-room" items={avisos} />
    </main>
  );
}
