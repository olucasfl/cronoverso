"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import herois from "@/data/herois.json";
import { MCU, type NoMcu } from "@/data/mcuRanking";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { aparicaoLiberada, type Titulo } from "@/lib/cronoverso";
import { COM_HISTORIA, type Heroi } from "@/lib/heroesService";
import { useVistos } from "@/lib/progresso";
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

export type Item = { chave: string; nome: string; posicao: number; detalhe: string; heroi?: Heroi; mcu?: NoMcu; selo?: boolean; imagem?: string };

export const itensDaBase = (lista: Heroi[]): Item[] =>
  lista.map((h) => ({
    chave: h.slug, nome: emPortugues(h), posicao: h.rank, heroi: h, mcu: POR_SLUG.get(h.slug),
    detalhe: `${h.nomeReal || "Nome não revelado"} · ${h.powerScore} pts`,
    selo: POR_SLUG.has(h.slug) || LOCAL.has(h.imagemGrande),
  }));

/** Grade com os dados que já vieram na lista; a história só é buscada ao abrir alguém. */
export function TopHeroesRanking({ itens, comLados = false }: { itens: Item[]; comLados?: boolean }) {
  const [busca, setBusca] = useState("");
  const [lado, setLado] = useState("");
  const [quantos, setQuantos] = useState(PASSO);
  const [aberto, setAberto] = useState<Item | null>(null);
  const { vistos } = useVistos();
  const termo = busca.trim().toLowerCase();
  const achados = itens.filter((i) => (!lado || i.heroi?.lado === lado) && (!termo || `${i.nome} ${i.heroi?.nome} ${i.heroi?.nomeReal}`.toLowerCase().includes(termo)));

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
        {achados.slice(0, quantos).map((i) => {
          // No modo MCU a frase conta a história: só aparece para quem viu a estreia.
          const feito = i.mcu && !i.selo ? (vistos.has(i.mcu.featMediaId) ? i.mcu.highlightFeat : vistos.has(i.mcu.firstAppearanceMediaId) ? `Feito revelado em ${NOMES[i.mcu.featMediaId]}` : `Aparece em ${NOMES[i.mcu.firstAppearanceMediaId]}`) : null;
          return (
            <li key={i.chave} className={i.posicao <= 3 ? `podio podio-${i.posicao}` : undefined}>
              <button type="button" className="carta" style={{ "--cor": i.heroi?.lado === "bad" ? "var(--vermelho)" : "#2f6bff" } as React.CSSProperties} onClick={() => setAberto(i)}>
                <Arte src={i.heroi?.imagem ?? i.imagem} nome={i.nome} />
                <span className="numero">#{i.posicao}</span>
                {i.selo && <span className="selo-mcu">No MCU</span>}
                <b>{i.nome}</b>
                <small>{feito ?? i.detalhe}</small>
              </button>
            </li>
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

function Ficha({ item, fechar }: { item: Item; fechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null);
  const { vistos } = useVistos();
  const { heroi, mcu, nome } = item;
  const local = heroi && PERSONAGENS.find((p) => p.id === LOCAL.get(heroi.imagemGrande));
  useEffect(() => {
    if (!caixa.current?.open) caixa.current?.showModal();
  }, []);

  return (
    <dialog ref={caixa} className="gaveta" onClose={fechar} onClick={(e) => e.target === caixa.current && caixa.current.close()} aria-label={nome}>
      <div>
        <button type="button" className="fechar" onClick={() => caixa.current?.close()}>Fechar ✕</button>
        {(heroi?.imagemGrande ?? item.imagem) && <Arte src={heroi?.imagemGrande ?? item.imagem} nome={nome} alt={nome} grande />}
        <p className="sobrelinha">#{item.posicao}{item.selo || !mcu ? ` nos quadrinhos · ${heroi?.powerScore} pts` : " no MCU"}</p>
        <h2>{nome}</h2>
        {heroi && <p className="meta">{[heroi.nomeReal, heroi.estreia !== "-" && `Estreia: ${heroi.estreia}`].filter(Boolean).join(" · ")}</p>}
        {mcu && (
          <>
            <h3>Nas telas</h3>
            <Revelar liberado={vistos.has(mcu.featMediaId)} aviso={`Spoiler de ${NOMES[mcu.featMediaId]}.`}>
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
              {local.aparicoes.toSorted((a, b) => Number(!aparicaoLiberada(a, vistos)) - Number(!aparicaoLiberada(b, vistos))).map((a) => (
                <li key={a.titulo}>
                  <Revelar liberado={aparicaoLiberada(a, vistos)} aviso="Participação surpresa.">
                    <Link href={`/titulo/${a.titulo}`}>
                      <Capa titulo={TITULOS.get(a.titulo)!} />
                      <b>{NOMES[a.titulo]}</b>
                    </Link>
                  </Revelar>
                </li>
              ))}
            </ul>
            <Link href={`/personagens/${local.id}`} className="botao">Página completa</Link>
          </>
        )}
        <h3>História</h3>
        {heroi && (heroi.rank <= COM_HISTORIA || mcu) ? (
          <Historia slug={heroi.slug} nome={heroi.nome} />
        ) : (
          <p className="meta">Ainda sem história para este personagem.</p>
        )}
      </div>
    </dialog>
  );
}
