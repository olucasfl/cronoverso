import { notFound } from "next/navigation";
import { PaginaTitulo } from "@/components/PaginaTitulo";
import { GUIA } from "@/data/guia";
import { PERSONAGENS } from "@/data/personagens";
import { PONTES } from "@/data/pontes";
import titulos from "@/data/titulos.json";
import { ordenar, type Titulo } from "@/lib/cronoverso";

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
  const fila = ordenar(TODOS, "historia");
  const i = fila.findIndex((t) => t.id === id);
  const principais = fila.filter((t) => !t.opcional || t.id === id);
  const j = principais.findIndex((t) => t.id === id);
  // O que vem antes: estreias anteriores de quem aparece aqui (surpresas não contam),
  // o que os lembretes exigem e o que o guia de outro título liga a este.
  const antesDaqui = new Set(TODOS.filter((t) => !t.opcional && t.lancamento < titulo.lancamento).map((t) => t.id));
  const elenco = PERSONAGENS.filter((p) => p.aparicoes.some((a) => a.titulo === id));
  const requer = [
    ...elenco.filter((p) => !p.aparicoes.some((a) => a.titulo === id && a.surpresa)).flatMap((p) => p.aparicoes.filter((a) => !a.surpresa).map((a) => a.titulo)),
    ...PONTES.filter((p) => p.antesDe === id).flatMap((p) => p.exige),
    ...Object.entries(GUIA).filter(([, g]) => g.conexoes.some((c) => c.liga === id)).map(([de]) => de),
  ].filter((x) => antesDaqui.has(x));
  return (
    <PaginaTitulo
      key={id}
      titulo={titulo}
      guia={GUIA[id]}
      capitulo={i + 1}
      anterior={principais[j - 1]?.id}
      seguinte={principais[j + 1]?.id}
      pontes={PONTES.filter((p) => p.antesDe === id)}
      elenco={elenco}
      requer={[...new Set(requer)]}
      nomes={Object.fromEntries(TODOS.map((t) => [t.id, t.titulo]))}
    />
  );
}
