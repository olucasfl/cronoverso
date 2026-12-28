"use client";

import { useState } from "react";
import imagens from "@/data/mcu-imagens.json";
import herois from "@/data/herois.json";
import type { Categoria } from "@/data/mcuRanking";
import type { NoRanking } from "@/lib/rankingOficial";
import { TopHeroesRanking, type Item } from "./TopHeroesRanking";

const MODOS = [["telas", "Filmes & Séries"], ["hq", "Quadrinhos"]] as const;
const FILTROS = [["geral", "Geral"], ["magia-cosmica", "Magia & Cósmico"], ["forca-bruta", "Força & Combate"], ["genios", "Gênios & Tecnologia"]] as const;
type Filtro = "geral" | Categoria;
type Modo = (typeof MODOS)[number][0];

export function Ranking({ listas }: { listas: Record<Modo, NoRanking[]> }) {
  const [modo, setModo] = useState<Modo>("telas");
  const [filtro, setFiltro] = useState<Filtro>("geral");
  const locais = herois as Record<string, string>;
  const itens: Item[] = listas[modo]
    .filter((x) => filtro === "geral" || x.categorias.includes(filtro))
    .map((x, i) => ({
      chave: x.chave, nome: x.nome, heroi: x.heroi, mcu: x.mcu, selo: modo === "hq" && x.nasTelas,
      posicao: filtro === "geral" || !x.posicao ? x.posicao : i + 1,
      detalhe: x.heroi?.nomeReal ?? "",
      imagem: (imagens as Record<string, string>)[x.nome] ?? (x.mcu?.id ? locais[x.mcu.id] : undefined),
    }));

  return (
    <main className="pagina">
      <p className="sobrelinha">Quem pode mais</p>
      <h1>Ranking</h1>
      <p className="meta">{modo === "telas" ? "Os mais poderosos dos filmes, séries e curtas." : "Os mais poderosos dos quadrinhos."}</p>
      <div className="modos" role="group" aria-label="Universo">
        {MODOS.map(([v, texto]) => (
          <button key={v} type="button" aria-pressed={v === modo} onClick={() => setModo(v)}>{texto}</button>
        ))}
      </div>
      <div className="seletor" role="group" aria-label="Filtro">
        {FILTROS.map(([v, texto]) => (
          <button key={v} type="button" aria-pressed={v === filtro} onClick={() => setFiltro(v)}>{texto}</button>
        ))}
      </div>
      <TopHeroesRanking key={modo + filtro} itens={itens} comLados />
    </main>
  );
}
