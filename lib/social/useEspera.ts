"use client";

import { useCallback, useEffect, useState } from "react";
import { faltaMs, limpar, marcar, type Registro } from "./cooldown";

/** Os registros vivem fora dos componentes: trocar de aba ou de tela não zera a espera de um convite que acabou de sair. */
const registros = new Map<string, Registro>();
const registroDe = (tipo: string) => { let r = registros.get(tipo); if (!r) registros.set(tipo, (r = new Map())); return r; };

/** Espera entre envios para a mesma pessoa. O relógio só gira enquanto existe alguma espera ativa. */
export function useEspera(tipo: string, janela: number) {
  const reg = registroDe(tipo);
  const [agora, setAgora] = useState(() => Date.now());
  const [ativa, setAtiva] = useState(() => reg.size > 0);
  useEffect(() => {
    if (!ativa) return;
    const t = setInterval(() => {
      const n = Date.now(); limpar(reg, n, janela); setAgora(n);
      if (reg.size === 0) setAtiva(false);
    }, 500);
    return () => clearInterval(t);
  }, [ativa, reg, janela]);
  /** Milissegundos que faltam para esta pessoa poder receber de novo (0 = livre). */
  const falta = useCallback((id: string) => faltaMs(reg, id, agora, janela), [reg, agora, janela]);
  const iniciar = useCallback((id: string) => { const n = Date.now(); marcar(reg, id, n); setAgora(n); setAtiva(true); }, [reg]);
  return { falta, iniciar };
}
