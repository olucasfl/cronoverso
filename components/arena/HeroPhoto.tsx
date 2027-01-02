"use client";
import { useState, type ReactNode } from "react";
import { IMAGEM_HEROI } from "@/lib/imagens";
import type { HeroId } from "@/lib/arena/core/types";

/** Cada herói da Arena é o personagem do Cronoverso: a foto é a mesma do perfil e do ranking. */
export const PERSONAGEM_DO_HEROI: Record<HeroId, string> = { armadura: "tony-stark", tecelao: "peter-parker", bastiao: "steve-rogers", estrondo: "thor", colosso: "bruce", optimus: "optimus-prime" };

/** Foto do personagem; se a imagem não carregar, mostra o `fallback` (por padrão, a inicial do herói; nunca o símbolo antigo). */
export function HeroPhoto({ hero, fallback, className = "ar-foto" }: { hero: HeroId; fallback?: ReactNode; className?: string }) {
  const src = IMAGEM_HEROI[PERSONAGEM_DO_HEROI[hero]];
  const [bad, setBad] = useState(false);
  if (!src || bad) return <>{fallback ?? <b className="ar-foto-ini" aria-hidden="true">{hero.charAt(0).toUpperCase()}</b>}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={className} draggable={false} referrerPolicy="no-referrer" loading="eager" onError={() => setBad(true)} />;
}
