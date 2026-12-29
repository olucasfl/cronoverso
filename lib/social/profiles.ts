"use client";

import { supabase } from "@/lib/conta";
import { lerErroDoBanco, MENSAGEM, normalizar, validar } from "./username";
import type { Perfil, PerfilEditavel } from "./types";

const social = () => supabase!.schema("social");

/** Perfil de quem está logado. null = sem conta, sem Supabase, ou perfil ainda não criado. */
export async function meuPerfil(): Promise<Perfil | null> {
  if (!supabase) return null;
  const { data: sessao } = await supabase.auth.getSession();
  const id = sessao.session?.user.id;
  if (!id) return null;
  const { data, error } = await social().from("profiles").select("*").eq("id", id).maybeSingle();
  if (error) return null;
  return data as Perfil | null;
}

export async function perfilPorUsername(username: string): Promise<Perfil | null> {
  if (!supabase) return null;
  const { data } = await social().from("profiles").select("*").eq("username", normalizar(username)).maybeSingle();
  return (data as Perfil | null) ?? null;
}

export async function usernameDisponivel(bruto: string): Promise<boolean> {
  if (!supabase || validar(bruto)) return false;
  const { data, error } = await social().rpc("username_available", { p_username: normalizar(bruto) });
  return !error && data === true;
}

export type ResultadoUsername = { ok: true; username: string } | { ok: false; aviso: string; ate?: Date };

export async function escolherUsername(bruto: string): Promise<ResultadoUsername> {
  const falha = validar(bruto);
  if (falha) return { ok: false, aviso: MENSAGEM[falha] };
  if (!supabase) return { ok: false, aviso: MENSAGEM.rede };
  const { data, error } = await social().rpc("set_username", { p_username: normalizar(bruto) });
  if (!error) return { ok: true, username: String(data) };
  const e = lerErroDoBanco(error.message);
  if (e.tipo === "ocupado") return { ok: false, aviso: MENSAGEM.ocupado };
  if (e.tipo === "reservado") return { ok: false, aviso: MENSAGEM.reservado };
  if (e.tipo === "invalido") return { ok: false, aviso: MENSAGEM.caracteres };
  if (e.tipo === "troca") return { ok: false, aviso: MENSAGEM.troca, ate: e.ate };
  return { ok: false, aviso: MENSAGEM.rede };
}

export async function salvarPerfil(campos: Partial<PerfilEditavel>): Promise<boolean> {
  if (!supabase) return false;
  const { data: sessao } = await supabase.auth.getSession();
  const id = sessao.session?.user.id;
  if (!id) return false;
  const { error } = await social().from("profiles").update(campos).eq("id", id);
  return !error;
}
