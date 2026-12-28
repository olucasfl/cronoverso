"use client";

import { useState } from "react";
import imagens from "@/data/mcu-imagens.json";
import { MCU, type Categoria } from "@/data/mcuRanking";
import type { Heroi } from "@/lib/heroesService";
import { itensDaBase, TopHeroesRanking, type Item } from "./TopHeroesRanking";

const MODOS = [["mcu", "Cinema & Séries (MCU)"], ["hq", "Quadrinhos (Top 100)"]] as const;
const FILTROS = [["geral", "Geral"], ["magia-cosmica", "Magia & Cósmico"], ["forca-bruta", "Força & Combate"], ["genios", "Gênios & Tecnologia"]] as const;
type Filtro = "geral" | Categoria;

const CRITERIO: Record<"mcu" | "hq", Record<Filtro, string>> = {
  mcu: {
    geral: "Ordem do Cronoverso pelos feitos em tela.",
    "magia-cosmica": "Só quem lida com magia ou poder cósmico, na mesma ordem.",
    "forca-bruta": "Só quem resolve na força, na resistência e na luta, na mesma ordem.",
    genios: "Ordenado por intelecto, ciência e estratégia, não por poder bruto.",
  },
  hq: {
    geral: "Ordenado pela soma das seis notas.",
    "magia-cosmica": "Ordenado pela nota de poder; no empate, pela soma.",
    "forca-bruta": "Ordenado por força, resistência e combate somados.",
    genios: "Ordenado pela nota de inteligência, não por poder bruto.",
  },
};

// Em "Gênios" a ordem é a da cabeça, não a do poder.
const GENIOS = ["Homem de Ferro", "Shuri", "Aquele que Permanece", "Ultron", "Rocket Raccoon", "Vigia", "Hulk", "Visão", "Doutor Estranho", "Thanos", "Pantera Negra", "Homem-Aranha", "Capitão América"];
const ordemGenio = (nome: string) => (GENIOS.indexOf(nome) + 1) || GENIOS.length + 1;

// Nos quadrinhos, cada filtro reordena pelas notas que importam para ele.
const PESO: Record<Categoria, (h: Heroi) => number> = {
  "magia-cosmica": (h) => (h.atributos.power ?? 0) * 1000 + h.powerScore,
  "forca-bruta": (h) => ((h.atributos.strength ?? 0) + (h.atributos.durability ?? 0) + (h.atributos.combat ?? 0)) * 1000 + h.powerScore,
  genios: (h) => (h.atributos.intelligence ?? 0) * 1000 + h.powerScore,
};

export function Ranking({ todos }: { todos: Heroi[] }) {
  const [modo, setModo] = useState<"mcu" | "hq">("mcu");
  const [filtro, setFiltro] = useState<Filtro>("geral");
  const porSlug = new Map(todos.map((h) => [h.slug, h]));

  const itens: Item[] =
    modo === "mcu"
      ? MCU.filter((x) => filtro === "geral" || x.categoryTags.includes(filtro))
          .sort((a, b) => (filtro === "genios" ? ordemGenio(a.nome) - ordemGenio(b.nome) : 0))
          .map((x, i) => ({
          chave: x.nome, nome: x.nome, posicao: i + 1, mcu: x, heroi: x.heroSlug ? porSlug.get(x.heroSlug) : undefined, detalhe: "",
          imagem: (imagens as Record<string, string>)[x.nome],
        }))
      : itensDaBase(filtro === "geral" ? todos : [...todos].sort((a, b) => PESO[filtro](b) - PESO[filtro](a))).map((x, i) => ({ ...x, posicao: i + 1 }));

  return (
    <main className="pagina">
      <p className="sobrelinha">Quem pode mais</p>
      <h1>Ranking</h1>
      <p className="meta">
        {modo === "mcu"
          ? "Os mais poderosos já vistos nas telas. Ordem e frases do Cronoverso; a Marvel não publica um ranking oficial."
          : "Todos os personagens pelas notas da base aberta akabab/superhero-api (dados de comunidade, não oficiais)."}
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
      <TopHeroesRanking key={modo + filtro} itens={itens} />
    </main>
  );
}
