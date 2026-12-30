"use client";

import { supabase } from "@/lib/conta";
import { normalizar } from "./username";
import type { FichaPublica, PessoaBusca, Relacao, Vinculo } from "./types";

const social = () => supabase!.schema("social");
const arena = () => supabase!.schema("arena");

export async function fichaPublica(username: string): Promise<FichaPublica | null> {
  if (!supabase) return null;
  const { data, error } = await social().rpc("public_profile", { p_username: normalizar(username) });
  return error ? null : ((data as FichaPublica | null) ?? null);
}

export async function buscarPessoas(q: string): Promise<PessoaBusca[]> {
  if (!supabase || normalizar(q).length < 2) return [];
  const { data, error } = await social().rpc("search_profiles", { p_q: q });
  return error ? [] : ((data as PessoaBusca[]) ?? []);
}

export type ResultadoPedido = "sent" | "accepted" | "already" | "blocked" | "not_found" | "erro";
export async function pedirAmizade(username: string): Promise<ResultadoPedido> {
  if (!supabase) return "erro";
  const { data, error } = await social().rpc("send_friend_request", { p_username: normalizar(username) });
  if (error) return /user_not_found/.test(error.message) ? "not_found" : "erro";
  return data as ResultadoPedido;
}

export async function responderPedido(de: string, aceitar: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await social().rpc("respond_friend_request", { p_requester: de, p_accept: aceitar });
  return !error;
}

export async function removerAmigo(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await social().rpc("remove_friend", { p_other: id });
  return !error;
}

export async function bloquear(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await social().rpc("block_user", { p_other: id });
  return !error;
}

export async function denunciar(id: string, motivo: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await social().rpc("report_user", { p_other: id, p_reason: motivo });
  return !error;
}

export async function meusVinculos(): Promise<Vinculo[]> {
  if (!supabase) return [];
  const { data, error } = await social().rpc("my_friends");
  return error ? [] : ((data as Vinculo[]) ?? []);
}

/** Como `meusVinculos`, mas `null` quando a leitura falhou: a tela mostra "não consegui carregar" em vez de uma lista vazia mentirosa. */
export async function carregarVinculos(): Promise<Vinculo[] | null> {
  if (!supabase) return null;
  const { data, error } = await social().rpc("my_friends");
  return error ? null : ((data as Vinculo[]) ?? []);
}

/** Resultado de uma partida da Arena para o perfil público. Sem conta ou sem rede: ignora em silêncio. */
export async function registrarPartida(r: { venceu: boolean; abates: number; mortes: number; onda: number }): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  await arena().rpc("record_match", { p_won: r.venceu, p_kills: r.abates, p_deaths: r.mortes, p_wave: r.onda });
}

export type { Relacao };
