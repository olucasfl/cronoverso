"use client";

import { useEffect } from "react";
import { supabase, type DadosDaConta } from "@/lib/conta";
import { enviarPrefs, gravarPrefs, temPrefsPendentes, usePrefs } from "@/lib/preferencias";
import { enviarVistos, gravarVistos, lerVistos, temPendencia } from "@/lib/progresso";

/** Mantém o "já vi" igual ao da conta. O progresso mora nos metadados do usuário: não há tabela. */
export function Sincronia() {
  const { semAnimacao } = usePrefs();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-calma", semAnimacao);
  }, [semAnimacao]);

  useEffect(() => {
    if (!supabase) return;
    const auth = supabase.auth;
    let espera: ReturnType<typeof setTimeout>;
    const marcou = () => {
      clearTimeout(espera);
      espera = setTimeout(() => enviarVistos(), 1000);
    };
    const voltou = () => {
      marcou();
      if (temPrefsPendentes()) enviarPrefs();
    };
    // Ao abrir: se há mudança que ainda não subiu, ela sobe; senão vale o que está na conta.
    const abrir = async () => {
      const { data } = await auth.getSession();
      if (!data.session) return;
      const { data: atual } = await auth.getUser();
      const meta = atual.user?.user_metadata as DadosDaConta | undefined;
      if (temPrefsPendentes()) await enviarPrefs();
      else if (meta) gravarPrefs(meta.prefs);
      if (temPendencia()) return enviarVistos();
      const remotos = meta?.vistos;
      if (remotos) gravarVistos(remotos);
      else if (lerVistos().length) enviarVistos();
    };
    abrir();
    // Saiu (aqui ou em outra aba): a próxima pessoa começa protegida.
    const assinatura = auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_OUT") gravarPrefs();
    }).data.subscription;
    window.addEventListener("cronoverso:marcou", marcou);
    window.addEventListener("online", voltou);
    return () => {
      clearTimeout(espera);
      assinatura.unsubscribe();
      window.removeEventListener("cronoverso:marcou", marcou);
      window.removeEventListener("online", voltou);
    };
  }, []);
  return null;
}
