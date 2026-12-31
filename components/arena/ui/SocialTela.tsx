"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bell, Check, Copy, Search, UserMinus, UserPlus, Users, X, Clock, DoorOpen } from "lucide-react";
import type { HeroId } from "@/lib/arena/core/types";
import { responderConvite } from "@/lib/arena/online/salas";
import { convidarComChecagem } from "@/lib/arena/online/convidar";
import type { Atividade as Ativ, Convite, Membro, Quem, Sala } from "@/lib/arena/online/tipos";
import { MODES } from "@/lib/arena/core/modes";
import { usePresencaDetalhe } from "@/lib/arena/online/useSala";
import { somAviso } from "@/lib/avisos";
import { NOMES_HEROIS, textoDaAtividade } from "@/lib/social/atividade";
import { ESPERA_CONVITE_MS, segundos } from "@/lib/social/cooldown";
import { useEspera } from "@/lib/social/useEspera";
import { assinarAtividade, atividades, type TipoAtividade } from "@/lib/arena/atividadeLog";
import { buscarPessoas, meusVinculos, pedirAmizade, removerAmigo, responderPedido } from "@/lib/social/friends";
import type { PessoaBusca, Vinculo } from "@/lib/social/types";
import "./telas.css";

type Aba = "amigos" | "buscar" | "convites" | "atividade";
const nomeDe = (p: { username: string | null; display_name: string }) => (p.username ? `@${p.username}` : p.display_name || "Jogador");
const COR = ["#00d2ff", "#ff4655", "#f5b041", "#6dff9a", "#b36bff", "#ff7a2a"];
const corDe = (id: string) => COR[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COR.length];
const hora = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const ICONE: Record<TipoAtividade, typeof Bell> = { sala: DoorOpen, convite: Bell, amizade: UserPlus, sistema: Clock };

function Avatar({ p }: { p: PessoaBusca }) {
  return <span className="ux-av" style={{ ["--c" as string]: corDe(p.id) }} aria-hidden="true">{(p.username ?? p.display_name ?? "?").replace(/^@/, "").slice(0, 1).toUpperCase()}</span>;
}

interface Props {
  logado: boolean; eu: string | null; sala: Sala | null; membros: Membro[]; hero: HeroId; souHost: boolean;
  presenca: Record<string, Ativ>; convites: Convite[]; quem: Record<string, Quem>;
  criar(): Promise<boolean>; onAviso(t: string): void; onVoltar(): void; recarregarSala(): Promise<void>;
}

/** Aba "Social": página própria com amigos, busca, convites (amizade e sala) e o histórico de avisos. */
export function SocialTela({ logado, eu, sala, membros, hero, presenca, convites, quem, criar, onAviso, onVoltar, recarregarSala, souHost }: Props) {
  const [aba, setAba] = useState<Aba>("amigos");
  const [vinc, setVinc] = useState<Vinculo[]>([]);
  const [q, setQ] = useState("");
  const [achados, setAchados] = useState<PessoaBusca[]>([]);
  const espera = useEspera("convite", ESPERA_CONVITE_MS);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [carregou, setCarregou] = useState(false);
  const detalhes = usePresencaDetalhe();
  const textoDe = (id: string) => textoDaAtividade(detalhes[id] ?? { atividade: presenca[id] ?? "site" }, { modo: (m) => MODES.find((x) => x.id === m)?.nome, heroi: (h) => NOMES_HEROIS[h] });
  const [remover, setRemover] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const log = useSyncExternalStore(assinarAtividade, atividades, atividades);

  const recarregar = useCallback(async () => setVinc(await meusVinculos()), []);
  useEffect(() => { if (!logado) return; let vivo = true; void meusVinculos().then((v) => { if (vivo) { setVinc(v); setCarregou(true); } }); return () => { vivo = false; }; }, [logado]);
  useEffect(() => {
    if (q.trim().replace(/^@/, "").length < 2) { const t = setTimeout(() => setAchados([]), 0); return () => clearTimeout(t); }
    let vivo = true; const t = setTimeout(() => { void buscarPessoas(q).then((r) => { if (vivo) setAchados(r); }); }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [q]);

  const amigos = vinc.filter((v) => v.relation === "friend");
  const recebidos = vinc.filter((v) => v.relation === "incoming");
  const enviados = vinc.filter((v) => v.relation === "outgoing");
  const online = amigos.filter((a) => presenca[a.id]);
  const offline = amigos.filter((a) => !presenca[a.id]);
  const totalConvites = recebidos.length + convites.length;
  const aviso = (t: string, som?: Parameters<typeof somAviso>[0]) => { onAviso(t); if (som) somAviso(som); };

  async function convidar(p: Vinculo) {
    if (enviando || espera.falta(p.id) > 0) return;
    setEnviando(p.id);
    try {
      if (!sala && !(await criar())) return;
      const r = await convidarComChecagem(sala, membros, p.id);
      if (r.ok) { espera.iniciar(p.id); somAviso("enviado"); onAviso(`Convite enviado para ${nomeDe(p)}.`); }
      else { somAviso("erro"); onAviso(r.aviso); }
    } finally { setEnviando(null); }
  }
  async function tirar(p: PessoaBusca, texto: string, ok: string) {
    const feito = await removerAmigo(p.id);
    setRemover(null); await recarregar();
    if (feito) aviso(`${texto} ${nomeDe(p)}.`, "ok"); else aviso(ok, "erro");
  }
  async function copiar() {
    if (!sala) return;
    try { await navigator.clipboard.writeText(`${window.location.origin}/arena?sala=${sala.code}`); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { onAviso(`Código da sala: ${sala.code}`); }
  }
  // sala recém-criada: o código só chega no próximo render, então o botão espera a sala aparecer antes de copiar
  const copiarAoCriar = useRef(false);
  useEffect(() => { if (copiarAoCriar.current && sala) { copiarAoCriar.current = false; void copiar(); } });
  const copiarLink = async () => { if (sala) await copiar(); else copiarAoCriar.current = true; };
  async function resp(c: Convite, aceitar: boolean) {
    const r = await responderConvite(c.id, aceitar, hero);
    if (!r.ok) { onAviso(r.aviso); return; }
    onAviso(aceitar ? "Você entrou na sala." : "Convite recusado.");
    await recarregarSala();
  }

  const Card = ({ p, sub, children }: { p: PessoaBusca; sub: string; children?: React.ReactNode }) => (
    <li className="ux-card" data-on={presenca[p.id] ? "1" : "0"}>
      <Avatar p={p} /><span className="ux-dot" aria-hidden="true" />
      <div className="ux-card-t"><b>{nomeDe(p)}</b><small>{sub}</small></div>
      <div className="ux-card-a">{children}</div>
    </li>
  );

  const abas: { id: Aba; nome: string; Icone: typeof Users; n?: number }[] = [
    { id: "amigos", nome: "Amigos", Icone: Users, n: online.length },
    { id: "buscar", nome: "Buscar", Icone: Search },
    { id: "convites", nome: "Convites", Icone: Bell, n: totalConvites },
    { id: "atividade", nome: "Atividade", Icone: Clock },
  ];

  return (
    <section className="ux-social" aria-label="Social">
      <header className="ux-sec-head"><h1 className="ux-big">Social</h1>
        {sala && (
          <div className="ux-sala-chip"><small>Sua sala</small><b>{sala.code}</b>
            <button type="button" onClick={copiar} aria-label="Copiar link de convite">{copiado ? <Check size={15} /> : <Copy size={15} />}{copiado ? "Copiado" : "Copiar link"}</button></div>
        )}
      </header>
      <nav className="ux-sec-nav" role="tablist" aria-label="Seções do Social">
        {abas.map(({ id, nome, Icone, n }) => (
          <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}>
            <Icone size={18} aria-hidden="true" /><span>{nome}</span>{!!n && <i className="ux-badge" aria-label={`${n} novos`}>{n}</i>}
          </button>
        ))}
      </nav>

      <div className="ux-sec-body">
        {!logado && <div className="ux-vazio"><p>Entre na sua conta do Cronoverso para ter amigos e jogar em grupo.</p><Link className="ux-btn-main" href="/conta">Entrar</Link></div>}

        {logado && aba === "amigos" && (
          <>
            <div className="ux-conv">
              <div className="ux-conv-t">
                <small>Convidar para a sua sala</small>
                <b>{sala ? `${membros.filter((m) => m.team !== "spec").length} de 4 vagas ocupadas` : "Você ainda joga sozinho"}</b>
                <span>{sala ? "Chame um amigo online abaixo ou mande o link: quem abrir entra direto na sala." : "Convide um amigo e a sala online é criada na hora."}</span>
              </div>
              <button type="button" className="ux-btn-main" onClick={() => void (async () => { if (!sala && !(await criar())) return; await copiarLink(); })()}>
                {copiado ? <Check size={16} /> : <Copy size={16} />}{copiado ? "Link copiado" : sala ? "Copiar link da sala" : "Criar sala e copiar link"}
              </button>
            </div>
            <h2 className="ux-h">Online agora <em>{online.length}</em></h2>
            <ul className="ux-cards">
              {online.map((a) => (
                <Card key={a.id} p={a} sub={textoDe(a.id)}>
                  <button type="button" className="ux-btn-main ux-sm" disabled={enviando === a.id || espera.falta(a.id) > 0 || membros.some((m) => m.user_id === a.id)} aria-busy={enviando === a.id} onClick={() => void convidar(a)}>
                    {membros.some((m) => m.user_id === a.id) ? "Na sala" : enviando === a.id ? "Enviando…" : espera.falta(a.id) > 0 ? `De novo em ${segundos(espera.falta(a.id))}` : "Convidar"}</button>
                  {remover === a.id ? <Confirmar onSim={() => void tirar(a, "Você removeu", "Não deu para remover agora.")} onNao={() => setRemover(null)} /> : <button type="button" className="ux-btn-ghost ux-sm ux-ic" onClick={() => setRemover(a.id)} aria-label={`Remover ${nomeDe(a)}`}><UserMinus size={16} /></button>}
                </Card>
              ))}
              {!carregou && <li className="ux-none">Carregando seus amigos…</li>}
              {carregou && online.length === 0 && <li className="ux-none">Nenhum amigo online agora.</li>}
            </ul>
            <h2 className="ux-h">Offline <em>{offline.length}</em></h2>
            <ul className="ux-cards">
              {offline.map((a) => (
                <Card key={a.id} p={a} sub="Ausente">
                  {remover === a.id ? <Confirmar onSim={() => void tirar(a, "Você removeu", "Não deu para remover agora.")} onNao={() => setRemover(null)} /> : <button type="button" className="ux-btn-ghost ux-sm ux-ic" onClick={() => setRemover(a.id)} aria-label={`Remover ${nomeDe(a)}`}><UserMinus size={16} /></button>}
                </Card>
              ))}
              {offline.length === 0 && <li className="ux-none">{amigos.length ? "Todos os seus amigos estão online." : "Você ainda não tem amigos. Use a aba Buscar."}</li>}
            </ul>
          </>
        )}

        {logado && aba === "buscar" && (
          <>
            <label className="ux-busca"><Search size={18} aria-hidden="true" /><span className="ar-sr">Buscar por @username</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por @username" autoComplete="off" spellCheck={false} /></label>
            <ul className="ux-cards">
              {achados.map((p) => {
                const amigo = amigos.some((a) => a.id === p.id), env = enviados.some((a) => a.id === p.id);
                return (
                  <Card key={p.id} p={p} sub={amigo ? "Já são amigos" : env ? "Pedido enviado" : "Jogador"}>
                    {amigo ? <span className="ux-tag"><Check size={14} /> Amigos</span>
                      : env ? <button type="button" className="ux-btn-ghost ux-sm" onClick={() => void tirar(p, "Pedido cancelado para", "Não deu para cancelar agora.")}>Cancelar pedido</button>
                      : <button type="button" className="ux-btn-main ux-sm" onClick={async () => { const r = await pedirAmizade(p.username ?? ""); aviso(r === "sent" ? `Pedido de amizade enviado para ${nomeDe(p)}.` : r === "accepted" ? `Agora você e ${nomeDe(p)} são amigos.` : r === "already" ? "Vocês já são amigos ou há um pedido pendente." : r === "blocked" ? "Não foi possível enviar o pedido." : "Jogador não encontrado.", r === "sent" || r === "accepted" ? "enviado" : "erro"); await recarregar(); }}><UserPlus size={15} /> Adicionar</button>}
                  </Card>
                );
              })}
              {q.trim().replace(/^@/, "").length >= 2 && achados.length === 0 && <li className="ux-none">Ninguém com esse @.</li>}
              {q.trim().replace(/^@/, "").length < 2 && <li className="ux-none">Digite pelo menos 2 letras do @ do seu amigo.</li>}
            </ul>
          </>
        )}

        {logado && aba === "convites" && (
          <>
            <h2 className="ux-h">Convites para sala <em>{convites.length}</em></h2>
            <ul className="ux-cards">
              {convites.map((c) => {
                const de = quem[c.from_user];
                return (
                  <li key={c.id} className="ux-card" data-on="1">
                    <Avatar p={{ id: c.from_user, username: de?.username ?? null, display_name: de?.display_name ?? "", avatar: null }} />
                    <div className="ux-card-t"><b>{de?.username ? `@${de.username}` : "Um amigo"}</b><small>convidou você para uma sala</small></div>
                    <div className="ux-card-a"><button type="button" className="ux-btn-main ux-sm" onClick={() => void resp(c, true)}>Entrar</button><button type="button" className="ux-btn-ghost ux-sm" onClick={() => void resp(c, false)}>Recusar</button></div>
                  </li>
                );
              })}
              {convites.length === 0 && <li className="ux-none">Nenhum convite de sala agora.</li>}
            </ul>
            <h2 className="ux-h">Pedidos de amizade <em>{recebidos.length}</em></h2>
            <ul className="ux-cards">
              {recebidos.map((p) => (
                <Card key={p.id} p={p} sub="quer ser seu amigo">
                  <button type="button" className="ux-btn-main ux-sm" onClick={async () => { const ok = await responderPedido(p.id, true); aviso(ok ? `Agora você e ${nomeDe(p)} são amigos.` : "Não deu para aceitar agora.", ok ? "ok" : "erro"); await recarregar(); }}>Aceitar</button>
                  <button type="button" className="ux-btn-ghost ux-sm" onClick={async () => { const ok = await responderPedido(p.id, false); aviso(ok ? "Pedido recusado." : "Não deu para recusar agora.", ok ? undefined : "erro"); await recarregar(); }}>Recusar</button>
                </Card>
              ))}
              {recebidos.length === 0 && <li className="ux-none">Sem pedidos pendentes.</li>}
            </ul>
            {enviados.length > 0 && (<>
              <h2 className="ux-h">Pedidos enviados <em>{enviados.length}</em></h2>
              <ul className="ux-cards">{enviados.map((p) => <Card key={p.id} p={p} sub="aguardando resposta"><button type="button" className="ux-btn-ghost ux-sm" onClick={() => void tirar(p, "Pedido cancelado para", "Não deu para cancelar agora.")}>Cancelar</button></Card>)}</ul>
            </>)}
          </>
        )}

        {aba === "atividade" && (
          <>
            <h2 className="ux-h">Últimos avisos <em>{log.length}</em></h2>
            <ul className="ux-log">
              {log.map((a) => { const I = ICONE[a.tipo]; return <li key={a.id} data-tipo={a.tipo}><I size={16} aria-hidden="true" /><span>{a.texto}</span><time>{hora(a.t)}</time></li>; })}
              {log.length === 0 && <li className="ux-none">Nada por aqui ainda: entradas e saídas da sala, convites e amizades aparecem nesta lista.</li>}
            </ul>
          </>
        )}
      </div>
      <footer className="ux-sec-foot"><button type="button" className="ux-btn-ghost" onClick={onVoltar}>Voltar</button>{eu && souHost && <span className="ux-hint"><X size={0} />Você é o líder da sala.</span>}</footer>
    </section>
  );
}

function Confirmar({ onSim, onNao }: { onSim(): void; onNao(): void }) {
  return <span className="ux-conf">Remover?<button type="button" className="ux-btn-main ux-sm" onClick={onSim}>Sim</button><button type="button" className="ux-btn-ghost ux-sm" onClick={onNao}>Não</button></span>;
}
