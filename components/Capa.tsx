import Image from "next/image";
import type { Titulo } from "@/lib/cronoverso";

export const COR_FASE: Record<number, string> = {
  1: "#e8262f",
  2: "#2f6bff",
  3: "#ff9d1f",
  4: "#8b45e0",
  5: "#12b57c",
  6: "#e0247f",
};

export const corDaFase = (fase: number | null) => COR_FASE[fase ?? 1] ?? COR_FASE[1];

/** Arte 3D original (scripts/arte): não usa pôster nem arte de terceiros. */
export function Capa({ titulo, className = "" }: { titulo: Titulo; className?: string }) {
  return <Image src={`/arte/${titulo.id}.webp`} alt="" width={480} height={720} className={className} unoptimized />;
}
