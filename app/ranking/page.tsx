import { Ranking } from "@/components/Ranking";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { buscarRanking } from "@/lib/heroesService";

export const metadata = { title: "Ranking · Cronoverso" };

export default async function Pagina() {
  return <Ranking todos={await buscarRanking()} personagens={PERSONAGENS} nomes={Object.fromEntries(titulos.map((t) => [t.id, t.titulo]))} />;
}
