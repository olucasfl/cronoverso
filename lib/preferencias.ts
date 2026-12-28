"use client";

import { useMemo, useSyncExternalStore } from "react";
import { supabase } from "./conta";
import { lerPrefs, liberacao, type Prefs } from "./perfil";
import { useVistos } from "./progresso";

// Como o progresso: ficam neste aparelho e são copiadas para os metadados da conta.
const CHAVE = "cronoverso:prefs";
const PENDENTE = "cronoverso:prefs-pendente";
const EVENTO = "cronoverso:prefs";

const ler = () => {
  try {
    return localStorage.getItem(CHAVE) ?? "{}";
  } catch {
    return "{}";
  }
};

const interpretar = (bruto: string) => {
  try {
    return lerPrefs(JSON.parse(bruto));
  } catch {
    return lerPrefs({});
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

export function usePrefs() {
  const bruto = useSyncExternalStore(assinar, ler, () => "{}");
  return useMemo(() => interpretar(bruto), [bruto]);
}

/** O que pode aparecer para esta pessoa: o que ela viu, ou tudo se desligou a proteção. */
export function useLiberacao() {
  const { vistos } = useVistos();
  const { protecao } = usePrefs();
  return useMemo(() => liberacao(vistos, protecao), [vistos, protecao]);
}

/** Substitui as preferências deste aparelho (vindas da conta, ou zeradas ao sair). */
export function gravarPrefs(valor?: unknown) {
  localStorage.setItem(CHAVE, JSON.stringify(lerPrefs(valor)));
  localStorage.removeItem(PENDENTE);
  window.dispatchEvent(new Event(EVENTO));
}

export const temPrefsPendentes = () => localStorage.getItem(PENDENTE) === "1";

export async function enviarPrefs() {
  if (!supabase || !(await supabase.auth.getSession()).data.session) return false;
  const enviado = ler();
  const { error } = await supabase.auth.updateUser({ data: { prefs: interpretar(enviado) } });
  if (!error && ler() === enviado) localStorage.removeItem(PENDENTE);
  return !error;
}

/** Vale na hora neste aparelho; devolve se já chegou à conta. */
export function mudarPrefs(mudanca: Partial<Prefs>) {
  localStorage.setItem(CHAVE, JSON.stringify({ ...interpretar(ler()), ...mudanca }));
  localStorage.setItem(PENDENTE, "1");
  window.dispatchEvent(new Event(EVENTO));
  return enviarPrefs();
}

/** Pedido do aparelho ou da própria pessoa para não animar. */
export const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || interpretar(ler()).semAnimacao;
