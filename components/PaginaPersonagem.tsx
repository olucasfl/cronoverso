"use client";

import Link from "next/link";
import { Dialogo } from "./Dialogo";
import { Biografia } from "./Biografia";
import type { Biografia as DadosDaBiografia } from "@/lib/biografia";
import { useState } from "react";
import { PERSONAGENS } from "@/data/personagens";
import { COR_PODER, type Personagem, type Titulo } from "@/lib/cronoverso";
import { useVistos } from "@/lib/progresso";
import { useLiberacao } from "@/lib/preferencias";
import { Abas } from "./Abas";
import { Capa } from "./Capa";
import { Retrato } from "./Retrato";
import { Historia } from "./Historia";
import { LigaPersonagem } from "./Ligacao";
import { COM_HISTORIA, type Heroi } from "@/lib/heroesService";
import { usarPoder } from "./Poderes";
import { Revelar } from "./Revelar";

type Props = { personagem: Personagem; titulos: Titulo[]; heroi?: Heroi; biografia?: DadosDaBiografia; posicaoNoRanking?: number };

const ATRIBUTOS = [["intelligence", "Inteligência"], ["strength", "Força"], ["speed", "Velocidade"], ["durability", "Resistência"], ["power", "Poder"], ["combat", "Combate"]] as const;
const DESTAQUES = 6; // quantos aparecem antes do "Ver todos"

export function PaginaPersonagem({ personagem, titulos, heroi, biografia, posicaoNoRanking }: Props) {
  const { vistos } = useVistos();
  const libera = useLiberacao();
  const [aba, setAba] = useState("geral");
  // Guarda de quem é a janela aberta: ao ir para outro personagem ela não continua aberta.
  const [todos, setTodos] = useState("");
  // Na ordem da história.
  const aparicoes = titulos.flatMap((t) => {
    const aparicao = personagem.aparicoes.find((a) => a.titulo === t.id);
    return aparicao ? [{ t, aparicao }] : [];
  });
  // O cartão inteiro de uma participação surpresa (título e capa) fica trancado. Os trancados vão
  // para o fim, para a posição na linha não entregar onde a surpresa acontece.
  const liberado = (id: string) => {
    const aparicao = personagem.aparicoes.find((a) => a.titulo === id);
    return !aparicao || libera.aparicao(aparicao);
  };
  const posicao = (id: string) => titulos.findIndex((t) => t.id === id) + (liberado(id) ? 0 : titulos.length);
  const telas = aparicoes.toSorted((a, b) => posicao(a.t.id) - posicao(b.t.id));
  // Quem mais divide a tela, contando só participações que já podem aparecer.
  const meus = new Set(aparicoes.filter(({ aparicao }) => libera.aparicao(aparicao)).map(({ t }) => t.id));
  const juntos = PERSONAGENS.filter((p) => p.id !== personagem.id)
    .map((p) => {
      const deles = new Set(p.aparicoes.filter((a) => libera.aparicao(a)).map((a) => a.titulo));
      return { p, onde: aparicoes.filter(({ t }) => meus.has(t.id) && deles.has(t.id)).map(({ t }) => t) };
    })
    .filter((x) => x.onde.length > 0)
    .sort((a, b) => b.onde.length - a.onde.length || a.p.codinome.localeCompare(b.p.codinome, "pt-BR"));
  const temHistoria = heroi && heroi.rank <= COM_HISTORIA;
  const abas: [string, string][] = [
    ["geral", "Geral"],
    ["filmes", "Nos filmes"],
    ...(temHistoria || biografia ? [["historia", "História"] as [string, string]] : []),
    ["aparece", "Aparições"],
  ];

  return (
    <main className="pagina ficha perfil-personagem" style={{ "--cor": COR_PODER[personagem.poder] } as React.CSSProperties}>
      <aside className="ficha-capa retrato">
        <button type="button" aria-label="Usar poder" onClick={(e) => usarPoder(personagem.poder, e.clientX, e.clientY)}>
          <Retrato personagem={personagem} />
        </button>
        <p className="meta">Toque na imagem para usar o poder</p>
      </aside>
      <div className="ficha-corpo">
        <Link href="/personagens" className="voltar">← Personagens</Link>
        <p className="sobrelinha">{personagem.lado}</p>
        <h1>{personagem.codinome}</h1>
        <p className="meta">{personagem.nome} · interpretação de {personagem.ator}</p>

        <Abas rotulo="Sobre o personagem" abas={abas} atual={aba} aoMudar={setAba} />

        <div className="painel-aba" key={aba} id="painel" role="tabpanel" aria-labelledby={`aba-${aba}`}>
          {aba === "geral" && (
            <>
              <p className="intro">{personagem.intro}</p>
              {heroi && (
                <section>
                  <h2>Atributos</h2>
                  <ul className="barras">
                    {ATRIBUTOS.map(([chave, rotulo], i) => (
                      <li key={chave}>
                        <span>{rotulo}</span>
                        <i><i style={{ width: `${heroi.atributos[chave] ?? 0}%`, animationDelay: `${i * 0.07}s` }} /></i>
                        <b>{heroi.atributos[chave] ?? "?"}</b>
                      </li>
                    ))}
                  </ul>
                  <Link href="/ranking" className="fonte">{posicaoNoRanking ? `#${posicaoNoRanking} no ranking de filmes e séries` : "Ver o ranking"} →</Link>
                </section>
              )}
              {juntos.length > 0 && (
                <section>
                  <h2>Divide a tela com</h2>
                  <div className="ligas">{juntos.slice(0, DESTAQUES).map(({ p }) => <LigaPersonagem key={p.id} id={p.id} />)}</div>
                  {juntos.length > DESTAQUES && <button type="button" className="mais" onClick={() => setTodos(personagem.id)}>Ver todos ({juntos.length})</button>}
                </section>
              )}
            </>
          )}

          {aba === "filmes" && (
            <ol className="linha">
              {/* Todas as participações; o texto entra quando há um escrito para o título. */}
              {telas.map(({ t }) => {
                const c = personagem.capitulos.find((x) => x.titulo === t.id);
                return (
                  <li key={t.id}>
                    <Revelar liberado={liberado(t.id)} aviso="Há uma participação surpresa.">
                      <article className="capitulo">
                        <Link href={`/titulo/${t.id}`} className="quadro" tabIndex={-1} aria-hidden="true"><Capa titulo={t} /></Link>
                        <h3><Link href={`/titulo/${t.id}`}>{t.titulo}</Link></h3>
                        {c && (
                          <Revelar liberado={vistos.has(t.id)} aviso="Você ainda não marcou este título.">
                            <p>{c.texto}</p>
                          </Revelar>
                        )}
                      </article>
                    </Revelar>
                  </li>
                );
              })}
            </ol>
          )}

          {/* Uma aba só: o texto escrito por título, quando há; senão, o artigo sobre o personagem. */}
          {aba === "historia" && (biografia
            ? <Biografia dados={biografia} titulos={aparicoes.map(({ t }) => t)} visto={(id) => vistos.has(id)} liberado={liberado} />
            : temHistoria && <Historia slug={heroi.slug} nome={heroi.nome} titulo={personagem.codinome} />)}

          {aba === "aparece" && (
            <>
              <div className="placar">
                {/* Só conta o que já pode aparecer. */}
                <p><b>{[...meus].filter((id) => vistos.has(id)).length}</b> de {meus.size} títulos com {personagem.codinome} já vistos</p>
                <progress max={meus.size || 1} value={[...meus].filter((id) => vistos.has(id)).length} aria-label="Títulos já vistos" />
              </div>
            <ul className="posteres">
              {telas.map(({ t, aparicao }) => (
                <li key={t.id}>
                  <Revelar liberado={libera.aparicao(aparicao)} aviso="Há uma participação surpresa.">
                    <Link href={`/titulo/${t.id}`}>
                      <Capa titulo={t} />
                      <b>{t.titulo}</b>
                      <small>{t.lancamento.slice(0, 4)}{vistos.has(t.id) ? " · ✓ Visto" : ""}</small>
                    </Link>
                  </Revelar>
                </li>
              ))}
            </ul>
            </>
          )}
        </div>
      </div>
      {todos === personagem.id && (
        <Dialogo titulo={`${personagem.codinome} divide a tela com`} fechar={() => setTodos("")}>
          <p className="meta">{juntos.length} personagens, de quem mais aparece junto para quem menos aparece. Participações surpresa de títulos que você não marcou ficam de fora.</p>
          <ul className="juntos">
            {juntos.map(({ p, onde }) => (
              <li key={p.id} onClick={(e) => (e.target as HTMLElement).closest("a") && setTodos("")}>
                <LigaPersonagem id={p.id} />
                <p><b>{onde.length === 1 ? "1 vez" : `${onde.length} vezes`}</b> juntos</p>
                <p className="onde-juntos">
                  {onde.map((t) => <Link key={t.id} href={`/titulo/${t.id}`}>{t.titulo}</Link>)}
                </p>
              </li>
            ))}
          </ul>
        </Dialogo>
      )}
    </main>
  );
}
