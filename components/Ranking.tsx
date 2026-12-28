"use client";

import Link from "next/link";
import { useState } from "react";
import atributos from "@/data/atributos.json";
import { HEROIS, VILOES, type Posicao } from "@/data/ranking";
import type { Personagem } from "@/lib/cronoverso";
import { useVistos } from "@/lib/progresso";
import { Retrato } from "./Retrato";
import { Revelar } from "./Revelar";

const NOTAS: Record<string, Record<string, number> | undefined> = atributos;
const ABAS = [
  ["herois", "Heróis"], ["viloes", "Vilões"], ["strength", "Força"],
  ["intelligence", "Inteligência"], ["speed", "Velocidade"], ["combat", "Combate"],
] as const;
type Aba = (typeof ABAS)[number][0];

export function Ranking({ personagens, nomes }: { personagens: Personagem[]; nomes: Record<string, string> }) {
  const [aba, setAba] = useState<Aba>("herois");
  const { vistos } = useVistos();
  const editorial = aba === "herois" || aba === "viloes";
  const lista: Partial<Posicao>[] = editorial
    ? aba === "herois" ? HEROIS : VILOES
    : personagens
        .filter((p) => NOTAS[p.id])
        .sort((a, b) => NOTAS[b.id]![aba] - NOTAS[a.id]![aba] || a.codinome.localeCompare(b.codinome));

  return (
    <main className="pagina">
      <p className="sobrelinha">Quem pode mais</p>
      <h1>Ranking</h1>
      <p className="meta">
        {editorial
          ? "Ranking do Cronoverso, feito por nós com base nos filmes. A Marvel não publica um oficial."
          : "Notas de 0 a 100 da base aberta akabab/superhero-api, baseada nos quadrinhos. Não são oficiais da Marvel."}
      </p>
      <div className="seletor" role="group" aria-label="Tipo de ranking">
        {ABAS.map(([v, texto]) => (
          <button key={v} type="button" aria-pressed={v === aba} onClick={() => setAba(v)}>{texto}</button>
        ))}
      </div>
      <ol className="ranking" key={aba}>
        {lista.map((item, i) => {
          const p = personagens.find((x) => x.id === item.id)!;
          const nota = editorial ? undefined : NOTAS[p.id]![aba];
          return (
            <li key={p.id}>
              <span className="posicao">{i + 1}</span>
              <Link href={`/personagens/${p.id}`} className="foto" aria-label={`Ver ${p.codinome}`}>
                <Retrato personagem={p} />
              </Link>
              <div>
                <Link href={`/personagens/${p.id}`}><b>{p.codinome}</b></Link>
                <small>{p.nome} · {p.lado}</small>
                {nota !== undefined && (
                  <span className="medidor" style={{ "--n": `${nota}%` } as React.CSSProperties}><i />{nota}</span>
                )}
                {item.motivo && item.titulo && (
                  <Revelar liberado={vistos.has(item.titulo)} aviso={`O motivo tem spoiler de ${nomes[item.titulo]}.`}>
                    <p>{item.motivo}</p>
                    <Link href={`/titulo/${item.titulo}`} className="fonte">{nomes[item.titulo]} →</Link>
                  </Revelar>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
