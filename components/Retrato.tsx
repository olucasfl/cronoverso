import Image from "next/image";
import type { Personagem } from "@/lib/cronoverso";

export function Retrato({ personagem }: { personagem: Personagem }) {
  return <Image src={`/arte/p-${personagem.id}.webp`} alt="" width={480} height={600} className="emblema" unoptimized />;
}
