"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { HeroId } from "@/lib/arena/core/types";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { convidarComChecagem } from "@/lib/arena/online/convidar";
import { adicionarBot, meuEstado, removerMembro, sairDaSala } from "@/lib/arena/online/salas";
import type { Atividade, Membro, Sala, TimeSala } from "@/lib/arena/online/tipos";
import { MODES } from "@/lib/arena/core/modes";
import { usePresencaDetalhe } from "@/lib/arena/online/useSala";
import { somAviso } from "@/lib/avisos";
import { NOMES_HEROIS, textoDaAtividade } from "@/lib/social/atividade";
import { ESPERA_CONVITE_MS, segundos } from "@/lib/social/cooldown";
import { useEspera } from "@/lib/social/useEspera";
import { buscarPessoas, meusVinculos, pedirAmizade, responderPedido } from "@/lib/social/friends";
import type { PessoaBusca, Vinculo } from "@/lib/social/types";

type Aba = "amigos" | "adicionar" | "sala";


interface Props {
  logado: boolean;
  eu: string | null;
  sala: Sala | null;
  membros: Membro[];
  hero: HeroId;
  souHost: boolean;
  presenca: Record<string, Atividade>;
  /** Cria a sala online (só quando você convida alguém). Devolve se deu certo. */
  criar(): Promise<boolean>;
  onClose(): void;
  onAviso(t: string): void;
  abaInicial?: Aba;
}

/** Gaveta lateral do lobby (estilo painel Social): amigos, pedidos e código da sala. */
export function SocialDrawer({ logado, eu, sala, membros, souHost, presenca, criar, onClose, onAviso, abaInicial = "amigos" }: Props) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const espera = useEspera("convite", ESPERA_CONVITE_MS);
  const [enviando, setEnviando] = useState<string | null>(null);
  const detalhes = usePresencaDetalhe();
  const textoDe = (id: string) => textoDaAtividade(detalhes[id] ?? { atividade: presenca[id] ?? "site" }, { modo: (m) => MODES.find((x) => x.id === m)?.nome, heroi: (h) => NOMES_HEROIS[h] });
  const [q, setQ] = useState("");
  const [achados, setAchados] = useState<PessoaBusca[]>([]);
  const [copiado, setCopiado] = useState(false);

  const recarregar = useCallback(async () => setVinculos(await meusVinculos()), []);
  useEffect(() => {
    if (!logado) return;
    let vivo = true;
    void meusVinculos().then((v) => { if (vivo) setVinculos(v); });
    return () => { vivo = false; };
  }, [logado]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  useEffect(() => {
    if (q.trim().replace(/^@/, "").length < 2) { const t = setTimeout(() => setAchados([]), 0); return () => clearTimeout(t); }
    let vivo = true;
    const t = setTimeout(() => { void buscarPessoas(q).then((r) => { if (vivo) setAchados(r); }); }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [q]);

  const amigos = vinculos.filter((v) => v.relation === "friend");
  const pedidos = vinculos.filter((v) => v.relation === "incoming");
  const enviados = new Set(vinculos.filter((v) => v.relation === "outgoing" || v.relation === "friend").map((v) => v.id));
  const online = amigos.filter((a) => presenca[a.id]);
  const ausentes = amigos.filter((a) => !presenca[a.id]);
  const livres = 4 - membros.filter((m) => m.team !== "spec").length;
  const euMembro = membros.find((m) => m.user_id === eu);

  async function convidar(id: string) {
    if (enviando || espera.falta(id) > 0) return;
    setEnviando(id);
    try {
      if (!sala && !(await criar())) return; // convidar já cria a sala online; se falhar, o aviso já foi mostrado
      const r = await convidarComChecagem(sala, membros, id);
      const quem = vinculos.find((v) => v.id === id);
      if (r.ok) { espera.iniciar(id); somAviso("enviado"); onAviso(`Convite enviado para ${quem ? nomeDe(quem) : "seu amigo"}. Ele recebe um aviso com som.`); }
      else { somAviso("erro"); onAviso(r.aviso); }
    } finally { setEnviando(null); }
  }
  const rotuloConvite = (id: string, base: string) => (enviando === id ? "Enviando…" : espera.falta(id) > 0 ? `De novo em ${segundos(espera.falta(id))}` : base);
  async function copiar() {
    if (!sala) return;
    const url = `${window.location.origin}/arena?sala=${sala.code}`;
    try { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { onAviso(`Código da sala: ${sala.code}`); }
  }
  async function time(t: TimeSala) {
    const r = await meuEstado(null, t, null);
    if (!r.ok) onAviso(r.aviso);
  }

  const nomeDe = (p: { username: string | null; display_name: string }) => (p.username ? `@${p.username}` : p.display_name || "Jogador");

  const Linha = ({ p, extra }: { p: PessoaBusca; extra: React.ReactNode }) => (
    <li className="ar-soc-row">
      <span className="ar-soc-dot" data-on={presenca[p.id] ? "1" : "0"} aria-hidden="true" />
      <div><b>{nomeDe(p)}</b><small>{presenca[p.id] ? textoDe(p.id) : "Ausente"}</small></div>
      {extra}
    </li>
  );

  return (
    <div className="ar-soc-bg" onClick={onClose}>
      <aside className="ar-soc" role="dialog" aria-modal="true" aria-label="Social" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Social</h2>
          <button type="button" onClick={onClose} aria-label="Fechar">Fechar</button>
        </header>
        <nav role="tablist" aria-label="Abas sociais">
          <button type="button" role="tab" aria-selected={aba === "amigos"} onClick={() => setAba("amigos")}>Amigos</button>
          <button type="button" role="tab" aria-selected={aba === "adicionar"} onClick={() => setAba("adicionar")}>
            Adicionar{pedidos.length > 0 && <i className="ar-soc-badge" aria-label={`${pedidos.length} pedidos`}>{pedidos.length}</i>}
          </button>
          <button type="button" role="tab" aria-selected={aba === "sala"} onClick={() => setAba("sala")}>Sala</button>
        </nav>

        {!logado && (
          <div className="ar-soc-empty"><p>Entre na sua conta do Cronoverso para jogar com amigos.</p><Link className="ar-soc-cta" href="/conta">Entrar</Link></div>
        )}

        {logado && aba === "amigos" && (
          <div className="ar-soc-body">
            <h3>Online · Na Arena <em>{online.length}</em></h3>
            <ul>
              {online.map((a) => <Linha key={a.id} p={a} extra={
                <button type="button" className="ar-soc-btn" data-done={espera.falta(a.id) > 0 ? "1" : "0"} aria-busy={enviando === a.id} disabled={enviando === a.id || espera.falta(a.id) > 0 || (!!sala && livres <= 0 && membros.length >= 12)} onClick={() => convidar(a.id)}>
                  {rotuloConvite(a.id, "Convidar para Sala")}
                </button>} />)}
              {online.length === 0 && <li className="ar-soc-none">Nenhum amigo online agora.</li>}
            </ul>
            <h3>Ausentes · Offline <em>{ausentes.length}</em></h3>
            <ul>{ausentes.map((a) => <Linha key={a.id} p={a} extra={null} />)}</ul>
            {sala && souHost && livres > 0 && (
              <div className="ar-soc-bot">
                <h3>Completar com bot</h3>
                <div className="ar-soc-heroes">
                  {HERO_ORDER.map((h) => <button key={h} type="button" onClick={async () => { const r = await adicionarBot(h, null); if (!r.ok) onAviso(r.aviso); }}>{HEROES[h].nome}</button>)}
                </div>
              </div>
            )}
          </div>
        )}

        {logado && aba === "adicionar" && (
          <div className="ar-soc-body">
            <label className="ar-soc-search"><span>Buscar por @username</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="@fulano" autoComplete="off" spellCheck={false} /></label>
            <ul>
              {achados.map((p) => <Linha key={p.id} p={p} extra={
                enviados.has(p.id) ? <span className="ar-soc-tag">{amigos.some((a) => a.id === p.id) ? "Amigos ✓" : "Enviado"}</span> :
                  <button type="button" className="ar-soc-btn" onClick={async () => { const r = await pedirAmizade(p.username ?? ""); somAviso(r === "sent" || r === "accepted" ? "enviado" : "erro"); onAviso(r === "sent" ? `Pedido de amizade enviado para ${nomeDe(p)}.` : r === "accepted" ? `Agora você e ${nomeDe(p)} são amigos.` : r === "already" ? "Vocês já são amigos ou já há um pedido." : "Não deu certo."); void recarregar(); }}>Adicionar</button>} />)}
              {q.trim().length >= 2 && achados.length === 0 && <li className="ar-soc-none">Ninguém com esse @.</li>}
            </ul>
            <h3>Pedidos pendentes {pedidos.length > 0 && <i className="ar-soc-badge">{pedidos.length}</i>}</h3>
            <ul>
              {pedidos.map((p) => <Linha key={p.id} p={p} extra={
                <span className="ar-soc-duo">
                  <button type="button" className="ar-soc-btn" onClick={async () => { const ok = await responderPedido(p.id, true); somAviso(ok ? "ok" : "erro"); onAviso(ok ? `Agora você e ${nomeDe(p)} são amigos.` : "Não deu para aceitar agora."); void recarregar(); }}>Aceitar</button>
                  <button type="button" className="ar-soc-btn ghost" onClick={async () => { const ok = await responderPedido(p.id, false); onAviso(ok ? "Pedido recusado." : "Não deu para recusar agora."); void recarregar(); }}>Recusar</button>
                </span>} />)}
              {pedidos.length === 0 && <li className="ar-soc-none">Sem pedidos pendentes.</li>}
            </ul>
          </div>
        )}

        {logado && aba === "sala" && (
          <div className="ar-soc-body">
            <h3>{sala ? `Na sala · ${membros.filter((m) => m.team !== "spec").length}/4` : "Sala"}</h3>
            {sala ? (
              <ul>
                {membros.map((m) => {
                  const amigo = amigos.find((a) => a.id === m.user_id);
                  const nome = m.bot_name ? `${m.bot_name} (bot)` : m.user_id === eu ? "Você" : amigo ? `@${amigo.username ?? "amigo"}` : "Jogador";
                  const lugar = m.team === "spec" ? "Espectador" : m.team === "a" ? "Time Azul" : m.team === "b" ? "Time Vermelho" : "Jogador";
                  return (
                    <li key={m.id} className="ar-soc-row">
                      <span className="ar-soc-dot" data-on="1" aria-hidden="true" />
                      <div><b>{nome}{m.user_id === sala.host ? " · Host" : ""}</b><small>{HEROES[m.hero as HeroId]?.nome ?? ""} · {lugar}{m.ready ? " · Pronto" : ""}</small></div>
                      {souHost && m.user_id !== eu ? <button type="button" className="ar-soc-btn ghost" onClick={async () => { const r = await removerMembro(m.id); if (!r.ok) onAviso(r.aviso); }}>Remover</button> : <span />}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="ar-soc-none">Você está offline. Convide um amigo e a sala online é criada na hora; se sair dela, você volta a ficar offline.</p>}

            <h3>Convidar amigos <em>{online.length}</em></h3>
            <ul>
              {online.filter((a) => !membros.some((m) => m.user_id === a.id)).map((a) => <Linha key={a.id} p={a} extra={
                <button type="button" className="ar-soc-btn" data-done={espera.falta(a.id) > 0 ? "1" : "0"} aria-busy={enviando === a.id} disabled={enviando === a.id || espera.falta(a.id) > 0} onClick={() => convidar(a.id)}>
                  {rotuloConvite(a.id, "Convidar")}
                </button>} />)}
              {online.length === 0 && <li className="ar-soc-none">Nenhum amigo online agora.</li>}
            </ul>

            {sala && (
              <>
                <h3>Seu lugar</h3>
                <div className="ar-soc-teams" role="group" aria-label="Time">
                  {sala.mode === "caos" || sala.mode === "horda"
                    ? <button type="button" aria-pressed={euMembro?.team !== "spec"} onClick={() => time(sala.mode === "caos" ? "ffa" : "coop")}>Jogador</button>
                    : (<>
                      <button type="button" data-t="a" aria-pressed={euMembro?.team === "a"} onClick={() => time("a")}>Time Azul</button>
                      <button type="button" data-t="b" aria-pressed={euMembro?.team === "b"} onClick={() => time("b")}>Time Vermelho</button>
                    </>)}
                  <button type="button" aria-pressed={euMembro?.team === "spec"} onClick={() => time("spec")}>Espectador</button>
                </div>
                <button type="button" className="ar-soc-cta" onClick={copiar}>{copiado ? "Link copiado ✓" : "Copiar link de convite"}</button>
                <button type="button" className="ar-soc-btn ghost" onClick={async () => { await sairDaSala(); onClose(); }}>Sair da sala</button>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
