"use client";
import type { HeroId } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";
import { HeroPhoto } from "../HeroPhoto";

export const heroName = (h: HeroId | "dummy") => (h === "dummy" ? "Boneco" : HEROES[h].nome);
export const heroColor = (h: HeroId | "dummy") => (h === "dummy" ? "#d24a3a" : HEROES[h].cor);

/** Ícones vetoriais dos heróis: sem dependência de imagem externa. */
function HeroIcon({ hero }: { hero: HeroId | "dummy" }) {
  const common = { viewBox: "0 0 48 48", fill: "currentColor", "aria-hidden": true } as const;
  if (hero === "armadura") return (
    <svg {...common}><path d="M24 4c-9 0-15 7-15 17v9c0 3 2 6 5 7l6 4h8l6-4c3-1 5-4 5-7v-9C39 11 33 4 24 4Zm-10 18h20v6l-3 2H17l-3-2v-6Z" /><path d="M16 23.5h6.5v3H17l-1-1ZM25.5 23.5H32l-1 2.5-1 .5h-4.5Z" fill="#0b0f18" /><circle cx="24" cy="38" r="2.3" fill="#7fe8ff" /></svg>
  );
  if (hero === "tecelao") return (
    <svg {...common}><path d="M24 4c-9 0-16 8-16 18 0 9 6 18 16 22 10-4 16-13 16-22C40 12 33 4 24 4Z" /><path d="M10.5 19c3-1 7 2 10 5-3 3-7 3-9.5 1-1-2-1-4-.5-6ZM37.5 19c-3-1-7 2-10 5 3 3 7 3 9.5 1 1-2 1-4 .5-6Z" fill="#0b0f18" /><path d="M24 5v36M24 14 13 11M24 14l11-3M24 25 11 30M24 25l13 5" stroke="#0b0f18" strokeWidth="1" fill="none" opacity=".55" /></svg>
  );
  if (hero === "bastiao") return (
    <svg {...common}><path d="M24 3 8 9v13c0 11 7 19 16 23 9-4 16-12 16-23V9L24 3Z" /><circle cx="24" cy="24" r="10.5" fill="#0b0f18" /><circle cx="24" cy="24" r="7.5" /><path d="m24 17.5 1.9 4.2 4.6.5-3.4 3.1 1 4.5-4.1-2.4-4.1 2.4 1-4.5-3.4-3.1 4.6-.5L24 17.5Z" fill="#0b0f18" /></svg>
  );
  if (hero === "estrondo") return (
    <svg {...common}><path d="M10 7h24a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3Z" /><path d="M20 22h4v20a2 2 0 0 1-4 0V22Z" /><path d="m27 9-6 7h4l-3 6 8-8h-4l3-5h-2Z" fill="#0b0f18" /></svg>
  );
  if (hero === "optimus") return (
    <svg {...common}><path d="M5 34V17a2 2 0 0 1 2-2h18v19H5Z" /><path d="M25 22h8l8 8v4H25V22Z" /><circle cx="14" cy="36" r="4" fill="#0b0f18" /><circle cx="34" cy="36" r="4" fill="#0b0f18" /></svg>
  );
  if (hero === "colosso") return (
    <svg {...common}><path d="M12 22v-8a3 3 0 0 1 6 0v-3a3 3 0 0 1 6 0v-1a3 3 0 0 1 6 0v2a3 3 0 0 1 6 0v14c0 8-5 13-12 13h-3c-5 0-9-4-9-9v-7Z" /></svg>
  );
  return <svg {...common}><circle cx="24" cy="24" r="10" /></svg>;
}

export function Portrait({ hero, size = "md" }: { hero: HeroId | "dummy"; size?: "sm" | "md" }) {
  const icon = <b className="ar-por-ic"><HeroIcon hero={hero} /></b>;
  return (
    <span className="ar-por" data-size={size} style={{ ["--cor" as string]: heroColor(hero) }} aria-hidden="true">
      {hero === "dummy" ? icon : <HeroPhoto hero={hero} className="ar-foto" fallback={icon} />}
    </span>
  );
}

