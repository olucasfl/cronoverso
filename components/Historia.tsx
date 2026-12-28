"use client";

import { useEffect, useState } from "react";
import traducoes from "@/data/historias-pt.json";
import { cachedFetch, DIA, type Origem } from "@/lib/requestManager";
import type { Historia as Dados } from "@/lib/wiki";
import { Revelar } from "./Revelar";

const TRADUZIDO = traducoes as Record<string, string>;
const SELO: Record<Origem, string> = { rede: "", cache: "Salva neste aparelho", offline: "Sem conexão: cópia salva" };
const CURTO = 4; // parágrafos mostrados antes do "Ler mais"

type Bloco = { subtitulo?: string; texto: string };

/** Separa o texto corrido da Wikipédia em subtítulos e parágrafos. */
function blocos(conteudo: string): Bloco[] {
  return conteudo.split("\n").map((l) => l.trim()).filter(Boolean).map((l) =>
    l.length < 80 && !/[.!?:…"”]$/.test(l) ? { subtitulo: l, texto: "" } : { texto: l },
  );
}

function Secao({ conteudo, idioma }: { conteudo: string; idioma?: string }) {
  const [tudo, setTudo] = useState(false);
  const lista = blocos(conteudo);
  const mostrar = tudo ? lista : lista.slice(0, CURTO);
  return (
    <div className="artigo">
      <div className="artigo" lang={idioma}>
      {mostrar.map((b, i) => (b.subtitulo ? <h4 key={i}>{b.subtitulo}</h4> : <p key={i}>{b.texto}</p>))}
      </div>
      {lista.length > CURTO && (
        <button type="button" className="mais" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? "Mostrar menos" : "Ler mais"}</button>
      )}
    </div>
  );
}

/** Nome, idioma e versão da licença de cada fonte. A Wikipédia usa a 4.0; a Marvel Database (Fandom), a 3.0. */
function fonteDe(source: string | null) {
  if (source === "Wikipedia PT") return { nome: "Wikipédia em português", ingles: false, licenca: "4.0" };
  if (source === "Wikipedia EN") return { nome: "Wikipédia em inglês", ingles: true, licenca: "4.0" };
  return { nome: `${source ?? "Fonte externa"} (em inglês)`, ingles: true, licenca: "3.0" };
}

function Artigo({ slug, nome, dados, origem }: { slug: string; nome: string; dados: Dados; origem: Origem }) {
  const [aba, setAba] = useState(0);
  const [original, setOriginal] = useState(false);
  // Vale a fonte que veio nos dados; o que não é a Wikipédia em português está em inglês.
  const fonte = fonteDe(dados.source);
  const ingles = fonte.ingles;
  // As traduções do app foram feitas a partir da Wikipédia em inglês: não valem para outra fonte.
  const traducao = dados.source === "Wikipedia EN" ? TRADUZIDO[slug] : undefined;
  const secoes = traducao && !original ? [{ title: "Resumo", content: traducao }] : dados.sections;
  const atual = secoes[aba] ?? secoes[0];

  return (
    <div className="historia">
      <header>
        <h3>{nome} nos quadrinhos</h3>
        {SELO[origem] && <span className="selo">{SELO[origem]}</span>}
      </header>
      {ingles && !traducao && !original ? (
        <div className="artigo">
          <p>Este artigo só existe em inglês e ainda não foi traduzido.</p>
          <button type="button" className="mais" onClick={() => setOriginal(true)}>Ler em inglês</button>
        </div>
      ) : (
        <>
          {secoes.length > 1 && (
            <div className="indice" role="group" aria-label="Partes da história">
              {secoes.map((s, i) => <button key={s.title} type="button" aria-pressed={atual === s} onClick={() => setAba(i)}>{s.title}</button>)}
            </div>
          )}
          <Secao key={atual.title} conteudo={atual.content} idioma={ingles && !(traducao && !original) ? "en" : undefined} />
        </>
      )}
      <footer className="fontes">
        <b>Fonte</b>
        {dados.url && <a href={dados.url} target="_blank" rel="noreferrer">{fonte.nome} ↗</a>}
        <a href={`https://creativecommons.org/licenses/by-sa/${fonte.licenca}/deed.pt-br`} target="_blank" rel="noreferrer">Licença CC BY-SA ↗</a>
        {traducao && (
          <button type="button" className="mais" onClick={() => { setOriginal(!original); setAba(0); }}>{original ? "Ver tradução" : "Traduzido do inglês · ver original completo"}</button>
        )}
      </footer>
    </div>
  );
}

/** História sob demanda. Só monte quando a pessoa abrir um personagem. */
export function Historia({ slug, nome, titulo = nome }: { slug: string; nome: string; titulo?: string }) {
  const [estado, setEstado] = useState<{ slug: string; dados?: Dados; origem?: Origem; erro?: boolean }>({ slug });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const controle = new AbortController();
    const busca = new URLSearchParams({ name: nome, publisher: "Marvel Comics" });
    cachedFetch<Dados>(
      `historia2:${slug}`,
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
      <Artigo key={slug} slug={slug} nome={titulo} dados={atual.dados} origem={atual.origem!} />
    </Revelar>
  );
}
