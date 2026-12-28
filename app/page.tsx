import { Cronoverso } from "@/components/Cronoverso";
import { PONTES } from "@/data/pontes";
import titulos from "@/data/titulos.json";
import type { Titulo } from "@/lib/cronoverso";

export default function Pagina() {
  return <Cronoverso titulos={titulos as Titulo[]} pontes={PONTES} />;
}
