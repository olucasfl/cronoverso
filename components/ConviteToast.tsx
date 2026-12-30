"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MODES } from "@/lib/arena/core/modes";
import { supabase, useSessao } from "@/lib/conta";
import { convitesPendentes, quemSao, responderConvite } from "@/lib/arena/online/salas";
import type { Convite, Quem } from "@/lib/arena/online/tipos";
import { usePresencaDetalhe } from "@/lib/arena/online/useSala";
import { loadPrefs } from "@/lib/arena/storage";
import { somAviso } from "@/lib/avisos";
import { carregarPrefs } from "@/lib/arena/prefs";
import { NOMES_HEROIS, textoDaAtividade } from "@/lib/social/atividade";
import { meusVinculos } from "@/lib/social/friends";

type Item = { c: Convite; de: Quem | null };

/** Convite de sala em qualquer página do Cronoverso: entra animado e com som, mostra o que o amigo está jogando e leva direto ao lobby da sala. */
export function ConviteToast() {
  const sessao = useSessao();
  const router = useRouter();
  const detalhes = usePresencaDetalhe();
  const [fila, setFila] = useState<Item[]>([]);
  const [ocupado, setOcupado] = useState<"sim" | "nao" | null>(null);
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
    setFila((f) => (f.some((i) => i.c.id === c.id) ? f : [...f, { c, de: q[c.from_user] ?? null }]));
    setErro(""); somAviso("convite");
  }, []);

  useEffect(() => {
    if (!supabase || !uid) return;
    let vivo = true;
    void convitesPendentes().then((l) => { if (vivo) l.forEach((c) => void mostrar(c)); });
    const ch = supabase.channel(`convites-${uid}`)
      .on("postgres_changes", { event: "INSERT", schema: "arena", table: "room_invites", filter: `to_user=eq.${uid}` }, (p) => void mostrar(p.new as Convite))
      .subscribe();
    return () => { vivo = false; void supabase!.removeChannel(ch); };
  }, [uid, mostrar]);

  const atual = fila[0];
  if (!atual) return null;
  const { c, de } = atual;
  const nome = de?.username ? `@${de.username}` : de?.display_name || "Um amigo";
  const d = detalhes[c.from_user];
  const fazendo = d ? textoDaAtividade(d, { modo: (m) => MODES.find((x) => x.id === m)?.nome, heroi: (h) => NOMES_HEROIS[h] }) : null;
  const tirar = () => setFila((f) => f.filter((i) => i.c.id !== c.id));

  async function entrar() {
    if (ocupado) return;
    setOcupado("sim"); setErro("");
    const r = await responderConvite(c.id, true, loadPrefs().hero);
    setOcupado(null);
    if (!r.ok) {
      setErro(r.aviso); somAviso("erro");
      // convite vencido ou sala cheia não adianta tentar de novo: some depois de dar tempo de ler
      if (/não vale mais|cheia|não encontrada/i.test(r.aviso)) window.setTimeout(() => { tirar(); setErro(""); }, 3200);
      return;
    }
    tirar(); router.push("/arena");
  }
  async function recusar() {
    if (ocupado) return;
    setOcupado("nao");
    const r = await responderConvite(c.id, false, loadPrefs().hero);
    setOcupado(null);
    if (!r.ok && !/não vale mais/i.test(r.aviso)) { setErro(r.aviso); somAviso("erro"); return; }
    tirar(); setErro("");
  }

  return (
    <div className="convite-toast" role="alert" aria-live="assertive" key={c.id}>
      <div className="ct-quem">
        <span className="ct-av" aria-hidden="true">{nome.replace(/^@/, "").slice(0, 1).toUpperCase()}</span>
        <span className="ct-txt"><p><b>{nome}</b> chamou você para jogar na Arena.</p>{fazendo && <small>{fazendo}</small>}</span>
      </div>
      {fila.length > 1 && <span className="ct-mais">+{fila.length - 1} {fila.length > 2 ? "convites" : "convite"} esperando</span>}
      {erro && <small>{erro}</small>}
      <div className="ct-acoes">
        <button type="button" className="convite-sim" disabled={!!ocupado} aria-busy={ocupado === "sim"} onClick={entrar}>{ocupado === "sim" ? "Entrando…" : "Entrar na sala"}</button>
        <button type="button" className="convite-nao" disabled={!!ocupado} onClick={recusar}>{ocupado === "nao" ? "Recusando…" : "Agora não"}</button>
      </div>
    </div>
  );
}
