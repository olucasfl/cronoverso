"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

import { supabase } from "./conta";

// O progresso fica neste navegador e, com conta, é copiado para ela.
const CHAVE = "cronoverso:vistos";
const EVENTO = "cronoverso:mudou";
const PENDENTE = "cronoverso:pendente"; // há marca que ainda não subiu para a conta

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

export const lerVistos = () => lista(ler());
export const temPendencia = () => localStorage.getItem(PENDENTE) === "1";

/** Substitui o progresso local (vindo da conta, ou zerado ao sair). */
export function gravarVistos(ids: string[]) {
  localStorage.setItem(CHAVE, JSON.stringify(ids));
  localStorage.removeItem(PENDENTE);
  window.dispatchEvent(new Event(EVENTO));
}

export async function enviarVistos() {
  if (!supabase || !(await supabase.auth.getSession()).data.session) return false;
  const enviado = ler();
  const { error } = await supabase.auth.updateUser({ data: { vistos: lista(enviado) } });
  if (!error && ler() === enviado) localStorage.removeItem(PENDENTE);
  return !error;
}

/** Apaga todas as marcas. Sem conexão, o envio fica pendente. */
export function zerarVistos() {
  localStorage.setItem(CHAVE, "[]");
  localStorage.setItem(PENDENTE, "1");
  window.dispatchEvent(new Event(EVENTO));
  return enviarVistos();
}

export function useVistos() {
  const bruto = useSyncExternalStore(assinar, ler, () => "[]");
  const vistos = useMemo(() => new Set(lista(bruto)), [bruto]);
  const alternar = useCallback(async (id: string) => {
    // A trilha é da conta: sem entrar, o toque leva ao cadastro.
    if (supabase && !(await supabase.auth.getSession()).data.session) {
      // Recarrega de propósito: a página de conta lê o motivo no endereço.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/conta?motivo=trilha");
      return;
    }
    const novo = new Set(lista(ler()));
    if (!novo.delete(id)) novo.add(id);
    localStorage.setItem(CHAVE, JSON.stringify([...novo]));
    localStorage.setItem(PENDENTE, "1");
    window.dispatchEvent(new Event(EVENTO));
    window.dispatchEvent(new Event("cronoverso:marcou"));
  }, []);
  return { vistos, alternar };
}

const semAssinatura = () => () => {};

/** Data local (AAAA-MM-DD). Vazia no servidor, para a página não congelar o dia do build. */
export const useHoje = () =>
  useSyncExternalStore(semAssinatura, () => new Date().toLocaleDateString("sv-SE"), () => "");
