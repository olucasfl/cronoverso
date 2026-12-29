"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { entrarPorCodigo } from "@/lib/arena/online/salas";
import { LoadingScreen } from "./LoadingScreen";

const Game = dynamic(() => import("./Game"), { ssr: false });

/** Gerencia a tela atual: LOADING → LOBBY → (HERO_SELECT) → IN_MATCH → PAUSED → MATCH_SUMMARY. */
export default function ArenaShell() {
  const [screen, setScreen] = useState<ScreenState>("LOADING");
  const [prefs, setPrefs] = useState<ArenaPrefs>(() => loadPrefs());
  const [load, setLoad] = useState({ fraction: 0, label: "Carregando armaduras..." });
  const [assets, setAssets] = useState(false);
  const [aviso, setAviso] = useState("");
  const [match, setMatch] = useState<MatchConfig | null>(null);
  const [round, setRound] = useState(0);
  const sessao = useSessao();
  const online = useSala();
  const presenca = usePresenca(match ? "partida" : online.sala ? "sala" : "lobby", online.eu);
  const entrou = useRef(false);

  // link de convite: /arena?sala=ABC123 entra direto na sala
  useEffect(() => {
    if (entrou.current || !online.eu || online.sala) return;
    const code = new URLSearchParams(window.location.search).get("sala");
    if (!code) return;
    entrou.current = true;
    void entrarPorCodigo(code, prefs.hero).then((r) => { setAviso(r.ok ? "Você entrou na sala." : r.aviso); window.history.replaceState(null, "", "/arena"); if (r.ok) void online.recarregar(); });
  }, [online, prefs.hero]);

  useEffect(() => {
    let vivo = true;
    preloadAll((p) => { if (vivo) setLoad(p); })
      .then(() => { if (vivo) { setAssets(true); setLoad({ fraction: 1, label: "Preparando arena..." }); } })
      .catch(() => { if (vivo) setLoad({ fraction: 0, label: "Não foi possível carregar os modelos. Recarregue a página." }); });
    return () => { vivo = false; };
  }, []);

  const update = useCallback((patch: Partial<ArenaPrefs>) => {
    setPrefs((p) => { const n = { ...p, ...patch }; savePrefs(n); return n; });
  }, []);

  const hero = HEROES[prefs.hero];
  const play = useCallback(() => {
    // a partida precisa de teclado e mouse (ou controle): no celular só o lobby e a seleção funcionam
    const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 1000;
    const pad = typeof navigator !== "undefined" && navigator.getGamepads && [...navigator.getGamepads()].some((g) => g?.connected);
    if (coarse && !pad) { setAviso("A partida precisa de teclado e mouse, ou de um controle. No celular você pode explorar os heróis e os modos."); return; }
    setAviso("");
    setMatch({ mode: prefs.mode, hero: prefs.hero, difficulty: prefs.difficulty });
    setRound((r) => r + 1);
    setScreen("IN_MATCH");
  }, [prefs]);
  const leave = useCallback(() => { setMatch(null); setScreen("LOBBY"); }, []);
  const ready = useCallback(() => setScreen((s) => (s === "LOADING" ? "LOBBY" : s)), []);

  return (
    <main className="ar-root">
      {assets && screen === "IN_MATCH" && match && <Game key={round} cfg={match} onExit={leave} onRematch={() => { setMatch({ ...match }); setRound((r) => r + 1); }} />}
      {assets && screen !== "IN_MATCH" && (
        <Lobby
          hero={prefs.hero} mode={prefs.mode} difficulty={prefs.difficulty}
          onHero={(id: HeroId) => update({ hero: id })}
          onMode={(id: GameModeId) => update({ mode: id })}
          onDifficulty={(d: Difficulty) => update({ difficulty: d })}
          onPlay={play}
          onReady={ready}
          online={online} presenca={presenca} logado={!!sessao} onAviso={setAviso}
        />
      )}
      {screen === "LOADING" && <LoadingScreen fraction={load.fraction} label={load.label} hero={hero} />}
      <p className="ar-toast" role="status" aria-live="polite" data-on={aviso ? "1" : "0"} onTransitionEnd={() => undefined}>{aviso}</p>
      {aviso && <button type="button" className="ar-toast-x" onClick={() => setAviso("")}>Fechar aviso</button>}
    </main>
  );
}
