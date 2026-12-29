"use client";

import { useEffect, useState } from "react";
import { fichaPublica } from "@/lib/social/friends";
import { resumoArena } from "@/lib/social/ficha";
import type { FichaPublica } from "@/lib/social/types";
import { HEROES } from "@/lib/arena/heroes";
import type { HeroId } from "@/lib/arena/core/types";
import { HeroPhoto } from "./HeroPhoto";

/** Perfil de quem está na sala, aberto ao clicar no personagem: só os números da Arena de Heróis. */
export function PerfilPopup({ username, nome, hero, onClose }: { username: string; nome: string; hero: HeroId; onClose(): void }) {
  const [ficha, setFicha] = useState<FichaPublica | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    void fichaPublica(username).then((f) => { if (vivo) setFicha(f); });
    return () => { vivo = false; };
  }, [username]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const a = ficha?.arena_visible ? ficha.arena : null;
  const r = a ? resumoArena(a) : null;
  const itens: [string, string | number][] = a && r
    ? [["Partidas", a.matches], ["Vitórias", a.wins], ["Taxa de vitória", `${r.taxa}%`], ["Abates", a.kills], ["Mortes", a.deaths], ["Abates por morte", r.kd], ["Maior onda na Horda", a.best_wave]]
    : [];
  return (
    <div className="ar-pp-bg" onClick={onClose}>
      <div className="ar-pp" role="dialog" aria-modal="true" aria-label={`Perfil de ${nome}`} onClick={(e) => e.stopPropagation()} style={{ ["--cor" as string]: HEROES[hero].cor }}>
        <button type="button" className="ar-pp-x" onClick={onClose} aria-label="Fechar">×</button>
        <header>
          <i className="ar-pp-foto"><HeroPhoto hero={hero} /></i>
          <div><small>{HEROES[hero].nome}</small><h2>{ficha?.display_name || nome}</h2><span>@{username}</span></div>
        </header>
        <h3>Arena de Heróis</h3>
        {ficha === undefined && <p className="ar-pp-msg">Carregando…</p>}
        {ficha === null && <p className="ar-pp-msg">Não foi possível carregar este perfil.</p>}
        {ficha && !a && <p className="ar-pp-msg">As estatísticas da Arena deste jogador são privadas.</p>}
        {a && <dl className="ar-pp-stats">{itens.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      </div>
    </div>
  );
}
