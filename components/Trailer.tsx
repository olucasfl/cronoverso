"use client";

import { useState } from "react";

/** Imagem de fundo do título. O player do YouTube só é carregado depois do toque. */
export function Cena({ fundo, trailer, nome, cuidado = false }: { fundo?: string | null; trailer?: string | null; nome: string; cuidado?: boolean }) {
  const [tocando, setTocando] = useState(false);
  // Falta ver algo que vem antes: a imagem fica borrada e o trailer pede confirmação.
  const borrado = cuidado && !tocando;
  if (!fundo && !trailer) return null;
  return (
    <div className={["cena", tocando && "tocando", !fundo && "sem-fundo", borrado && "borrado"].filter(Boolean).join(" ")}>
      {tocando && trailer ? (
        <>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${trailer}?autoplay=1&rel=0`}
            title={`Trailer de ${nome}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
          <button type="button" className="cena-botao" onClick={() => setTocando(false)}>Fechar trailer ✕</button>
        </>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {fundo && <img src={fundo} alt="" />}
          {trailer &&
            (cuidado ? (
              <div className="cena-aviso">
                <p>O trailer pode mostrar coisas de filmes e séries que você ainda não marcou.</p>
                <button type="button" className="cena-botao" onClick={() => setTocando(true)}>▶ Ver trailer mesmo assim</button>
              </div>
            ) : (
              <button type="button" className="cena-botao" onClick={() => setTocando(true)}>▶ Ver trailer</button>
            ))}
        </>
      )}
    </div>
  );
}
