"use client";

import Link from "next/link";
import { useState } from "react";
import { jaEstreou, type Personagem, type Ponte, type Titulo } from "@/lib/cronoverso";
import { useHoje, useVistos } from "@/lib/progresso";
import { useLiberacao } from "@/lib/preferencias";
import { Capa, corDaFase } from "./Capa";
import { Abas } from "./Abas";
import { Cena } from "./Trailer";
import { usarPoder } from "./Poderes";
import { AntesDoPlay, arcosDoTitulo, CenasExtras, Elenco, HqsDoTitulo, NaoExplica } from "./GuiaTitulo";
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
  requer: string[]; // o que vem antes desta história
};

export function PaginaTitulo({ titulo, pontes, elenco, nomes, guia, capitulo, anterior, seguinte, requer }: Props) {
  const { vistos, alternar } = useVistos();
  const libera = useLiberacao();
  const hoje = useHoje();
  const estreou = hoje === "" || jaEstreou(titulo, hoje);
  const visto = vistos.has(titulo.id);
  const cor = corDaFase(titulo.fase);
  const ficha = TMDB[titulo.id];
  const [aba, setAba] = useState("antes");
  const abas: [string, string][] = [
    ["antes", "Antes de dar play"],
    ...(guia ? [["cenas", "Cenas extras"], ["explica", "O que não explica"]] as [string, string][] : []),
    ["elenco", "Elenco"],
    ...(guia?.hqs.length || arcosDoTitulo(titulo.id).length ? [["hq", "Quadrinhos"] as [string, string]] : []),
  ];

  return (
    <main className={`pagina ficha ficha-titulo${ficha?.fundo ? " com-fundo" : ""}`} style={{ "--cor": cor } as React.CSSProperties}>
      <Cena fundo={ficha?.fundo} trailer={ficha?.trailer} nome={titulo.titulo} cuidado={!visto && !libera.todos(requer)} />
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
          {aba === "antes" && <AntesDoPlay titulo={titulo} guia={guia} pontes={pontes} vistos={vistos} />}
          {aba === "cenas" && guia && <CenasExtras guia={guia} visto={visto} serie={titulo.tipo === "serie"} />}
          {aba === "explica" && guia && <NaoExplica titulo={titulo} guia={guia} visto={visto} />}
          {aba === "elenco" && <Elenco titulo={titulo} personagens={elenco} vistos={vistos} />}
          {aba === "hq" && <HqsDoTitulo titulo={titulo} guia={guia} />}
        </div>

        <nav className="vizinhos" aria-label="Seguir na cronologia">
          {anterior ? <Vizinho id={anterior} rotulo="← Anterior" nome={nomes[anterior]} /> : <span />}
          {seguinte && <Vizinho id={seguinte} rotulo="Próximo →" nome={nomes[seguinte]} />}
        </nav>
      </div>
    </main>
  );
}
