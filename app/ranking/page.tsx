import { Ranking } from "@/components/Ranking";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";

export const metadata = { title: "Ranking · Cronoverso" };

export default function Pagina() {
  return <Ranking personagens={PERSONAGENS} nomes={Object.fromEntries(titulos.map((t) => [t.id, t.titulo]))} />;
}
