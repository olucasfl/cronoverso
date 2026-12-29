"use client";

import { useEffect, useId, useRef, useState } from "react";
import { supabase, useSessao } from "@/lib/conta";
import { escolherUsername, meuPerfil, usernameDisponivel } from "@/lib/social/profiles";
import { MENSAGEM, normalizar, USERNAME_MAX, validar } from "@/lib/social/username";

type Estado = { tipo: "neutro" } | { tipo: "checando" } | { tipo: "livre" } | { tipo: "erro"; aviso: string };

/** Formulário puro (sem rede): quem usa decide o que acontece ao confirmar. */
export function FormularioUsername({ valor, mudar, estado, enviando, aviso, confirmar, depois }: {
  valor: string; mudar: (v: string) => void; estado: Estado; enviando: boolean; aviso: string;
  confirmar: () => void; depois?: () => void;
}) {
  const id = useId();
  const caixa = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = caixa.current!;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>("input")?.focus();
    return () => d.close();
  }, []);
  const pode = estado.tipo === "livre" && !enviando;
  return (
    <dialog ref={caixa} className="usuario-modal" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); depois?.(); }}>
      <form onSubmit={(e) => { e.preventDefault(); if (pode) confirmar(); }}>
        <p className="sobrelinha">Seu perfil no Cronoverso</p>
        <h2 id={id}>Escolha o seu @</h2>
        <p className="meta">É como os amigos vão te achar e te chamar para jogar. Você pode trocar uma vez a cada 30 dias.</p>
        <label className="usuario-campo">
          <span aria-hidden="true">@</span>
          <input
            value={valor}
            onChange={(e) => mudar(e.target.value)}
            maxLength={USERNAME_MAX + 1}
            autoComplete="off" autoCapitalize="none" spellCheck={false}
            aria-label="Nome de usuário"
            aria-invalid={estado.tipo === "erro"}
            placeholder="seu_nome"
          />
        </label>
        <p className="usuario-estado" data-tipo={estado.tipo} role="status">
          {estado.tipo === "checando" && "Verificando…"}
          {estado.tipo === "livre" && `@${normalizar(valor)} está livre.`}
          {estado.tipo === "erro" && estado.aviso}
          {estado.tipo === "neutro" && "3 a 20 caracteres: letras minúsculas, números e _."}
        </p>
        <p role="alert" className="usuario-aviso">{aviso}</p>
        <div className="usuario-acoes">
          <button type="submit" className="botao" disabled={!pode}>{enviando ? "Salvando…" : "Confirmar"}</button>
          {depois && <button type="button" className="usuario-depois" onClick={depois}>Agora não</button>}
        </div>
      </form>
    </dialog>
  );
}

/** Aparece uma vez para quem tem conta e ainda não tem @. Sem a migration ou sem conta, não aparece. */
export function EscolherUsername() {
  const sessao = useSessao();
  const [precisa, setPrecisa] = useState(false);
  const [valor, setValor] = useState("");
  const [checado, setChecado] = useState<{ nome: string; livre: boolean } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const usuario = sessao?.user.id;

  useEffect(() => {
    if (!supabase || !usuario || sessionStorage.getItem("cronoverso:@depois") === usuario) return;
    let vivo = true;
    meuPerfil().then((p) => { if (vivo && p && !p.username) setPrecisa(true); });
    return () => { vivo = false; };
  }, [usuario]);

  // O formato se confere na hora, durante a renderização; só a disponibilidade vai ao servidor.
  const nome = normalizar(valor);
  const falha = valor ? validar(valor) : null;
  useEffect(() => {
    if (!valor || validar(valor)) return;
    let vivo = true;
    const espera = setTimeout(async () => {
      const livre = await usernameDisponivel(valor);
      if (vivo) setChecado({ nome: normalizar(valor), livre });
    }, 350);
    return () => { vivo = false; clearTimeout(espera); };
  }, [valor]);
  const estado: Estado = !valor ? { tipo: "neutro" }
    : falha ? { tipo: "erro", aviso: MENSAGEM[falha] }
    : checado?.nome !== nome ? { tipo: "checando" }
    : checado.livre ? { tipo: "livre" } : { tipo: "erro", aviso: MENSAGEM.ocupado };

  if (!precisa) return null;
  async function confirmar() {
    setEnviando(true); setAviso("");
    const r = await escolherUsername(valor);
    setEnviando(false);
    if (r.ok) setPrecisa(false); else setAviso(r.aviso);
  }
  return (
    <FormularioUsername
      valor={valor} mudar={setValor} estado={estado} enviando={enviando} aviso={aviso} confirmar={confirmar}
      depois={() => { if (usuario) sessionStorage.setItem("cronoverso:@depois", usuario); setPrecisa(false); }}
    />
  );
}
