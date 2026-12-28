"use client";

import { useState } from "react";
import { usePrefs } from "@/lib/preferencias";
import { usarPoder } from "./Poderes";

/** Esconde um spoiler até a pessoa pedir. O conteúdo não vai para a tela antes disso. */
export function Revelar({ liberado, aviso, children }: { liberado: boolean; aviso: string; children: React.ReactNode }) {
  const [pedido, setPedido] = useState(false);
  const { protecao } = usePrefs(); // quem desligou a proteção, na conta, vê tudo aberto
  if (liberado || pedido || !protecao) return <div className="revelado">{children}</div>;
  return (
    <button
      type="button"
      className="trancado"
      onClick={(e) => {
        usarPoder("magia", e.clientX, e.clientY);
        setPedido(true);
      }}
    >
      <span>{aviso}</span>
      <b>Revelar mesmo assim</b>
    </button>
  );
}
