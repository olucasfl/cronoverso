import { TodaMarvel } from "@/components/TodaMarvel";
import { PERSONAGENS } from "@/data/personagens";
import { buscarRanking } from "@/lib/heroesService";

export const metadata = { title: "Personagens · Cronoverso" };

export default async function Pagina() {
  return <TodaMarvel personagens={PERSONAGENS} lista={await buscarRanking()} />;
}
