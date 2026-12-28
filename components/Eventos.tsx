"use client";

import Link from "next/link";
import { useState } from "react";
import { EVENTOS } from "@/data/eventos";
import { useVistos } from "@/lib/progresso";
import { Revelar } from "./Revelar";

export function Eventos({ nomes, personagens }: { nomes: Record<string, string>; personagens: Record<string, string> }) {
  const [tema, setTema] = useState("");
  const [quem, setQuem] = useState("");
  const { vistos } = useVistos();
  const temas = [...new Set(EVENTOS.flatMap((e) => e.tags))].sort();
  const lista = EVENTOS.filter((e) => (!tema || e.tags.includes(tema)) && (!quem || e.personagens.includes(quem)));

  return (
    <main className="pagina">
      <p className="sobrelinha">Dentro da história</p>
      <h1>Cronologia</h1>
      <p className="meta">Os fatos na ordem em que acontecem no universo, não na ordem dos filmes.</p>
      <div className="filtros">
        <select className="busca" aria-label="Filtrar por tema" value={tema} onChange={(e) => setTema(e.target.value)}>
          <option value="">Todos os temas</option>
          {temas.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select className="busca" aria-label="Filtrar por personagem" value={quem} onChange={(e) => setQuem(e.target.value)}>
          <option value="">Todos os personagens</option>
          {Object.entries(personagens).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
        </select>
      </div>
      {lista.length === 0 && <p className="meta">Nenhum fato cadastrado com esse filtro.</p>}
      <ol className="eventos">
        {lista.map((e) => (
          <li key={e.titulo}>
            <time>{e.data}</time>
            <Revelar liberado={vistos.has(e.cena)} aviso={`Spoiler de ${nomes[e.cena]}. Marque como visto para liberar.`}>
              <article>
                <h2>{e.titulo}</h2>
                {e.volta && <em>Cena do passado</em>}
                <p>{e.resumo}</p>
                <p className="meta">{e.ligacao}</p>
                <p className="quem">
                  {e.personagens.map((id) => <Link key={id} href={`/personagens/${id}`}>{personagens[id]}</Link>)}
                </p>
                <Link href={`/titulo/${e.cena}`} className="fonte">{nomes[e.cena]} →</Link>
              </article>
            </Revelar>
          </li>
        ))}
      </ol>
    </main>
  );
}
