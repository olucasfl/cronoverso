"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, useSessao } from "@/lib/conta";
import { convitesPendentes, quemSao, responderConvite } from "@/lib/arena/online/salas";
import type { Convite, Quem } from "@/lib/arena/online/tipos";
import { loadPrefs } from "@/lib/arena/storage";

/** Som curto de convite (dois toques), sem arquivo de áudio. */
function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new Ctx();
    [660, 880].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      const t = ac.currentTime + i * 0.13;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.start(t); o.stop(t + 0.3);
    });
    setTimeout(() => void ac.close(), 800);
  } catch { /* sem áudio: segue sem som */ }
}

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
    const q = await quemSao([c.from_user]);
    setDe(q[c.from_user] ?? null); setConvite(c); setErro(""); chime();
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
