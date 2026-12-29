import herois from "@/data/herois.json";
import type { HeroId } from "./core/types";

/** Foto de perfil de cada herói da Arena: as mesmas imagens que o Cronoverso já usa nas contas. */
const PERSONAGEM: Record<HeroId, string> = { armadura: "tony-stark", tecelao: "peter-parker", bastiao: "steve-rogers", estrondo: "thor" };

export function portraitUrl(hero: HeroId): string | undefined {
  return (herois as Record<string, string | undefined>)[PERSONAGEM[hero]];
}
