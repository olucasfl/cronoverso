import { GradePersonagens } from "@/components/GradePersonagens";
import { PERSONAGENS } from "@/data/personagens";

export const metadata = { title: "Personagens · Cronoverso" };

export default function Pagina() {
  return <GradePersonagens personagens={PERSONAGENS} />;
}
