"use client";

import Link from "next/link";
import type { Biografia as Dados, Bloco } from "@/lib/biografia";
import type { Titulo } from "@/lib/cronoverso";
import { Capa } from "./Capa";
import { Revelar } from "./Revelar";

const Texto = ({ bloco }: { bloco: Bloco }) => (
  <>
    <h4>{bloco.subtitulo}</h4>
    {bloco.paragrafos.map((p, i) => <p key={i}>{p}</p>)}
  </>
);

type Props = {
  dados: Dados;
  /** Títulos do personagem, na ordem da história. */
  titulos: Titulo[];
  visto: (id: string) => boolean;
  /** Falso para participação surpresa de título não marcado. */
  liberado: (id: string) => boolean;
};

export function Biografia({ dados, titulos, visto, liberado }: Props) {
  // Na ordem da história; os de participação surpresa vão para o fim, para não entregar onde acontecem.
  const capitulos = titulos.flatMap((t) => dados.telas.filter((c) => c.titulo === t.id).map((c) => ({ t, c })));
  const ordenados = capitulos.toSorted((a, b) => Number(!liberado(a.t.id)) - Number(!liberado(b.t.id)));
  return (
    <div className="biografia">
      {!!ordenados.length && (
        <section>
          <h2>Nos filmes e séries</h2>
          {ordenados.map(({ t, c }) => (
            <Revelar key={t.id} liberado={liberado(t.id)} aviso="Há uma participação surpresa.">
              <article>
                <header>
                  <Link href={`/titulo/${t.id}`} tabIndex={-1} aria-hidden="true"><Capa titulo={t} className="mini" /></Link>
                  <h3><Link href={`/titulo/${t.id}`}>{t.titulo}</Link></h3>
                </header>
                <Revelar liberado={visto(t.id)} aviso="Marque este título como visto para ler.">
                  <div className="artigo"><Texto bloco={c} /></div>
                </Revelar>
              </article>
            </Revelar>
          ))}
        </section>
      )}
      <section>
        <h2>Nos quadrinhos</h2>
        <p className="meta">Primeira aparição: {dados.quadrinhos.estreia} · Criação: {dados.quadrinhos.criadores}</p>
        <Revelar liberado={false} aviso="A história dos quadrinhos conta reviravoltas, algumas usadas nos filmes.">
          <article className="artigo">
            {dados.quadrinhos.blocos.map((b) => <Texto key={b.subtitulo} bloco={b} />)}
          </article>
        </Revelar>
      </section>
      <footer className="fontes">
        <b>Fontes consultadas</b>
        {dados.fontes.map((f) => <a key={f} href={f} target="_blank" rel="noreferrer">{decodeURIComponent(f.split("/").pop()!).replaceAll("_", " ")} ↗</a>)}
      </footer>
    </div>
  );
}
