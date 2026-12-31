"use client";
import { useEffect, useState } from "react";
import { DEFAULT_BINDINGS, codeLabel, isDefault, rebind, type Action, type Bindings } from "@/lib/arena/core/keybinds";
import { HEROES } from "@/lib/arena/heroes";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";

interface Row { action: Action; title: string; sub?: string }

/** Tela de controles do menu de pausa: clique numa tecla e aperte a nova (teclado ou botão do mouse). */
export function ControlsPanel({ hero, binds, onChange, onBack }: { hero: HeroId; binds: Bindings; onChange(b: Bindings): void; onBack(): void }) {
  const [listen, setListen] = useState<Action | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const H = HEROES[hero];
  const ab = (k: AbilityKey) => H.habilidades.find((a) => a.key === k)?.nome;
  const title = (a: Action) => ROWS(H.basico.nome, ab, !!H.alcanceCorpo).flatMap((g) => g.rows).find((r) => r.action === a)?.title ?? a;

  useEffect(() => {
    if (!listen) return;
    const apply = (code: string) => {
      const r = rebind(binds, listen, code);
      if (r.rejected) setNote({ text: `${codeLabel(code)} é reservada (pausa e atalhos do Treino). Escolha outra.`, bad: true });
      else {
        onChange(r.bindings);
        setNote({ text: r.swapped ? `${codeLabel(code)} já era de “${title(r.swapped)}”: as duas ações trocaram de tecla.` : `${title(listen)}: ${codeLabel(code)}` });
      }
      setListen(null);
    };
    const kd = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code === "Escape") { setListen(null); setNote({ text: "Cancelado." }); return; }
      if (["MetaLeft", "MetaRight", "ContextMenu"].includes(e.code)) return;
      apply(e.code);
    };
    const md = (e: MouseEvent) => { e.preventDefault(); e.stopImmediatePropagation(); apply(`Mouse${e.button}`); };
    const cm = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", kd, true); window.addEventListener("mousedown", md, true); window.addEventListener("contextmenu", cm, true);
    return () => { window.removeEventListener("keydown", kd, true); window.removeEventListener("mousedown", md, true); window.removeEventListener("contextmenu", cm, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listen, binds]);

  return (
    <div className="ar-ctl" role="group" aria-label="Controles">
      <p className="ar-eyebrow">Controles · {H.nome}</p>
      <p className="ar-ctl-help">Clique numa tecla e aperte a nova. Dá para usar teclado e botões do mouse. Se a tecla já tiver dono, as duas ações trocam de lugar.</p>
      <div className="ar-ctl-scroll">
        {ROWS(H.basico.nome, ab, !!H.alcanceCorpo).map((g) => (
          <section key={g.group}>
            <h3>{g.group}</h3>
            {g.rows.map((r) => (
              <div className="ar-ctl-row" key={r.action} data-listen={listen === r.action ? "1" : "0"}>
                <span><b>{r.title}</b>{r.sub && <small>{r.sub}</small>}</span>
                <button type="button" className="ar-keycap" aria-label={`${r.title}: ${codeLabel(binds[r.action])}. Clique para trocar`}
                  data-changed={binds[r.action] !== DEFAULT_BINDINGS[r.action] ? "1" : "0"}
                  onClick={() => { setListen(listen === r.action ? null : r.action); setNote(null); }}>
                  {listen === r.action ? "Aperte uma tecla…" : codeLabel(binds[r.action])}
                </button>
              </div>
            ))}
          </section>
        ))}
        <section>
          <h3>Fixos</h3>
          <div className="ar-ctl-row"><span><b>Mirar</b></span><i className="ar-keycap ar-keycap-fixed">Mouse</i></div>
          <div className="ar-ctl-row"><span><b>Pausar</b></span><i className="ar-keycap ar-keycap-fixed">Esc ou P</i></div>
          <div className="ar-ctl-row"><span><b>Treino</b><small>trocar de herói · encher a Ultimate</small></span><i className="ar-keycap ar-keycap-fixed">H · U</i></div>
        </section>
      </div>
      <p className="ar-ctl-note" role="status" data-bad={note?.bad ? "1" : "0"}>{note?.text ?? "\u00a0"}</p>
      <div className="ar-ctl-actions">
        <button type="button" className="ar-btn" disabled={isDefault(binds)} onClick={() => { onChange({ ...DEFAULT_BINDINGS }); setListen(null); setNote({ text: "Controles restaurados ao padrão." }); }}><span>Restaurar padrão</span></button>
        <button type="button" className="ar-btn ar-btn-main" onClick={onBack}><span>Voltar</span></button>
      </div>
    </div>
  );
}

const ROWS = (basico: string, ab: (k: AbilityKey) => string | undefined, corpo = false): { group: string; rows: Row[] }[] => [
  { group: "Movimento", rows: [
    { action: "forward", title: "Frente" }, { action: "back", title: "Trás" }, { action: "left", title: "Esquerda" }, { action: "right", title: "Direita" },
    { action: "jump", title: "Pular", sub: "toque duplo: acrobacia" },
  ] },
  { group: "Combate", rows: [
    { action: "lmb", title: corpo ? "Bater" : "Ataque básico", sub: basico }, { action: "rmb", title: "Defesa", sub: ab("RMB") },
    ...(corpo ? [] : [{ action: "melee" as const, title: "Golpe rápido", sub: "soco/chute curto; corta o tiro e fecha inimigo colado" }]),
    { action: "Q", title: "Poder Q", sub: ab("Q") }, { action: "E", title: "Poder E", sub: ab("E") },
    { action: "SHIFT", title: "Poder Shift", sub: ab("SHIFT") }, { action: "V", title: "Poder V", sub: ab("V") },
  ] },
  { group: "Ultimate", rows: [{ action: "R", title: "Ultimate", sub: ab("R") }] },
];
