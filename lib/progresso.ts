"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// Por enquanto o progresso fica neste navegador. A conta com sincronização vem depois.
const CHAVE = "cronoverso:vistos";
const EVENTO = "cronoverso:mudou";

const ler = () => {
  try {
    return localStorage.getItem(CHAVE) ?? "[]";
  } catch {
    return "[]";
  }
};

const assinar = (avisar: () => void) => {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
};

const lista = (bruto: string): string[] => {
  try {
    const valor = JSON.parse(bruto);
    return Array.isArray(valor) ? valor : [];
  } catch {
    return [];
  }
};

export function useVistos() {
  const bruto = useSyncExternalStore(assinar, ler, () => "[]");
  const vistos = useMemo(() => new Set(lista(bruto)), [bruto]);
  const alternar = useCallback((id: string) => {
    const novo = new Set(lista(ler()));
    if (!novo.delete(id)) novo.add(id);
    localStorage.setItem(CHAVE, JSON.stringify([...novo]));
    window.dispatchEvent(new Event(EVENTO));
  }, []);
  return { vistos, alternar };
}

const semAssinatura = () => () => {};

/** Data local (AAAA-MM-DD). Vazia no servidor, para a página não congelar o dia do build. */
export const useHoje = () =>
  useSyncExternalStore(semAssinatura, () => new Date().toLocaleDateString("sv-SE"), () => "");
