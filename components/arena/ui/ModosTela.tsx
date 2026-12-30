"use client";
import { useState } from "react";
import { ArrowLeft, Check, Lock, MapPin, Users } from "lucide-react";
import { MODES, MODE_RULES } from "@/lib/arena/core/modes";
import { layoutFor, DEFAULT_MAP } from "@/lib/arena/core/maps";
import type { GameModeId } from "@/lib/arena/core/types";
import { MODO_INFO } from "@/lib/arena/modosInfo";
import { MODE_THEME, ModeIcon } from "../ModeTheme";
import { MapIso } from "./MapIso";
import "./telas.css";

/** Aba "Modos": tela cheia com todos os modos. Clicar em um mostra o mapa em perspectiva e tudo sobre como ele funciona. */
export function ModosTela({ mode, onUsar, bloqueio, onVoltar }: { mode: GameModeId; onUsar(id: GameModeId): void; /** Motivo pelo qual não dá para trocar agora (só o líder troca; Treino não entra em sala). */ bloqueio(id: GameModeId): string | null; onVoltar(): void }) {
  const [sel, setSel] = useState<GameModeId>(mode);
  const info = MODO_INFO[sel], t = MODE_THEME[sel], m = MODES.find((x) => x.id === sel)!;
  const map = layoutFor(sel, DEFAULT_MAP[sel]);
  const motivo = bloqueio(sel);
  const ativo = sel === mode;
  return (
    <section className="ux-modos" aria-label="Modos de jogo" style={{ ["--mc" as string]: t.cor, ["--mc2" as string]: t.cor2 }}>
      <header className="ux-modos-head"><h1 className="ux-big">Modos</h1><p>Escolha um modo para ver o mapa e como ele funciona.</p></header>
      <ul className="ux-modos-list" role="tablist" aria-label="Modos" aria-orientation="vertical">
        {MODES.map((x) => {
          const th = MODE_THEME[x.id];
          return (
            <li key={x.id}>
              <button type="button" role="tab" aria-selected={sel === x.id} data-atual={x.id === mode ? "1" : "0"} onClick={() => setSel(x.id)} style={{ ["--mc" as string]: th.cor }}>
                <span className="ux-ml-ico"><ModeIcon id={x.id} /></span>
                <span className="ux-ml-txt"><b>{x.nome}</b><small>{x.jogadores} · {th.mapa}</small></span>
                {x.id === mode && <Check size={16} strokeWidth={3} aria-label="Modo atual" />}
              </button>
            </li>
          );
        })}
      </ul>
      <article className="ux-modos-det" role="tabpanel" key={sel}>
        <div className="ux-modos-mapa">
          <MapIso mode={sel} accent={t.cor} className="ux-modos-cv" />
          <ul className="ux-legenda" aria-label="Legenda do mapa">
            <li><i style={{ background: "#00d2ff" }} />Sua base</li>
            {sel !== "caos" && sel !== "horda" && <li><i style={{ background: "#ff4655" }} />Rivais</li>}
            {sel === "dominacao" && <li><i style={{ background: "#f5b041" }} />Zona</li>}
            <li><i style={{ background: "#6dff9a" }} />Cura e Ultimate</li>
          </ul>
          <p className="ux-mapa-nome"><MapPin size={14} aria-hidden="true" /> {map.nome}</p>
        </div>
        <div className="ux-modos-info">
          <p className="ux-modos-tag"><Users size={14} aria-hidden="true" /> {m.jogadores}</p>
          <h2 className="ux-big">{m.nome}</h2>
          <p className="ux-modos-obj">{info.objetivo}</p>
          <ul className="ux-chaves">{info.chaves.map((c) => <li key={c.rotulo}><small>{c.rotulo}</small><b>{c.valor}</b></li>)}</ul>
          <h3>Como funciona</h3>
          <ol className="ux-passos">{info.passos.map((p) => <li key={p}>{p}</li>)}</ol>
          <h3>Dicas</h3>
          <ul className="ux-dicas">{info.dicas.map((d) => <li key={d}>{d}</li>)}</ul>
          <details className="ux-regras"><summary>Regras resumidas</summary><ul>{(MODE_RULES[sel] ?? []).map((r) => <li key={r}>{r}</li>)}</ul></details>
        </div>
      </article>
      <footer className="ux-modos-foot">
        <button type="button" className="ux-btn-ghost" onClick={onVoltar}><ArrowLeft size={16} aria-hidden="true" /> Voltar</button>
        {motivo && <p className="ux-modos-motivo"><Lock size={14} aria-hidden="true" /> {motivo}</p>}
        <button type="button" className="ux-btn-main" disabled={!!motivo || ativo} onClick={() => onUsar(sel)}>{ativo ? "Modo atual" : "Usar este modo"}</button>
      </footer>
    </section>
  );
}
