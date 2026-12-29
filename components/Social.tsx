"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PERSONAGENS } from "@/data/personagens";
import { useSessao } from "@/lib/conta";
import { meuId } from "@/lib/arena/online/salas";
import { usePresenca } from "@/lib/arena/online/useSala";
import type { Atividade } from "@/lib/arena/online/tipos";
import { buscarPessoas, meusVinculos, pedirAmizade, removerAmigo, responderPedido } from "@/lib/social/friends";
import type { PessoaBusca, Vinculo } from "@/lib/social/types";
import { Retrato } from "./Retrato";

type Aba = "amigos" | "adicionar" | "pedidos";
const ATIV: Record<Atividade, string> = { lobby: "No lobby da Arena", sala: "Em sala da Arena", partida: "Em partida na Arena", site: "No Cronoverso" };
const nomeDe = (p: { username: string | null; display_name: string }) => p.display_name || (p.username ? `@${p.username}` : "Jogador");

function Foto({ avatar }: { avatar: string | null }) {
  const p = PERSONAGENS.find((x) => x.id === avatar);
  return <span className="social-foto">{p ? <Retrato personagem={p} /> : <b aria-hidden="true">?</b>}</span>;
}

/** Aba Social do Cronoverso: os amigos daqui são os mesmos da Arena de Heróis (mesma conta, mesma lista). */
export function Social() {
  const sessao = useSessao();
  const [eu, setEu] = useState<string | null>(null);
  const presenca = usePresenca("site", eu);
  const [aba, setAba] = useState<Aba>("amigos");
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [q, setQ] = useState("");
  const [achados, setAchados] = useState<PessoaBusca[]>([]);
  const [aviso, setAviso] = useState("");
  const [carregou, setCarregou] = useState(false);

  const recarregar = useCallback(async () => { setVinculos(await meusVinculos()); setCarregou(true); }, []);
  const logado = !!sessao;
  useEffect(() => {
    if (!logado) return;
    let vivo = true;
    void meuId().then((id) => { if (vivo) setEu(id); });
    void meusVinculos().then((v) => { if (vivo) { setVinculos(v); setCarregou(true); } });
    return () => { vivo = false; };
  }, [logado]);
  useEffect(() => {
    if (q.trim().replace(/^@/, "").length < 2) { const t = setTimeout(() => setAchados([]), 0); return () => clearTimeout(t); }
    let vivo = true;
    const t = setTimeout(() => { void buscarPessoas(q).then((r) => { if (vivo) setAchados(r); }); }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [q]);

  if (sessao === undefined) return <section className="social"><p className="meta">Carregando…</p></section>;
  if (sessao === null) return (
    <section className="social">
      <h1>Social</h1>
      <p className="intro">Crie uma conta para adicionar amigos no Cronoverso e jogá-los na Arena de Heróis.</p>
      <Link href="/conta" className="botao">Entrar ou criar conta</Link>
    </section>
  );

  const amigos = vinculos.filter((v) => v.relation === "friend");
  const pedidos = vinculos.filter((v) => v.relation === "incoming");
  const ocupados = new Set(vinculos.map((v) => v.id));
  const online = amigos.filter((a) => presenca[a.id]), offline = amigos.filter((a) => !presenca[a.id]);

  const adicionar = async (p: PessoaBusca) => {
    const r = await pedirAmizade(p.username ?? "");
    setAviso(r === "sent" ? "Pedido enviado." : r === "accepted" ? "Agora vocês são amigos." : r === "already" ? "Vocês já são amigos ou há um pedido." : r === "blocked" ? "Não foi possível adicionar essa pessoa." : "Não deu certo. Tente de novo.");
    void recarregar();
  };
  const Linha = ({ p, extra, sub }: { p: PessoaBusca; extra: React.ReactNode; sub?: string }) => (
    <li className="social-linha">
      <Foto avatar={p.avatar} />
      <div className="social-quem"><b>{nomeDe(p)}</b><small>{sub ?? (p.username ? `@${p.username}` : "")}</small></div>
      <span className="social-acoes">{extra}</span>
    </li>
  );

  return (
    <section className="social">
      <header className="social-topo">
        <div><p className="sobrelinha">Amigos do Cronoverso</p><h1>Social</h1></div>
        <Link href="/arena" className="social-arena">Jogar com amigos na Arena</Link>
      </header>
      <p className="intro">A sua lista de amigos é a mesma na Arena de Heróis: quem você adiciona aqui aparece lá para convidar para a sala.</p>
      <div className="modos" role="tablist" aria-label="Seções do Social">
        <button type="button" role="tab" aria-selected={aba === "amigos"} aria-pressed={aba === "amigos"} onClick={() => setAba("amigos")}>Amigos {amigos.length > 0 && `(${amigos.length})`}</button>
        <button type="button" role="tab" aria-selected={aba === "adicionar"} aria-pressed={aba === "adicionar"} onClick={() => setAba("adicionar")}>Adicionar</button>
        <button type="button" role="tab" aria-selected={aba === "pedidos"} aria-pressed={aba === "pedidos"} onClick={() => setAba("pedidos")}>Pedidos{pedidos.length > 0 && <i className="social-badge">{pedidos.length}</i>}</button>
      </div>
      <p role="status" className="meta social-aviso">{aviso}</p>

      {aba === "amigos" && (
        <div className="social-lista">
          {carregou && amigos.length === 0 && <p className="meta">Você ainda não tem amigos aqui. Use a aba Adicionar e procure pelo @usuário.</p>}
          {online.length > 0 && <h2>Online agora <em>{online.length}</em></h2>}
          <ul>{online.map((a) => <Linha key={a.id} p={a} sub={ATIV[presenca[a.id]]} extra={<>{a.username && <Link className="social-btn" href={`/perfil/${a.username}`}>Perfil</Link>}</>} />)}</ul>
          {offline.length > 0 && <h2>Offline <em>{offline.length}</em></h2>}
          <ul>{offline.map((a) => <Linha key={a.id} p={a} extra={<>
            {a.username && <Link className="social-btn" href={`/perfil/${a.username}`}>Perfil</Link>}
            <button type="button" className="social-btn ghost" onClick={async () => { if (window.confirm(`Remover ${nomeDe(a)} dos amigos?`)) { await removerAmigo(a.id); void recarregar(); } }}>Remover</button>
          </>} />)}</ul>
        </div>
      )}

      {aba === "adicionar" && (
        <div className="social-lista">
          <label className="social-busca"><span>Buscar por @usuário</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="@fulano" autoComplete="off" spellCheck={false} /></label>
          <ul>
            {achados.filter((p) => p.id !== eu).map((p) => <Linha key={p.id} p={p} extra={
              ocupados.has(p.id) ? <span className="social-tag">{amigos.some((a) => a.id === p.id) ? "Amigos" : "Pedido enviado"}</span>
                : <button type="button" className="social-btn" onClick={() => void adicionar(p)}>Adicionar</button>} />)}
          </ul>
          {q.trim().replace(/^@/, "").length >= 2 && achados.length === 0 && <p className="meta">Ninguém com esse @.</p>}
          <p className="meta">Não sabe o @ de alguém? Peça para a pessoa abrir a aba Conta e copiar o nome de usuário.</p>
        </div>
      )}

      {aba === "pedidos" && (
        <div className="social-lista">
          {pedidos.length === 0 && <p className="meta">Sem pedidos de amizade no momento.</p>}
          <ul>{pedidos.map((p) => <Linha key={p.id} p={p} extra={<>
            <button type="button" className="social-btn" onClick={async () => { await responderPedido(p.id, true); void recarregar(); }}>Aceitar</button>
            <button type="button" className="social-btn ghost" onClick={async () => { await responderPedido(p.id, false); void recarregar(); }}>Recusar</button>
          </>} />)}</ul>
        </div>
      )}
    </section>
  );
}
