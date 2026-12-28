"use client";

import type { Heroi } from "@/lib/heroesService";
import { itensDaBase, TopHeroesRanking } from "./TopHeroesRanking";

export function TodaMarvel({ lista }: { lista: Heroi[] }) {
  return <TopHeroesRanking itens={itensDaBase(lista)} comLados />;
}
