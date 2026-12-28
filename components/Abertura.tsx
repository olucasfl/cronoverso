"use client";

import { useEffect, useState } from "react";
import { LETREIRO, QUADROS, type Quadro } from "@/data/abertura";
import { semMovimento } from "@/lib/preferencias";
import { IMAGEM_HEROI } from "@/lib/imagens";

const carregar = (id: string) =>
  new Promise<string>((pronto) => {
    const src = IMAGEM_HEROI[id];
    if (!src) return;
    const i = new window.Image();
    i.referrerPolicy = "no-referrer"; // a wiki recusa quem chega de outro site
    i.onload = () => pronto(id);
    i.src = src;
  });

/** Um quadro: a arte é posicionada para o rosto cair sempre no mesmo lugar. */
function Arte({ quadro, atraso }: { quadro: Quadro; atraso: number }) {
  return (
    <span className="ab-quadro" style={{ animationDelay: `${atraso.toFixed(3)}s` }}>
      <span className="ab-janela">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={IMAGEM_HEROI[quadro.id]} referrerPolicy="no-referrer" alt="" style={{ "--fx": quadro.x / 100, "--fy": quadro.y / 100 } as React.CSSProperties} />
      </span>
    </span>
  );
}

/** Abertura de ~3,5 s. Só começa com as imagens prontas (ou depois de 2 s, só com as que chegaram); um toque pula. */
export function Abertura() {
  const [prontas, setProntas] = useState<Set<string> | null>(null);
  const [fim, setFim] = useState(false);

  useEffect(() => {
    // Só no app instalado: no navegador nem baixa as imagens.
    if (!window.matchMedia("(display-mode: standalone)").matches || semMovimento()) return;
    let vivo = true;
    let relogio: ReturnType<typeof setTimeout>;
    const chegaram = new Set<string>();
    const todas = Promise.all(QUADROS.map((q) => q.id).concat(LETREIRO).map((id) => carregar(id).then(() => chegaram.add(id))));
    Promise.race([todas, new Promise((ok) => setTimeout(ok, 2000))]).then(() => {
      if (!vivo) return;
      setProntas(new Set(chegaram));
      relogio = setTimeout(() => setFim(true), 3800);
    });
    return () => {
      vivo = false;
      clearTimeout(relogio);
    };
  }, []);

  if (fim) return null;
  return (
    <div className={`abertura ${prontas ? "rodando" : ""}`} aria-hidden="true" onClick={() => setFim(true)}>
      {prontas && (
        <div className="ab-tremor">
          {QUADROS.filter((q) => prontas.has(q.id)).map((q, i) => (
            <Arte key={q.id} quadro={q} atraso={i * 0.125} />
          ))}
          <span className="ab-preto" />
          <span className="ab-fundo" />
          <span className="ab-onda" />
          <span className="ab-clarao" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ab-simbolo" src="/marca/simbolo-branco.svg" alt="" />
          {/* Um nome só: entra cheio de arte e vira branco quando o vermelho chega. */}
          <p className="ab-nome" style={prontas.has(LETREIRO) ? { backgroundImage: `url(${IMAGEM_HEROI[LETREIRO]})` } : undefined}>
            <span>Cronoverso</span>
          </p>
        </div>
      )}
    </div>
  );
}
