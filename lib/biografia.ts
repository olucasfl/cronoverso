import a from "../data/biografias/a.json" with { type: "json" };
import b from "../data/biografias/b.json" with { type: "json" };
import c from "../data/biografias/c.json" with { type: "json" };
import d from "../data/biografias/d.json" with { type: "json" };

export type Bloco = { subtitulo: string; paragrafos: string[] };
export type Biografia = {
  /** Nos filmes e séries. Cada capítulo só abre para quem marcou o título. */
  telas: (Bloco & { titulo: string })[];
  /** Origem e marcos nos quadrinhos, com a primeira aparição. */
  quadrinhos: { estreia: string; criadores: string; blocos: Bloco[] };
  fontes: string[];
};

export const BIOGRAFIAS: Record<string, Biografia | undefined> = { ...(a as Record<string, Biografia>), ...(b as Record<string, Biografia>), ...(c as Record<string, Biografia>), ...(d as Record<string, Biografia>) };
