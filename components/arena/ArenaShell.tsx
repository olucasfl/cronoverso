"use client";

import { useCallback, useEffect, useState } from "react";
import type { Difficulty, GameModeId, HeroId, ScreenState } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";
import { preloadAll } from "@/lib/arena/render/AssetPipeline";
import { loadPrefs, savePrefs, type ArenaPrefs } from "@/lib/arena/storage";
import "./arena.css";
import { Lobby } from "./Lobby";
import { LoadingScreen } from "./LoadingScreen";

/** Gerencia a tela atual: LOADING → LOBBY → (HERO_SELECT) → IN_MATCH → PAUSED → MATCH_SUMMARY. */
export default function ArenaShell() {
  const [screen, setScreen] = useState<ScreenState>("LOADING");
  const [prefs, setPrefs] = useState<ArenaPrefs>(() => loadPrefs());
  const [load, setLoad] = useState({ fraction: 0, label: "Carregando armaduras..." });
  const [assets, setAssets] = useState(false);
  const [aviso, setAviso] = useState("");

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
  const ready = useCallback(() => setScreen((s) => (s === "LOADING" ? "LOBBY" : s)), []);

  return (
    <main className="ar-root">
      {assets && (
        <Lobby
          hero={prefs.hero} mode={prefs.mode} difficulty={prefs.difficulty}
          onHero={(id: HeroId) => update({ hero: id })}
          onMode={(id: GameModeId) => update({ mode: id })}
          onDifficulty={(d: Difficulty) => update({ difficulty: d })}
          onPlay={() => setAviso("A partida entra nos próximos marcos. Por enquanto este é o lobby.")}
          onReady={ready}
        />
      )}
      {screen === "LOADING" && <LoadingScreen fraction={load.fraction} label={load.label} hero={hero} />}
      <p className="ar-toast" role="status" aria-live="polite" data-on={aviso ? "1" : "0"} onTransitionEnd={() => undefined}>{aviso}</p>
      {aviso && <button type="button" className="ar-toast-x" onClick={() => setAviso("")}>Fechar aviso</button>}
    </main>
  );
}
