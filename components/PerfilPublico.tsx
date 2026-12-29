"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { supabase, useSessao } from "@/lib/conta";
import { bloquear, denunciar, fichaPublica, pedirAmizade, removerAmigo, responderPedido } from "@/lib/social/friends";
import { entrouEm, porcentagemTrilha, resumoArena } from "@/lib/social/ficha";
import type { FichaPublica } from "@/lib/social/types";
import { Retrato } from "./Retrato";

const TOTAL = (titulos as unknown[]).length;

export function PerfilPublico({ username }: { username: string }) {
  const sessao = useSessao();
  const [ficha, setFicha] = useState<FichaPublica | null | undefined>(undefined);
  const [aviso, setAviso] = useState("");

  const [volta, setVolta] = useState(0);
  const carregar = useCallback(async () => setVolta((n) => n + 1), []);
  // recarrega quando a sessão resolve (a relação de amizade depende de quem está olhando)
  useEffect(() => {
    if (sessao === undefined) return;
    let vivo = true;
    void fichaPublica(username).then((f) => { if (vivo) setFicha(f); });
    return () => { vivo = false; };
  }, [sessao, username, volta]);

  if (!supabase) return <p className="meta">As contas ainda não estão ativas neste ambiente.</p>;
  if (ficha === undefined) return <p className="meta" role="status">Carregando perfil…</p>;
  if (ficha === null) {
    return (
      <section className="perfil-publico vazio">
        <h1>Perfil não encontrado</h1>
        <p className="meta">Não existe ninguém com o @{username}, ou o perfil não está disponível.</p>
        <Link href="/" className="mais">Voltar ao início</Link>
      </section>
    );
  }

  async function agir(f: () => Promise<unknown>, ok: string) {
    setAviso("");
    await f();
    setAviso(ok);
    await carregar();
  }
  return <FichaView ficha={ficha} logado={!!sessao} aviso={aviso} agir={agir} />;
}

export function FichaView({ ficha, logado, aviso, agir }: { ficha: FichaPublica; logado: boolean; aviso: string; agir: (f: () => Promise<unknown>, ok: string) => void }) {
  const avatar = PERSONAGENS.find((p) => p.id === ficha.avatar) ?? PERSONAGENS[0];
  const nome = ficha.display_name || `@${ficha.username}`;

  return (
    <section className="perfil-publico">
      <header className="cabecalho-perfil">
        <div className="foto"><Retrato key={avatar.id} personagem={avatar} /></div>
        <div>
          <h1>{nome}</h1>
          <p className="meta">@{ficha.username}{ficha.created_at ? ` · no Cronoverso desde ${entrouEm(ficha.created_at)}` : ""}</p>
          {ficha.bio && <p>{ficha.bio}</p>}
        </div>
      </header>

      <div className="acoes-perfil" role="group" aria-label="Ações">
        {ficha.relation === "self" && <Link className="mais" href="/conta">Editar meu perfil</Link>}
        {ficha.relation === "anon" && <Link className="botao" href="/conta">Entrar para adicionar</Link>}
        {ficha.relation === "none" && <button type="button" className="botao" onClick={() => agir(() => pedirAmizade(ficha.username), "Pedido enviado.")}>Adicionar amigo</button>}
        {ficha.relation === "outgoing" && <button type="button" className="secundario" onClick={() => agir(() => removerAmigo(ficha.id), "Pedido cancelado.")}>Pedido enviado · cancelar</button>}
        {ficha.relation === "incoming" && (
          <>
            <button type="button" className="botao" onClick={() => agir(() => responderPedido(ficha.id, true), "Agora vocês são amigos.")}>Aceitar pedido</button>
            <button type="button" className="secundario" onClick={() => agir(() => responderPedido(ficha.id, false), "Pedido recusado.")}>Recusar</button>
          </>
        )}
        {ficha.relation === "friend" && <button type="button" className="secundario" onClick={() => agir(() => removerAmigo(ficha.id), "Amizade desfeita.")}>Amigos ✓ · desfazer</button>}
        {logado && ficha.relation !== "self" && (
          <details className="mais-opcoes">
            <summary>Mais</summary>
            <button type="button" onClick={() => agir(() => bloquear(ficha.id), "Usuário bloqueado.")}>Bloquear</button>
            <button type="button" onClick={() => { const m = window.prompt("Conte o motivo da denúncia (mín. 3 letras):"); if (m && m.trim().length >= 3) void agir(() => denunciar(ficha.id, m), "Denúncia enviada."); }}>Denunciar</button>
          </details>
        )}
      </div>
      <p role="status" className="meta aviso-perfil">{aviso}</p>

      <div className="cartoes-perfil">
        <article className="cartao-perfil">
          <h2>Trilha do Cronoverso</h2>
          {ficha.trail_visible && ficha.titles_seen !== null ? (
            <>
              <p className="grande">{ficha.titles_seen}<small> de {TOTAL} títulos</small></p>
              <div className="barra-perfil" role="img" aria-label={`${porcentagemTrilha(ficha.titles_seen, TOTAL)}% da trilha`}><i style={{ width: `${porcentagemTrilha(ficha.titles_seen, TOTAL)}%` }} /></div>
            </>
          ) : <p className="meta">Este progresso é privado.</p>}
        </article>

        <article className="cartao-perfil">
          <h2>Arena de Heróis</h2>
          {ficha.arena_visible && ficha.arena ? <EstatisticasArena a={ficha.arena} /> : <p className="meta">As estatísticas da Arena são privadas.</p>}
        </article>
      </div>
    </section>
  );
}

function EstatisticasArena({ a }: { a: NonNullable<FichaPublica["arena"]> }) {
  const { taxa, kd } = resumoArena(a);
  const itens: [string, string | number][] = [["Partidas", a.matches], ["Vitórias", a.wins], ["Taxa de vitória", `${taxa}%`], ["Abates", a.kills], ["Abates por morte", kd], ["Maior onda na Horda", a.best_wave]];
  return (
    <dl className="stats-arena">
      {itens.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}
