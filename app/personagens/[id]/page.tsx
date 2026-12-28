import { notFound } from "next/navigation";
import { PaginaPersonagem } from "@/components/PaginaPersonagem";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import herois from "@/data/herois.json";
import { buscarRanking } from "@/lib/heroesService";
import { dosFilmes } from "@/lib/rankingOficial";
import { BIOGRAFIAS } from "@/lib/biografia";
import type { Titulo } from "@/lib/cronoverso";

export const generateStaticParams = () => PERSONAGENS.map((p) => ({ id: p.id }));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `${PERSONAGENS.find((p) => p.id === id)?.codinome ?? "Personagem"} · Cronoverso` };
}

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const personagem = PERSONAGENS.find((p) => p.id === id);
  if (!personagem) notFound();
  const imagem = (herois as Record<string, string>)[id];
  const base = await buscarRanking();
  const heroi = imagem ? base.find((h) => h.imagemGrande === imagem) : undefined;
  const posicao = dosFilmes(base).find((x) => x.mcu?.id === id)?.posicao;
  return <PaginaPersonagem posicaoNoRanking={posicao} biografia={BIOGRAFIAS[id]} heroi={heroi} key={id} personagem={personagem} titulos={titulos as Titulo[]} />;
}
