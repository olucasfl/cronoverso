"use client";

import { useState } from "react";

/** Imagem de fundo do título. O player do YouTube só é carregado depois do toque. */
export function Cena({ fundo, trailer, nome }: { fundo?: string | null; trailer?: string | null; nome: string }) {
  const [tocando, setTocando] = useState(false);
  if (!fundo && !trailer) return null;
  return (
    <div className={["cena", tocando && "tocando", !fundo && "sem-fundo"].filter(Boolean).join(" ")}>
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
          {trailer && <button type="button" className="cena-botao" onClick={() => setTocando(true)}>▶ Ver trailer</button>}
        </>
      )}
    </div>
  );
}
