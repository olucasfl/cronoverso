"use client";

import { useEffect, useRef } from "react";
import { jaEstreou, podeMostrar, type Ponte, type Titulo } from "@/lib/cronoverso";
import { Capa, corDaFase } from "./Capa";

export const resumo = (t: Titulo) =>
  [
    t.tipo === "filme" ? "Filme" : t.tipo === "serie" ? "Série" : "Especial",
    t.lancamento.slice(0, 4),
    t.minutos ? `${t.minutos} min` : null,
    t.episodios ? `${t.episodios} episódios` : null,
  ]
    .filter(Boolean)
    .join(" · ");

type Props = {
  titulo: Titulo;
  pontes: Ponte[];
  nomes: Map<string, string>;
  vistos: Set<string>;
  hoje: string;
  aoAlternar: (id: string) => void;
  aoFechar: () => void;
};

export function Detalhe({ titulo, pontes, nomes, vistos, hoje, aoAlternar, aoFechar }: Props) {
  const caixa = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!caixa.current?.open) caixa.current?.showModal();
  }, []);

  const estreou = jaEstreou(titulo, hoje);
  const visto = vistos.has(titulo.id);

  return (
    <dialog
      ref={caixa}
      className="detalhe"
      aria-labelledby="detalhe-titulo"
      style={{ "--cor": corDaFase(titulo.fase)[0] } as React.CSSProperties}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => e.target === caixa.current && aoFechar()}
    >
      <div className="detalhe-topo">
        <div className="detalhe-capa" style={{ viewTransitionName: "capa-aberta" }}>
          <Capa titulo={titulo} />
        </div>
        <button type="button" className="fechar" onClick={aoFechar} aria-label="Fechar">
          ×
        </button>
      </div>
      <div className="detalhe-corpo">
        <p className="sobrelinha">{titulo.fase ? `Fase ${titulo.fase}` : "Universo Marvel"}</p>
        <h2 id="detalhe-titulo">{titulo.titulo}</h2>
        <p className="meta">{titulo.original}</p>
        <p className="meta">{resumo(titulo)}</p>

        <h3>Antes de dar play</h3>
        {pontes.length === 0 && <p className="meta">Ainda não escrevemos uma ponte para este título.</p>}
        {pontes.map((ponte) =>
          podeMostrar(ponte.exige, vistos) ? (
            <p key={ponte.texto} className="ponte">
              {ponte.texto}
            </p>
          ) : (
            <p key={ponte.texto} className="ponte trancada">
              Protegido contra spoiler. Abre quando você marcar:{" "}
              {ponte.exige.filter((id) => !vistos.has(id)).map((id) => nomes.get(id)).join(", ")}.
            </p>
          ),
        )}

        <button type="button" className="botao" disabled={!estreou} aria-pressed={visto} onClick={() => aoAlternar(titulo.id)}>
          {!estreou ? "Ainda não estreou" : visto ? "Visto. Desmarcar" : "Marcar como visto"}
        </button>
      </div>
    </dialog>
  );
}
