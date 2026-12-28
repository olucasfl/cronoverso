import { notFound } from "next/navigation";
import { PaginaTitulo } from "@/components/PaginaTitulo";
import { PERSONAGENS } from "@/data/personagens";
import { PONTES } from "@/data/pontes";
import titulos from "@/data/titulos.json";
import type { Titulo } from "@/lib/cronoverso";

const TODOS = titulos as Titulo[];

export const generateStaticParams = () => TODOS.map((t) => ({ id: t.id }));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `${TODOS.find((t) => t.id === id)?.titulo ?? "Título"} · Cronoverso` };
}

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const titulo = TODOS.find((t) => t.id === id);
  if (!titulo) notFound();
  return (
    <PaginaTitulo
      key={id}
      titulo={titulo}
      pontes={PONTES.filter((p) => p.antesDe === id)}
      elenco={PERSONAGENS.filter((p) => p.aparicoes.some((a) => a.titulo === id))}
      nomes={Object.fromEntries(TODOS.map((t) => [t.id, t.titulo]))}
    />
  );
}
