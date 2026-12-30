"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, useSessao } from "@/lib/conta";
import { convitesPendentes, quemSao, responderConvite } from "@/lib/arena/online/salas";
import type { Convite, Quem } from "@/lib/arena/online/tipos";
import { loadPrefs } from "@/lib/arena/storage";
import { somAviso } from "@/lib/avisos";
import { carregarPrefs } from "@/lib/arena/prefs";
import { meusVinculos } from "@/lib/social/friends";

/** Convite de sala em qualquer página do Cronoverso: aparece na hora, com som, e leva direto para o lobby da sala. */
export function ConviteToast() {
  const sessao = useSessao();
  const router = useRouter();
  const [convite, setConvite] = useState<Convite | null>(null);
  const [de, setDe] = useState<Quem | null>(null);
  const [erro, setErro] = useState("");
  const vistos = useRef<Set<string>>(new Set());
  const uid = sessao?.user.id;

  const mostrar = useCallback(async (c: Convite) => {
    if (vistos.current.has(c.id)) return;
    vistos.current.add(c.id);
    // Opções > Conta: "Permitir convites: Amigos" esconde o aviso de quem não é amigo (o convite continua pendente, só não aparece)
    if (carregarPrefs().convites === "amigos") {
      const v = await meusVinculos();
      if (!v.some((x) => x.id === c.from_user && x.relation === "friend")) return;
    }
    const q = await quemSao([c.from_user]);
    setDe(q[c.from_user] ?? null); setConvite(c); setErro(""); somAviso("convite");
  }, []);

  useEffect(() => {
    if (!supabase || !uid) return;
    let vivo = true;
    void convitesPendentes().then((l) => { if (vivo && l[0]) void mostrar(l[0]); });
    const ch = supabase.channel(`convites-${uid}`)
      .on("postgres_changes", { event: "INSERT", schema: "arena", table: "room_invites", filter: `to_user=eq.${uid}` }, (p) => void mostrar(p.new as Convite))
      .subscribe();
    return () => { vivo = false; void supabase!.removeChannel(ch); };
  }, [uid, mostrar]);

  if (!convite) return null;
  const nome = de?.username ? `@${de.username}` : "Um amigo";

  async function entrar() {
    const r = await responderConvite(convite!.id, true, loadPrefs().hero);
    if (!r.ok) { setErro(r.aviso); return; }
    setConvite(null); router.push("/arena");
  }
  async function recusar() { await responderConvite(convite!.id, false, loadPrefs().hero); setConvite(null); }

  return (
    <div className="convite-toast" role="alert" aria-live="assertive">
      <p><b>{nome}</b> convidou você para uma sala da Arena.</p>
      {erro && <small>{erro}</small>}
      <div>
        <button type="button" className="convite-sim" onClick={entrar}>Entrar na Sala</button>
        <button type="button" className="convite-nao" onClick={recusar}>Agora não</button>
      </div>
    </div>
  );
}
