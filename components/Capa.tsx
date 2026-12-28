import Image from "next/image";
import type { Titulo } from "@/lib/cronoverso";
import { TMDB } from "@/lib/imagens";

export const COR_FASE: Record<number, string> = {
  1: "#e8262f",
  2: "#2f6bff",
  3: "#ff9d1f",
  4: "#8b45e0",
  5: "#12b57c",
  6: "#e0247f",
};

export const corDaFase = (fase: number | null) => COR_FASE[fase ?? 1] ?? COR_FASE[1];

/** Pôster oficial do TMDB; sem ele, só o nome em letras grandes. */
export function Capa({ titulo, className = "" }: { titulo: Titulo; className?: string }) {
  const poster = TMDB[titulo.id]?.poster;
  if (poster) return <Image src={poster} alt="" width={500} height={750} className={`capa ${className}`} unoptimized />;
  return (
    <span className={`capa sem-imagem ${className}`} style={{ "--cor": corDaFase(titulo.fase) } as React.CSSProperties} aria-hidden="true">
      <small>Fase {titulo.fase ?? "?"}</small>
      <strong>{titulo.titulo}</strong>
      <small>{titulo.lancamento.slice(0, 4)}</small>
    </span>
  );
}
