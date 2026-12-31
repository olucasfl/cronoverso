"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSessao } from "@/lib/conta";
import { somAviso } from "@/lib/avisos";
import { meusVinculos, responderPedido } from "@/lib/social/friends";
import type { Vinculo } from "@/lib/social/types";

/** Pedido de amizade em qualquer página: confere de tempos em tempos (e ao voltar para a aba), toca um som e mostra Aceitar/Recusar. */
export function AvisosSociais() {
  const sessao = useSessao();
  const uid = sessao?.user.id;
  const aqui = usePathname();
  const [fila, setFila] = useState<Vinculo[]>([]);
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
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
  // na própria aba Social os pedidos já aparecem na lista (aba Pedidos), então o aviso flutuante só repetiria
  if ((!p && !msg) || aqui === "/social") return null;
  const nome = p ? (p.username ? `@${p.username}` : p.display_name || "Alguém") : "";

  async function responder(aceitar: boolean) {
    if (!p || ocupado) return;
    setOcupado(true);
    const ok = await responderPedido(p.id, aceitar);
    setOcupado(false);
    setFila((f) => f.filter((x) => x.id !== p.id));
    if (ok) { somAviso(aceitar ? "ok" : "enviado"); setMsg(aceitar ? `Agora você e ${nome} são amigos.` : "Pedido recusado."); }
    else { somAviso("erro"); setMsg("Não deu para responder agora. Tente de novo."); }
  }

  return (
    <div className="aviso-toast" role="status" aria-live="polite" key={p?.id ?? "msg"}>
      {p ? (
        <>
          <div className="ct-quem">
            <span className="ct-av" aria-hidden="true">{nome.replace(/^@/, "").slice(0, 1).toUpperCase()}</span>
            <span className="ct-txt"><p><b>{nome}</b> quer ser seu amigo.</p><small>Aceite para chamar para jogar na Arena.</small></span>
          </div>
          {fila.length > 1 && <span className="ct-mais">+{fila.length - 1} {fila.length > 2 ? "pedidos" : "pedido"} esperando</span>}
          <div className="ct-acoes">
            <button type="button" className="convite-sim" disabled={ocupado} aria-busy={ocupado} onClick={() => void responder(true)}>{ocupado ? "Aguarde…" : "Aceitar"}</button>
            <button type="button" className="convite-nao" disabled={ocupado} onClick={() => void responder(false)}>Recusar</button>
          </div>
        </>
      ) : <p>{msg}</p>}
      {p && msg && <small>{msg}</small>}
    </div>
  );
}
