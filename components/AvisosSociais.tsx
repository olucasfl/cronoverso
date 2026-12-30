"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSessao } from "@/lib/conta";
import { somAviso } from "@/lib/avisos";
import { meusVinculos, responderPedido } from "@/lib/social/friends";
import type { Vinculo } from "@/lib/social/types";

/** Pedido de amizade em qualquer página: confere de tempos em tempos (e ao voltar para a aba), toca um som e mostra Aceitar/Recusar. */
export function AvisosSociais() {
  const sessao = useSessao();
  const uid = sessao?.user.id;
  const [fila, setFila] = useState<Vinculo[]>([]);
  const [msg, setMsg] = useState("");
  const vistos = useRef<Set<string>>(new Set());
  const primeira = useRef(true);

  const conferir = useCallback(async () => {
    const pedidos = (await meusVinculos()).filter((v) => v.relation === "incoming");
    const novos = pedidos.filter((p) => !vistos.current.has(p.id));
    novos.forEach((p) => vistos.current.add(p.id));
    setFila((f) => [...f.filter((x) => pedidos.some((p) => p.id === x.id)), ...novos.filter((n) => !f.some((x) => x.id === n.id))]);
    if (novos.length) somAviso("pedido");
    primeira.current = false;
  }, []);

  useEffect(() => {
    if (!uid) return;
    const primeiraVez = setTimeout(() => void conferir(), 1500);
    const iv = setInterval(() => void conferir(), 20000);
    const foco = () => { if (document.visibilityState === "visible") void conferir(); };
    document.addEventListener("visibilitychange", foco);
    return () => { clearTimeout(primeiraVez); clearInterval(iv); document.removeEventListener("visibilitychange", foco); };
  }, [uid, conferir]);

  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(""), 3200); return () => clearTimeout(t); }, [msg]);

  const p = fila[0];
  if (!p && !msg) return null;
  const nome = p ? (p.username ? `@${p.username}` : p.display_name || "Alguém") : "";

  async function responder(aceitar: boolean) {
    if (!p) return;
    const ok = await responderPedido(p.id, aceitar);
    setFila((f) => f.filter((x) => x.id !== p.id));
    if (ok) { somAviso(aceitar ? "ok" : "enviado"); setMsg(aceitar ? `Agora você e ${nome} são amigos.` : "Pedido recusado."); }
    else { somAviso("erro"); setMsg("Não deu para responder agora. Tente de novo."); }
  }

  return (
    <div className="aviso-toast" role="status" aria-live="polite">
      {p ? (
        <>
          <p><b>{nome}</b> quer ser seu amigo.{fila.length > 1 ? ` (+${fila.length - 1} pedidos)` : ""}</p>
          <div>
            <button type="button" className="convite-sim" onClick={() => void responder(true)}>Aceitar</button>
            <button type="button" className="convite-nao" onClick={() => void responder(false)}>Recusar</button>
          </div>
        </>
      ) : <p>{msg}</p>}
      {p && msg && <small>{msg}</small>}
    </div>
  );
}
