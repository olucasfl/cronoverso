"use client";

import { useState } from "react";
import { EVENTOS } from "@/data/eventos";
import { useLiberacao } from "@/lib/preferencias";
import titulos from "@/data/titulos.json";
import type { Titulo } from "@/lib/cronoverso";
import { Capa } from "./Capa";
import { Revelar } from "./Revelar";
import { Vazio } from "./Vazio";
import { LigaPersonagem, LigaTitulo } from "./Ligacao";

const PORID = new Map((titulos as Titulo[]).map((t) => [t.id, t]));
// Só datas nos nomes: um nome de acontecimento entregaria a história.
const ERAS = [
  { id: "antes", nome: "Antes de 2008", ate: 2007 },
  { id: "meio", nome: "De 2008 a 2015", ate: 2015 },
  { id: "depois", nome: "De 2016 em diante", ate: Infinity },
];

export function Eventos({ nomes, personagens }: { nomes: Record<string, string>; personagens: Record<string, string> }) {
  const [tema, setTema] = useState("");
  const [quem, setQuem] = useState("");
  const libera = useLiberacao();
  const temas = [...new Set(EVENTOS.flatMap((e) => e.tags))].sort();
  const lista = EVENTOS.filter((e) => (!tema || e.tags.includes(tema)) && (!quem || e.personagens.includes(quem)));

  const grupos = ERAS.map((era, i) => ({ ...era, eventos: lista.filter((e) => e.ano <= era.ate && e.ano > (ERAS[i - 1]?.ate ?? -Infinity)) }))
    .filter((g) => g.eventos.length > 0);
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
      {lista.length === 0 && <Vazio texto="Nenhum fato cadastrado com esse filtro." limpar={() => { setTema(""); setQuem(""); }} />}
      {grupos.length > 1 && (
        <nav className="eras" aria-label="Ir para o período">
          {grupos.map((g) => <a key={g.id} href={`#${g.id}`}>{g.nome}</a>)}
        </nav>
      )}
      {grupos.map((g) => (
        <section key={g.id} id={g.id} className="era">
          <h2>{g.nome} <small>{g.eventos.length} {g.eventos.length === 1 ? "fato" : "fatos"}</small></h2>
          <ol className="eventos">
            {g.eventos.map((e) => (
              <li key={e.titulo}>
                <header>
                  {PORID.has(e.cena) && <Capa titulo={PORID.get(e.cena)!} className="mini" />}
                  <time>{e.data}</time>
                </header>
                <Revelar liberado={libera.titulo(e.cena)} aviso={`Spoiler de ${nomes[e.cena]}. Marque como visto para liberar.`}>
                  <article>
                    <h3>{e.titulo}</h3>
                    {e.volta && <em>Cena do passado dentro de {nomes[e.cena]}, que se passa mais tarde</em>}
                    <p>{e.resumo}</p>
                    <p className="meta">{e.ligacao}</p>
                    <div className="ligas">
                      {e.personagens.map((id) => <LigaPersonagem key={id} id={id} />)}
                      <LigaTitulo id={e.cena} />
                    </div>
                  </article>
                </Revelar>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </main>
  );
}
