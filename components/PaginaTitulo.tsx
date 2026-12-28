"use client";

import Link from "next/link";
import { aparicaoLiberada, jaEstreou, podeMostrar, type Personagem, type Ponte, type Titulo } from "@/lib/cronoverso";
import { useHoje, useVistos } from "@/lib/progresso";
import { Capa, corDaFase } from "./Capa";
import { Retrato } from "./Retrato";
import { usarPoder } from "./Poderes";
import { Revelar } from "./Revelar";
import { GuiaTitulo } from "./GuiaTitulo";
import type { Guia } from "@/data/guia";
import { resumo } from "./resumo";
import { TMDB } from "@/lib/imagens";

type Props = {
  titulo: Titulo;
  pontes: Ponte[];
  elenco: Personagem[];
  nomes: Record<string, string>;
  guia?: Guia;
  capitulo: number;
  anterior?: string;
  seguinte?: string;
};

export function PaginaTitulo({ titulo, pontes, elenco, nomes, guia, capitulo, anterior, seguinte }: Props) {
  const { vistos, alternar } = useVistos();
  const hoje = useHoje();
  const estreou = hoje === "" || jaEstreou(titulo, hoje);
  const visto = vistos.has(titulo.id);
  const cor = corDaFase(titulo.fase);

  return (
    <main className="pagina ficha" style={{ "--cor": cor } as React.CSSProperties}>
      <aside className="ficha-capa">
        <Capa titulo={titulo} />
      </aside>
      <div className="ficha-corpo">
        <Link href="/" className="voltar">← Trilha</Link>
        <p className="sobrelinha">Capítulo {capitulo} da cronologia{titulo.fase ? ` · Fase ${titulo.fase}` : ""}</p>
        <h1>{titulo.titulo}</h1>
        <p className="meta">{titulo.original} · {resumo(titulo)}</p>
        {!!TMDB[titulo.id]?.notas?.length && (
          <p className="meta">{TMDB[titulo.id]!.notas!.map((n) => `${n.fonte}: ${n.nota}`).join(" · ")} (via OMDb)</p>
        )}
        <button
          type="button"
          className="botao"
          disabled={!estreou}
          aria-pressed={visto}
          onClick={(e) => {
            if (!visto) usarPoder("impacto", e.clientX, e.clientY);
            alternar(titulo.id);
          }}
        >
          {!estreou ? "Ainda não estreou" : visto ? "Visto. Desmarcar" : "Marcar como visto"}
        </button>

        {TMDB[titulo.id]?.sinopse && <p className="intro">{TMDB[titulo.id]!.sinopse}</p>}

        <section>
          <h2>Antes de dar play</h2>
          {guia && <ul className="dicas">{guia.antes.map((d) => <li key={d}>{d}</li>)}</ul>}
          {!guia && pontes.length === 0 && <p className="meta">Ainda não escrevemos o guia deste título.</p>}
          {pontes.map((ponte) => (
            <Revelar
              key={ponte.texto}
              liberado={podeMostrar(ponte.exige, vistos)}
              aviso={`Spoiler de: ${ponte.exige.filter((id) => !vistos.has(id)).map((id) => nomes[id]).join(", ")}.`}
            >
              <p className="ponte">{ponte.texto}</p>
            </Revelar>
          ))}
        </section>

        {guia && <GuiaTitulo guia={guia} visto={visto} nomes={nomes} serie={titulo.tipo === "serie"} />}

        <section>
          <h2>Quem aparece</h2>
          {elenco.length === 0 && <p className="meta">Ainda não cadastramos os personagens deste título.</p>}
          <ul className="elenco">
            {elenco.map((p) => (
              <li key={p.id}>
                <Revelar liberado={aparicaoLiberada(p.aparicoes.find((a) => a.titulo === titulo.id)!, vistos)} aviso="Participação surpresa.">
                  <Link href={`/personagens/${p.id}`} className="pessoa" onClick={(e) => usarPoder(p.poder, e.clientX, e.clientY)}>
                    <Retrato personagem={p} />
                    <span><b>{p.codinome}</b><small>{p.nome} · {p.lado}</small></span>
                  </Link>
                </Revelar>
              </li>
            ))}
          </ul>
        </section>

        <nav className="vizinhos" aria-label="Seguir na cronologia">
          {anterior ? <Link href={`/titulo/${anterior}`}><small>← Anterior</small>{nomes[anterior]}</Link> : <span />}
          {seguinte && <Link href={`/titulo/${seguinte}`}><small>Próximo →</small>{nomes[seguinte]}</Link>}
        </nav>
      </div>
    </main>
  );
}
