"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PERSONAGENS } from "@/data/personagens";
import { MODES } from "@/lib/arena/core/modes";
import { useSessao } from "@/lib/conta";
import { meuId } from "@/lib/arena/online/salas";
import { usePresenca, usePresencaDetalhe } from "@/lib/arena/online/useSala";
import { somAviso } from "@/lib/avisos";
import { NOMES_HEROIS, ordenarOnline, rotuloDaAtividade, textoDaAtividade, type Detalhe } from "@/lib/social/atividade";
import { chamarParaJogar } from "@/lib/social/chamar";
import { ESPERA_CONVITE_MS, ESPERA_PEDIDO_MS, segundos } from "@/lib/social/cooldown";
import { buscarPessoas, carregarVinculos, pedirAmizade, removerAmigo, responderPedido, type ResultadoPedido } from "@/lib/social/friends";
import type { PessoaBusca, Vinculo } from "@/lib/social/types";
import { useEspera } from "@/lib/social/useEspera";
import { Retrato } from "./Retrato";

type Aba = "amigos" | "adicionar" | "pedidos";
type Aviso = { id: number; tipo: "ok" | "erro" | "info"; texto: string };

const nomeDe = (p: { username: string | null; display_name: string }) => p.display_name || (p.username ? `@${p.username}` : "Jogador");
const nomeModo = (id: string) => MODES.find((m) => m.id === id)?.nome;
const textoDe = (d: Detalhe) => textoDaAtividade(d, { modo: nomeModo, heroi: (h) => NOMES_HEROIS[h] });
const MSG_PEDIDO: Record<ResultadoPedido, [Aviso["tipo"], string]> = {
  sent: ["ok", "Pedido de amizade enviado."], accepted: ["ok", "Vocês já tinham um pedido seu: agora são amigos."],
  already: ["info", "Vocês já são amigos ou já existe um pedido."], blocked: ["erro", "Não foi possível enviar o pedido para essa pessoa."],
  not_found: ["erro", "Não achei ninguém com esse @."], erro: ["erro", "Não deu para enviar agora. Tente de novo em instantes."],
};

function Foto({ avatar, nome }: { avatar: string | null; nome: string }) {
  const p = PERSONAGENS.find((x) => x.id === avatar);
  return <span className="sx-foto" aria-hidden="true">{p ? <Retrato personagem={p} /> : <b>{nome.replace(/^@/, "").slice(0, 1).toUpperCase() || "?"}</b>}</span>;
}

/** Aba Social do Cronoverso: os amigos daqui são os mesmos da Arena de Heróis (mesma conta, mesma lista). */
export function Social() {
  const sessao = useSessao();
  const [eu, setEu] = useState<string | null>(null);
  const presenca = usePresenca("site", eu);
  const detalhes = usePresencaDetalhe();
  const [aba, setAba] = useState<Aba>("amigos");
  const [vinculos, setVinculos] = useState<Vinculo[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [q, setQ] = useState("");
  const [achados, setAchados] = useState<PessoaBusca[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [ocupado, setOcupado] = useState<Set<string>>(new Set());
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [remover, setRemover] = useState<Vinculo | null>(null);
  const [sala, setSala] = useState<string | null>(null);
  const seq = useRef(0);
  const convite = useEspera("convite", ESPERA_CONVITE_MS);
  const pedido = useEspera("pedido", ESPERA_PEDIDO_MS);
  const logado = !!sessao;

  const avisar = useCallback((tipo: Aviso["tipo"], texto: string) => {
    const id = ++seq.current;
    setAvisos((l) => [...l.slice(-2), { id, tipo, texto }]);
    somAviso(tipo === "erro" ? "erro" : tipo === "ok" ? "ok" : "enviado");
    window.setTimeout(() => setAvisos((l) => l.filter((a) => a.id !== id)), 5200);
  }, []);
  const trabalhando = useCallback((k: string, on: boolean) => setOcupado((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; }), []);

  const carregar = useCallback(async (silencioso: boolean) => {
    const v = await carregarVinculos();
    if (v) { setVinculos(v); setFalhou(false); } else if (!silencioso) setFalhou(true);
  }, []);
  useEffect(() => {
    if (!logado) return;
    let vivo = true;
    void meuId().then((id) => { if (vivo) setEu(id); });
    // a leitura é assíncrona: o setState só acontece depois do await
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar(false);
    // pedidos e amizades novas chegam sem recarregar a página: relê a cada 15 s e quando a aba volta ao foco
    const volta = () => { if (document.visibilityState === "visible") void carregar(true); };
    const t = setInterval(volta, 15000);
    document.addEventListener("visibilitychange", volta);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", volta); };
  }, [logado, carregar]);
  useEffect(() => {
    if (q.trim().replace(/^@/, "").length < 2) { const t = setTimeout(() => { setAchados([]); setBuscando(false); }, 0); return () => clearTimeout(t); }
    let vivo = true;
    const t0 = setTimeout(() => setBuscando(true), 0);
    const t = setTimeout(() => { void buscarPessoas(q).then((r) => { if (vivo) { setAchados(r); setBuscando(false); } }); }, 250);
    return () => { vivo = false; clearTimeout(t0); clearTimeout(t); };
  }, [q]);
  useEffect(() => {
    if (!remover) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setRemover(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [remover]);

  if (sessao === undefined) return <section className="sx"><Esqueleto n={3} /></section>;
  if (sessao === null) return (
    <section className="sx">
      <header className="sx-topo"><div><p className="sobrelinha">Amigos do Cronoverso</p><h1>Social</h1></div></header>
      <div className="sx-vazio"><p>Crie uma conta para adicionar amigos, ver o que eles estão jogando e chamar todo mundo para a Arena de Heróis.</p>
        <Link href="/conta" className="sx-cta">Entrar ou criar conta</Link></div>
    </section>
  );

  const lista = vinculos ?? [];
  const nomeP = (p: PessoaBusca) => nomeDe(p);
  const amigos = lista.filter((v) => v.relation === "friend");
  const recebidos = lista.filter((v) => v.relation === "incoming");
  const enviados = lista.filter((v) => v.relation === "outgoing");
  const ligados = new Set(lista.map((v) => v.id));
  const detalheDe = (id: string): Detalhe | undefined => detalhes[id] ?? (presenca[id] ? { atividade: presenca[id] } : undefined);
  const online = ordenarOnline(amigos.filter((a) => presenca[a.id]), Object.fromEntries(amigos.map((a) => [a.id, detalheDe(a.id)])), nomeP);
  const offline = amigos.filter((a) => !presenca[a.id]);
  const jogando = online.filter((a) => presenca[a.id] === "partida").length;

  async function chamar(a: Vinculo) {
    const k = `convite:${a.id}`;
    if (ocupado.has(k) || convite.falta(a.id) > 0) return;
    trabalhando(k, true);
    const r = await chamarParaJogar(a.id);
    trabalhando(k, false);
    if (r.ok) { convite.iniciar(a.id); setSala(r.codigo); avisar("ok", `Convite enviado para ${nomeDe(a)}.${r.novaSala ? " Abri uma sala para vocês." : ""}`); }
    else avisar("erro", r.aviso);
  }
  async function adicionar(p: PessoaBusca) {
    const k = `pedido:${p.id}`;
    if (ocupado.has(k) || pedido.falta(p.id) > 0) return;
    trabalhando(k, true);
    const r = await pedirAmizade(p.username ?? "");
    trabalhando(k, false);
    if (r === "sent" || r === "accepted") pedido.iniciar(p.id);
    const [tipo, texto] = MSG_PEDIDO[r];
    avisar(tipo, r === "sent" ? `Pedido enviado para ${nomeDe(p)}.` : texto);
    await carregar(true);
  }
  async function responder(p: Vinculo, aceitar: boolean) {
    const k = `resp:${p.id}`;
    if (ocupado.has(k)) return;
    trabalhando(k, true);
    const ok = await responderPedido(p.id, aceitar);
    trabalhando(k, false);
    if (ok) avisar("ok", aceitar ? `Agora você e ${nomeDe(p)} são amigos.` : "Pedido recusado.");
    else avisar("erro", aceitar ? "Não deu para aceitar agora. Tente de novo." : "Não deu para recusar agora. Tente de novo.");
    await carregar(true);
  }
  async function tirar(p: PessoaBusca, texto: string) {
    const k = `tirar:${p.id}`;
    if (ocupado.has(k)) return;
    trabalhando(k, true);
    const ok = await removerAmigo(p.id);
    trabalhando(k, false);
    setRemover(null);
    if (ok) { pedido.iniciar(p.id); avisar("ok", `${texto} ${nomeDe(p)}.`); } else avisar("erro", "Não deu para fazer isso agora. Tente de novo.");
    await carregar(true);
  }

  const abas: { id: Aba; nome: string; n?: number }[] = [
    { id: "amigos", nome: "Amigos" }, { id: "adicionar", nome: "Adicionar" }, { id: "pedidos", nome: "Pedidos", n: recebidos.length },
  ];

  const Cartao = ({ p, i, estado, sub, children }: { p: PessoaBusca; i: number; estado?: string; sub: string; children?: React.ReactNode }) => (
    <li className="sx-cartao" data-estado={estado ?? "off"} style={{ ["--i" as string]: Math.min(i, 8) }}>
      <span className="sx-quem-foto"><Foto avatar={p.avatar} nome={nomeDe(p)} /><i className="sx-ponto" aria-hidden="true" /></span>
      <div className="sx-quem"><b>{nomeDe(p)}</b><small>{p.username ? `@${p.username} · ` : ""}{sub}</small></div>
      <span className="sx-acoes">{children}</span>
    </li>
  );

  return (
    <section className="sx">
      <header className="sx-topo">
        <div><p className="sobrelinha">Amigos do Cronoverso</p><h1>Social</h1></div>
        <Link href="/arena" className="sx-cta">Ir para a Arena</Link>
      </header>
      <div className="sx-chips" aria-label="Resumo">
        <span className="sx-chip" data-on={online.length > 0 ? "1" : "0"}><i aria-hidden="true" />{online.length} online</span>
        <span className="sx-chip" data-on={jogando > 0 ? "1" : "0"} data-k="partida"><i aria-hidden="true" />{jogando} jogando</span>
        <span className="sx-chip" data-on={recebidos.length > 0 ? "1" : "0"} data-k="sala"><i aria-hidden="true" />{recebidos.length} pedidos</span>
      </div>

      {sala && (
        <div className="sx-sala" role="status">
          <div><small>Sua sala está aberta</small><b>{sala}</b></div>
          <Link href="/arena" className="sx-cta">Entrar na sala</Link>
          <button type="button" className="sx-x" onClick={() => setSala(null)} aria-label="Esconder aviso da sala">Fechar</button>
        </div>
      )}

      <div className="sx-abas" role="tablist" aria-label="Seções do Social">
        <span className="sx-ind" style={{ transform: `translateX(${abas.findIndex((a) => a.id === aba) * 100}%)` }} aria-hidden="true" />
        {abas.map((a) => (
          <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} onClick={() => setAba(a.id)}>
            {a.nome}{!!a.n && <i className="sx-badge" aria-label={`${a.n}`}>{a.n}</i>}
          </button>
        ))}
      </div>

      {vinculos === null && !falhou && <Esqueleto n={4} />}
      {falhou && vinculos === null && (
        <div className="sx-vazio" role="alert"><p>Não consegui carregar a sua lista agora. Confira a conexão.</p>
          <button type="button" className="sx-btn" onClick={() => { setFalhou(false); void carregar(false); }}>Tentar de novo</button></div>
      )}

      {vinculos !== null && aba === "amigos" && (
        <div className="sx-lista" key="amigos">
          {amigos.length === 0 && <div className="sx-vazio"><p>Você ainda não tem amigos por aqui. Procure pelo @ de alguém na aba Adicionar.</p>
            <button type="button" className="sx-btn" onClick={() => setAba("adicionar")}>Adicionar amigos</button></div>}
          {online.length > 0 && <h2>Online agora <em>{online.length}</em></h2>}
          <ul>{online.map((a, i) => {
            const d = detalheDe(a.id)!, k = `convite:${a.id}`, falta = convite.falta(a.id), esperando = ocupado.has(k);
            return (
              <Cartao key={a.id} p={a} i={i} estado={d.atividade} sub={textoDe(d)}>
                <span className="sx-etiqueta" data-k={d.atividade}>{rotuloDaAtividade(d.atividade)}</span>
                <button type="button" className="sx-btn sx-main" disabled={esperando || falta > 0} aria-busy={esperando} onClick={() => void chamar(a)}>
                  {esperando ? "Enviando…" : falta > 0 ? `Chamar de novo em ${segundos(falta)}` : "Chamar pra jogar"}
                </button>
                {a.username && <Link className="sx-btn" href={`/perfil/${a.username}`}>Perfil</Link>}
                <button type="button" className="sx-btn ghost" onClick={() => setRemover(a)}>Remover</button>
              </Cartao>
            );
          })}</ul>
          {offline.length > 0 && <h2>Offline <em>{offline.length}</em></h2>}
          <ul>{offline.map((a, i) => (
            <Cartao key={a.id} p={a} i={i} sub="Offline">
              {a.username && <Link className="sx-btn" href={`/perfil/${a.username}`}>Perfil</Link>}
              <button type="button" className="sx-btn ghost" onClick={() => setRemover(a)}>Remover</button>
            </Cartao>
          ))}</ul>
        </div>
      )}

      {vinculos !== null && aba === "adicionar" && (
        <div className="sx-lista" key="adicionar">
          <label className="sx-busca"><span>Buscar por @usuário</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="@fulano" autoComplete="off" spellCheck={false} /></label>
          {buscando && <Esqueleto n={2} />}
          {!buscando && <ul>{achados.filter((p) => p.id !== eu).map((p, i) => {
            const amigo = amigos.some((a) => a.id === p.id), env = enviados.some((a) => a.id === p.id), rec = recebidos.some((a) => a.id === p.id);
            const k = `pedido:${p.id}`, falta = pedido.falta(p.id), esperando = ocupado.has(k);
            return (
              <Cartao key={p.id} p={p} i={i} sub={amigo ? "Já são amigos" : env ? "Pedido enviado" : rec ? "Quer ser seu amigo" : "Jogador"}>
                {amigo ? <span className="sx-tag">Amigos</span>
                  : env ? <button type="button" className="sx-btn ghost" disabled={ocupado.has(`tirar:${p.id}`)} onClick={() => void tirar(p, "Pedido cancelado para")}>Cancelar pedido</button>
                  : rec ? <button type="button" className="sx-btn sx-main" onClick={() => setAba("pedidos")}>Ver pedido</button>
                  : <button type="button" className="sx-btn sx-main" disabled={esperando || falta > 0} aria-busy={esperando} onClick={() => void adicionar(p)}>
                    {esperando ? "Enviando…" : falta > 0 ? `Adicionar em ${segundos(falta)}` : "Adicionar"}</button>}
              </Cartao>
            );
          })}</ul>}
          {!buscando && q.trim().replace(/^@/, "").length >= 2 && achados.filter((p) => p.id !== eu).length === 0 && <p className="sx-nota">Ninguém com esse @. Confira se está escrito igual.</p>}
          {!buscando && !ligados.size && q.trim().length < 2 && <p className="sx-nota">Digite pelo menos 2 letras. Não sabe o @ de alguém? Peça para a pessoa abrir a aba Conta e copiar o nome de usuário.</p>}
        </div>
      )}

      {vinculos !== null && aba === "pedidos" && (
        <div className="sx-lista" key="pedidos">
          <h2>Recebidos <em>{recebidos.length}</em></h2>
          {recebidos.length === 0 && <p className="sx-nota">Sem pedidos de amizade no momento.</p>}
          <ul>{recebidos.map((p, i) => {
            const esperando = ocupado.has(`resp:${p.id}`);
            return (
              <Cartao key={p.id} p={p} i={i} sub="quer ser seu amigo">
                <button type="button" className="sx-btn sx-main" disabled={esperando} aria-busy={esperando} onClick={() => void responder(p, true)}>{esperando ? "Aguarde…" : "Aceitar"}</button>
                <button type="button" className="sx-btn ghost" disabled={esperando} onClick={() => void responder(p, false)}>Recusar</button>
              </Cartao>
            );
          })}</ul>
          {enviados.length > 0 && <h2>Enviados <em>{enviados.length}</em></h2>}
          <ul>{enviados.map((p, i) => (
            <Cartao key={p.id} p={p} i={i} sub="aguardando resposta">
              <button type="button" className="sx-btn ghost" disabled={ocupado.has(`tirar:${p.id}`)} onClick={() => void tirar(p, "Pedido cancelado para")}>Cancelar pedido</button>
            </Cartao>
          ))}</ul>
        </div>
      )}

      {remover && (
        <div className="sx-fundo" onClick={() => setRemover(null)}>
          <div className="sx-modal" role="alertdialog" aria-modal="true" aria-labelledby="sx-rem-t" onClick={(e) => e.stopPropagation()}>
            <h3 id="sx-rem-t">Remover {nomeDe(remover)}?</h3>
            <p>{remover.relation === "friend" ? "Vocês deixam de ser amigos e some da sua lista de convites na Arena. Dá para adicionar de novo depois." : "O pedido é cancelado."}</p>
            <div>
              <button type="button" className="sx-btn" autoFocus onClick={() => setRemover(null)}>Cancelar</button>
              <button type="button" className="sx-btn sx-perigo" disabled={ocupado.has(`tirar:${remover.id}`)} onClick={() => void tirar(remover, "Você removeu")}>
                {ocupado.has(`tirar:${remover.id}`) ? "Removendo…" : "Remover amigo"}</button>
            </div>
          </div>
        </div>
      )}

      <div className="sx-avisos" role="status" aria-live="polite">
        {avisos.map((a) => <p key={a.id} data-tipo={a.tipo}><span>{a.texto}</span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setAvisos((l) => l.filter((x) => x.id !== a.id))}>Fechar</button></p>)}
      </div>
    </section>
  );
}

function Esqueleto({ n }: { n: number }) {
  return <ul className="sx-esq" aria-busy="true" aria-label="Carregando">{Array.from({ length: n }, (_, i) => <li key={i} style={{ ["--i" as string]: i }}><span /><div><b /><small /></div></li>)}</ul>;
}
