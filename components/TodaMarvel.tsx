"use client";

import Link from "next/link";
import { useState } from "react";
import type { Personagem } from "@/lib/cronoverso";
import type { Heroi } from "@/lib/heroesService";
import { Abas } from "./Abas";
import { GradePersonagens } from "./GradePersonagens";
import { itensDaBase, TopHeroesRanking } from "./TopHeroesRanking";

/** Duas listas em abas, em vez de uma embaixo da outra. */
export function TodaMarvel({ personagens, lista }: { personagens: Personagem[]; lista: Heroi[] }) {
  const [aba, setAba] = useState<"telas" | "todos">("telas");
  return (
    <main className="pagina">
      <p className="sobrelinha">Quem é quem</p>
      <h1>Personagens</h1>
      <p><Link href="/quadrinhos" className="botao-guia">Guia de quadrinhos: por onde começar →</Link></p>
      <Abas rotulo="Listas de personagens" abas={[["telas", `Nas telas (${personagens.length})`], ["todos", "Toda a Marvel"]]} atual={aba} aoMudar={setAba} />
      <div className="painel-aba" key={aba} id="painel" role="tabpanel" aria-labelledby={`aba-${aba}`}>
        {aba === "telas" ? (
          <GradePersonagens personagens={personagens} />
        ) : (
          <>
            <p className="meta">Dos quadrinhos, na ordem do ranking. Os 100 primeiros têm história.</p>
            <TopHeroesRanking itens={itensDaBase(lista)} comLados />
          </>
        )}
      </div>
    </main>
  );
}
