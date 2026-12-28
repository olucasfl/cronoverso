import { GradePersonagens } from "@/components/GradePersonagens";
import { TopHeroesRanking } from "@/components/TopHeroesRanking";
import { PERSONAGENS } from "@/data/personagens";
import { buscarRanking } from "@/lib/heroesService";

export const metadata = { title: "Personagens · Cronoverso" };

export default async function Pagina() {
  const todos = await buscarRanking();
  return (
    <>
      <GradePersonagens personagens={PERSONAGENS} />
      <section className="pagina">
        <p className="sobrelinha">O resto do universo</p>
        <h2 className="titulo-secao">Toda a Marvel</h2>
        <p className="meta">Dos quadrinhos, na ordem do ranking. Os 100 primeiros têm história.</p>
        <TopHeroesRanking lista={todos} comLados />
      </section>
    </>
  );
}
