"use client";

import Link from "next/link";
import { useState } from "react";
import { aparicaoLiberada, jaEstreou, podeMostrar, type Personagem, type Ponte, type Titulo } from "@/lib/cronoverso";
import { useHoje, useVistos } from "@/lib/progresso";
import { Capa, corDaFase } from "./Capa";
import { Abas } from "./Abas";
import { LigaPersonagem } from "./Ligacao";
import { Cena } from "./Trailer";
import { usarPoder } from "./Poderes";
import { Revelar } from "./Revelar";
import { DepoisDoPlay, HqsDoTitulo } from "./GuiaTitulo";
import type { Guia } from "@/data/guia";
import titulos from "@/data/titulos.json";
import { resumo } from "./resumo";
import { TMDB } from "@/lib/imagens";

const PORID = new Map((titulos as Titulo[]).map((t) => [t.id, t]));

/** Anterior e próximo na trilha, com o pôster. */
function Vizinho({ id, rotulo, nome }: { id: string; rotulo: string; nome: string }) {
  return (
    <Link href={`/titulo/${id}`}>
      <Capa titulo={PORID.get(id)!} className="mini" />
      <span><small>{rotulo}</small>{nome}</span>
    </Link>
  );
}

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
  const ficha = TMDB[titulo.id];
  const [aba, setAba] = useState("antes");
  const abas: [string, string][] = [
    ["antes", "Antes"],
    ...(guia ? [["depois", "Depois"] as [string, string]] : []),
    ["elenco", "Elenco"],
    ...(guia?.hqs.length ? [["hq", "Quadrinhos"] as [string, string]] : []),
  ];

  return (
    <main className={`pagina ficha ficha-titulo${ficha?.fundo ? " com-fundo" : ""}`} style={{ "--cor": cor } as React.CSSProperties}>
      <Cena fundo={ficha?.fundo} trailer={ficha?.trailer} nome={titulo.titulo} />
      <aside className="ficha-capa">
        <Capa titulo={titulo} />
      </aside>
      <div className="ficha-corpo">
        <Link href="/" className="voltar">← Trilha</Link>
        <p className="sobrelinha">Capítulo {capitulo} da trilha{titulo.fase ? ` · Fase ${titulo.fase}` : ""}</p>
        <h1>{titulo.titulo}</h1>
        <p className="meta">{titulo.original} · {resumo(titulo)}</p>
        {!!ficha?.notas?.length && (
          <p className="meta">{ficha.notas.map((n) => `${n.fonte}: ${n.nota}`).join(" · ")} (via OMDb)</p>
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
          {!estreou ? "Ainda não estreou" : visto ? "✓ Visto · desmarcar" : "Marcar como visto"}
        </button>

        <Abas rotulo="Sobre este título" abas={abas} atual={aba} aoMudar={setAba} />

        <div className="painel-aba" key={aba} id="painel" role="tabpanel" aria-labelledby={`aba-${aba}`}>
          {aba === "antes" && (
            <>
              {ficha?.sinopse && <p className="intro">{ficha.sinopse}</p>}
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
            </>
          )}

          {aba === "depois" && guia && <DepoisDoPlay guia={guia} visto={visto} serie={titulo.tipo === "serie"} />}

          {aba === "elenco" && (
            <section>
              <h2>Quem aparece</h2>
              {elenco.length === 0 && <p className="meta">Ainda não cadastramos os personagens deste título.</p>}
              <ul className="elenco">
                {elenco.map((p) => (
                  <li key={p.id}>
                    <Revelar liberado={aparicaoLiberada(p.aparicoes.find((a) => a.titulo === titulo.id)!, vistos)} aviso="Participação surpresa.">
                      <LigaPersonagem id={p.id} />
                    </Revelar>
                  </li>
                ))}
              </ul>
              {!!ficha?.elenco?.length && (
                <>
                  <h2>Atores e papéis</h2>
                  <Revelar liberado={visto} aviso="Os nomes dos papéis podem entregar participações surpresa.">
                    <ul className="atores">
                      {ficha.elenco.map((a) => (
                        <li key={`${a.ator}-${a.papel}`}>
                          {a.foto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={a.foto} alt="" loading="lazy" />
                          ) : (
                            <span className="sem-foto" aria-hidden="true">{a.ator.charAt(0)}</span>
                          )}
                          <b>{a.ator}</b>
                          <small>{a.papel.replace("(voice)", "(voz)")}</small>
                        </li>
                      ))}
                    </ul>
                  </Revelar>
                </>
              )}
            </section>
          )}

          {aba === "hq" && guia && <HqsDoTitulo guia={guia} />}
        </div>

        <nav className="vizinhos" aria-label="Seguir na cronologia">
          {anterior ? <Vizinho id={anterior} rotulo="← Anterior" nome={nomes[anterior]} /> : <span />}
          {seguinte && <Vizinho id={seguinte} rotulo="Próximo →" nome={nomes[seguinte]} />}
        </nav>
      </div>
    </main>
  );
}
