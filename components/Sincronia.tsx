"use client";

import { useEffect } from "react";
import { supabase, type DadosDaConta } from "@/lib/conta";
import { enviarVistos, gravarVistos, lerVistos, temPendencia } from "@/lib/progresso";

/** Mantém o "já vi" igual ao da conta. O progresso mora nos metadados do usuário: não há tabela. */
export function Sincronia() {
  useEffect(() => {
    if (!supabase) return;
    const auth = supabase.auth;
    let espera: ReturnType<typeof setTimeout>;
    const marcou = () => {
      clearTimeout(espera);
      espera = setTimeout(() => enviarVistos(), 1000);
    };
    // Ao abrir: se há marca que ainda não subiu, ela sobe; senão vale o que está na conta.
    const abrir = async () => {
      const { data } = await auth.getSession();
      if (!data.session) return;
      if (temPendencia()) return enviarVistos();
      const { data: atual } = await auth.getUser();
      const remotos = (atual.user?.user_metadata as DadosDaConta | undefined)?.vistos;
      if (remotos && !temPendencia()) gravarVistos(remotos);
      else if (!remotos && lerVistos().length) enviarVistos();
    };
    abrir();
    window.addEventListener("cronoverso:marcou", marcou);
    window.addEventListener("online", marcou);
    return () => {
      clearTimeout(espera);
      window.removeEventListener("cronoverso:marcou", marcou);
      window.removeEventListener("online", marcou);
    };
  }, []);
  return null;
}
