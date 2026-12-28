import herois from "@/data/herois.json";
import tmdb from "@/data/tmdb.json";

export const IMAGEM_HEROI: Record<string, string | undefined> = herois;
type Ficha = { poster: string | null; sinopse: string | null; notas?: { fonte: string; nota: string }[] };
export const TMDB: Record<string, Ficha | undefined> = tmdb;
