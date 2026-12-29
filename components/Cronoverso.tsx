"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { jaEstreou, ordenar, progresso, proximo, type Ordem, type Ponte, type Titulo } from "@/lib/cronoverso";
import { useHoje, useVistos } from "@/lib/progresso";
import { semMovimento, usePrefs } from "@/lib/preferencias";
import { Capa, corDaFase } from "./Capa";
import { usarPoder } from "./Poderes";
import { Retrato } from "./Retrato";
import { TMDB } from "@/lib/imagens";
import { PERSONAGENS } from "@/data/personagens";
import { resumo } from "./resumo";

type Filtro = "tudo" | "filme" | "serie" | "extra";

/** Anima a mudança com View Transitions quando o navegador suporta. */
function comTransicao(mudar: () => void) {
  if (!document.startViewTransition || semMovimento()) return mudar();
  document.startViewTransition(() => flushSync(mudar));
}

// Inclina o pôster na direção do cursor.
function inclinar(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
  e.currentTarget.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 12}deg`);
}
function endireitar(e: React.PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty("--rx");
  e.currentTarget.style.removeProperty("--ry");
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

const BLOCO = 12;

/**
 * Blocos de capítulos seguidos, nas duas ordens: as fases se intercalam nas datas,
 * então juntar por fase tiraria a trilha de ordem. Por lançamento, o bloco mostra os anos.
 */
function agrupar(lista: Titulo[], ordem: Ordem) {
  const grupos: { id: string; nome: string; detalhe: string; itens: { t: Titulo; n: number }[] }[] = [];
  for (let i = 0; i < lista.length; i += BLOCO) {
    const itens = lista.slice(i, i + BLOCO).map((t, j) => ({ t, n: i + j + 1 }));
    const primeiro = itens[0];
    const ultimo = itens[itens.length - 1];
    const nome = primeiro === ultimo ? `Capítulo ${primeiro.n}` : `Capítulos ${primeiro.n} a ${ultimo.n}`;
    const [de, ate] = [primeiro.t.lancamento.slice(0, 4), ultimo.t.lancamento.slice(0, 4)];
    const detalhe = ordem === "historia" ? "Ordem da história" : de === ate ? de : `${de} a ${ate}`;
    grupos.push({ id: `bloco-${i / BLOCO}`, nome, detalhe, itens });
  }
  return grupos;
}

export function Cronoverso({ titulos, pontes }: { titulos: Titulo[]; pontes: Ponte[] }) {
  const { vistos, alternar } = useVistos();
  const hoje = useHoje();
  const prefs = usePrefs();
  // A ordem abre na preferida da conta; o toque na barra vale até sair da tela.
  const [escolha, setOrdem] = useState<Ordem | null>(null);
  const ordem = escolha ?? prefs.ordem;
  const [filtro, setFiltro] = useState<Filtro>("tudo");
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});

  const pronto = hoje !== "";
  const dia = pronto ? hoje : "9999-12-31";
  const ordenados = useMemo(() => ordenar(titulos, ordem), [titulos, ordem]);
  const visiveis = ordenados.filter(
    (t) => (prefs.opcionais || !t.opcional) && (filtro === "tudo" || (filtro === "extra" ? t.tipo === "curta" || t.tipo === "especial" : t.tipo === filtro)),
  );
  const geral = progresso(titulos, vistos, dia);
  const seguinte = proximo(visiveis, vistos, dia);
  const grupos = agrupar(visiveis, ordem);
  const grupoAtual = grupos.find((g) => g.itens.some(({ t }) => t.id === seguinte?.id)) ?? grupos.at(-1);
  const porcento = pronto && geral.total ? Math.round((geral.feitos / geral.total) * 100) : 0;
  return (
    <main className="palco">
      <header className="heroi">
        <div className="galeria" aria-hidden="true">
          {["thanos", "tony-stark", "steve-rogers", "thor"].map((id) => (
            <Retrato key={id} personagem={PERSONAGENS.find((p) => p.id === id)!} />
          ))}
        </div>
        <p className="sobrelinha">Guia de fã · universo Marvel</p>
        <h1>
          Crono<span>verso</span>
        </h1>
        <p className="chamada">Toda a história na ordem certa, sem spoiler do que você ainda não viu.</p>

        <Link href="/arena" className="entrada-arena">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l7.5 2.8v6.1c0 4.6-3.2 8.3-7.5 10.1-4.3-1.8-7.5-5.5-7.5-10.1V5.3zM13 7l-3 5h4l-3 5" /></svg>
          <span><small>Novo · jogo</small><b>Arena de Heróis</b><em>4 heróis, 6 modos, 5 arenas</em></span>
          <i aria-hidden="true">Jogar</i>
        </Link>

        <div className="painel">
          <div className="anel">
            <div className="aro">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="52" />
                <circle cx="60" cy="60" r="52" pathLength="100" strokeDasharray={`${porcento} 100`} opacity={porcento ? 1 : 0} />
              </svg>
              <strong>{porcento}%</strong>
            </div>
            <span>{pronto ? `${geral.feitos} de ${geral.total}` : "carregando"}</span>
          </div>
          {seguinte ? (
            <Link href={`/titulo/${seguinte.id}`} className="seguinte">
              {TMDB[seguinte.id]?.poster && <span className="fundo" aria-hidden="true" style={{ backgroundImage: `url(${TMDB[seguinte.id]!.poster})` }} />}
              <Capa titulo={seguinte} />
              <span>
                <small>Próximo da fila</small>
                <b>{seguinte.titulo}</b>
                <small>{resumo(seguinte)}</small>
              </span>
            </Link>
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
          opcoes={[["tudo", "Tudo"], ["filme", "Filmes"], ["serie", "Séries"], ["extra", "Curtas e especiais"]]}
        />
      </nav>

      <div className="fases">
        {grupos.map((g) => {
          const chave = `${ordem}:${filtro}:${g.id}`;
          const aberta = abertas[chave] ?? g === grupoAtual;
          const feitos = g.itens.filter(({ t }) => vistos.has(t.id)).length;
          return (
            <section key={chave} className={aberta ? "fase aberta" : "fase"} style={{ "--cor": ordem === "lancamento" ? corDaFase(g.itens[0].t.fase) : "var(--vermelho)" } as React.CSSProperties}>
              <h2>
                <button type="button" aria-expanded={aberta} onClick={() => setAbertas({ ...abertas, [chave]: !aberta })}>
                  <span className="fase-nome">
                    <b>{g.nome}</b>
                    <small>{g.detalhe} · {feitos} de {g.itens.length} {feitos === 1 ? "visto" : "vistos"}{g === grupoAtual && seguinte ? " · você está aqui" : ""}</small>
                  </span>
                  {!aberta && (
                    <span className="fase-capas" aria-hidden="true">
                      {g.itens.slice(0, 3).map(({ t }) => <Capa key={t.id} titulo={t} className="mini" />)}
                    </span>
                  )}
                  <i aria-hidden="true">▾</i>
                  <span className="fase-progresso" aria-hidden="true"><span style={{ width: `${(feitos / g.itens.length) * 100}%` }} /></span>
                </button>
              </h2>
              {aberta && (
                <ol className="trilha">
              {g.itens.map(({ t, n }) => {
                const visto = vistos.has(t.id);
                const estreou = !pronto || jaEstreou(t, hoje);
                return (
                  <li
                    key={t.id}
                    className={["item", visto && "visto", t.id === seguinte?.id && "atual", !estreou && "futuro"].filter(Boolean).join(" ")}
                    style={{ "--cor": corDaFase(t.fase), viewTransitionName: `item-${t.id}` } as React.CSSProperties}
                  >
                    <article className="cartao" onPointerMove={inclinar} onPointerLeave={endireitar}>
                      <Link href={`/titulo/${t.id}`} className="abrir">
                        <span className="moldura">
                          <Capa titulo={t} />
                          <span className="numero" aria-hidden="true">{String(n).padStart(2, "0")}</span>
                          {visto && <span className="carimbo" aria-hidden="true">Visto</span>}
                          {t.id === seguinte?.id && <span className="legenda">Você está aqui</span>}
                          {!estreou && <span className="legenda">Em breve</span>}
                        </span>
                        <span className="texto">
                          <b>{t.titulo}</b>
                          <small>{resumo(t)}</small>
                          {pontes.some((p) => p.antesDe === t.id) && <em>Tem lembrete</em>}
                        </span>
                      </Link>
                      <button
                        type="button"
                        className="check"
                        disabled={!estreou}
                        aria-pressed={visto}
                        aria-label={`Marcar ${t.titulo} como visto`}
                        onClick={(e) => {
                          if (!visto) usarPoder("impacto", e.clientX, e.clientY);
                          alternar(t.id);
                        }}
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
              )}
            </section>
          );
        })}
      </div>

      <footer>
        <p><Link href="/conectar">Conectar a sua IA (MCP)</Link></p>
        <p>
          Projeto de fã, sem vínculo com a Marvel ou a Disney. Pôsteres e sinopses: TMDB (este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB). Dados de base:{" "}
          <a href="https://github.com/AugustoMarcelo/mcuapi">MCUAPI</a>. O seu progresso fica salvo na sua conta.
        </p>
      </footer>

    </main>
  );
}
