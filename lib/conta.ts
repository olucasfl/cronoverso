"use client";

import { createClient, type Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// O painel novo chama a chave pública de "publishable"; o antigo, de "anon".
const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** null enquanto o projeto Supabase não estiver configurado: o app segue funcionando sem conta. */
export const supabase = url && chave ? createClient(url, chave) : null;

export type DadosDaConta = { nome?: string; avatar?: string; vistos?: string[]; prefs?: unknown };

/** undefined = carregando; null = sem sessão. */
export function useSessao() {
  const [sessao, setSessao] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    const assinatura = supabase?.auth.onAuthStateChange((_, s) => setSessao(s)).data.subscription;
    return () => assinatura?.unsubscribe();
  }, []);
  return sessao;
}
