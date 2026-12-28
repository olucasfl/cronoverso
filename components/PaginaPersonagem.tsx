"use client";

import Link from "next/link";
import { useState } from "react";
import { PERSONAGENS } from "@/data/personagens";
import { aparicaoLiberada, COR_PODER, type Personagem, type Titulo } from "@/lib/cronoverso";
import { useVistos } from "@/lib/progresso";
import { Capa } from "./Capa";
import { Retrato } from "./Retrato";
import { Historia } from "./Historia";
import { LigaPersonagem, LigaTitulo } from "./Ligacao";
import { COM_HISTORIA, type Heroi } from "@/lib/heroesService";
import { usarPoder } from "./Poderes";
import { Revelar } from "./Revelar";

type Props = { personagem: Personagem; titulos: Titulo[]; heroi?: Heroi };

const ATRIBUTOS = [["intelligence", "Inteligência"], ["strength", "Força"], ["speed", "Velocidade"], ["durability", "Resistência"], ["power", "Poder"], ["combat", "Combate"]] as const;

export function PaginaPersonagem({ personagem, titulos, heroi }: Props) {
  const { vistos } = useVistos();
  const [aba, setAba] = useState("geral");
  // Na ordem da história.
  const aparicoes = titulos.flatMap((t) => {
    const aparicao = personagem.aparicoes.find((a) => a.titulo === t.id);
    return aparicao ? [{ t, aparicao }] : [];
  });
  const capitulos = personagem.capitulos.toSorted((a, b) => titulos.findIndex((t) => t.id === a.titulo) - titulos.findIndex((t) => t.id === b.titulo));
  // Quem mais divide a tela, contando só participações que já podem aparecer.
  const meus = new Set(aparicoes.filter(({ aparicao }) => aparicaoLiberada(aparicao, vistos)).map(({ t }) => t.id));
  const juntos = PERSONAGENS.filter((p) => p.id !== personagem.id)
    .map((p) => ({ p, n: p.aparicoes.filter((a) => meus.has(a.titulo) && aparicaoLiberada(a, vistos)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  const temHistoria = heroi && heroi.rank <= COM_HISTORIA;
  const abas = [
    ["geral", "Visão geral"],
    ["filmes", `Nos filmes (${capitulos.length})`],
    ...(temHistoria ? [["hq", "Quadrinhos"]] : []),
    ["aparece", `Onde aparece (${aparicoes.length})`],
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

        <div className="abas" role="tablist" aria-label="Sobre o personagem">
          {abas.map(([id, rotulo]) => (
            <button key={id} type="button" role="tab" id={`aba-${id}`} aria-selected={aba === id} aria-controls="painel" onClick={() => setAba(id)}>{rotulo}</button>
          ))}
        </div>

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
                  <Link href="/ranking" className="fonte">#{heroi.rank} no ranking geral · {heroi.powerScore} pts →</Link>
                </section>
              )}
              {juntos.length > 0 && (
                <section>
                  <h2>Divide a tela com</h2>
                  <div className="ligas">{juntos.map(({ p }) => <LigaPersonagem key={p.id} id={p.id} />)}</div>
                </section>
              )}
            </>
          )}

          {aba === "filmes" && (
            <ol className="linha">
              {capitulos.map((c) => {
                const t = titulos.find((x) => x.id === c.titulo)!;
                return (
                  <li key={c.titulo}>
                    <article className="capitulo">
                      <Capa titulo={t} className="quadro" />
                      <h3><Link href={`/titulo/${t.id}`}>{t.titulo}</Link></h3>
                      <Revelar liberado={vistos.has(t.id)} aviso="Você ainda não marcou este título.">
                        <p>{c.texto}</p>
                      </Revelar>
                    </article>
                  </li>
                );
              })}
            </ol>
          )}

          {aba === "hq" && temHistoria && <Historia slug={heroi.slug} nome={heroi.nome} titulo={personagem.codinome} />}

          {aba === "aparece" && (
            <ul className="elenco">
              {aparicoes.map(({ t, aparicao }) => (
                <li key={t.id}>
                  <Revelar liberado={aparicaoLiberada(aparicao, vistos)} aviso="Há uma participação surpresa.">
                    <LigaTitulo id={t.id} />
                  </Revelar>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
