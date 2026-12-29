"use client";

import { useState } from "react";
import type { GameModeId, HeroId } from "@/lib/arena/core/types";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { meuEstado } from "@/lib/arena/online/salas";
import type { Membro, TimeSala } from "@/lib/arena/online/tipos";

const TIMES: Partial<Record<GameModeId, { id: TimeSala; nome: string }[]>> = {
  duelo: [{ id: "a", nome: "Time Azul" }, { id: "b", nome: "Time Vermelho" }],
  arena2v2: [{ id: "a", nome: "Time Azul" }, { id: "b", nome: "Time Vermelho" }],
  dominacao: [{ id: "a", nome: "Time Azul" }, { id: "b", nome: "Time Vermelho" }],
};

/** Menu Esc da partida online: trocar herói (vale no próximo renascimento/round), time e espectador. A partida não pausa. */
export function OnlineMenu({ eu, mode, membros }: { eu: string | null; mode: GameModeId; membros: Membro[] }) {
  const meu = membros.find((m) => m.user_id === eu);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (!meu) return null;
  const espectador = meu.team === "spec";
  const times = TIMES[mode] ?? [];
  const entrar: TimeSala = mode === "caos" ? "ffa" : mode === "horda" ? "coop" : "a";

  const aplicar = async (hero: HeroId | null, team: TimeSala | null, ok: string) => {
    setBusy(true); setMsg("");
    const r = await meuEstado(hero, team, null);
    setBusy(false);
    setMsg(r.ok ? ok : r.aviso);
  };
  // quem quer entrar como jogador tenta o time com vaga: azul, depois vermelho
  const virarJogador = async () => {
    setBusy(true); setMsg("");
    for (const t of mode === "caos" || mode === "horda" ? [entrar] : (["a", "b"] as TimeSala[])) {
      const r = await meuEstado(null, t, null);
      if (r.ok) { setBusy(false); setMsg("Você entra como jogador no próximo round."); return; }
      if (t === (mode === "caos" || mode === "horda" ? entrar : "b")) { setBusy(false); setMsg(r.aviso); return; }
    }
  };

  return (
    <div className="ar-onl" data-busy={busy ? "1" : "0"}>
      {!espectador && (
        <fieldset>
          <legend>Trocar de herói <small>(vale no próximo renascimento)</small></legend>
          <div className="ar-onl-row">
            {HERO_ORDER.map((id) => (
              <button key={id} type="button" disabled={busy} aria-pressed={meu.hero === id} onClick={() => void aplicar(id, null, `${HEROES[id].nome} no próximo renascimento.`)}>{HEROES[id].nome}</button>
            ))}
          </div>
        </fieldset>
      )}
      {!espectador && times.length > 0 && (
        <fieldset>
          <legend>Trocar de time <small>(precisa de vaga; 15 s entre trocas)</small></legend>
          <div className="ar-onl-row">
            {times.map((t) => <button key={t.id} type="button" disabled={busy || meu.team === t.id} aria-pressed={meu.team === t.id} data-team={t.id} onClick={() => void aplicar(null, t.id, `Você troca para o ${t.nome} no próximo round.`)}>{t.nome}</button>)}
          </div>
        </fieldset>
      )}
      <button type="button" className="ar-onl-spec" disabled={busy} onClick={() => (espectador ? void virarJogador() : void aplicar(null, "spec", "Você vira espectador."))}>
        {espectador ? "Sair do espectador e jogar" : "Ir para espectador"}
      </button>
      {msg && <p className="ar-onl-msg" role="status">{msg}</p>}
    </div>
  );
}
