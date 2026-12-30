"use client";

import Link from "next/link";
import { HeroPhoto } from "./arena/HeroPhoto";
import type { HeroId } from "@/lib/arena/core/types";

const ELENCO: { id: HeroId; nome: string; cor: string }[] = [
  { id: "armadura", nome: "Homem de Ferro", cor: "#ff5a3c" },
  { id: "tecelao", nome: "Homem-Aranha", cor: "#ff4057" },
  { id: "bastiao", nome: "Capitão América", cor: "#2f7bff" },
  { id: "estrondo", nome: "Thor", cor: "#2fc4ff" },
];

/** O único lugar para entrar na Arena de Heróis: um cartão no topo da Conta, com o botão Jogar direto para o jogo. Só aparece para quem tem conta. */
export function ArenaPortal() {
  return (
    <section className="arena-portal" aria-labelledby="arena-portal-titulo">
      <div className="arena-portal-fotos" aria-hidden="true">
        {ELENCO.map((h) => <i key={h.id} style={{ ["--hc" as string]: h.cor }}><HeroPhoto hero={h.id} /></i>)}
      </div>
      <div className="arena-portal-txt">
        <small>Jogo do Cronoverso</small>
        <h2 id="arena-portal-titulo">Arena de Heróis</h2>
        <p>4 heróis, 6 modos e partidas online com amigos.</p>
      </div>
      <Link href="/arena" className="arena-portal-jogar">Jogar</Link>
    </section>
  );
}
