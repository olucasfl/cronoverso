"use client";

import { useState } from "react";
import imagens from "@/data/mcu-imagens.json";
import herois from "@/data/herois.json";
import type { Categoria } from "@/data/mcuRanking";
import { GRUPOS, LISTAS, rankingDasTelas } from "@/lib/rankingTelas";
import type { Heroi } from "@/lib/heroesService";
import { itensDaBase, TopHeroesRanking, type Item } from "./TopHeroesRanking";

const MODOS = [["mcu", "Cinema & Séries"], ["hq", "Quadrinhos"]] as const;
const FILTROS = [["geral", "Geral"], ["magia-cosmica", "Magia & Cósmico"], ["forca-bruta", "Força & Combate"], ["genios", "Gênios & Tecnologia"]] as const;
type Filtro = "geral" | Categoria;

const CRITERIO: Record<"mcu" | "hq", Record<Filtro, string>> = {
  mcu: {
    geral: "Primeiro quem está nas listas de fãs e de crítica; depois, quem só tem a nota oficial.",
    "magia-cosmica": "Só quem lida com magia ou poder cósmico, na mesma ordem.",
    "forca-bruta": "Só quem resolve na força, na resistência e na luta, na mesma ordem.",
    genios: "Ordenado pela nota oficial de inteligência; no empate, pela ordem geral.",
  },
  hq: {
    geral: "Ordenado pela soma das seis notas oficiais (máximo 42).",
    "magia-cosmica": "Ordenado pela nota de projeção de energia; no empate, pela soma.",
    "forca-bruta": "Ordenado por força, resistência e luta somadas.",
    genios: "Ordenado pela nota de inteligência, não por poder bruto.",
  },
};

const TELAS = rankingDasTelas();
const COM_VOTO = TELAS.filter((x) => x.grupo === "votos").length;

// Nos quadrinhos, cada filtro reordena pelas notas que importam para ele.
// Posições em h.nota: inteligência, força, velocidade, resistência, energia, luta.
const PESO: Record<Categoria, (h: Heroi) => number> = {
  "magia-cosmica": (h) => (h.nota?.[4] ?? 0) * 100 + h.powerScore,
  "forca-bruta": (h) => ((h.nota?.[1] ?? 0) + (h.nota?.[3] ?? 0) + (h.nota?.[5] ?? 0)) * 100 + h.powerScore,
  genios: (h) => (h.nota?.[0] ?? 0) * 100 + h.powerScore,
};

export function Ranking({ todos }: { todos: Heroi[] }) {
  const [modo, setModo] = useState<"mcu" | "hq">("mcu");
  const [filtro, setFiltro] = useState<Filtro>("geral");
  const porSlug = new Map(todos.map((h) => [h.slug, h]));
  const porImagem = new Map(todos.map((h) => [h.imagemGrande, h]));
  const locais = herois as Record<string, string>;

  const itens: Item[] =
    modo === "mcu"
      ? TELAS.filter((x) => filtro === "geral" || x.categoryTags.includes(filtro))
          .sort((a, b) => (filtro === "genios" ? (b.oficial?.valores[0] ?? 0) - (a.oficial?.valores[0] ?? 0) : 0))
          .map((x, i) => ({
          chave: x.nome, nome: x.nome, posicao: filtro === "geral" ? x.posicao : i + 1, mcu: x, detalhe: "",
          heroi: (x.heroSlug ? porSlug.get(x.heroSlug) : undefined) ?? (x.id ? porImagem.get(locais[x.id]) : undefined),
          imagem: (imagens as Record<string, string>)[x.nome] ?? (x.id ? locais[x.id] : undefined),
          // Os blocos só fazem sentido na ordem geral e nos recortes por categoria.
          grupo: filtro === "genios" ? undefined : GRUPOS[x.grupo],
          fonte: x.grupo === "votos" ? `${x.listas.length} de ${LISTAS.length} listas` : x.oficial ? `Nota Marvel: ${x.oficial.soma} de 42` : "Sem fonte",
        }))
      : itensDaBase(filtro === "geral" ? todos : [...todos].sort((a, b) => PESO[filtro](b) - PESO[filtro](a))).map((x, i) => ({ ...x, posicao: x.heroi!.nota ? i + 1 : 0, grupo: x.heroi!.nota ? "Com nota oficial da Marvel" : "Sem nota oficial" }));

  return (
    <main className="pagina">
      <p className="sobrelinha">Quem pode mais</p>
      <h1>Ranking</h1>
      <p className="meta">
        {modo === "mcu"
          ? `${TELAS.length} nomes das telas. ${COM_VOTO} seguem listas de votação de fãs (Ranker e Every Day Story) e de crítica (WhatCulture); os demais, a nota oficial da Marvel, que mede a versão dos quadrinhos. Não existe ranking oficial dos filmes.`
          : `${todos.length} personagens dos quadrinhos, pela nota oficial da Marvel (Power Grid, reunida pelo Marvel Database). Quem não tem nota fica no fim, sem posição.`}
      </p>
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
      <p className="criterio" aria-live="polite">{CRITERIO[modo][filtro]}</p>
      <TopHeroesRanking key={modo + filtro} itens={itens} comLados />
    </main>
  );
}
