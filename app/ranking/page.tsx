import { Ranking } from "@/components/Ranking";
import { buscarRanking } from "@/lib/heroesService";
import { dosFilmes, dosQuadrinhos } from "@/lib/rankingOficial";

export const metadata = { title: "Ranking · Cronoverso" };

export default async function Pagina() {
  const base = await buscarRanking();
  return <Ranking listas={{ telas: dosFilmes(base), hq: dosQuadrinhos(base) }} />;
}
