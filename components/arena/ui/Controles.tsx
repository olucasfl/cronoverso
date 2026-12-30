"use client";
import { createContext, createElement, useContext, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import "./telas.css";

/** Quem escuta o foco/mouse das linhas (o painel de descrição das Opções). */
export const FocoCtx = createContext<(chave: string | null) => void>(() => {});

/** Seção com título: agrupa linhas. */
export function Secao({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return <section className="ux-sc">{titulo && <h3>{titulo}</h3>}<div className="ux-sc-in">{children}</div></section>;
}

/** Uma linha de ajuste: ícone e nome à esquerda, controle à direita. Todas as opções do jogo usam esta. */
export function Linha({ Icone, titulo, valor, dica, children, coluna = false }: { Icone: LucideIcon; titulo: string; valor?: string; dica?: string; children: ReactNode; coluna?: boolean }) {
  const foco = useContext(FocoCtx);
  return (
    <div className="ux-ln" data-col={coluna ? "1" : "0"} onMouseEnter={() => dica && foco(dica)} onFocusCapture={() => dica && foco(dica)}>
      <span className="ux-ln-ic" aria-hidden="true">{createElement(Icone, { size: 20 })}</span>
      <span className="ux-ln-t">{titulo}{valor && <b>{valor}</b>}</span>
      <div className="ux-ln-c">{children}</div>
    </div>
  );
}

/** Chave liga/desliga. Só `transform` e `opacity` animam. */
export function Chave({ ligado, onChange, rotulo }: { ligado: boolean; onChange(v: boolean): void; rotulo: string }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} className="ux-sw" onClick={() => onChange(!ligado)}>
      <span className="ux-sw-on" aria-hidden="true" /><span className="ux-sw-knob" aria-hidden="true" />
      <span className="ux-sw-txt">{ligado ? "Sim" : "Não"}</span>
    </button>
  );
}

/** Barra deslizante com o trecho preenchido. */
export function Barra({ valor, min, max, passo = 1, onChange, onSoltar, rotulo, bloqueada = false }: { valor: number; min: number; max: number; passo?: number; onChange(v: number): void; onSoltar?(): void; rotulo: string; bloqueada?: boolean }) {
  const p = max === min ? 0 : ((valor - min) / (max - min)) * 100;
  return (
    <input type="range" className="ux-rg" min={min} max={max} step={passo} value={valor} aria-label={rotulo} disabled={bloqueada} style={{ ["--p" as string]: `${p}%` }}
      onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onSoltar} onKeyUp={(e) => { if (e.key.startsWith("Arrow")) onSoltar?.(); }} />
  );
}

/** Seletor de uma opção entre poucas (substitui os `< >` e rádios soltos). */
export function Segmentos<T extends string | number>({ valor, opcoes, onChange, rotulo }: { valor: T; opcoes: { id: T; nome: string; titulo?: string }[]; onChange(v: T): void; rotulo: string }) {
  return (
    <div className="ux-sg" role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o) => <button key={String(o.id)} type="button" role="radio" aria-checked={valor === o.id} title={o.titulo} onClick={() => onChange(o.id)}>{o.nome}</button>)}
    </div>
  );
}

/** Botão de ação dentro das Opções. */
export function Acao({ Icone, children, onClick }: { Icone?: LucideIcon; children: ReactNode; onClick(): void }) {
  return <button type="button" className="ux-ac" onClick={onClick}>{Icone && createElement(Icone, { size: 16, "aria-hidden": true })}{children}</button>;
}
