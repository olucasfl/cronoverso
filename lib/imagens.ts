import herois from "@/data/herois.json";
import tmdb from "@/data/tmdb.json";

export const IMAGEM_HEROI: Record<string, string | undefined> = herois;
export const TMDB: Record<string, { poster: string; sinopse: string | null } | undefined> = tmdb;
