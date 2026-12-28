"use client";

import { useEffect, useId, useRef } from "react";

/** Janela modal nativa: prende o foco, fecha com Esc e devolve o foco a quem abriu. */
export function Dialogo({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  const caixa = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = caixa.current!;
    const antes = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>("[data-foco]")?.focus();
    return () => {
      d.close();
      antes?.focus();
    };
  }, []);
  return (
    <dialog ref={caixa} className="gaveta" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); fechar(); }} onClick={(e) => e.target === caixa.current && fechar()}>
      <div>
        <button type="button" className="fechar" onClick={fechar}>Fechar ✕</button>
        <h2 id={id}>{titulo}</h2>
        {children}
      </div>
    </dialog>
  );
}
