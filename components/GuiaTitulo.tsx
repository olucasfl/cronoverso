"use client";

import Link from "next/link";
import type { Guia } from "@/data/guia";
import { Revelar } from "./Revelar";
import { LigaTitulo } from "./Ligacao";

/** Aba "Depois": cenas extras e conexões. */
export function DepoisDoPlay({ guia, visto, serie }: { guia: Guia; visto: boolean; serie: boolean }) {
  const n = guia.cenas.length;
  return (
    <div className="colunas">
      <section>
        <h2>Cenas extras</h2>
        <p className="meta">
          {n === 0 ? (serie ? "Não temos cena extra registrada no último episódio." : "Não há cena extra em vídeo.") : n === 1 ? "1 cena extra. Vale esperar." : `${n} cenas extras. Vale esperar.`}
        </p>
        <ol className="cenas">
          {guia.cenas.map((cena) => (
            <li key={cena.texto}>
              <b>{cena.quando}</b>
              <Revelar liberado={visto} aviso="O que acontece está oculto.">
                <p>{cena.texto}</p>
              </Revelar>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2>{serie ? "O que a série não explica" : "O que o filme não explica"}</h2>
        <Revelar liberado={visto} aviso="Assista e marque este título para abrir as conexões.">
          <ul className="cenas">
            {guia.conexoes.map((x) => (
              <li key={x.titulo}>
                <b>{x.titulo}</b>
                <p>{x.texto}</p>
                {x.liga && <LigaTitulo id={x.liga} />}
              </li>
            ))}
          </ul>
        </Revelar>
      </section>
    </div>
  );
}

export function HqsDoTitulo({ guia }: { guia: Guia }) {
  return (
    <section>
      <h2>Nos quadrinhos</h2>
      <ul className="quem">
        {guia.hqs.map((h) => <li key={h}><span className="arco">{h}</span></li>)}
      </ul>
      <Link href="/quadrinhos" className="botao-guia">Guia de quadrinhos: por onde começar →</Link>
    </section>
  );
}
