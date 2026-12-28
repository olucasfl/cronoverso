"use client";

import Link from "next/link";
import { aparicaoLiberada, COR_PODER, type Personagem, type Titulo } from "@/lib/cronoverso";
import { useVistos } from "@/lib/progresso";
import { Capa } from "./Capa";
import { Retrato } from "./Retrato";
import { usarPoder } from "./Poderes";
import { Revelar } from "./Revelar";
import { resumo } from "./resumo";

export function PaginaPersonagem({ personagem, titulos }: { personagem: Personagem; titulos: Titulo[] }) {
  const { vistos } = useVistos();
  // Na ordem da história.
  const aparicoes = titulos.flatMap((t) => {
    const aparicao = personagem.aparicoes.find((a) => a.titulo === t.id);
    return aparicao ? [{ t, aparicao }] : [];
  });

  return (
    <main className="pagina ficha" style={{ "--cor": COR_PODER[personagem.poder] } as React.CSSProperties}>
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
        <p className="intro">{personagem.intro}</p>

        <section>
          <h2>A história, filme a filme</h2>
          {personagem.capitulos
            .toSorted((a, b) => titulos.findIndex((t) => t.id === a.titulo) - titulos.findIndex((t) => t.id === b.titulo))
            .map((c) => {
              const t = titulos.find((x) => x.id === c.titulo)!;
              return (
                <article key={c.titulo} className="capitulo">
                  <Capa titulo={t} className="quadro" />
                  <h3><Link href={`/titulo/${t.id}`}>{t.titulo}</Link></h3>
                  <Revelar liberado={vistos.has(t.id)} aviso="Você ainda não marcou este título.">
                    <p>{c.texto}</p>
                  </Revelar>
                </article>
              );
            })}
        </section>

        <section>
          <h2>Onde aparece</h2>
          <ul className="elenco">
            {aparicoes.map(({ t, aparicao }) => (
              <li key={t.id}>
                <Revelar liberado={aparicaoLiberada(aparicao, vistos)} aviso="Há uma participação surpresa.">
                  <Link href={`/titulo/${t.id}`} className="pessoa">
                    <Capa titulo={t} className="mini" />
                    <span><b>{t.titulo}</b><small>{vistos.has(t.id) ? "Visto · " : ""}{resumo(t)}</small></span>
                  </Link>
                </Revelar>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
