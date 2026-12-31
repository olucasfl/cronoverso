"use client";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "./telas.css";

export interface EscItem { id: string; rotulo: string; Icone: LucideIcon; onClick(): void; ativo?: boolean; tom?: "main" | "warn" }

/** Menu de pausa: coluna vertical à esquerda e, ao lado, o painel da opção aberta. O jogo continua visível à direita. */
export function EscShell({ eyebrow, titulo, sub, itens, painel, rodape, rotulo }: { eyebrow: string; titulo: string; sub?: string; itens: EscItem[]; painel?: ReactNode; rodape?: ReactNode; rotulo: string }) {
  return (
    <div className="ux-esc" role="dialog" aria-modal="true" aria-label={rotulo}>
      <nav className="ux-esc-rail" aria-label="Menu">
        <header><small>{eyebrow}</small><h2>{titulo}</h2>{sub && <p>{sub}</p>}</header>
        <ul>
          {itens.map(({ id, rotulo: r, Icone, onClick, ativo, tom }, i) => (
            <li key={id}>
              <button type="button" data-tom={tom} aria-pressed={ativo === undefined ? undefined : ativo} autoFocus={i === 0} onClick={onClick}>
                <Icone size={20} aria-hidden="true" /><span>{r}</span>
              </button>
            </li>
          ))}
        </ul>
        {rodape}
      </nav>
      {painel && <aside className="ux-esc-panel">{painel}</aside>}
    </div>
  );
}
