import herois from "@/data/herois.json";
import tmdb from "@/data/tmdb.json";

export const IMAGEM_HEROI: Record<string, string | undefined> = herois;
type Ficha = {
  poster: string | null; sinopse: string | null; notas?: { fonte: string; nota: string }[];
  fundo?: string | null; trailer?: string | null; elenco?: { ator: string; papel: string; foto: string | null }[];
};
export const TMDB: Record<string, Ficha | undefined> = tmdb;
