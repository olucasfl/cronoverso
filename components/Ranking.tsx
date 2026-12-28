"use client";

import Link from "next/link";
import { useState } from "react";
import atributos from "@/data/atributos.json";
import grade from "@/data/grade.json";
import { ESCALA } from "@/data/escala";
import { HEROIS, VILOES, type Posicao } from "@/data/ranking";
import type { Personagem } from "@/lib/cronoverso";
import { useVistos } from "@/lib/progresso";
import type { Heroi } from "@/lib/heroesService";
import { TopHeroesRanking } from "./TopHeroesRanking";
import { Retrato } from "./Retrato";
import { Revelar } from "./Revelar";

const NOTAS: Record<string, Record<string, number> | undefined> = atributos;
const GRADE: Record<string, { notas: number[]; url: string } | undefined> = grade;
const EIXOS = ["Inteligência", "Força", "Velocidade", "Resistência", "Energia", "Luta"];
const soma = (id: string) => GRADE[id]!.notas.reduce((a, b) => a + b, 0);
const ABAS = [
  ["top", "Top 100"], ["herois", "Heróis"], ["viloes", "Vilões"], ["escala", "Escala cósmica"], ["grade", "Grade 1 a 7"], ["strength", "Força"],
  ["intelligence", "Inteligência"], ["speed", "Velocidade"], ["combat", "Combate"],
] as const;
type Aba = (typeof ABAS)[number][0];

export function Ranking({ personagens, nomes, todos }: { personagens: Personagem[]; nomes: Record<string, string>; todos: Heroi[] }) {
  const [aba, setAba] = useState<Aba>("top");
  const { vistos } = useVistos();
  const editorial = aba === "herois" || aba === "viloes";
  const lista: Partial<Posicao>[] = aba === "escala" || aba === "grade" || aba === "top"
    ? []
    : editorial
    ? aba === "herois" ? HEROIS : VILOES
    : personagens
        .filter((p) => NOTAS[p.id])
        .sort((a, b) => NOTAS[b.id]![aba] - NOTAS[a.id]![aba] || a.codinome.localeCompare(b.codinome));

  return (
    <main className="pagina">
      <p className="sobrelinha">Quem pode mais</p>
      <h1>Ranking</h1>
      <p className="meta">
        {aba === "top"
          ? "Todos os personagens da Marvel pela soma das seis notas da base aberta akabab/superhero-api (quadrinhos, dados de comunidade). Os 100 primeiros têm história."
          : aba === "grade"
          ? "Grade de poder dos manuais da Marvel, conforme a Marvel Database (wiki de fãs, CC BY-SA). Com duas formas, como Hulk ou armadura, vale a maior nota. A soma não diz quem venceria."
          : aba === "escala"
          ? "Como os fãs costumam organizar o poder nas HQs, do topo para baixo. Não é um ranking oficial."
          : editorial
          ? "Ranking do Cronoverso, feito por nós com base nos filmes. A Marvel não publica um oficial."
          : "Notas de 0 a 100 da base aberta akabab/superhero-api, baseada nos quadrinhos. Não são oficiais da Marvel."}
      </p>
      <div className="seletor" role="group" aria-label="Tipo de ranking">
        {ABAS.map(([v, texto]) => (
          <button key={v} type="button" aria-pressed={v === aba} onClick={() => setAba(v)}>{texto}</button>
        ))}
      </div>
      {aba === "top" && <TopHeroesRanking lista={todos} />}
      {aba === "grade" && (
        <ol className="ranking">
          {personagens
            .filter((p) => GRADE[p.id])
            .sort((a, b) => soma(b.id) - soma(a.id) || a.codinome.localeCompare(b.codinome))
            .map((p, i) => (
              <li key={p.id}>
                <span className="posicao">{i + 1}</span>
                <Link href={`/personagens/${p.id}`} className="foto" aria-label={`Ver ${p.codinome}`}>
                  <Retrato personagem={p} />
                </Link>
                <div>
                  <Link href={`/personagens/${p.id}`}><b>{p.codinome}</b></Link>
                  <dl className="grade-poder">
                    {EIXOS.map((eixo, n) => (
                      <div key={eixo}><dt>{eixo}</dt><dd>{GRADE[p.id]!.notas[n]}</dd></div>
                    ))}
                  </dl>
                  <a href={GRADE[p.id]!.url} className="fonte" target="_blank" rel="noreferrer">Fonte: Marvel Database ↗</a>
                </div>
              </li>
            ))}
        </ol>
      )}
      {aba === "escala" && (
        <ol className="ranking escala">
          {ESCALA.map((nivel, i) => (
            <li key={nivel.patamar}>
              <span className="posicao">{i + 1}</span>
              <div>
                <b>{nivel.patamar}</b>
                <small>{nivel.papel}</small>
                <p>{nivel.nomes.join(" · ")}</p>
                {nivel.personagens?.map((id) => {
                  const p = personagens.find((x) => x.id === id)!;
                  return <Link key={id} href={`/personagens/${id}`} className="fonte">Ver {p.codinome} →</Link>;
                })}
              </div>
            </li>
          ))}
        </ol>
      )}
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
