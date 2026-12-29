"use client";

import { useEffect, useRef, useState } from "react";
import type { Msg } from "@/lib/arena/online/useSala";
import type { Quem } from "@/lib/arena/online/tipos";

interface Props { msgs: Msg[]; quem: Record<string, Quem>; eu: string | null; mutados: Set<string>; onMutar(id: string): void; onEnviar(t: string): boolean }

/** Botão CHAT no canto inferior direito que abre a caixa de mensagens da sala (Enter envia). */
export function SalaChat({ msgs, quem, eu, mutados, onMutar, onEnviar }: Props) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [lidas, setLidas] = useState(0);
  const [aviso, setAviso] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { if (aberto) { fim.current?.scrollIntoView({ block: "end" }); const t = setTimeout(() => setLidas(msgs.length), 0); return () => clearTimeout(t); } }, [aberto, msgs.length]);
  const novas = aberto ? 0 : Math.max(0, msgs.length - lidas);
  const nome = (id?: string) => (id ? (quem[id]?.username ? `@${quem[id].username}` : "Jogador") : "");

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    if (onEnviar(texto)) { setTexto(""); setAviso(""); } else setAviso("Calma, você está enviando rápido demais.");
  }

  return (
    <div className="ar-chat" data-open={aberto ? "1" : "0"}>
      {aberto && (
        <section className="ar-chat-box" role="log" aria-live="polite" aria-label="Chat da sala">
          <ul>
            {msgs.map((m) => (
              <li key={m.id} data-k={m.tipo} data-me={m.de === eu ? "1" : undefined}>
                {m.tipo === "sistema" ? <em>{m.texto}</em> : (
                  <>
                    <b>{nome(m.de)}</b> <span>{mutados.has(m.de ?? "") ? "(silenciado)" : m.texto}</span>
                    {m.de && m.de !== eu && <button type="button" className="ar-chat-mute" onClick={() => onMutar(m.de!)} aria-label={mutados.has(m.de) ? "Reativar jogador" : "Silenciar jogador"}>{mutados.has(m.de) ? "Reativar" : "Silenciar"}</button>}
                  </>
                )}
              </li>
            ))}
            {msgs.length === 0 && <li data-k="sistema"><em>Nenhuma mensagem ainda.</em></li>}
            <div ref={fim} />
          </ul>
          <form onSubmit={enviar}>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} placeholder="Digite e aperte Enter" aria-label="Mensagem" autoComplete="off" />
          </form>
          <p className="ar-chat-aviso" role="status">{aviso}</p>
        </section>
      )}
      <button type="button" className="ar-chat-btn" onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
        Chat{novas > 0 && <i>{novas}</i>}
      </button>
    </div>
  );
}
