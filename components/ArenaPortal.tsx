"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HeroPhoto } from "./arena/HeroPhoto";
import type { HeroId } from "@/lib/arena/core/types";

const ELENCO: { id: HeroId; nome: string; papel: string; cor: string }[] = [
  { id: "armadura", nome: "Homem de Ferro", papel: "Voo e Unibeam", cor: "#ff5a3c" },
  { id: "tecelao", nome: "Homem-Aranha", papel: "Teias e acrobacia", cor: "#ff4057" },
  { id: "bastiao", nome: "Capitão América", papel: "Escudo e parry", cor: "#2f7bff" },
  { id: "estrondo", nome: "Thor", papel: "Raios e Mjölnir", cor: "#2fc4ff" },
];

/** Lugar próprio da Arena de Heróis na aba Conta: um botão que abre a vitrine do jogo com o "Entrar para jogar". Só aparece para quem tem conta. */
export function ArenaPortal() {
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const entrar = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!aberto) return;
    entrar.current?.focus();
    const fechar = (e: KeyboardEvent) => { if (e.key === "Escape") { setAberto(false); botao.current?.focus(); } };
    document.addEventListener("keydown", fechar);
    const antes = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", fechar); document.body.style.overflow = antes; };
  }, [aberto]);

  return (
    <>
      <button ref={botao} type="button" className="arena-portal" onClick={() => setAberto(true)} aria-haspopup="dialog">
        <span className="arena-portal-fotos" aria-hidden="true">
          {ELENCO.map((h) => <i key={h.id} style={{ ["--hc" as string]: h.cor }}><HeroPhoto hero={h.id} /></i>)}
        </span>
        <span className="arena-portal-txt"><small>Jogo do Cronoverso</small><b>Arena de Heróis</b></span>
        <em aria-hidden="true">Abrir</em>
      </button>
      {aberto && (
        <div className="arena-vitrine" role="dialog" aria-modal="true" aria-labelledby="arena-vitrine-titulo" onClick={(e) => { if (e.target === e.currentTarget) setAberto(false); }}>
          <div className="arena-vitrine-card">
            <button type="button" className="arena-vitrine-x" onClick={() => { setAberto(false); botao.current?.focus(); }} aria-label="Fechar">×</button>
            <div className="arena-vitrine-arte" aria-hidden="true">
              <div className="arena-vitrine-sol" />
              <div className="arena-vitrine-predios" />
              <div className="arena-vitrine-elenco">
                {ELENCO.map((h) => <figure key={h.id} style={{ ["--hc" as string]: h.cor }}><HeroPhoto hero={h.id} /><figcaption>{h.nome}</figcaption></figure>)}
              </div>
            </div>
            <div className="arena-vitrine-corpo">
              <p className="arena-vitrine-sobre">Cronoverso apresenta</p>
              <h2 id="arena-vitrine-titulo">Arena de Heróis</h2>
              <p className="arena-vitrine-desc">Um jogo de combate em 3D no navegador, com os heróis do Cronoverso. Escolha entre quatro heróis com poderes próprios, enfrente bots ou amigos em arenas da cidade, e libere o Ultimate no momento certo.</p>
              <ul className="arena-vitrine-lista">
                <li><b>4 heróis</b><span>voo, teias, escudo e trovão</span></li>
                <li><b>6 modos</b><span>duelo, 2v2, dominação, caos, horda e treino</span></li>
                <li><b>Online</b><span>sala com código, amigos, chat e espectador</span></li>
              </ul>
              <Link ref={entrar} href="/arena" className="arena-vitrine-jogar">Entrar para jogar</Link>
              <p className="arena-vitrine-nota">Precisa de teclado e mouse (ou controle).</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
