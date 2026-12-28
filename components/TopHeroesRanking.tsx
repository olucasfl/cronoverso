"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import herois from "@/data/herois.json";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { aparicaoLiberada } from "@/lib/cronoverso";
import { COM_HISTORIA, type Heroi } from "@/lib/heroesService";
import { useVistos } from "@/lib/progresso";
import { Historia } from "./Historia";
import { Revelar } from "./Revelar";

const ATRIBUTOS = [["intelligence", "Inteligência"], ["strength", "Força"], ["speed", "Velocidade"], ["durability", "Resistência"], ["power", "Poder"], ["combat", "Combate"]] as const;
const LADOS = [["", "Todos"], ["good", "Heróis"], ["bad", "Vilões"]] as const;
const NOMES: Record<string, string> = Object.fromEntries(titulos.map((t) => [t.id, t.titulo]));
const LOCAL = new Map(Object.entries(herois).map(([id, url]) => [url, id]));

// Quem está no nosso elenco usa o nome brasileiro; os demais, o nome da base.
const emPortugues = (h: Heroi) => PERSONAGENS.find((p) => p.id === LOCAL.get(h.imagemGrande))?.codinome ?? h.nome;

/** Grade com os dados que já vieram na lista; a história só é buscada ao abrir alguém. */
export function TopHeroesRanking({ lista, comLados = false }: { lista: Heroi[]; comLados?: boolean }) {
  const [busca, setBusca] = useState("");
  const [lado, setLado] = useState("");
  const [quantos, setQuantos] = useState(COM_HISTORIA);
  const [aberto, setAberto] = useState<Heroi | null>(null);
  const termo = busca.trim().toLowerCase();
  const achados = lista.filter((h) => (!lado || h.lado === lado) && (!termo || `${emPortugues(h)} ${h.nome} ${h.nomeReal}`.toLowerCase().includes(termo)));

  if (!lista.length) return <p className="meta">A base de personagens não respondeu. Tente de novo mais tarde.</p>;
  return (
    <>
      <input className="busca" type="search" placeholder={`Buscar entre ${lista.length} personagens`} aria-label="Buscar personagem" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {comLados && (
        <div className="seletor" role="group" aria-label="Lado">
          {LADOS.map(([v, texto]) => (
            <button key={v} type="button" aria-pressed={v === lado} onClick={() => setLado(v)}>{texto}</button>
          ))}
        </div>
      )}
      <ol className="grade">
        {achados.slice(0, quantos).map((h) => (
          <li key={h.slug} className={h.rank <= 3 ? `podio podio-${h.rank}` : undefined}>
            <button type="button" className="carta" style={{ "--cor": h.lado === "bad" ? "var(--vermelho)" : "#2f6bff" } as React.CSSProperties} onClick={() => setAberto(h)}>
              <Image src={h.imagem} alt="" width={320} height={480} className="retrato-img" loading="lazy" unoptimized />
              <span className="numero">#{h.rank}</span>
              <b>{emPortugues(h)}</b>
              <small>{h.nomeReal || "Nome não revelado"} · {h.powerScore} pts</small>
            </button>
          </li>
        ))}
      </ol>
      {achados.length === 0 && <p className="meta">Ninguém com esse nome.</p>}
      {achados.length > quantos && (
        <button type="button" className="botao" onClick={() => setQuantos(quantos + COM_HISTORIA)}>Mostrar mais ({achados.length - quantos})</button>
      )}
      {aberto && <Ficha key={aberto.slug} heroi={aberto} fechar={() => setAberto(null)} />}
    </>
  );
}

function Ficha({ heroi, fechar }: { heroi: Heroi; fechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null);
  const { vistos } = useVistos();
  const local = PERSONAGENS.find((p) => p.id === LOCAL.get(heroi.imagemGrande));
  useEffect(() => {
    if (!caixa.current?.open) caixa.current?.showModal();
  }, []);

  return (
    <dialog ref={caixa} className="gaveta" onClose={fechar} onClick={(e) => e.target === caixa.current && caixa.current.close()} aria-label={emPortugues(heroi)}>
      <div>
        <button type="button" className="fechar" onClick={() => caixa.current?.close()}>Fechar ✕</button>
        <Image src={heroi.imagemGrande} alt={emPortugues(heroi)} width={480} height={640} className="retrato-img" unoptimized />
        <p className="sobrelinha">#{heroi.rank} no ranking · {heroi.powerScore} pts</p>
        <h2>{emPortugues(heroi)}</h2>
        <p className="meta">{[heroi.nomeReal, heroi.estreia !== "-" && `Estreia: ${heroi.estreia}`].filter(Boolean).join(" · ")}</p>
        <dl className="atributos">
          {ATRIBUTOS.map(([chave, nome]) => (
            <div key={chave}>
              <dt>{nome}</dt>
              <dd><i style={{ "--n": `${heroi.atributos[chave] ?? 0}%` } as React.CSSProperties} />{heroi.atributos[chave] ?? "?"}</dd>
            </div>
          ))}
        </dl>
        {local && (
          <>
            <h3>Nos filmes e séries</h3>
            <ul className="quem">
              {local.aparicoes.map((a) => (
                <li key={a.titulo}>
                  <Revelar liberado={aparicaoLiberada(a, vistos)} aviso="Participação surpresa.">
                    <Link href={`/titulo/${a.titulo}`}>{NOMES[a.titulo]}</Link>
                  </Revelar>
                </li>
              ))}
            </ul>
            <Link href={`/personagens/${local.id}`} className="botao">Página completa</Link>
          </>
        )}
        <h3>História</h3>
        {heroi.rank <= COM_HISTORIA ? <Historia slug={heroi.slug} nome={heroi.nome} /> : <p className="meta">Ainda sem história: por enquanto só os {COM_HISTORIA} primeiros têm.</p>}
      </div>
    </dialog>
  );
}
