"use client";

import { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { jaEstreou, ordenar, progresso, proximo, type Ordem, type Ponte, type Titulo } from "@/lib/cronoverso";
import { useHoje, useVistos } from "@/lib/progresso";
import { Capa, corDaFase } from "./Capa";
import { Detalhe, resumo } from "./Detalhe";

type Filtro = "tudo" | "filme" | "serie";

/** Anima a mudança com View Transitions quando o navegador suporta. */
function comTransicao(mudar: () => void) {
  const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || semMovimento) return mudar();
  document.startViewTransition(() => flushSync(mudar));
}

function seguirCursor(e: React.PointerEvent<HTMLElement>) {
  const area = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--x", `${e.clientX - area.left}px`);
  e.currentTarget.style.setProperty("--y", `${e.clientY - area.top}px`);
}

function Seletor<T extends string>({ rotulo, opcoes, valor, aoMudar }: {
  rotulo: string;
  opcoes: [T, string][];
  valor: T;
  aoMudar: (v: T) => void;
}) {
  return (
    <div className="seletor" role="group" aria-label={rotulo}>
      {opcoes.map(([id, nome]) => (
        <button key={id} type="button" aria-pressed={valor === id} onClick={() => aoMudar(id)}>
          {nome}
        </button>
      ))}
    </div>
  );
}

export function Cronoverso({ titulos, pontes }: { titulos: Titulo[]; pontes: Ponte[] }) {
  const { vistos, alternar } = useVistos();
  const hoje = useHoje();
  const [ordem, setOrdem] = useState<Ordem>("historia");
  const [filtro, setFiltro] = useState<Filtro>("tudo");
  const [aberto, setAberto] = useState<string | null>(null);
  const [saindo, setSaindo] = useState<string | null>(null);

  const pronto = hoje !== "";
  const dia = pronto ? hoje : "9999-12-31";
  const nomes = useMemo(() => new Map(titulos.map((t) => [t.id, t.titulo])), [titulos]);
  const ordenados = useMemo(() => ordenar(titulos, ordem), [titulos, ordem]);
  const visiveis = ordenados.filter(
    (t) => filtro === "tudo" || (filtro === "filme" ? t.tipo === "filme" : t.tipo !== "filme"),
  );
  const geral = progresso(titulos, vistos, dia);
  const seguinte = proximo(visiveis, vistos, dia);
  const porcento = pronto && geral.total ? Math.round((geral.feitos / geral.total) * 100) : 0;
  const tituloAberto = titulos.find((t) => t.id === aberto);

  const abrir = (id: string) => {
    flushSync(() => setSaindo(id));
    comTransicao(() => {
      setSaindo(null);
      setAberto(id);
    });
  };
  const fechar = () => {
    const id = aberto;
    comTransicao(() => {
      setAberto(null);
      setSaindo(id);
    });
    setTimeout(() => setSaindo(null), 600);
  };

  return (
    <main onPointerMove={seguirCursor} className="palco">
      <div className="nevoa" aria-hidden="true" />

      <header className="heroi">
        <p className="sobrelinha">Guia de fã · universo Marvel</p>
        <h1>
          Crono<span>verso</span>
        </h1>
        <p className="chamada">Toda a história na ordem certa, sem spoiler do que você ainda não viu.</p>

        <div className="painel">
          <div className="anel" style={{ "--p": porcento } as React.CSSProperties}>
            <strong>{porcento}%</strong>
            <span>{pronto ? `${geral.feitos} de ${geral.total}` : "carregando"}</span>
          </div>
          {seguinte ? (
            <button type="button" className="seguinte" onClick={() => abrir(seguinte.id)}>
              <Capa titulo={seguinte} />
              <span>
                <small>Próximo da fila</small>
                <b>{seguinte.titulo}</b>
                <small>{resumo(seguinte)}</small>
              </span>
            </button>
          ) : (
            <p className="chamada">Você está em dia.</p>
          )}
          <p className="restante">
            <b>{Math.round(geral.minutosRestantes / 60)} h</b> de filmes pela frente
          </p>
        </div>
      </header>

      <nav className="barra" aria-label="Ordem e filtro">
        <Seletor<Ordem>
          rotulo="Ordem"
          valor={ordem}
          aoMudar={(v) => comTransicao(() => setOrdem(v))}
          opcoes={[["historia", "História"], ["lancamento", "Lançamento"]]}
        />
        <Seletor<Filtro>
          rotulo="Tipo"
          valor={filtro}
          aoMudar={(v) => comTransicao(() => setFiltro(v))}
          opcoes={[["tudo", "Tudo"], ["filme", "Filmes"], ["serie", "Séries"]]}
        />
      </nav>

      <ol className="trilha">
        {visiveis.map((t, i) => {
          const visto = vistos.has(t.id);
          const estreou = !pronto || jaEstreou(t, hoje);
          return (
            <li
              key={t.id}
              className={["item", visto && "visto", t.id === seguinte?.id && "atual", !estreou && "futuro"].filter(Boolean).join(" ")}
              style={{ "--cor": corDaFase(t.fase)[0], viewTransitionName: `item-${t.id}` } as React.CSSProperties}
            >
              <span className="no" aria-hidden="true">{i + 1}</span>
              <article className="cartao" onPointerMove={seguirCursor}>
                <button type="button" className="abrir" onClick={() => abrir(t.id)}>
                  <span className="moldura" style={saindo === t.id ? { viewTransitionName: "capa-aberta" } : undefined}>
                    <Capa titulo={t} />
                  </span>
                  <span className="texto">
                    <b>{t.titulo}</b>
                    <small>{resumo(t)}</small>
                    {pontes.some((p) => p.antesDe === t.id) && <em>Tem ponte</em>}
                    {!estreou && <em>Em breve</em>}
                  </span>
                </button>
                <button
                  type="button"
                  className="check"
                  disabled={!estreou}
                  aria-pressed={visto}
                  aria-label={`Marcar ${t.titulo} como visto`}
                  onClick={() => alternar(t.id)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </button>
              </article>
            </li>
          );
        })}
      </ol>

      <footer>
        <p>
          Projeto de fã, sem vínculo com a Marvel ou a Disney. Dados de base:{" "}
          <a href="https://github.com/AugustoMarcelo/mcuapi">MCUAPI</a>. Por enquanto o seu progresso fica salvo neste aparelho.
        </p>
      </footer>

      {tituloAberto && (
        <Detalhe
          titulo={tituloAberto}
          pontes={pontes.filter((p) => p.antesDe === tituloAberto.id)}
          nomes={nomes}
          vistos={vistos}
          hoje={dia}
          aoAlternar={alternar}
          aoFechar={fechar}
        />
      )}
    </main>
  );
}
