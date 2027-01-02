"use client";

import Link from "next/link";
import { HeroPhoto } from "./arena/HeroPhoto";
import type { HeroId } from "@/lib/arena/core/types";

const ELENCO: { id: HeroId; nome: string; cor: string }[] = [
  { id: "armadura", nome: "Homem de Ferro", cor: "#ff5a3c" },
  { id: "tecelao", nome: "Homem-Aranha", cor: "#ff4057" },
  { id: "bastiao", nome: "Capitão América", cor: "#2f7bff" },
  { id: "estrondo", nome: "Thor", cor: "#2fc4ff" },
  { id: "colosso", nome: "Hulk", cor: "#3ddc5a" },
  { id: "optimus", nome: "Optimus Prime", cor: "#e8392f" },
];

/** O único lugar do site com o botão Jogar: um cartão animado no topo do perfil (Conta), direto para a Arena. Só aparece para quem tem conta; a Home não tem botão de jogar. */
export function ArenaPortal() {
  return (
    <section className="arena-portal" aria-labelledby="arena-portal-titulo">
      <div className="arena-portal-fotos" aria-hidden="true">
        {ELENCO.map((h, n) => <i key={h.id} style={{ ["--hc" as string]: h.cor, ["--n" as string]: n }}><HeroPhoto hero={h.id} /></i>)}
      </div>
      <div className="arena-portal-txt">
        <small>Jogo do Cronoverso</small>
        <h2 id="arena-portal-titulo">Arena de Heróis</h2>
        <p>5 heróis, 6 modos e partidas online com amigos.</p>
      </div>
      <Link href="/arena" className="arena-portal-jogar">Jogar</Link>
    </section>
  );
}
