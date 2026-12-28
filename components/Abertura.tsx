"use client";

import { useEffect, useState } from "react";
import { IMAGEM_HEROI } from "@/lib/imagens";

const arte = (id: string) => IMAGEM_HEROI[id]?.replace("/lg/", "/md/");
// Primeiro as páginas passando rápido; depois quatro heróis batendo na tela.
const PAGINAS = ["peter-parker", "natasha", "tchalla", "wanda", "strange", "carol", "clint", "vision", "scott"].map(arte);
const BAQUES = [["tony-stark", "#e8262f"], ["bruce-banner", "#1f9d55"], ["thor", "#e0a020"], ["steve-rogers", "#2f6bff"]].map(([id, cor]) => ({ img: arte(id), cor }));
const LETREIRO = arte("thanos");

const atraso = (s: number) => ({ animationDelay: `${s.toFixed(2)}s` });
const carregar = (src?: string) =>
  new Promise<void>((pronto) => {
    if (!src) return pronto();
    const i = new window.Image();
    i.onload = i.onerror = () => pronto();
    i.src = src;
  });

/** Abertura de ~3 s. Só começa com as imagens prontas (ou depois de 1,2 s); um toque pula. */
export function Abertura() {
  const [fase, setFase] = useState<"espera" | "rodando" | "fim">("espera");

  useEffect(() => {
    let vivo = true;
    let fim: ReturnType<typeof setTimeout>;
    const prontas = Promise.all([...PAGINAS, ...BAQUES.map((b) => b.img), LETREIRO].map(carregar));
    Promise.race([prontas, new Promise((ok) => setTimeout(ok, 1200))]).then(() => {
      if (!vivo) return;
      setFase("rodando");
      fim = setTimeout(() => setFase("fim"), 3300);
    });
    return () => {
      vivo = false;
      clearTimeout(fim);
    };
  }, []);

  if (fase === "fim") return null;
  return (
    <div className={`abertura ${fase}`} aria-hidden="true" onClick={() => setFase("fim")}>
      {fase === "rodando" && (
        <div className="ab-tremor">
          {PAGINAS.map((img, i) => (
            <span key={i} className="ab-pagina" style={{ backgroundImage: `url(${img})`, ...atraso(i * 0.1) }} />
          ))}
          {BAQUES.map((b, i) => (
            <span key={b.cor} className="ab-baque" style={{ backgroundImage: `url(${b.img})`, "--cor": b.cor, "--lado": i % 2 ? 1 : -1, ...atraso(0.9 + i * 0.25) } as React.CSSProperties} />
          ))}
          <p className="ab-recheio" style={{ backgroundImage: `url(${LETREIRO})` }}>Cronoverso</p>
          <span className="ab-fundo" />
          <p className="ab-nome">Cronoverso</p>
          <span className="ab-onda" />
          <span className="ab-clarao" />
        </div>
      )}
    </div>
  );
}
