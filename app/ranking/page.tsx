import { Ranking } from "@/components/Ranking";
import { buscarRanking } from "@/lib/heroesService";

export const metadata = { title: "Ranking · Cronoverso" };

export default async function Pagina() {
  return <Ranking todos={await buscarRanking()} />;
}
