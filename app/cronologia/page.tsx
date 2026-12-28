import { Eventos } from "@/components/Eventos";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";

export const metadata = { title: "Cronologia · Cronoverso" };

export default function Pagina() {
  return (
    <Eventos
      nomes={Object.fromEntries(titulos.map((t) => [t.id, t.titulo]))}
      personagens={Object.fromEntries(PERSONAGENS.map((p) => [p.id, p.codinome]))}
    />
  );
}
