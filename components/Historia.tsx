"use client";

import { useEffect, useState } from "react";
import { cachedFetch, DIA, type Origem } from "@/lib/requestManager";
import type { Historia as Dados } from "@/lib/wiki";
import { Revelar } from "./Revelar";

const SELO: Record<Origem, string> = { rede: "", cache: "Salva neste aparelho", offline: "Offline: cópia salva" };

/** História sob demanda. Só monte quando a pessoa abrir um personagem. */
export function Historia({ slug, nome }: { slug: string; nome: string }) {
  const [estado, setEstado] = useState<{ slug: string; dados?: Dados; origem?: Origem; erro?: boolean }>({ slug });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const controle = new AbortController();
    const busca = new URLSearchParams({ name: nome, publisher: "Marvel Comics" });
    cachedFetch<Dados>(
      `historia:${slug}`,
      async (signal) => {
        const r = await fetch(`/api/heroes/${slug}/story?${busca}`, { signal });
        if (!r.ok) throw new Error(`status ${r.status}`);
        return r.json();
      },
      30 * DIA,
      { signal: controle.signal },
    ).then(
      ({ dados, origem }) => setEstado({ slug, dados, origem }),
      () => !controle.signal.aborted && setEstado({ slug, erro: true }),
    );
    return () => controle.abort();
  }, [slug, nome, tentativa]);

  const atual = estado.slug === slug ? estado : { slug };
  if (atual.erro)
    return (
      <p className="meta">
        Não deu para carregar a história agora.{" "}
        <button type="button" className="fonte" onClick={() => { setEstado({ slug }); setTentativa(tentativa + 1); }}>Tentar de novo</button>
      </p>
    );
  if (!atual.dados) return <div className="esqueleto" role="status" aria-label="Carregando história"><i /><i /><i /><i /></div>;
  if (!atual.dados.found) return <p className="meta">Não achamos um artigo confiável sobre este personagem.</p>;

  return (
    <Revelar liberado={false} aviso="A história completa conta reviravoltas dos quadrinhos e dos filmes.">
      <div className="historia">
        {SELO[atual.origem!] && <span className="selo">{SELO[atual.origem!]}</span>}
        {atual.dados.sections.map((s, i) => (
          <details key={s.title} open={i === 0}>
            <summary>{s.title}</summary>
            <p>{s.content}</p>
          </details>
        ))}
        <p className="meta">
          Texto de <a href={atual.dados.url!} target="_blank" rel="noreferrer">{atual.dados.source}</a>, sob{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br" target="_blank" rel="noreferrer">CC BY-SA</a>.
        </p>
      </div>
    </Revelar>
  );
}
