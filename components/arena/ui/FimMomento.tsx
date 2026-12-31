"use client";
import type { MomentoFinal } from "@/lib/arena/final";

/**
 * O instante em que a partida acaba: a partida segue em câmera lenta por baixo, barras de cinema fecham a tela,
 * o título estoura no centro, aparece quem venceu e, no fim, tudo apaga para o pódio. Só transform/opacity animam.
 */
export function FimMomento({ momento }: { momento: MomentoFinal }) {
  const venceu = momento.tipo === "vitoria" || momento.tipo === "recorde" || momento.tipo === "horda";
  return (
    <div className="ux-mom" data-tipo={momento.tipo} data-bom={venceu ? "1" : "0"} role="status" aria-live="assertive">
      <i className="ux-mom-bar ux-mom-top" /><i className="ux-mom-bar ux-mom-bot" />
      <i className="ux-mom-tint" />
      <div className="ux-mom-core">
        <i className="ux-mom-flare" />
        <h2>{momento.titulo}</h2>
        {momento.quem && <p className="ux-mom-quem">{momento.quem}</p>}
        {momento.sub && <p className="ux-mom-sub">{momento.sub}</p>}
      </div>
      <i className="ux-mom-black" />
    </div>
  );
}
