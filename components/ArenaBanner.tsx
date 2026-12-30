import Link from "next/link";
import { HeroPhoto } from "./arena/HeroPhoto";
import type { HeroId } from "@/lib/arena/core/types";

const ELENCO: { id: HeroId; cor: string }[] = [
  { id: "armadura", cor: "#ff5a3c" },
  { id: "tecelao", cor: "#ff4057" },
  { id: "bastiao", cor: "#2f7bff" },
  { id: "estrondo", cor: "#2fc4ff" },
];

/** Atalho da Home para a Arena de Heróis: o jogo não depende mais de abrir a Conta para ser achado. */
export function ArenaBanner() {
  return (
    <Link href="/arena" className="arena-banner" aria-label="Jogar a Arena de Heróis">
      <span className="arena-banner-fotos" aria-hidden="true">
        {ELENCO.map((h) => <i key={h.id} style={{ ["--hc" as string]: h.cor }}><HeroPhoto hero={h.id} /></i>)}
      </span>
      <span className="arena-banner-txt">
        <small>Jogo do Cronoverso · grátis no navegador</small>
        <b>Arena de Heróis</b>
        <em>4 heróis, 6 modos e partidas online com amigos</em>
      </span>
      <span className="arena-banner-jogar" aria-hidden="true">Jogar</span>
    </Link>
  );
}
