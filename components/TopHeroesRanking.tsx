"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import herois from "@/data/herois.json";
import { MCU, type NoMcu } from "@/data/mcuRanking";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { type Titulo } from "@/lib/cronoverso";
import { COM_HISTORIA, type Heroi } from "@/lib/heroesService";
import { useLiberacao } from "@/lib/preferencias";
import { ATRIBUTOS_OFICIAIS, type NaTela } from "@/lib/rankingTelas";
import { Arte } from "./Arte";
import { Capa } from "./Capa";
import { Vazio } from "./Vazio";
import { Historia } from "./Historia";
import { Revelar } from "./Revelar";

const ATRIBUTOS = [["intelligence", "Inteligência"], ["strength", "Força"], ["speed", "Velocidade"], ["durability", "Resistência"], ["power", "Poder"], ["combat", "Combate"]] as const;
const LADOS = [["", "Todos"], ["good", "Heróis"], ["bad", "Vilões"]] as const;
const PASSO = 30; // fecha linhas de 2, 3 e 5 colunas
const NOMES: Record<string, string> = Object.fromEntries(titulos.map((t) => [t.id, t.titulo]));
const TITULOS = new Map((titulos as Titulo[]).map((t) => [t.id, t]));
const LOCAL = new Map(Object.entries(herois).map(([id, url]) => [url, id]));
const POR_SLUG = new Map(MCU.flatMap((x) => (x.heroSlug ? [[x.heroSlug, x]] : [])));

// Quem está no nosso elenco usa o nome brasileiro; os demais, o nome do MCU ou o da base.
export const emPortugues = (h: Heroi) =>
  POR_SLUG.get(h.slug)?.nome ?? PERSONAGENS.find((p) => p.id === LOCAL.get(h.imagemGrande))?.codinome ?? h.nome;

export type Item = { chave: string; nome: string; posicao: number; detalhe: string; heroi?: Heroi; mcu?: NoMcu; selo?: boolean; imagem?: string; grupo?: string; fonte?: string };

export const itensDaBase = (lista: Heroi[]): Item[] =>
  lista.map((h) => ({
    chave: h.slug, nome: emPortugues(h), posicao: h.rank, heroi: h, mcu: POR_SLUG.get(h.slug),
    detalhe: `${h.nomeReal || "Nome não revelado"} · ${h.powerScore} pts`,
    selo: POR_SLUG.has(h.slug) || LOCAL.has(h.imagemGrande),
  }));

// No elenco das telas vale o nosso lado; anti-herói conta junto com os heróis.
const ladoDe = (i: Item) => {
  const p = i.mcu?.id ? PERSONAGENS.find((x) => x.id === i.mcu!.id) : undefined;
  return p ? (p.lado === "vilão" ? "bad" : "good") : (i.mcu?.lado ?? i.heroi?.lado);
};
/** Primeira aparição que não é surpresa; sem ela, o texto não pode citar o título. */
const soSurpresa = (id: string | null | undefined) => PERSONAGENS.find((p) => p.id === id)?.aparicoes.every((a) => a.surpresa) ?? false;

/** Grade com os dados que já vieram na lista; a história só é buscada ao abrir alguém. */
export function TopHeroesRanking({ itens, comLados = false }: { itens: Item[]; comLados?: boolean }) {
  const [busca, setBusca] = useState("");
  const [lado, setLado] = useState("");
  const [quantos, setQuantos] = useState(PASSO);
  const [aberto, setAberto] = useState<Item | null>(null);
  const libera = useLiberacao();
  const termo = busca.trim().toLowerCase();
  const achados = itens.filter((i) => (!lado || ladoDe(i) === lado) && (!termo || `${i.nome} ${i.heroi?.nome} ${i.heroi?.nomeReal}`.toLowerCase().includes(termo)));

  if (!itens.length) return <p className="meta">A base de personagens não respondeu. Tente de novo mais tarde.</p>;
  return (
    <>
      <input className="busca" type="search" placeholder={`Buscar entre ${itens.length} personagens`} aria-label="Buscar personagem" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {comLados && (
        <div className="seletor" role="group" aria-label="Lado">
          {LADOS.map(([v, texto]) => (
            <button key={v} type="button" aria-pressed={v === lado} onClick={() => setLado(v)}>{texto}</button>
          ))}
        </div>
      )}
      <ol className="grade">
        {achados.slice(0, quantos).map((i, n) => {
          // No modo MCU a frase conta a história: só aparece para quem viu a estreia.
          const feito = !i.mcu || i.selo ? undefined
            : libera.titulo(i.mcu.featMediaId) ? i.mcu.highlightFeat
            : (soSurpresa(i.mcu.id) || i.mcu.surpresa) && !libera.titulo(i.mcu.firstAppearanceMediaId) ? "Participação surpresa"
            : libera.titulo(i.mcu.firstAppearanceMediaId) ? `Feito revelado em ${NOMES[i.mcu.featMediaId]}`
            : `Aparece em ${NOMES[i.mcu.firstAppearanceMediaId]}`;
          return (
            <Fragment key={i.chave}>
            {i.grupo && i.grupo !== achados[n - 1]?.grupo && <li className="nivel"><h2>{i.grupo}</h2></li>}
            <li className={i.posicao > 0 && i.posicao <= 3 ? `podio podio-${i.posicao}` : undefined}>
              <button type="button" className="carta" style={{ "--cor": ladoDe(i) === "bad" ? "var(--vermelho)" : "#2f6bff" } as React.CSSProperties} onClick={() => setAberto(i)}>
                <Arte src={i.heroi?.imagem ?? i.imagem} nome={i.nome} />
                {i.posicao > 0 && <span className="numero">#{i.posicao}</span>}
                {i.selo && <span className="selo-mcu">Nos filmes</span>}
                <b>{i.nome}</b>
                <small>{feito ?? i.detalhe}</small>
                {i.fonte && <small className="de-onde">{i.fonte}</small>}
              </button>
            </li>
            </Fragment>
          );
        })}
      </ol>
      {achados.length === 0 && <Vazio texto="Ninguém com esse nome." limpar={() => { setBusca(""); setLado(""); }} />}
      {achados.length > quantos && (
        <button type="button" className="botao" onClick={() => setQuantos(quantos + PASSO)}>Mostrar mais (faltam {achados.length - quantos})</button>
      )}
      {aberto && <Ficha key={aberto.chave} item={aberto} fechar={() => setAberto(null)} />}
    </>
  );
}

function DeOnde({ x }: { x: NaTela }) {
  return (
    <>
      <h3>De onde vem a posição</h3>
      {x.listas.length > 0 && (
        <ul>
          {x.listas.map((l) => (
            <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.titulo} ↗</a>: {l.posicao}º de {l.total}</li>
          ))}
        </ul>
      )}
      {x.oficial ? (
        <p className="meta">
          Nota oficial da Marvel para a versão dos quadrinhos: {x.oficial.valores.map((v, i) => `${ATRIBUTOS_OFICIAIS[i]} ${v}`).join(" · ")} (de 1 a 7).{" "}
          <a href={`https://marvel.fandom.com/wiki/${encodeURIComponent(x.oficial.pagina.replaceAll(" ", "_"))}`} target="_blank" rel="noreferrer">Marvel Database ↗</a>
        </p>
      ) : (
        !x.listas.length && <p className="meta">Não há votação nem nota oficial para este nome.</p>
      )}
    </>
  );
}

function Ficha({ item, fechar }: { item: Item; fechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null);
  const libera = useLiberacao();
  const { heroi, mcu, nome } = item;
  const local = PERSONAGENS.find((p) => p.id === (mcu?.id ?? (heroi && LOCAL.get(heroi.imagemGrande))));
  useEffect(() => {
    if (!caixa.current?.open) caixa.current?.showModal();
  }, []);

  return (
    <dialog ref={caixa} className="gaveta" onClose={fechar} onClick={(e) => e.target === caixa.current && caixa.current.close()} aria-label={nome}>
      <div>
        <button type="button" className="fechar" onClick={() => caixa.current?.close()}>Fechar ✕</button>
        {(heroi?.imagemGrande ?? item.imagem) && <Arte src={heroi?.imagemGrande ?? item.imagem} nome={nome} alt={nome} grande />}
        <p className="sobrelinha">{item.posicao > 0 ? `#${item.posicao}` : "Sem posição"}{item.selo || !mcu ? ` nos quadrinhos · ${heroi?.powerScore} pts` : " no cinema e nas séries"}</p>
        <h2>{nome}</h2>
        {heroi && <p className="meta">{[heroi.nomeReal, heroi.estreia !== "-" && `Estreia: ${heroi.estreia}`].filter(Boolean).join(" · ")}</p>}
        {mcu && "listas" in mcu && <DeOnde x={mcu as NaTela} />}
        {mcu && (
          <>
            <h3>Nas telas</h3>
            <Revelar liberado={libera.titulo(mcu.featMediaId)} aviso={mcu.surpresa || soSurpresa(mcu.id) ? "Participação surpresa." : `Spoiler de ${NOMES[mcu.featMediaId]}.`}>
              <p className="intro">{mcu.highlightFeat}</p>
              <Link href={`/titulo/${mcu.firstAppearanceMediaId}`} className="fonte">Estreia: {NOMES[mcu.firstAppearanceMediaId]} →</Link>
            </Revelar>
          </>
        )}
        {heroi && (
          <dl className="atributos">
            {ATRIBUTOS.map(([chave, rotulo]) => (
              <div key={chave}>
                <dt>{rotulo}</dt>
                <dd><i style={{ "--n": `${heroi.atributos[chave] ?? 0}%` } as React.CSSProperties} />{heroi.atributos[chave] ?? "?"}</dd>
              </div>
            ))}
          </dl>
        )}
        {local && (
          <>
            <h3>Filmes e séries</h3>
            <ul className="posteres">
              {/* Surpresas trancadas vão para o fim, para a posição não entregar nada. */}
              {local.aparicoes.toSorted((a, b) => Number(!libera.aparicao(a)) - Number(!libera.aparicao(b))).map((a) => (
                <li key={a.titulo}>
                  <Revelar liberado={libera.aparicao(a)} aviso="Participação surpresa.">
                    <Link href={`/titulo/${a.titulo}`}>
                      <Capa titulo={TITULOS.get(a.titulo)!} />
                      <b>{NOMES[a.titulo]}</b>
                    </Link>
                  </Revelar>
                </li>
              ))}
            </ul>
            <Link href={`/personagens/${local.id}`} className="botao">Página completa e história</Link>
          </>
        )}
        {/* Quem está no elenco tem a história na própria página, capítulo por capítulo. */}
        {!local && (
          <>
            <h3>História</h3>
            {heroi && (heroi.rank <= COM_HISTORIA || mcu) ? (
              <Historia slug={heroi.slug} nome={heroi.nome} />
            ) : (
              <p className="meta">Ainda sem história para este personagem.</p>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
